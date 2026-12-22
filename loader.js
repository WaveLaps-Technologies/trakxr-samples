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
// Until L.ready, Start shows "Loading 40%" with a fill and is aria-disabled: a tap says "Still loading" and does not
// start, so the camera is always asked for inside a real tap (iPhone Safari). No change for 12 s: "Slow connection".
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
    'animation:dl-spin .8s linear infinite}@keyframes dl-spin{to{transform:rotate(360deg)}}'
  document.head.appendChild(css)

  // An error from before the page made its loader (the key check can fail early) is kept for it.
  let early = null
  addEventListener('trakxr:error', e => { early = early || e.detail })

  window.DemoLoader = ({start, onError = () => {}}) => {
    const label = start.textContent
    start.classList.add('dl-btn')
    start.textContent = ''
    const fill = document.createElement('span'), words = document.createElement('span')
    fill.className = 'dl-fill'
    start.append(fill, words)
    const tasks = {}
    let live = false, failed = false, last = -1, changedAt = performance.now(), note = '', noteUntil = 0, began = false
    let openTasks = 0, resolveReady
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
      words.textContent = performance.now() < noteUntil ? note
        : `${slow ? 'Slow connection' : 'Loading'} ${Math.min(99, Math.round(100 * p))}%`
    }
    const tick = setInterval(paint, 500)
    start.setAttribute('aria-disabled', 'true')
    start.addEventListener('click', e => {
      if (live) return
      e.preventDefault(); e.stopImmediatePropagation()
      note = 'Still loading…'; noteUntil = performance.now() + 1500
      paint()
    }, true)

    const fail = (reason, message) => {
      if (failed) return
      failed = true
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
      paint()
    })
    addEventListener('trakxr:stage', e => {
      const s = e.detail.stage
      if (tasks.engine && !tasks.engine.done && s === 'engine-start') tasks.engine.f = Math.max(tasks.engine.f, 0.9)
      if (began) pillText.textContent = STAGE_TEXT[s] || 'Starting AR…'
      paint()
    })
    addEventListener('trakxr:error', e => fail(e.detail.reason, e.detail.message))
    addEventListener('trakxr:ready', () => { pill.hidden = true })
    if (early) setTimeout(() => fail(early.reason, early.message), 0)

    return {
      task, track, ready,
      text: textOf,
      // From the Start tap: the pill shows each stage until AR runs.
      started() {
        began = true
        if (failed) return
        pillText.textContent = 'Starting AR…'
        pill.hidden = false
      },
      // Off: the page shows the error (Retry hides it again with started()).
      hide() { pill.hidden = true },
      reset() { failed = false },
    }
  }
})()
