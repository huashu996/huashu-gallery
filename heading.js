import { t, label } from './text.js';

const title = document.querySelector('#title');
const replay = document.querySelector('#replay');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let animation, generation = 0;

// The apostrophe itself travels, so its final space is always reserved.
// The Chinese light has no text and never changes the title's accessible name.
export function setHeading(lang) {
  if (title.dataset.language === lang) return;
  finishOpening();
  title.dataset.language = lang;
  title.setAttribute('aria-label', t('site'));
  if (replay) label(replay, lang === 'en' ? 'Replay title animation' : '重播标题动画');
  title.innerHTML = lang === 'en'
    ? '<span class="signature"><span class="landing">H</span>ua <span class="landing">S</span>hu<span class="jumper">’</span>s<span class="baseline"></span></span> <em>Gallery</em>'
    : '<span class="signature"><span class="jumper glint" aria-hidden="true"></span><span class="landing">桦</span><span class="landing">树</span>的<span class="baseline"></span></span><em>相册</em>';
  const brand = document.querySelector('.brand');
  if (lang === 'en') {
    brand.replaceChildren(title.querySelector('.signature').textContent + ' ', title.querySelector('em').cloneNode(true));
  } else brand.textContent = t('site');
}

export function finishOpening() {
  generation++;
  title.classList.remove('bouncing', 'revealing');
  animation?.cancel();
  animation = undefined;
}

// Work in CSS pixels, relative to the mark's resting position. Use actual
// ink bounds, not the top of the line box, for both landings. All spans
// share a baseline even when Gallery wraps onto a second line.
function trajectory(mark) {
  const dot = mark.classList.contains('glint');
  const rect = mark.getBoundingClientRect();
  const style = getComputedStyle(title);
  const em = parseFloat(style.fontSize);
  const context = document.createElement('canvas').getContext('2d');
  context.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
  const center = m => (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;
  const glyph = context.measureText(mark.textContent);
  const originX = rect.left + (dot ? rect.width / 2 : center(glyph));
  const baseline = title.querySelector('.baseline').getBoundingClientRect().top;
  const bottom = dot ? rect.bottom - baseline : glyph.actualBoundingBoxDescent;
  const [first, second] = Array.from(title.querySelectorAll('.landing'), letter => {
    const bounds = context.measureText(letter.textContent);
    return {
      x: letter.getBoundingClientRect().left + center(bounds) - originX,
      y: -bounds.actualBoundingBoxAscent - bottom - 1
    };
  });

  // Pivot at the ink's bottom so the mark compresses against each letter
  // without slipping through it. The line box is much taller than the ink.
  mark.style.transformOrigin = (originX - rect.left) + 'px ' + (baseline + bottom - rect.top) + 'px';
  const frames = [];
  function pose(offset, x, y, tilt = 0, width = 1, height = 1) {
    const transform = 'translate3d(' + x + 'px,' + y + 'px,0) rotate(' +
      tilt + 'deg) scale(' + width + ',' + height + ')';
    const opacity = Math.min(1, offset / .065, dot ? (1 - offset) / .1 : 1);
    frames.push({offset, transform, opacity});
  }
  // Sample the arcs once. A short squash before takeoff gives each impact
  // weight. Return to the unscaled glyph at every contact and at rest.
  function arc(from, to, start, end, lift, spin) {
    for (let i = frames.length ? 1 : 0; i < 24; i++) {
      const u = i / 24;
      const rise = Math.sin(Math.PI * u);
      const x = from.x + (to.x - from.x) * u;
      const y = from.y + (to.y - from.y) * u - 4 * lift * em * u * (1 - u);
      pose(start + (end - start) * u, x, y, spin * rise, 1 + .10 * rise, 1 + .18 * rise);
    }
    pose(end, to.x, to.y);
  }
  arc({x:first.x - .45*em, y:first.y - .76*em}, first, 0, .23, .16, -17);
  pose(.249, first.x, first.y, 0, 1.24, .72);
  pose(.264, first.x, first.y);
  arc(first, second, .264, .63, .67, 24);
  pose(.647, second.x, second.y, 0, 1.19, .77);
  pose(.662, second.x, second.y);
  arc(second, {x:0, y:0}, .662, .92, .42, -14);
  pose(.938, 0, 0, 0, 1.10, .86);
  pose(.968, 0, 0, 0, .98, 1.04);
  pose(1, 0, 0);
  return frames;
}

// Let the first batch of film tiles paint before the short first hop. Start
// after three regular frames, with a time limit for slower displays. The
// enter button and keyboard stay live throughout.
function filmPainted() {
  return new Promise(resolve => {
    const start = performance.now();
    let last = start, steady = 0;
    function frame(now) {
      steady = now - last < 45 ? steady + 1 : 0;
      last = now;
      if (steady >= 3 || now - start >= 1200 || !title.classList.contains('bouncing')) resolve();
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}

export async function playOpening() {
  if (reduced.matches || !title.animate) return;
  // Restart even during a flight or the color sweep. Old promises must not
  // change the classes or cancel the new animation when they settle.
  finishOpening();
  const run = generation;
  const mark = title.querySelector('.jumper');
  title.classList.add('bouncing');
  try {
    const painted = filmPainted();
    // Wait for the local display face, never for every photo on the page.
    // On a slow or failed font load, restore the static title promptly.
    if (document.fonts && !mark.classList.contains('glint')) {
      const loaded = await Promise.race([
        document.fonts.load('400 64px Italiana', 'HS’'),
        new Promise(resolve => setTimeout(() => resolve(null), 1100))
      ]);
      if (!loaded?.length) return;
    }
    await painted;
    if (run !== generation || !mark.isConnected) return;
    animation = mark.animate(trajectory(mark), {id:'title-bounce', duration:1500, easing:'linear'});
    await animation.finished;
    // The flight must finish naturally. Cancelling it skips straight to
    // the final wordmark, even if the user returns home immediately.
    if (run !== generation || !title.classList.replace('bouncing', 'revealing')) return;
    const word = title.querySelector('em');
    animation = word.animate([
      {backgroundPosition:'100% 50%, 0% 50%'},
      {backgroundPosition:'0% 50%, 0% 50%'}
    ], {id:'title-color', duration:720, easing:'cubic-bezier(.3,0,.2,1)'});
    await animation.finished;
  } catch {
    // Leaving, resizing or changing language can cancel a pending flight.
  } finally {
    if (run === generation) finishOpening();
  }
}

if (replay && title.animate) {
  replay.hidden = false;
  replay.addEventListener('click', playOpening);
}
window.addEventListener('resize', finishOpening);
window.addEventListener('pagehide', finishOpening);
reduced.addEventListener('change', finishOpening);
