const muteKey = 'hua-shu-gallery.muted'
const volume = 0.18
const stallLimit = 12000

// Only the public gallery can fall back to its own GitHub copy. Media names
// are the first 24 hex digits of the SHA-256 of the original MP3.
const musicFile = /^media\/music\/([a-f0-9]{24})\.mp3$/
function backupURL(src) {
  if (location.origin === 'https://huashu996.github.io' && musicFile.test(src)) {
    return 'https://raw.githubusercontent.com/huashu996/huashu-gallery/main/' + src
  }
}

function freshURL(src) {
  const url = new URL(src, document.baseURI)
  url.searchParams.set('play', Date.now().toString(36))
  return url.href
}

// Some connections fail specifically on media Range requests. A full GET
// avoids those requests. Do not feed an HTML error page or partial MP3 to Audio.
async function wholeFile(src, url, signal) {
  const response = await fetch(url, {
    signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer'
  })
  if (response.status !== 200) throw Error('Incomplete audio response')
  const bytes = await response.arrayBuffer()
  if (!bytes.byteLength) throw Error('Empty audio')
  const expected = musicFile.exec(src)?.[1]
  if (expected && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    const hex = Array.from(new Uint8Array(digest, 0, 12), n => n.toString(16).padStart(2, '0')).join('')
    if (hex !== expected) throw Error('Incomplete audio file')
  }
  return new Blob([bytes], {type:'audio/mpeg'})
}

// Sample without replacement. At the boundary the last song is in the new
// round, but cannot be its first draw. Explicit requests may replay a song.
function choose(track, requested) {
  if (!track.remaining.size) track.remaining = new Set(track.playlist.keys())
  if (requested === undefined) {
    const choices = [...track.remaining].filter(i => i !== track.index)
    requested = choices.length ? choices[Math.floor(Math.random() * choices.length)] : 0
  }
  track.remaining.delete(requested)
  return requested
}

