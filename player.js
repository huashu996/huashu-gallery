import { createMusic } from './music.js?v=dcdfa83d6f';
import { t, lang, label } from './text.js';
import { icon } from './icons.js';

const root = document.querySelector('#player');
const toggle = root.querySelector('#playlistToggle');
const panel = root.querySelector('#playlist');
const list = root.querySelector('#trackList');
const play = root.querySelector('#play');
const mute = root.querySelector('#mute');
const viewer = document.querySelector('#viewer');
const music = createMusic({onChange: paint});

// A native modal makes the header inert. Move just the controls into the
// viewer while it is open. The audio element and playback state never move.
new MutationObserver(() => {
  closePlaylist();
  const header = document.querySelector(viewer.open ? '.viewer-top' : '.bar');
  header.insertBefore(root, header.querySelector('.languages'));
}).observe(viewer, {attributes:true, attributeFilter:['open']});

function paint(state) {
  root.hidden = !state.available;
  if (!state.available) return;
  root.querySelector('#track').textContent = state.title.split(' - ')[0];
  label(toggle, t('playlist') + ' · ' + state.title);
  const action = state.playing || state.pending ? 'pause' : 'play';
  const loading = lang === 'zh' ? '加载中…' : 'Loading…';
  play.setAttribute('aria-busy', String(state.pending));
  label(play, state.pending ? loading + ' ' + t('pause') : t(state.error ? 'musicError' : action));
  play.querySelector('i').innerHTML = icon(state.error ? 'reset' : action);
  play.querySelector('span').textContent = state.pending ? loading : state.error ?
    (lang === 'zh' ? '重试' : 'Retry') : state.playing ? '' : t('play');
  label(mute, t(state.muted ? 'unmute' : 'mute'));
  mute.querySelector('i').innerHTML = icon(state.muted ? 'muted' : 'volume');
  mute.setAttribute('aria-pressed', String(state.muted));
  const current = list.children[state.index];
  const last = list.querySelector('[aria-current="true"]');
  if (last && last !== current) {
    last.removeAttribute('aria-current');
    last.querySelector('i').replaceChildren();
  }
  current.setAttribute('aria-current', 'true');
  current.querySelector('i').innerHTML = icon(state.playing ? 'levels' : 'play');
}

export function initPlayer(playlist) {
  root.querySelector('#trackCount').textContent = String(playlist.length).padStart(2, '0');
  for (const control of root.querySelectorAll('#prevTrack, #nextTrack, #shuffle')) {
    control.hidden = playlist.length < 2;
  }
  list.replaceChildren(...playlist.map(({title}, index) => {
    const row = document.createElement('button');
    const [song, ...credits] = title.split(' - ');
    row.innerHTML = '<span class="num" aria-hidden="true"></span><span class="song"><strong></strong><small></small></span><i></i>';
    row.querySelector('.num').textContent = String(index + 1).padStart(2, '0');
    row.querySelector('strong').textContent = song;
    row.querySelector('small').textContent = credits.join(' · ');
    row.setAttribute('aria-label', title);
    row.onclick = () => { music.select(index); closePlaylist(true); };
    return row;
  }));
  music.enter(playlist);
}

export function translatePlayer() { paint(music.state()); }
export function retryAutoplay() { music.resumeIfBlocked(); }

function closePlaylist(focus = false) {
  panel.hidden = true;
  toggle.setAttribute('aria-expanded', 'false');
  if (focus) toggle.focus({preventScroll:true});
}
toggle.onclick = () => {
  if (!panel.hidden) return closePlaylist(true);
  panel.hidden = false;
  toggle.setAttribute('aria-expanded', 'true');
  const current = list.children[music.state().index];
  current.focus({preventScroll:true});
  list.scrollTop = current.offsetTop - (list.clientHeight - current.offsetHeight) / 2;
};
play.onclick = music.toggle;
mute.onclick = music.toggleMute;
root.querySelector('#prevTrack').onclick = music.previous;
root.querySelector('#nextTrack').onclick = music.next;
root.querySelector('#closePlaylist').onclick = () => closePlaylist(true);
for (const event of ['pointerdown', 'focusin']) {
  document.addEventListener(event, e => {
    if (!panel.hidden && !root.contains(e.target)) closePlaylist();
  });
}
root.addEventListener('keydown', e => {
  if (panel.hidden) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    closePlaylist(true);
  } else if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
    e.preventDefault();
    const rows = [...list.children];
    const cursor = rows.indexOf(document.activeElement);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 :
      (cursor + (e.key === 'ArrowUp' ? -1 : 1) + rows.length) % rows.length;
    rows[next].focus();
  }
});
