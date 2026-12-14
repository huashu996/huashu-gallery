const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const glide = 'cubic-bezier(.19, .82, .22, 1)';
const snap = 'cubic-bezier(.22, .9, .28, 1.09)';
const x = px => 'translate3d(' + px + 'px,0,0)';
const still = 'translate3d(0,0,0) scale(1)';
const animations = new Set();

function animate(node, frames, options, finish) {
  if (reduced.matches || !node.animate) {
    finish?.();
    return;
  }
  const animation = node.animate(frames, {easing:glide, ...options});
  animations.add(animation);
  animation.finished.then(() => {
    animations.delete(animation);
    finish?.();
  }, () => animations.delete(animation));
  return animation;
}

let observer;
async function readyToReveal(img) {
  if (!img) return;
  // Some browsers reject decode() before starting a lazy image request.
  // Only promote thumbnails already in the viewport, then wait for pixels.
  if (!img.complete) {
    img.loading = 'eager';
    await new Promise(resolve => {
      img.addEventListener('load', resolve, {once:true});
      img.addEventListener('error', resolve, {once:true});
    });
  }
  if (img.naturalWidth) await img.decode().catch(() => {});
}

// Positions come from the masonry layout. Animate just the rendered cards,
// never top/left, and remove each card from observation before moving it.
export function revealGrid(tiles) {
  observer?.disconnect();
  for (const a of animations) if (a.id === 'tile-arrive' || a.id === 'title-arrive') a.cancel();
  if (reduced.matches || !window.IntersectionObserver) return;
  let opening = true;
  const title = document.querySelector('.city-title');
  animate(title, [{opacity:0, transform:'translateY(12px)'}, {opacity:1, transform:'none'}], {id:'title-arrive',duration:370});
  const queue = [];
  let frame;
  // Commit all decoded thumbnails in one batch. Use the observer's geometry
  // so no style/layout read is interleaved with writes to individual tiles.
  function flush(time) {
    frame = 0;
    if (observer !== watch || document.body.dataset.view !== 'album') return;
    for (const {target,travel,start,initial} of queue) {
      target.classList.remove('waiting');
      if (reduced.matches || target === document.activeElement) continue;
      animate(target, [
        {transform:'translate3d(0,' + travel + 'px,0)', opacity:0, easing:'cubic-bezier(.21,.63,.24,1)'},
        {opacity:1, offset:.32},
        {transform:'translate3d(0,-2px,0)', offset:.8, easing:'ease-in-out'},
        {transform:'translate3d(0,0,0)', opacity:1}
      ], {id:'tile-arrive', duration:initial ? 680 : 390,
          delay:Math.max(0,start-time), fill:'backwards', easing:'linear'});
    }
    queue.length = 0;
  }
  const watch = observer = new IntersectionObserver(entries => {
    if (observer !== watch) return;
    const visible = entries.filter(e => e.isIntersecting).sort((a,b) =>
      a.boundingClientRect.top - b.boundingClientRect.top ||
      a.boundingClientRect.left - b.boundingClientRect.left);
    const initial = opening && scrollY < 10;
    if (visible.length) opening = false;
    const edge = innerHeight;
    const spacing = initial ? Math.min(65, 440 / Math.max(1, visible.length - 1)) : 24;
    let firstReady;
    visible.forEach(({target, boundingClientRect:box}, rank) => {
      watch.unobserve(target);
      const photo = target.firstElementChild;
      const travel = initial ? Math.max(42, edge - box.top + 10) : Math.min(84, box.height * .35);
      const stagger = initial ? rank * spacing : Math.min(60, rank * spacing);
      // Decode in parallel. A slow photo never holds the rest of a column.
      readyToReveal(photo).then(() => {
        if (observer !== watch || !target.isConnected) return;
        firstReady ??= performance.now();
        queue.push({target,travel,start:firstReady + stagger,initial});
        if (!frame) frame = requestAnimationFrame(flush);
      });
    });
  }, {rootMargin:'0px 0px 68px'});
  for (const {button} of tiles) {
    button.classList.add('waiting');
    watch.observe(button);
  }
}