export function createMusic({ onChange }) {
  let active, fading, context
  let muted = false
  try { muted = localStorage.getItem(muteKey) === '1' } catch { /* Storage is optional. */ }

  const state = () => ({
    available: Boolean(active),
    playing: Boolean(active?.playing),
    pending: Boolean(active?.pending || active?.buffering),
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

  function cancel(track) {
    ++track.attempt
    clearTimeout(track.watch)
    clearInterval(track.timer)
    track.request?.abort()
    track.request = null
    track.playing = track.pending = track.buffering = false
  }

  function releaseURL(track) {
    if (track.objectURL) URL.revokeObjectURL(track.objectURL)
    track.objectURL = null
  }

  function stop(track) {
    if (!track) return
    cancel(track)
    releaseURL(track)
    const audio = track.audio
    if (!audio) return
    track.audio = null
    audio.onerror = audio.onpause = audio.onended = audio.onwaiting = audio.onplaying = null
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
      if (active !== track || !audio.paused || !track.playing || audio.ended || audio.error) return
      cancel(track)
      notify()
    }
    audio.onended = () => {
      if (active === track && track.audio === audio && audio.ended) next()
    }
  }

  // Retry the same selection without drawing from the shuffle or adding history.
  // Each attempt owns its timeout, events and download, including after a skip.
  async function play(track, changeSource = false, step = 0, position = 0) {
    const fresh = track.error
    cancel(track)
    const attempt = track.attempt
    const current = () => active === track && attempt === track.attempt
    const src = track.playlist[track.index].src
    track.error = false
    track.blocked = false
    track.pending = true
    const fail = error => {
      if (!current()) return
      const audio = track.audio
      const resumeAt = audio?.currentTime || position
      const blocked = error?.name === 'NotAllowedError'
      if (!blocked && navigator.onLine !== false && step < (backupURL(src) ? 3 : 2)) {
        return play(track, true, step + 1, resumeAt)
      }
      track.error = !blocked
      track.blocked = blocked
      track.resumeAt = resumeAt
      if (blocked && audio && !audio.error) {
        // A gesture can resume the already downloaded song, including a blob.
        cancel(track)
        audio.pause()
      } else stop(track)
      notify()
    }
    const watch = () => {
      clearTimeout(track.watch)
      track.watch = setTimeout(() => {
        if (track.gain && context.state !== 'running' && !track.request) {
          fail({name:'NotAllowedError'})
        } else fail()
      }, track.request ? 30000 : stallLimit)
    }
    try {
      // Keep the same audio element across songs so the original gesture
      // continues to apply on mobile. Never preload a second player.
      if (!track.audio) {
        load(track)
        changeSource = true
      }
      const audio = track.audio
      audio.onerror = () => { if (audio.error && !track.request) fail() }
      audio.onwaiting = () => {
        if (!current() || !track.playing || track.buffering || audio.paused) return
        track.buffering = true
        watch()
        notify()
      }
      audio.onplaying = () => {
        if (!current() || !track.buffering) return
        track.buffering = false
        clearTimeout(track.watch)
        notify()
      }
      if (changeSource || !audio.src) {
        audio.pause()
        releaseURL(track)
        if (step >= 2) {
          const request = track.request = new AbortController()
          audio.removeAttribute('src')
          audio.load()
          watch()
          notify()
          const blob = await wholeFile(src, step === 2 ? freshURL(src) : backupURL(src), request.signal)
          if (!current()) return
          track.request = null
          audio.src = track.objectURL = URL.createObjectURL(blob)
        } else {
          audio.src = step || fresh ? freshURL(src) : src
        }
        if (position > 0) audio.currentTime = position
      }
      // Start very quietly, but request *audible* playback from the browser.
      // Starting at zero can look successful until the first fade step.
      track.level = 0.001
      if (track.gain) track.gain.gain.value = track.level
      else track.audio.volume = track.level
      // Call play in the original click handler, before any asynchronous work.
      watch()
      const started = Promise.all([audio.play(), track.gain && context.resume()])
      notify()
      await started
      if (!current()) return
      clearTimeout(track.watch)
      track.pending = false
      track.playing = !audio.paused
      if (track.playing) fade(track, volume, 800)
    } catch (error) {
      return fail(error)
    }
    notify()
  }

  function enter(playlist, autoplay = true) {
    stop(fading)
    fading = null
    stop(active)
    active = playlist?.length ? {
      playlist, index: -1, remaining: new Set(), history: [], attempt: 0
    } : null
    if (active) active.index = choose(active)
    if (active && autoplay) play(active)
    notify()
  }

  function switchSong(requested, remember = true) {
    if (!active) return
    const index = requested === active.index ? requested : choose(active, requested)
    const changed = active.index !== index
    if (!changed && (active.pending || active.playing)) {
      if (active.gain && context.state !== 'running') context.resume().catch(() => {})
      return
    }
    if (changed && remember) {
      active.history.push(active.index)
      if (active.history.length > 100) active.history.shift()
    }
    active.index = index
    play(active, changed, 0, changed ? 0 : active.resumeAt)
    notify()
  }

  function select(index) {
    if (Number.isInteger(index) && active?.playlist[index]) switchSong(index)
  }

  function next() {
    switchSong()
  }

  function previous() {
    if (!active) return
    if (!active.history.length) return next()
    switchSong(active.history.pop(), false)
  }

  function resumeIfBlocked() {
    if (active?.blocked && !muted) play(active, false, 0, active.resumeAt)
    else if (active?.gain && (active.pending || active.playing) && context.state !== 'running') {
      context.resume().catch(() => {})
    }
  }

  window.addEventListener('online', () => {
    if (active?.error) play(active, true, 0, active.resumeAt)
  })

  function leave() {
    if (!active) return
    const track = active
    active = null
    clearTimeout(track.watch)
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
      active.resumeAt = active.audio.currentTime
      cancel(active)
      active.audio.pause()
    } else play(active, false, 0, active.resumeAt)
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
