import { t, lang, setLang, label } from './text.js';
import { icon } from './icons.js';
import { runFilm } from './film.js?v=de46ff947c';
import { initPreviews } from './images.js?v=1269015d45';
import { buildDirectory } from './directory.js';
import { setHeading, playOpening, finishOpening } from './heading.js?v=dbb0368a67';
import { initPlayer, retryAutoplay, translatePlayer } from './player.js?v=c5b9ab0c06';
import { setAlbum, translateAlbum, hideViewer, restoreViewer } from './album.js?v=6e45a414be';

const $ = selector => document.querySelector(selector);
const all = selector => document.querySelectorAll(selector);
let cities = [], current, globe, globeTask, stopFilm, translateDirectory;
let view = 'intro', ready = false, paused = false, alertTimer;
let globeScroll = 0, lastLink;
history.scrollRestoration = 'manual';

function notice(key) {
  const el = $('#notice');
  const host = $('#viewer').open ? $('#viewer') : document.body;
  if (el.parentElement !== host) host.append(el);
  el.hidden = false;
  el.dataset.text = key;
  el.textContent = t(key);
  clearTimeout(alertTimer);
  alertTimer = setTimeout(() => { el.hidden = true; }, 3000);
}

// Keep the document in fullscreen across routes. The photo dialog has its
// own control because a modal makes controls in the site header inert.
const root = document.documentElement;
const requestScreen = root.requestFullscreen || root.webkitRequestFullscreen;
const exitScreen = document.exitFullscreen || document.webkitExitFullscreen;
const canExpand = requestScreen && exitScreen &&
  (document.fullscreenEnabled ?? document.webkitFullscreenEnabled) !== false;
const expanded = () => (document.fullscreenElement || document.webkitFullscreenElement) === root;
function syncFullscreen() {
  const active = expanded();
  const name = active ? 'exitFullscreen' : 'fullscreen';
  for (const button of all('[data-fullscreen]')) {
    button.hidden = !canExpand;
    button.setAttribute('aria-pressed', String(active));
    button.querySelector('i').innerHTML = icon(name);
    label(button, t(name));
  }
}
for (const button of all('[data-fullscreen]')) button.onclick = async () => {
  if (!canExpand) return;
  try {
    if (expanded()) await exitScreen.call(document);
    else await requestScreen.call(root);
  } catch {
    notice('fullscreenError');
  }
  syncFullscreen();
};
for (const event of ['fullscreenchange', 'webkitfullscreenchange']) {
  document.addEventListener(event, syncFullscreen);
}
document.addEventListener('webkitfullscreenerror', () => notice('fullscreenError'));

function showMotion() {
  $('#film').classList.toggle('paused', paused);
  $('#motion i').innerHTML = icon(paused ? 'play' : 'pause');
  label($('#motion'), t(paused ? 'motion' : 'stopMotion'));
}
$('#motion').onclick = () => {
  paused = !paused;
  if (paused) finishOpening();
  showMotion();
};

function translate() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.title = current ? current.name[lang] + ' · ' + t('site') : t('site');
  for (const el of all('[data-text]')) el.textContent = t(el.dataset.text);
  for (const el of all('[data-label]')) label(el, t(el.dataset.label));
  for (const el of all('[data-lang]')) {
    el.setAttribute('aria-pressed', String(el.dataset.lang === lang));
    label(el, t(el.dataset.lang));
  }
  setHeading(lang);
  translateDirectory?.();
  showMotion();
  syncFullscreen();
  translatePlayer();
  globe?.setLanguage(lang);
  if (current) translateAlbum();
}
for (const el of all('[data-icon]')) el.innerHTML = icon(el.dataset.icon);
for (const el of all('[data-lang]')) el.onclick = () => {
  if (el.dataset.lang === lang) return;
  const y = window.scrollY;
  const listTop = $('#directory').scrollTop;
  setLang(el.dataset.lang);
  translate();
  $('#directory').scrollTop = listTop;
  window.scrollTo(0, y);
};

function fallback() {
  globe?.setActive(false);
  $('#atlas').classList.add('fallback');
  $('#earth').hidden = $('#mapTools').hidden = true;
  $('#earthStatus').hidden = false;
  $('#earthStatus').dataset.text = 'fallback';
  $('#earthStatus').textContent = t('fallback');
}
function initGlobe() {
  if (globeTask) return;
  const mask = new Image();
  mask.src = './land-mask.webp';
  globeTask = Promise.all([import('./globe.js'), mask.decode()]).then(([{createGlobe}]) => {
    globe = createGlobe($('#earth'), {cities, lang, mask, onCity:goCity, onError:fallback});
    $('#earthStatus').hidden = true;
    $('#mapTools').hidden = false;
    globe.setActive(view === 'atlas');
  }).catch(fallback);
}
$('#zoomIn').onclick = () => globe?.zoomBy(1.45);
$('#zoomOut').onclick = () => globe?.zoomBy(1 / 1.45);
$('#reset').onclick = () => globe?.reset();

