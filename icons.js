// All controls use the same 24-unit stroke grid.
const paths = {
  shuffle:'M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2c2 0 3.5-1.5 5-3.5M14 9.5C15.5 7.5 17 6 19 6h2m-3-3 3 3-3 3',
  fullscreen: 'M3 9V4a1 1 0 0 1 1-1h5M15 3h5a1 1 0 0 1 1 1v5M21 15v5a1 1 0 0 1-1 1h-5M9 21H4a1 1 0 0 1-1-1v-5',
  exitFullscreen: 'M9 3v5a1 1 0 0 1-1 1H3M21 9h-5a1 1 0 0 1-1-1V3M15 21v-5a1 1 0 0 1 1-1h5M3 15h5a1 1 0 0 1 1 1v5',
  home: 'M3 10.1 10.6 3.6a2.15 2.15 0 0 1 2.8 0L21 10.1v9a1.9 1.9 0 0 1-1.9 1.9H15v-7H9v7H4.9A1.9 1.9 0 0 1 3 19.1Z',
  left: 'M20 12H4m7-7-7 7 7 7', arrow:'M2 12h20m-7-7 7 7-7 7',
  chevLeft:'M15 5l-7 7 7 7', chevRight:'M9 5l7 7-7 7',
  close:'M5 5l14 14M5 19 19 5', minus:'M5 12h14', plus:'M5 12h14M12 5v14',
  reset:'M3 10a9 9 0 1 1 1.5 7M3 4v6h6',
  keyboard:'M2 5h20v14H2zM5 9h.25M8.5 9h.25M12 9h.25M15.5 9h.25M19 9h.25M5 12h.25M8.5 12h.25M12 12h.25M15.5 12h.25M19 12h.25M8 15h8',
  link:'M9.5 14.5l5-5M11 6l2-2a5 5 0 0 1 7 7l-2 2M13 18l-2 2a5 5 0 1 1-7-7l2-2',
  volume:'M3 9h4l5-4v14l-5-4H3zM16 9a5 5 0 0 1 0 6M19 6a9 9 0 0 1 0 12',
  muted:'M3 9h4l5-4v14l-5-4H3zM16 10l5 5M16 15l5-5',
  playlist:'M3 5h13M3 10h8M3 15h5M17 17.5V9l4-1.5M17 17.5a3.25 2.7 0 1 1-6.5 0 3.25 2.7 0 1 1 6.5 0',
  image:'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M15.5 8.5a1 1 0 1 0 0 .1',
};
const filled = {
  levels:'M3 9h2v6H3zM7 5h2v14H7zM11 2h2v20h-2zM15 7h2v10h-2zM19 9h2v6h-2z',
  spark:'M12 0C13.5 9 15 10.5 24 12 15 13.5 13.5 15 12 24 10.5 15 9 13.5 0 12 9 10.5 10.5 9 12 0',
  play:'M6 4l14 8-14 8z', pause:'M7 5h3v14H7zM14 5h3v14h-3z',
  prevTrack:'M4 5h2v14H4zM19 5 7 12l12 7z',nextTrack:'M18 5h2v14h-2zM5 5l12 7-12 7z',
};
export function icon(name) {
  const mode = filled[name] ? 'fill="currentColor"' :
    'fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"';
  return `<svg aria-hidden="true" viewBox="0 0 24 24" ${mode}><path d="${filled[name] || paths[name]}"/></svg>`;
}
