// Give every frame a place in the reel. A repeatable shuffle keeps photos
// from the same shoot from forming long runs across a row.
function shuffled(list) {
  let seed = 20671;
  for (let i = list.length - 1; i > 0; i--) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const j = Math.floor((seed / 4294967296) * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Each strip has two identical halves. Schedule one load per pair, starting
// from the middle of all five rows before fetching the edges and the lead.
function frameLoader(film) {
  const pairs = new WeakMap(), nearby = new Set();
  const backoff = [800, 3000];
  const lead = 160; // at least 10 seconds at 10–16 px/s
  let active = 0;

  function cancel(pair) {
    clearTimeout(pair.timer);
    pair.timer = null;
    if (!pair.loading) return;
    pair.loading = false;
    active--;
    const [first] = pair.images;
    first.onload = first.onerror = null;
    for (const image of pair.images) image.removeAttribute('src');
  }

  function forget(pair) {
    cancel(pair);
    nearby.delete(pair);
    for (const image of pair.images) {
      observer?.unobserve(image);
      pairs.delete(image);
    }
  }

  function load(pair) {
    const [first] = pair.images;
    const attempt = pair.tries++;
    pair.loading = true;
    active++;
    first.onload = () => {
      pair.loading = false;
      active--;
      first.onload = first.onerror = null;
      for (const image of pair.images) image.classList.add('ready');
      forget(pair);
      pump();
    };
    first.onerror = () => {
      cancel(pair);
      if (attempt < backoff.length) {
        pair.timer = setTimeout(() => {
          pair.timer = null;
          pump();
        }, backoff[attempt]);
      }
      pump();
    };
    // A stalled request may never emit an error. Free its slot, but allow
    // slower connections progressively longer on subsequent attempts.
    pair.timer = setTimeout(first.onerror, 15000 * (attempt + 1));
    const url = pair.src + (attempt ? '?retry=' + attempt : '');
    for (const image of pair.images) image.src = url;
  }

  function pump() {
    if (navigator.onLine === false || active >= 10) return;
    const waiting = [...nearby].filter(p => !p.loading && !p.timer && p.tries <= backoff.length);
    waiting.sort((a, b) => a.tries - b.tries || a.distance - b.distance);
    for (const pair of waiting.slice(0, 10 - active)) load(pair);
  }

  function update(entries) {
    const center = film.clientWidth / 2;
    for (const {target, isIntersecting, boundingClientRect:rect} of entries) {
      const pair = pairs.get(target);
      if (!pair || !target.isConnected) continue;
      if (isIntersecting) {
        pair.visible.add(target);
        pair.distance = Math.max(0, rect.left - center, center - rect.right);
        nearby.add(pair);
      } else if (pair.visible.delete(target) && !pair.visible.size) {
        cancel(pair);
        pair.tries = 0;
        nearby.delete(pair);
      }
    }
    pump();
  }
  const observer = window.IntersectionObserver && new IntersectionObserver(update,
    {root:film, rootMargin:'0px ' + lead + 'px'});
  function scan() {
    const width = film.clientWidth;
    update(Array.from(film.querySelectorAll('img'), target => {
      const rect = target.getBoundingClientRect();
      return {target, boundingClientRect:rect, isIntersecting:rect.right > -lead && rect.left < width + lead};
    }));
  }
  const poll = !observer && setInterval(scan, 4000);
  function reconnect() {
    if (document.hidden) return;
    for (const pair of nearby) {
      if (!pair.loading) {
        cancel(pair);
        pair.tries = 0;
      }
    }
    pump();
  }
  function offline() { nearby.forEach(cancel); }
  window.addEventListener('offline', offline);
  window.addEventListener('online', reconnect);
  document.addEventListener('visibilitychange', reconnect);
  return {
    watch(images, src) {
      const pair = {images, src, tries:0, visible:new Set()};
      for (const image of images) {
        pairs.set(image, pair);
        observer?.observe(image);
      }
    },
    remove(reel) {
      for (const image of reel.querySelectorAll('img')) {
        const pair = pairs.get(image);
        if (pair) forget(pair);
      }
    },
    refresh() { if (!observer) scan(); },
    stop() {
      observer?.disconnect();
      observer?.takeRecords();
      clearInterval(poll);
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', reconnect);
      document.removeEventListener('visibilitychange', reconnect);
      offline();
    }
  };
}

export function runFilm(film, cities, preview) {
  const photos = cities.flatMap(c => c.photos);
  // The inline sheet follows manifest order. Keep the same tile during the
  // shuffle, across both loop halves and while the network is unavailable.
  const tiles = new Map();
  if (preview) {
    const {cols, rows, src} = preview;
    film.style.setProperty('--sheet', 'url("' + src + '")');
    film.style.setProperty('--sheet-size', cols * 100 + '% ' + rows * 100 + '%');
    photos.forEach((p, i) => tiles.set(p, (i % cols) * 100 / Math.max(cols - 1, 1) + '% ' +
      Math.floor(i / cols) * 100 / Math.max(rows - 1, 1) + '%'));
  }
  shuffled(photos);
  const loader = frameLoader(film);
  const speeds = [14, 10, 16, 12, 15];
  const rows = speeds.map((speed, i) => {
    const reel = document.createElement('div');
    reel.className = 'reel';
    const frames = photos.filter((_, n) => n % 5 === i);
    if (!frames.length) frames.push(photos[i % photos.length]);
    film.append(reel);
    const aspect = frames.reduce((sum, p) => sum + p.width / p.height, 0);
    return {reel, frames, speed, aspect, copies:0};
  });

  function fill() {
    // Resizing a phone viewport or entering fullscreen usually only changes
    // the speed calculation. Keep the decoded frames and the loop phase.
    const height = rows[0].reel.getBoundingClientRect().height;
    const width = film.clientWidth;
    if (!height || !width) return;
    for (const row of rows) {
      const {reel, frames, aspect} = row;
      const copies = Math.max(1, Math.ceil(width / (height * aspect)));
      if (copies === row.copies) continue;
      row.copies = copies;
      const strip = document.createElement('div'), repeat = document.createElement('div');
      for (let n = 0; n < copies; n++) {
        for (const p of frames) {
          const cell = document.createElement('span');
          cell.style.aspectRatio = p.width + '/' + p.height;
          if (preview) cell.style.backgroundPosition = tiles.get(p);
          const image = new Image(p.width, p.height);
          image.alt = '';
          image.decoding = 'async';
          cell.append(image);
          const mirror = cell.cloneNode(true);
          loader.watch([image, mirror.firstChild], p.small);
          strip.append(cell);
          repeat.append(mirror);
        }
      }
      loader.remove(reel);
      reel.replaceChildren(strip, repeat);
    }
    loader.refresh();
    // Measure all five strips together before updating any styles.
    const measurements = rows.map(({reel, speed}) => {
      const duration = reel.firstChild.getBoundingClientRect().width / speed;
      const animation = reel.getAnimations()[0];
      return {reel, duration, animation, progress:animation?.effect.getComputedTiming().progress};
    });
    for (const {reel, duration, animation, progress} of measurements) {
      reel.style.setProperty('--duration', duration + 's');
      if (animation && progress != null) {
        const reverse = animation.effect.getTiming().direction === 'reverse';
        animation.currentTime = 1000 * duration * (reverse ? 1 - progress : progress);
      }
    }
  }

  const watcher = new ResizeObserver(fill);
  watcher.observe(film);
  return () => {
    watcher.disconnect();
    loader.stop();
    film.replaceChildren();
    film.style.removeProperty('--sheet');
    film.style.removeProperty('--sheet-size');
  };
}
