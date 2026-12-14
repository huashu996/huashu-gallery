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

export function runFilm(film, cities) {
  const photos = shuffled(cities.flatMap(c => c.photos));
  const speeds = [14, 10, 16, 12, 15];
  // At 10–16 px/s a 160px lead leaves at least ten seconds to load a
  // frame. Native lazy-loading alone may request many screens ahead.
  const lead = 160;
  const pending = new WeakMap();
  const nearby = window.IntersectionObserver && new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      const pair = pending.get(target);
      if (!isIntersecting || !pair || !target.isConnected) continue;
      for (const image of pair.images) {
        nearby.unobserve(image);
        pending.delete(image);
        image.src = pair.src;
      }
    }
  }, {root:film, rootMargin:'0px ' + lead + 'px'});
  const rows = speeds.map((speed, i) => {
    const reel = document.createElement('div');
    reel.className = 'reel';
    const frames = photos.filter((_, n) => n % 5 === i);
    if (!frames.length) frames.push(photos[i % photos.length]);
    film.append(reel);
    const aspect = frames.reduce((sum, p) => sum + p.width / p.height, 0);
    return {reel, frames, speed, aspect, reverse:i % 2 === 1, copies:0};
  });

  function fill() {
    // Resizing a phone viewport or entering fullscreen usually only changes
    // the speed calculation. Keep the decoded frames and the loop phase.
    const height = rows[0].reel.getBoundingClientRect().height;
    const width = film.clientWidth;
    if (!height || !width) return;
    for (const row of rows) {
      const {reel, frames, aspect, reverse} = row;
      const copies = Math.max(1, Math.ceil(width / (height * aspect)));
      if (copies === row.copies) continue;
      row.copies = copies;
      const strip = document.createElement('div'), repeat = document.createElement('div');
      let left = 0;
      const length = height * aspect * copies;
      for (let n = 0; n < copies; n++) {
        for (const p of frames) {
          const image = new Image(p.width, p.height);
          image.alt = '';
          image.loading = 'lazy';
          image.decoding = 'async';
          image.style.aspectRatio = p.width + '/' + p.height;
          const mirror = image.cloneNode();
          const right = left + height * p.width / p.height;
          if (!nearby || left < width + lead || (reverse && length - right < lead)) {
            image.src = mirror.src = p.small;
          } else {
            const pair = {images:[image, mirror], src:p.small};
            for (const frame of pair.images) {
              pending.set(frame, pair);
              nearby.observe(frame);
            }
          }
          left = right;
          strip.append(image);
          repeat.append(mirror);
        }
      }
      if (nearby) for (const image of reel.querySelectorAll('img')) nearby.unobserve(image);
      reel.replaceChildren(strip, repeat);
    }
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
    nearby?.disconnect();
    film.replaceChildren();
  };
}
