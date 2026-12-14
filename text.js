const messages = {
  site: ['Hua Shu’s Gallery', '桦树的相册'],
  enter: ['Enter gallery', '进入相册'],
  key: ['Press any key to enter', '按任意键进入'],
  language: ['Language', '语言'],
  en: ['English', '英语'],
  zh: ['Simplified Chinese', '简体中文'],
  stopMotion: ['Pause film', '暂停胶卷'],
  motion: ['Resume film', '继续滚动胶卷'],
  loading: ['Loading globe…', '地球加载中…'],
  fallback: ['The globe is unavailable. Choose a city below.', '暂时无法显示地球，请从下方选择城市。'],
  drag: ['Drag to rotate · Scroll to zoom', '拖动旋转 · 滚轮缩放'],
  cities: ['Cities', '城市'],
  home: ['Home', '首页'],
  goHome: ['Back to Hua Shu’s Gallery home', '返回桦树的相册首页'],
  fullscreen: ['Enter fullscreen', '进入全屏'],
  exitFullscreen: ['Exit fullscreen', '退出全屏'],
  fullscreenError: ['Could not switch fullscreen in this browser.', '当前浏览器无法切换全屏。'],
  back: ['Back to globe', '返回地球'],
  missing: ['City not found. Choose another city.', '未找到此城市，请选择其他城市。'],
  play: ['Play music', '播放音乐'],
  player: ['Music player', '音乐播放器'],
  playlist: ['Playlist', '播放列表'],
  shuffle: ['Shuffle', '随机播放'],
  closePlaylist: ['Close playlist', '关闭播放列表'],
  pause: ['Pause music', '暂停音乐'],
  musicError: ['Track unavailable. Retry', '曲目无法播放，重试'],
  prevTrack: ['Previous track', '上一首'],
  nextTrack: ['Next random track', '随机下一首'],
  mute: ['Mute', '静音'],
  unmute: ['Unmute', '取消静音'],
  in: ['Zoom in', '放大地球'],
  out: ['Zoom out', '缩小地球'],
  reset: ['Reset view', '重置视角'],
  copy: ['Copy album link', '复制相册链接'],
  copied: ['Album link copied', '已复制相册链接'],
  shareError: ['Copy the link from the address bar', '请从地址栏复制相册链接'],
  view: ['Full-screen photo', '全屏看图'],
  previous: ['Previous photo', '上一张'],
  next: ['Next photo', '下一张'],
  close: ['Close photo', '关闭大图'],
  loadError: ['The gallery could not load.', '相册加载失败。'],
  retry: ['Try again', '重新加载'],
  imageError: ['Photo unavailable at full resolution', '高清图加载失败'],
  thumbError: ['Preview unavailable', '缩略图加载失败']
};
let lang = 'en';
try { if (localStorage.getItem('gallery.language') === 'zh') lang = 'zh'; } catch {}
export {lang};
export function setLang(value) {
  lang = value;
  try { localStorage.setItem('gallery.language', lang); } catch {}
}
export const t = key => messages[key][lang === 'en' ? 0 : 1];
export const countText = n => lang === 'en' ? n + (n === 1 ? ' photo' : ' photos') : n + ' 张照片';
export function label(button, text) {
  if (button.matches('button, a')) button.title = text;
  button.setAttribute('aria-label', text);
}
