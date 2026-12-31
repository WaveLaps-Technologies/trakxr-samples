// Copyright 2026 Wavelaps. All rights reserved.
// Proprietary and confidential: use only with a valid TrakXR licence key.
// No copying, reverse-engineering, or use to build or benchmark a competing product. See LICENSE.
// The sample pages' shared helper: HUD, the per-frame stats the demos log, and nothing else. The test builds of these
// pages record a camera clip and upload logs; the samples do not - this file keeps the calls the page scripts make
// (M.start, M.frame, M.event, M.setState, M.autostart) as no-ops or plain counters, so the demo scenes run unchanged.
export const Marker = (() => {
  const q = new URLSearchParams(location.search)
  const page = document.documentElement.dataset.page || 'page'
  const hud = document.getElementById('hud')
  const notes = []
  const note = m => { notes.push(m); if (notes.length > 4) notes.shift() }
  addEventListener('error', e => note('ERR ' + e.message))
  addEventListener('unhandledrejection', e => note('REJ ' + (e.reason && e.reason.message || e.reason)))

  const stats = {camFps: 0, camLabel: '', displayFps: 0}
  let camStream = null
  // Camera request kept as the pages expect it: frameRate {ideal: 60} unless ?fps says otherwise.
  const md = navigator.mediaDevices
  if (md && md.getUserMedia) {
    const gum = md.getUserMedia.bind(md)
    const fps = q.get('fps') === null ? 60 : +q.get('fps')
    md.getUserMedia = async c => {
      const v = c && c.video
      if (v && typeof v === 'object' && fps > 0 && v.frameRate === undefined) v.frameRate = {ideal: fps}
      const s = await gum(c)
      try {
        const t = s.getVideoTracks()[0]
        if (t) { camStream = s; stats.camFps = t.getSettings().frameRate || 0; stats.camLabel = t.label }
      } catch (e) {}
      return s
    }
  }

  Object.assign(stats, {fps: 0, frames: 0, t0: performance.now(), total: 0, found: 0, state: 'loading', firstFoundMs: null,
    pos: [0, 0, 0], rot: [1, 0, 0, 0], scale: 0, trackerMs: 0, extra: ''})
  let started = false, tStart = 0
  const start = info => { if (started) return; started = true; tStart = performance.now() }
  const event = () => {}
  const frame = (found, pos, rot, scale, trackerMs, extra) => {
    const now = performance.now()
    stats.frames++; stats.total++
    if (found) { stats.found++; if (stats.firstFoundMs === null) stats.firstFoundMs = now - tStart }
    if (now - stats.t0 > 1000) { stats.fps = stats.frames * 1000 / (now - stats.t0); stats.frames = 0; stats.t0 = now }
    if (pos) { stats.pos = pos; stats.rot = rot; stats.scale = scale }
    stats.trackerMs += ((trackerMs || 0) - stats.trackerMs) * 0.1
    const f = v => (v >= 0 ? ' ' : '') + v.toFixed(3)
    if (hud) hud.textContent =
      `${document.title}\n` +
      `display ${stats.displayFps.toFixed(0)} fps   poses ${stats.fps.toFixed(1)} /s   camera ${stats.camFps ? stats.camFps.toFixed(0) : '?'} fps ${stats.camLabel}\n` +
      `marker ${stats.state}   found ${stats.total ? (100 * stats.found / stats.total).toFixed(0) : 0}% of ${stats.total} frames\n` +
      `pos ${stats.pos.map(f).join(' ')}  scale ${stats.scale.toFixed(3)}\n` +
      `rot ${stats.rot.map(f).join(' ')}\n` +
      `tracker ${stats.trackerMs.toFixed(1)} ms ${stats.extra}\n` + notes.join('\n')
  }

  let rafN = 0, rafT = performance.now()
  const rafLoop = () => { rafN++; const t = performance.now(); if (t - rafT > 1000) { stats.displayFps = rafN * 1000 / (t - rafT); rafN = 0; rafT = t } requestAnimationFrame(rafLoop) }
  requestAnimationFrame(rafLoop)

  return {q, runName: page, device: 'desktop', stats, note, start, event, frame, camInfo: {opens: []}, now: () => performance.now(),
    autostart: q.get('autostart') === '1', setState: s => { if (s !== stats.state) { stats.state = s; event('state', s) } }}
})()
