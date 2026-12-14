import { t, lang, label, countText } from './text.js';
import { revealGrid, zoomIn, zoomOut, resetSlide, dragSlide, changeSlide, rebound } from './motion.js';

const grid = document.querySelector('#grid');
const dialog = document.querySelector('#viewer');
const stage = document.querySelector('#stage');
const gestures = document.querySelector('#gestureArea');
const error = document.querySelector('#imageError');
let city, index = -1, tiles = [], request = 0;
let savedY = 0, sourceButton, borrowed;
let lastWidth = 0;

// Position in manifest order, always picking the shortest column. The
// manifest gives us all dimensions before any thumbnail has downloaded.
function layout() {
  const width = grid.clientWidth;
  if (!width || width === lastWidth || !tiles.length) return;
  lastWidth = width;
  const columns = width < 590 ? 2 : width < 1120 ? 3 : width < 1800 ? 4 : 5;
  const gap = width < 590 ? 7 : 14;
  const cell = (width - gap * (columns - 1)) / columns;
  const ends = Array(columns).fill(0);
  tiles.forEach(({button, photo}) => {
    const column = ends.indexOf(Math.min(...ends));
    const height = cell * photo.height / photo.width;
    Object.assign(button.style, {
      width: cell + 'px', height: height + 'px',
      left: (cell + gap) * column + 'px', top: ends[column] + 'px'
    });
    ends[column] += height + gap;
  });
  grid.style.height = Math.max(...ends) - gap + 'px';
}
new ResizeObserver(layout).observe(grid);

export function setAlbum(value) {
  if (city === value) {
    layout();
    revealGrid(tiles);
    return;
  }
  city = value;
  lastWidth = 0;
  tiles = city.photos.map((photo, i) => {
    const button = document.createElement('button');
    const img = new Image(photo.width, photo.height);
    button.className = 'photo';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.onerror = () => {
      img.dataset.broken = 'true';
      img.alt = t('thumbError');
    };
    img.src = photo.thumb;
    button.append(img);
    button.onclick = () => openPhoto(i);
    return {button, img, photo};
  });
  grid.replaceChildren(...tiles.map(item => item.button));
  layout();
  revealGrid(tiles);
}

function description(i) {
  return [city.name[lang], (i + 1) + ' / ' + tiles.length, tiles[i].photo.alt?.[lang]]
    .filter(Boolean).join(' · ');
}

export function translateAlbum() {
  if (!city) return;
  document.querySelector('#country').textContent = city.country[lang];
  document.querySelector('#cityName').textContent = city.name[lang];
  document.querySelector('#photoCount').textContent = countText(tiles.length);
  tiles.forEach(({button, img}, i) => {
    const alt = description(i);
    img.alt = img.dataset.broken ? t('thumbError') : alt;
    label(button, t('view') + ' · ' + alt);
    button.removeAttribute('title');
  });
  if (dialog.open) translateViewer();
}

function translateViewer() {
  const name = document.createElement('span');
  name.textContent = city.name[lang];
  document.querySelector('#position').replaceChildren(name, ' ' + (index + 1) + ' / ' + tiles.length);
  if (stage.firstChild) stage.firstChild.alt = description(index);
}

function openPhoto(i) {
  savedY = window.scrollY;
  sourceButton = tiles[i].button;
  const box = sourceButton.getBoundingClientRect();
  sourceButton.getAnimations().forEach(a => a.finish());
  dialog.showModal();
  document.querySelector('#close').focus({preventScroll:true});
  history.pushState({...history.state, photo:i, viewerY:savedY, origin:i}, '', location.href);
  show(i);
  zoomIn(box);
}

// Reuse the decoded node itself. Cloning can start another network request
// when a browser has disabled its HTTP cache. Tiles have fixed dimensions.
function returnPreview() {
  if (!borrowed) return;
  borrowed.button.append(borrowed.img);
  borrowed = null;
}

