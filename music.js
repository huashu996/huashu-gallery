const muteKey = 'hua-shu-gallery.muted'
const volume = 0.18

// Sample once, skipping the current slot so every other song is equally likely.
function randomIndex(count, current = -1) {
  if (count < 2) return 0
  if (current < 0) return Math.floor(Math.random() * count)
  const slot = Math.floor(Math.random() * (count - 1))
  return slot < current ? slot : slot + 1
}

export function createMusic({ onChange }) {
  let active, fading, context
  let muted = false
  try { muted = localStorage.getItem(muteKey) === '1' } catch { /* Storage is optional. */ }

  const state = () => ({
    available: Boolean(active),
    playing: Boolean(active?.playing),
    muted,
    error: Boolean(active?.error),
    index: active?.index ?? -1,
    title: active?.playlist[active.index].title ?? '',
  })
  const notify = () => onChange(state())

  function fade(track, target, duration, done) {
    clearInterval(track.timer)
    const start = performance.now()
    const initial = track.level
    // Use elapsed time so throttled tabs don't stretch a fade into minutes.
    track.timer = setInterval(() => {
      const progress = Math.min(1, (performance.now() - start) / duration)
      track.level = initial + (target - initial) * progress
      if (track.gain) track.gain.gain.value = track.level
      else track.audio.volume = track.level
      if (progress === 1) {
        clearInterval(track.timer)
        done?.()
      }
    }, 25)
  }

  function stop(track) {
    if (!track?.audio) return
    ++track.attempt
    clearInterval(track.timer)
    const audio = track.audio
    track.audio = null
    track.playing = track.pending = false
    audio.onerror = audio.onpause = audio.onended = null
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
    track.source?.disconnect()
    track.gain?.disconnect()
    track.source = track.gain = null
  }

  function load(track) {
    const audio = track.audio = new Audio()
    audio.loop = track.playlist.length === 1
    audio.preload = 'none'
    audio.muted = muted
    try { audio.volume = 0 } catch { /* Some mobile browsers lock media volume. */ }
    if (audio.volume !== 0) {
      const AudioContext = window.AudioContext || window.webkitAudioContext
      context ??= new AudioContext()
      track.source = context.createMediaElementSource(audio)
      track.gain = context.createGain()
      track.gain.gain.value = 0
      track.source.connect(track.gain).connect(context.destination)
    }
    audio.onpause = () => {
      if (active !== track || !audio.paused || !track.playing || audio.ended) return
      clearInterval(track.timer)
      track.playing = false
      notify()
    }
    audio.onerror = () => {
      if (active !== track || track.audio !== audio || !audio.error) return
      track.error = true
      stop(track)
      notify()
    }
    audio.onended = () => {
      if (active === track && track.audio === audio && audio.ended) next()
    }
  }

  async function play(track, changeSource = false) {
    const attempt = ++track.attempt
    clearInterval(track.timer)
    track.error = false
    track.blocked = false
    track.pending = true
    try {
      // Keep the same audio element across songs so the original gesture
      // continues to apply on mobile. Never preload a second player.
      if (!track.audio) {
        load(track)
        changeSource = true
      }
      if (changeSource) {
        track.playing = false
        track.audio.pause()
        track.audio.src = track.playlist[track.index].src
      }
      // Start very quietly, but request *audible* playback from the browser.
      // Starting at zero can look successful until the first fade step.
      track.level = 0.001
      if (track.gain) track.gain.gain.value = track.level
      else track.audio.volume = track.level
      // Call play in the original click handler, before any asynchronous work.
      await Promise.all([track.audio.play(), track.gain && context.resume()])
      if (active !== track || attempt !== track.attempt) return
      track.pending = false
      track.playing = !track.audio.paused
      if (track.playing) fade(track, volume, 800)
    } catch (error) {
      if (active !== track || attempt !== track.attempt) return
      // A policy block is a prompt for a new gesture, not a broken track.
      track.error = Boolean(track.audio?.error) || error.name === 'NotSupportedError'
      track.blocked = error.name === 'NotAllowedError'
      stop(track)
    }
    notify()
  }

  function enter(playlist, autoplay = true) {
    stop(fading)
    fading = null
    stop(active)
    active = playlist?.length ? {
      playlist, index: randomIndex(playlist.length), history: [], attempt: 0
    } : null
    if (active && autoplay) play(active)
    notify()
  }

  function select(index, remember = true) {
    if (!Number.isInteger(index) || !active?.playlist[index]) return
    const changed = active.index !== index
    if (!changed && (active.pending || active.playing)) return
    if (changed && remember) {
      active.history.push(active.index)
      if (active.history.length > 100) active.history.shift()
    }
    active.index = index
    play(active, changed)
    notify()
  }

  function next() {
    if (active) select(randomIndex(active.playlist.length, active.index))
  }

  function previous() {
    if (!active) return
    if (!active.history.length) return next()
    select(active.history.pop(), false)
  }

  function resumeIfBlocked() {
    if (active?.blocked && !muted) play(active)
  }

  function leave() {
    if (!active) return
    const track = active
    active = null
    if (track.playing && !muted && track.level > 0) {
      fading = track
      fade(track, 0, 300, () => {
        stop(track)
        fading = null
      })
    } else stop(track)
    notify()
  }

  function toggle() {
    if (!active) return
    if (active.playing || active.pending) {
      ++active.attempt
      clearInterval(active.timer)
      active.playing = active.pending = false
      active.audio.pause()
    } else play(active)
    notify()
  }

  function toggleMute() {
    muted = !muted
    try { localStorage.setItem(muteKey, muted ? '1' : '0') } catch { /* Keep session state. */ }
    if (active?.audio) active.audio.muted = muted
    if (!muted) resumeIfBlocked()
    notify()
  }

  return {
    enter, leave, toggle, toggleMute, state, select, resumeIfBlocked,
    next, previous,
  }
}
