// Copyright 2026 Wavelaps. All rights reserved.
// Proprietary and confidential: use only with a valid TrakXR licence key.
// No copying, reverse-engineering, or use to build or benchmark a competing product. See LICENSE.
// The demo pages' one loader, from page open until AR is really running, on the SDK's loading events
// (window 'trakxr:stage' / 'trakxr:progress' / 'trakxr:error' / 'trakxr:ready', see the package README).
//   const L = DemoLoader({start: button, onError: (reason, text) => ...})
//   L.track('models', promise, weight, f => ...)  what the page needs before Start (three.js models, targets, video)
//   L.task('engine', weight)                       the engine: its bar follows the SDK's download bytes
//   L.ready                                        a promise: everything is in, Start is live
//   L.started()                                    call from the Start tap: a status pill stays up until 'trakxr:ready'
// Until L.ready, Start shows "Loading 40%" with a fill and is aria-disabled. A tap then is remembered ("Starts when
// loaded"): once loaded the page starts by itself where no tap is needed for the camera and motion sensors (Android);
// on iPhone Safari, which asks for motion inside a tap only, Start says "Tap to start". No change for 12 s: "Slow
// connection". After the Start tap, a start that never reaches AR ends in an error with Retry, never in silence.
(() => {
  const TEXT = {
    'no-key': 'This demo has no licence key.',
    'licence-refused': 'This demo has been switched off.',
    network: 'The demo could not download. Check your connection, then tap Retry.',
    'no-product': 'This demo key does not cover this page.',
    engine: 'The AR engine could not start. Tap Retry.',
    'no-target': 'The poster files could not load. Tap Retry.',
    'camera-denied': 'Camera access is blocked. Allow the camera for this page, then tap Retry.',
    'no-camera': 'No camera was found on this device.',
    camera: 'The camera could not start. Close other apps that use it, then tap Retry.',
    'motion-denied': 'Motion access is needed to track. Allow it, then tap Retry.',
    unsupported: 'This demo needs a phone or tablet. Open this link on your phone.',
    'context-lost': 'The screen was reset by the browser. Tap Retry.',
    assets: 'The scene could not load. Check your connection, then tap Retry.',
  }
  const STAGE_TEXT = {camera: 'Allow the camera', 'first-frame': 'Starting the camera…', running: 'Starting AR…'}
  const textOf = reason => TEXT[reason] || (/^http-/.test(reason) ? TEXT.network : 'Something went wrong. Tap Retry.')

  const css = document.createElement('style')
  css.textContent = '.dl-btn{position:relative;overflow:hidden;isolation:isolate}' +
    '.dl-btn .dl-fill{position:absolute;inset:0;z-index:-1;background:currentColor;opacity:.16;transform-origin:left;' +
    'transform:scaleX(var(--dl,0));transition:transform .25s}' +
    '.dl-btn[aria-disabled="true"]{filter:saturate(.6);opacity:.92}' +
    '#dl-pill{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:50;display:flex;align-items:center;gap:10px;' +
    'padding:12px 20px;border-radius:24px;background:rgba(10,10,14,.72);color:#fff;font:500 15px system-ui,-apple-system,sans-serif;' +
    'white-space:nowrap;pointer-events:none;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}' +
    '#dl-pill[hidden]{display:none}' +
    '#dl-pill i{width:16px;height:16px;border-radius:50%;border:2px solid rgba(255,255,255,.3);border-top-color:#fff;' +
    'animation:dl-spin .8s linear infinite}@keyframes dl-spin{to{transform:rotate(360deg)}}' +
    '.dl-go{animation:dl-pulse 1s ease-in-out infinite}@keyframes dl-pulse{50%{transform:scale(1.06)}}'
  document.head.appendChild(css)

  // An error from before the page made its loader (the key check can fail early) is kept for it.
  let early = null, failNow = null
  addEventListener('trakxr:error', e => { early = early || e.detail })
  // A script that did not download (the SDK module on a lost connection) is a network error, not a broken page:
  // window.trakxrReady then rejects, so the page script that waits on it does not crash on undefined.
  addEventListener('error', e => {
    const el = e.target
    if (!el || el.tagName !== 'SCRIPT') return
    const message = 'a script did not download: ' + (el.src || 'the TrakXR SDK')
    early = early || {reason: 'network', message}
    if (!window.trakxrReady) {
      window.trakxrReady = Promise.reject(Object.assign(new Error(message), {code: 'network', trakxrReason: 'network'}))
      window.trakxrReady.catch(() => {})
    }
    if (failNow) failNow('network', message)
  }, true)
  // Motion sensors already allowed (Chrome, Brave, Android browsers say so) need no tap; a browser that cannot say
  // (iPhone Safari asks inside a tap) or that would prompt does.
  const needsTap = async () => {
    try {
      const all = await Promise.all(['accelerometer', 'gyroscope'].map(name => navigator.permissions.query({name})))
      return !all.every(p => p.state === 'granted')
    } catch (e) { return true }
  }

  window.DemoLoader = ({start, onError = () => {}}) => {
    const label = start.textContent
    start.classList.add('dl-btn')
    start.textContent = ''
    const fill = document.createElement('span'), words = document.createElement('span')
    fill.className = 'dl-fill'
    start.append(fill, words)
    const tasks = {}
    let live = false, failed = false, last = -1, changedAt = performance.now(), note = '', noteUntil = 0, began = false
    let openTasks = 0, resolveReady, wanted = false, watch = 0
    const ready = new Promise(f => { resolveReady = f })

    const percent = () => {
      const all = Object.values(tasks)
      const w = all.reduce((n, t) => n + t.w, 0)
      return w ? all.reduce((n, t) => n + t.w * t.f, 0) / w : 0
    }
    const paint = () => {
      if (live || failed) return
      const p = percent()
      if (Math.abs(p - last) > 0.001) { last = p; changedAt = performance.now() }
      start.style.setProperty('--dl', p.toFixed(3))
      const slow = performance.now() - changedAt > 12000
      const pct = `${Math.min(99, Math.round(100 * p))}%`
      words.textContent = performance.now() < noteUntil ? note
        : `${slow ? 'Slow connection' : wanted ? 'Starts when loaded' : 'Loading'} ${pct}`
    }
    const tick = setInterval(paint, 500)
    start.setAttribute('aria-disabled', 'true')
    start.addEventListener('click', e => {
      if (live) return
      e.preventDefault(); e.stopImmediatePropagation()
      wanted = true
      note = 'Starts when loaded'; noteUntil = performance.now() + 1500
      paint()
    }, true)

    const fail = (reason, message) => {
      if (failed) return
      // A script that did not download is the cause of whatever broke after it.
      if (early && early.reason === 'network' && reason !== 'network') { reason = 'network'; message = early.message }
      failed = true
      clearTimeout(watch)
      pill.hidden = true
      onError(reason, textOf(reason), message)
    }
    const task = (name, w = 1) => {
      const t = tasks[name] = {w, f: 0, done: false}
      openTasks++
      paint()
      return {
        progress(f) { if (!t.done) { t.f = Math.max(t.f, Math.min(0.98, f)); paint() } },
        done() {
          if (t.done) return
          t.done = true; t.f = 1; paint()
          if (--openTasks === 0 && !failed) {
            live = true
            clearInterval(tick)
            start.setAttribute('aria-disabled', 'false')
            start.style.setProperty('--dl', '0')
            words.textContent = label
            resolveReady()
            // The early tap: start now where that needs no tap, else ask for one clearly.
            if (wanted) {
              needsTap().then(tap => {
                if (began || failed) return
                if (tap) { words.textContent = 'Tap to start'; start.classList.add('dl-go') } else start.click()
              })
            }
          }
        },
        fail: (e, reason = 'assets') => fail(reason, e && e.message || String(e)),
      }
    }
    const track = (name, promise, w = 1, reason) => {
      const t = task(name, w)
      promise.then(() => t.done(), e => t.fail(e, (e && e.trakxrReason) || reason))
      return t
    }

    const pill = document.createElement('div'), pillText = document.createElement('span')
    pill.id = 'dl-pill'; pill.hidden = true; pill.setAttribute('role', 'status')
    pill.append(document.createElement('i'), pillText)
    document.body.appendChild(pill)

    // The SDK: engine bytes into the 'engine' task (if the page has one), stages into the pill, errors to the page.
    addEventListener('trakxr:progress', e => {
      const d = e.detail
      if (tasks.engine && d.progress !== null) tasks.engine.f = Math.max(tasks.engine.f, 0.9 * d.progress)
      changedAt = performance.now()  // bytes coming in is not a slow connection, even when the size is not known
      paint()
    })
    addEventListener('trakxr:stage', e => {
      const s = e.detail.stage
      if (tasks.engine && !tasks.engine.done && s === 'engine-start') tasks.engine.f = Math.max(tasks.engine.f, 0.9)
      if (began) pillText.textContent = STAGE_TEXT[s] || 'Starting AR…'
      paint()
    })
    addEventListener('trakxr:error', e => fail(e.detail.reason, e.detail.message))
    addEventListener('trakxr:ready', () => { pill.hidden = true; clearTimeout(watch); watch = -1 })
    failNow = fail
    if (early) setTimeout(() => fail(early.reason, early.message), 0)
    // After the Start tap: no AR within 60 s (camera prompt included), or 20 s after the first camera picture, is an
    // error with Retry, whatever stopped it.
    const arm = (ms, reason) => {
      if (watch === -1) return
      clearTimeout(watch)
      watch = setTimeout(() => fail(reason, `AR did not start in time (${reason})`), ms)
    }
    addEventListener('trakxr:stage', e => { if (began && e.detail.stage === 'first-frame') arm(20000, 'engine') })

    return {
      task, track, ready,
      text: textOf,
      // From the Start tap: the pill shows each stage until AR runs.
      started() {
        began = true
        if (failed) return
        pillText.textContent = 'Starting AR…'
        pill.hidden = false
        start.classList.remove('dl-go')
        arm(60000, 'camera')
      },
      // Off: the page shows the error (Retry hides it again with started()).
      hide() { pill.hidden = true },
      reset() { failed = false; if (watch !== -1) clearTimeout(watch) },
    }
  }
})()