function show(i, direction = 0, offset = 0) {
  if (dialog.classList.contains('leaving')) return;
  tiles[index]?.button.classList.remove('viewing');
  index = (i + tiles.length) % tiles.length;
  history.replaceState({...history.state, photo:index}, '', location.href);
  const id = ++request;
  const tile = tiles[index];
  tile.button.classList.add('viewing');
  const {img, photo} = tile;
  error.hidden = true;
  // Animate the first available frame once, even if HD beats the thumbnail.
  let swapped = false;
  function beginFrame() {
    if (swapped) return;
    swapped = true;
    if (!direction) {
      resetSlide();
      return;
    }
    const past = borrowed;
    borrowed = null;
    changeSlide(direction, offset, () => {
      if (past) past.button.append(past.img);
    });
  }
  // A clicked thumbnail is already decoded. Keep it on screen until the
  // corresponding HD image is also decoded, including on a slow connection.
  let hdReady = false;
  const showPreview = () => {
    if (request !== id || hdReady) return;
    beginFrame();
    returnPreview();
    borrowed = tile;
    img.alt = description(index);
    stage.replaceChildren(img);
  };
  if (img.complete && img.naturalWidth) showPreview();
  else {
    img.addEventListener('load', showPreview, {once:true});
    img.loading = 'eager';
  }
  translateViewer();
  const hd = new Image();
  hd.src = photo.hd;
  hd.decoding = 'async';
  hd.decode().then(async () => {
    // Keep the already visible texture stable during the zoom or slide.
    // Upload the decoded HD frame only once the movement has settled.
    if (request !== id) return;
    if (swapped) await Promise.allSettled(stage.getAnimations().map(a => a.finished));
    if (request !== id) return;
    hdReady = true;
    beginFrame();
    returnPreview();
    hd.alt = description(index);
    stage.replaceChildren(hd);
  }).catch(() => { if (request === id) error.hidden = false; });
}

export function hideViewer(animate = false) {
  if (!dialog.open) return;
  ++request;
  touch = null;
  const finish = () => {
    resetSlide();
    dialog.classList.remove('leaving');
    dialog.getAnimations().forEach(a => a.cancel());
    dialog.close();
    tiles[index].button.classList.remove('viewing');
    returnPreview();
    stage.replaceChildren();
    sourceButton?.focus({preventScroll:true});
    window.scrollTo(0, savedY);
  };
  if (!animate) return finish();
  const box = tiles[index].button.getBoundingClientRect();
  zoomOut(box.bottom > 0 && box.top < innerHeight ? box : null, finish);
}

export function restoreViewer(i) {
  if (Number.isInteger(i) && tiles[i]) {
    dialog.classList.remove('leaving');
    dialog.getAnimations().forEach(a => a.cancel());
    resetSlide();
    savedY = history.state?.viewerY ?? window.scrollY;
    sourceButton = (tiles[history.state?.origin] ?? tiles[i]).button;
    window.scrollTo(0, savedY);
    dialog.showModal();
    show(i);
  } else hideViewer(true);
}

function close() {
  if (dialog.open && !dialog.classList.contains('leaving')) history.back();
}
function step(direction, offset = 0) {
  if (tiles.length > 1) show(index + direction, direction, offset);
  else rebound();
}
dialog.oncancel = event => { event.preventDefault(); close(); };
document.querySelector('#close').onclick = close;
document.querySelector('#previous').onclick = () => step(-1);
document.querySelector('#next').onclick = () => step(1);
dialog.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || !document.querySelector('#playlist').hidden) return;
  if (['ArrowLeft','ArrowRight'].includes(event.key)) {
    event.preventDefault();
    step(event.key === 'ArrowRight' ? 1 : -1);
  }
});

let touch;
// Prevent a horizontal flick being treated as native scroll momentum,
// which can swallow the next tap on the close button. Allow pinch zoom.
gestures.addEventListener('touchmove', e => {
  if (e.touches.length === 1 && e.cancelable && !(window.visualViewport?.scale > 1)) e.preventDefault();
}, {passive:false});
function cancelDrag() {
  if (touch?.dx) rebound();
  touch = null;
}
gestures.addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button !== 0 || window.visualViewport?.scale > 1 ||
      dialog.classList.contains('leaving')) return cancelDrag();
  touch = {x:e.clientX, y:e.clientY, id:e.pointerId, dx:0, width:dialog.clientWidth};
  gestures.setPointerCapture(e.pointerId);
});
gestures.addEventListener('pointercancel', cancelDrag);
gestures.addEventListener('pointermove', e => {
  if (e.pointerId !== touch?.id || tiles.length < 2) return;
  const dx = e.clientX - touch.x;
  if (!touch.dx && Math.abs(dx) <= Math.max(6, 1.5 * Math.abs(e.clientY - touch.y))) return;
  touch.dx = Math.max(-touch.width, Math.min(touch.width, dx));
  const neighbor = (index + (dx < 0 ? 1 : -1) + tiles.length) % tiles.length;
  dragSlide(touch.dx, tiles[neighbor].photo, touch.width);
});
gestures.addEventListener('pointerup', e => {
  if (e.pointerId !== touch?.id) return;
  const dx = e.clientX - touch.x;
  const dy = e.clientY - touch.y;
  if (Math.abs(dx) > 44 && Math.abs(dx) > 1.5 * Math.abs(dy)) step(dx > 0 ? -1 : 1, touch.dx);
  else rebound();
  touch = null;
});
