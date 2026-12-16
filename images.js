// One position per photograph, shared by the film, album and viewer.
const positions = new WeakMap();

export function initPreviews(cities, sheet) {
  if (!sheet) return;
  const {cols, rows, src} = sheet;
  document.body.style.setProperty('--sheet', 'url("' + src + '")');
  document.body.style.setProperty('--sheet-size', cols * 100 + '% ' + rows * 100 + '%');
  cities.flatMap(city => city.photos).forEach((photo, i) => {
    const x = (i % cols) * 100 / Math.max(cols - 1, 1);
    const y = Math.floor(i / cols) * 100 / Math.max(rows - 1, 1);
    positions.set(photo, x + '% ' + y + '%');
  });
}

export function previewAt(node, photo) {
  node.style.backgroundPosition = positions.get(photo) || '';
}

export function placeholder(photo) {
  const frame = document.createElement('div');
  frame.className = 'preview';
  frame.style.setProperty('--ratio', photo.width / photo.height);
  previewAt(frame, photo);
  return frame;
}

// Keep all attempts on the requested tier. Never substitute an HD download
// for a failed thumbnail. Only the live site uses its own repo as a mirror.
export function imageURL(path, attempt) {
  if (!attempt) return path;
  if (attempt === 2 && location.origin === 'https://huashu996.github.io' &&
      /^media\/[a-z0-9-]+\/(small|thumb|hd)\/[a-f0-9]{24}\.webp$/.test(path)) {
    return 'https://raw.githubusercontent.com/huashu996/huashu-gallery/main/' + path;
  }
  return path + '?retry=' + attempt + '-' + Date.now().toString(36);
}

// Native lazy loading schedules thumbnails. Start the timeout only when
// the browser has a reason to fetch one, never for a distant offscreen tile.
const timers = new WeakMap();
const approaching = window.IntersectionObserver && new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    approaching.unobserve(entry.target);
    timers.get(entry.target)?.();
  }
}, {rootMargin:'300px 0px'});

// The caller owns the lifetime of this request (album or current
// slide). Discard late load, timeout and decode results after cancellation.
export function loadImage(img, path, done) {
  let timer, attempt = 0, stopped = false;
  img.referrerPolicy = 'no-referrer';
  img.decoding = 'async';

  function clear() {
    clearTimeout(timer);
    approaching?.unobserve(img);
    timers.delete(img);
    img.onload = img.onerror = null;
  }
  function cancel() {
    clear();
    stopped = true;
    img.removeAttribute('src');
  }
  function load() {
    const id = attempt++;
    function finish(ok) {
      if (stopped || attempt !== id + 1 || !img.onload) return;
      clear();
      if (!ok) {
        img.removeAttribute('src');
        if (attempt < 3 && navigator.onLine !== false) {
          timer = setTimeout(load, attempt === 1 ? 350 : 1200);
          return;
        }
      }
      stopped = true;
      done(ok);
    }
    img.onload = () => img.decode().then(() => finish(true), () => finish(false));
    img.onerror = () => finish(false);
    const startTimer = () => { timer = setTimeout(img.onerror, 12000 + id * 5000); };
    if (approaching && img.loading === 'lazy') {
      timers.set(img, startTimer);
      approaching.observe(img);
    } else startTimer();
    img.src = imageURL(path, id);
  }
  load();
  return cancel;
}
