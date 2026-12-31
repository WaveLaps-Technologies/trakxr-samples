// Copyright 2026 Wavelaps. All rights reserved.
// Proprietary and confidential: use only with a valid TrakXR licence key.
// No copying, reverse-engineering, or use to build or benchmark a competing product. See LICENSE.
// One fixed camera lens for the demo pages: on iPhone the plain "Back Camera" (the normal 1x wide lens).
// Without this the pages open "Back Triple Camera", a virtual camera that iOS switches between the
// ultra-wide, wide and telephoto lenses by distance, so the field of view jumps while moving.
// Wraps getUserMedia: a back-camera request gets deviceId {exact: <Back Camera>} once permission is granted
// (labels are visible); any other request, or a phone without a camera labelled "Back Camera" (Android),
// passes through unchanged. After opening, zoom is set to 1 when the track supports it.
// Load it before the page's own script, so it is in place when the session opens the camera.
// ?lens=auto turns this off (the old behaviour). The chosen label is logged and kept in window.trakxrLens.
(() => {
  const md = navigator.mediaDevices
  if (!md || !md.getUserMedia || new URLSearchParams(location.search).get('lens') === 'auto') return
  const gum = md.getUserMedia.bind(md)
  const info = window.trakxrLens = {picked: null, opened: null, zoom: null}
  md.getUserMedia = async c => {
    const v = c && c.video
    if (!v || typeof v !== 'object' || JSON.stringify(v.facingMode || '').includes('user')) return gum(c)
    let devices = []
    try { devices = await md.enumerateDevices() } catch (e) {}
    const cams = devices.filter(d => d.kind === 'videoinput')
    const asked = v.deviceId && (v.deviceId.exact || v.deviceId.ideal || v.deviceId)
    const askedCam = asked && cams.find(d => d.deviceId === asked)
    const main = cams.find(d => d.label === 'Back Camera')
    if (!main || (askedCam && /front/i.test(askedCam.label))) return gum(c)
    let s
    try {
      s = await gum({...c, video: {...v, deviceId: {exact: main.deviceId}}})
    } catch (e) {
      console.warn('[fixed-lens] Back Camera failed, using the default request:', e && e.name)
      return gum(c)
    }
    const t = s.getVideoTracks()[0]
    info.picked = main.label
    info.opened = t && t.label
    try {
      const caps = t.getCapabilities ? t.getCapabilities() : {}
      const zoom = t.getSettings().zoom
      if (caps.zoom && zoom !== undefined && zoom !== 1 && caps.zoom.min <= 1 && caps.zoom.max >= 1)
        await t.applyConstraints({advanced: [{zoom: 1}]})
      info.zoom = t.getSettings().zoom
    } catch (e) {}
    console.info('[fixed-lens] camera:', info.opened, 'zoom:', info.zoom === undefined ? 'n/a' : info.zoom)
    return s
  }
})()