function render(next, city) {
  const fromIntro = view === 'intro';
  if (next !== 'intro' && stopFilm) {
    finishOpening();
    stopFilm();
    stopFilm = undefined;
  }
  if (view === 'atlas' && next === 'album') {
    globeScroll = window.scrollY;
    lastLink = document.activeElement;
  }
  if (next !== 'album' || city !== current) hideViewer();
  view = document.body.dataset.view = next;
  current = city;
  for (const section of all('main > section')) section.hidden = section.id !== view;
  $('#back').hidden = view !== 'album';
  $('#home').hidden = view !== 'atlas' && view !== 'album';
  globe?.setActive(view === 'atlas' && !$('#earth').hidden, fromIntro);
  if (view === 'atlas') {
    translateDirectory ??= buildDirectory(cities, goCity);
    initGlobe();
  }
  setAlbum(current);
  translate();
  if (view === 'intro') {
    globeScroll = 0;
    lastLink = undefined;
    $('#directory').scrollTop = 0;
    window.scrollTo(0, 0);
    stopFilm ??= runFilm($('#film'), cities);
    if (!fromIntro) $('#enter').focus({preventScroll:true});
  } else if (view === 'atlas') {
    const target = lastLink?.closest('#cities, #earth') ? lastLink : $('#cityHeading');
    target.focus({preventScroll:true});
    window.scrollTo(0, globeScroll);
  } else if (current) {
    $('#cityName').focus({preventScroll:true});
    window.scrollTo(0, 0);
  }
}

function goHome() {
  // Home and globe share one history slot. From an album, keep its link
  // and any open photo available to the browser's Back action.
  const home = location.pathname + location.search;
  if (view === 'atlas') history.replaceState({}, '', home);
  else history.pushState({}, '', home);
  $('#notice').hidden = true;
  render('intro');
}
function enter() {
  if (!ready || view !== 'intro') return;
  retryAutoplay();
  history.replaceState({}, '', '#globe');
  render('atlas');
}
function goCity(id) {
  const city = cities.find(c => c.id === id);
  if (!city) return;
  retryAutoplay();
  history.pushState({fromGlobe:true}, '', '#city/' + id);
  render('album', city);
}
$('#enter').onclick = enter;
$('#home').onclick = $('#viewerHome').onclick = goHome;
$('#back').onclick = () => {
  if (history.state?.fromGlobe) history.back();
  else {
    history.replaceState({}, '', '#globe');
    render('atlas');
  }
};
$('#share').onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    notice('copied');
  } catch { notice('shareError'); }
};
$('#startup a').onclick = $('#retry').onclick = event => {
  event.preventDefault();
  location.reload();
};
window.addEventListener('online', () => {
  if (view === 'failure') location.reload();
});
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.isComposing || event.repeat ||
      event.ctrlKey || event.altKey || event.metaKey ||
      event.target.closest('input, textarea, select, [contenteditable]') || !$('#playlist').hidden) return;
  if (event.target.closest('button, a') && [' ', 'Enter'].includes(event.key)) return;
  if (view === 'intro' && (event.key.length === 1 || event.key === 'Enter')) {
    event.preventDefault();
    enter();
  }
});

// Hash routes keep direct links independent of the Pages project name.
function route() {
  if (!ready) return;
  if (!location.hash) {
    render('intro');
    return;
  }
  const city = cities.find(c => '#city/' + c.id === location.hash);
  if (city) {
    if (city !== current) render('album', city);
    restoreViewer(history.state?.photo);
  } else {
    if (location.hash && location.hash !== '#globe') notice('missing');
    if (location.hash !== '#globe') history.replaceState({}, '', '#globe');
    render('atlas');
  }
}
window.addEventListener('popstate', route);
async function loadGallery() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch('./gallery.json', {cache:'no-cache', signal:controller.signal});
    if (!response.ok) throw Error();
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}
translate();
try {
  const data = await loadGallery().catch(async () => {
    await new Promise(resolve => setTimeout(resolve, 800));
    return loadGallery();
  });
  cities = data.cities.filter(c => c.photos?.length);
  if (!cities.length) throw Error();
  initPreviews(cities, data.filmPreview);
  initPlayer(data.playlist || []);
  ready = true;
  $('#enter').disabled = false;
  route();
  // This is the sole launch point. Navigation and language changes never replay it.
  if (view === 'intro' && !paused) playOpening();
} catch {
  ready = false;
  render('failure');
}