reduced.addEventListener('change', () => {
  if (!reduced.matches) return;
  observer?.disconnect();
  observer = null;
  document.querySelectorAll('.photo.waiting').forEach(el => el.classList.remove('waiting'));
  for (const a of animations) a.finish();
});

const viewer = document.querySelector('#viewer');
const stage = document.querySelector('#stage');
const side = document.querySelector('#adjacent');
let releasePrevious;
let drag, dragFrame;

function tileTransform(box) {
  if (!box?.width || box.bottom < 0 || box.top > innerHeight) return 'translateY(30px) scale(.9)';
  const dx = box.left + box.width / 2 - viewer.clientWidth / 2;
  const dy = box.top + box.height / 2 - viewer.clientHeight / 2;
  const scale = Math.max(box.width / viewer.clientWidth, box.height / viewer.clientHeight);
  return 'translate3d(' + dx + 'px,' + dy + 'px,0) scale(' + scale + ')';
}

export function resetSlide() {
  cancelAnimationFrame(dragFrame);
  dragFrame = 0;
  drag = null;
  for (const el of [side, stage]) {
    el.getAnimations().forEach(a => a.cancel());
    el.style.transform = '';
  }
  side.replaceChildren();
  releasePrevious?.();
  releasePrevious = null;
}

export function zoomIn(box) {
  resetSlide();
  animate(stage, [{transform:tileTransform(box)}, {transform:still}], {duration:430});
}

export function zoomOut(box, done) {
  const start = getComputedStyle(stage).transform;
  resetSlide();
  viewer.getAnimations().forEach(a => a.cancel());
  viewer.classList.add('leaving');
  const easing = 'cubic-bezier(.32,0,.15,1)';
  animate(stage, [{transform:start}, {transform:tileTransform(box), opacity:box ? 1 : 0}],
    {duration:295, easing}, done);
}

export function changeSlide(direction, offset, release) {
  // When a user reverses partway through a slide, continue from the visible
  // position instead of snapping to the center before changing direction.
  if (!offset && releasePrevious) {
    const current = new DOMMatrix(getComputedStyle(stage).transform).m41;
    if (current * direction < 0) offset = current;
  }
  resetSlide();
  if (reduced.matches || !stage.firstChild) return release();
  const distance = direction * (viewer.clientWidth + 16);
  const duration = Math.max(210, 405 - Math.abs(offset / distance) * 215);
  // The outgoing frame is the existing image, never a second HD request.
  side.append(stage.firstChild);
  releasePrevious = release;
  animate(side, [{transform:x(offset)}, {transform:x(-distance)}],
    {duration}, () => {
      side.replaceChildren();
      releasePrevious?.();
      releasePrevious = null;
    });
  animate(stage, [{transform:x(offset + distance)}, {transform:x(0)}], {duration});
}

function paintDrag() {
  dragFrame = 0;
  const {offset, width, thumb} = drag;
  if (side.firstChild?.getAttribute('src') !== thumb) {
    const peek = new Image();
    peek.alt = '';
    peek.decoding = 'async';
    peek.src = thumb;
    side.replaceChildren(peek);
  }
  stage.style.transform = x(offset);
  side.style.transform = x(offset + (offset < 0 ? width : -width));
}

// High-rate pointers can deliver multiple moves between two paints. Keep
// only the latest offset, and never measure layout in the move handler.
export function dragSlide(offset, photo, width) {
  if (reduced.matches) return;
  if (!drag) resetSlide();
  drag = {offset, thumb:photo.thumb, width:width + 16};
  if (!dragFrame) dragFrame = requestAnimationFrame(paintDrag);
}

export function rebound() {
  if (!drag) return;
  const {offset, width} = drag;
  const end = offset < 0 ? width : -width;
  cancelAnimationFrame(dragFrame);
  dragFrame = 0;
  drag = null;
  stage.style.transform = '';
  animate(stage, [{transform:x(offset)}, {transform:x(0)}], {duration:310, easing:snap});
  animate(side, [{transform:x(offset + end)}, {transform:x(end)}],
    {duration:310, easing:snap}, () => {
      side.style.transform = '';
      side.replaceChildren();
    });
}
