// Copyright 2026 Wavelaps. All rights reserved.
// Proprietary and confidential: use only with a valid TrakXR licence key.
// No copying, reverse-engineering, or use to build or benchmark a competing product. See LICENSE.
// Marker video demo: a video plays on the tracked poster, upright and filling it (the video keeps its own shape,
// fitted inside and centred). Default: target skylark with its video assets/skylark.mp4.
// Start: the tap that starts the camera also unlocks the video (muted, inline, as iPhone Safari requires).
// Found: the video fades in on the poster (first find only) and plays; a tap turns the sound on. Lost: it hides at once
// and pauses; found again: it shows at once and goes on from there.
// Tracking: a marker session of @wavelaps/trakxr-sdk, drawn with three.js through the SDK's adapter (attachThree).
// On screen: a start screen, one hint line and a camera error with Retry. The tracker HUD and notes show only with ?debug=1.
// URL options (plus common.js's): ?m=<target> (default skylark), ?video=<url> (default assets/skylark.mp4), ?debug=1.
//
// The poster is upright in the adapter's group, target.width x target.height around its centre, for any target and with
// no per-target numbers.
import {Marker as M} from './common.js'
import {createLoader} from './loader.js'

const API_KEY = 'YOUR_API_KEY'  // your key from the TrakXR console, with marker tracking switched on

const q = M.q
const TARGET = (q.get('m') || 'skylark').replace(/[^a-zA-Z0-9_-]/g, '')
const VIDEO_URL = q.get('video') || './assets/skylark.mp4'
let tracked = false, wasTracked = false, target = null
let anchor = null, camera = null, plane = null, fade = 0, video = null, videoReady = false, warmUp = true
const clock = new THREE.Clock()
const $ = id => document.getElementById(id)
const hint = text => { if (text) $('hint').textContent = text; $('hint').classList.toggle('on', !!text) }
const showError = text => { hint(''); $('error-text').textContent = text; $('error').style.display = 'flex' }
const trackedHint = () => (video && video.muted ? 'Tap for sound' : '')

// Made inside the Start tap, so iPhone Safari lets it play later (muted and inline until a tap turns sound on).
const makeVideo = () => {
  const v = document.createElement('video')
  v.src = VIDEO_URL
  v.loop = true
  v.muted = true
  v.playsInline = true
  v.setAttribute('playsinline', '')
  v.setAttribute('webkit-playsinline', '')
  v.preload = 'auto'
  v.crossOrigin = 'anonymous'
  v.addEventListener('loadedmetadata', () => { videoReady = true; if (plane) fitPlane() })
  v.addEventListener('error', () => M.note('video failed: ' + (v.error && v.error.code)))
  v.play().then(() => { if (!tracked) v.pause() }, e => M.note('video play: ' + (e && e.message || e)))
  return v
}

// The poster as people see it: target.width x target.height.
// The video keeps its own shape and fits inside, centred.
const fitPlane = () => {
  const w = target.width, h = target.height
  const va = video.videoWidth / video.videoHeight || 1
  const s = Math.min(w / va, h)
  plane.scale.set(s * va, s, 1)
}

const buildPlane = () => {
  const tex = new THREE.VideoTexture(video)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.minFilter = THREE.LinearFilter
  tex.magFilter = THREE.LinearFilter
  const mat = new THREE.MeshBasicMaterial({map: tex, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false})
  return new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat)
}

// Once per frame: show or hide with the tracker (a miss hides at once; only the first find fades in), play or pause.
const tick = () => {
  const dt = Math.min(clock.getDelta(), 0.1)
  if (wasTracked !== tracked) {
    wasTracked = tracked
    hint(tracked ? trackedHint() : 'Find the poster again')
    if (tracked) video.play().catch(() => {})
    else video.pause()
  }
  anchor.visible = tracked && videoReady
  if (anchor.visible) fade = Math.min(1, fade + dt / 0.3)
  else if (warmUp && !tracked && video.readyState >= 2) {
    // One frame before the first find, once the video has a picture, the plane is drawn unseen (opacity 0) in front
    // of the camera: its first draw is slow (shader and GPU pipeline built, video texture made), and it was the
    // frame the video first appeared on.
    warmUp = false
    anchor.position.set(0, 0, -2)
    anchor.visible = true
  }
  plane.material.opacity = fade * fade * (3 - 2 * fade)
}

const onTap = () => {
  if (!tracked || !video.muted) return
  video.muted = false
  video.play().catch(() => {})
  hint(trackedHint())
}

// The marker session, made while the page loads (loader.js shows it on Start), so the Start tap goes straight to
// session.start(): the camera is asked for inside the tap, and Start never waits silently.
const L = createLoader({start: $('start'), onError: (reason, text) => showError(text)})
let session = null, pose = null
const prepare = async () => {
  const [{createMarkerSession}, {attachThree}] = await Promise.all([
    import('@wavelaps/trakxr-sdk/marker'),
    import('@wavelaps/trakxr-sdk/three'),
  ]).catch(e => { throw Object.assign(new Error('the SDK did not download: ' + e.message), {code: 'network'}) })
  session = await createMarkerSession({
    apiKey: API_KEY,
    canvas: $('cam'),
    lockScreen: 'This demo has been switched off',
  })
  // Loads <name>.mkt, <name>_luminance.jpg and <name>.json; width and height are the upright poster's, in pose units.
  target = await session.addTarget({id: TARGET, src: `./image-targets/${TARGET}`})
  M.note('poster ' + JSON.stringify(target))
  // The adapter's group sits on the upright poster: x right, y up, z out of it. It shows and hides with the poster.
  const view = attachThree(session, {THREE, target: TARGET})
  camera = view.camera
  anchor = view.group
  // For headless checks: what is on screen now, and the plane's corners on screen (css pixels, tl tr br bl).
  const canvas = session.canvas, corner = new THREE.Vector3()
  window.__demoVideo = {session, stats: M.stats, anchor, target,
    now: () => ({tracked, fade, videoReady, playing: !!video && !video.paused, muted: !video || video.muted,
      time: video ? +video.currentTime.toFixed(2) : 0, size: video ? [video.videoWidth, video.videoHeight] : null, plane: plane && plane.scale.toArray()}),
    screenCorners: () => {
      camera.updateMatrixWorld(true)
      return [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]].map(([x, y]) => {
        corner.set(x, y, 0).applyMatrix4(plane.matrixWorld).project(camera)
        return [+((corner.x + 1) / 2 * canvas.clientWidth).toFixed(1), +((1 - corner.y) / 2 * canvas.clientHeight).toFixed(1)]
      })
    }}
  session.on('found', () => { tracked = true; pose = null; M.setState('FOUND'); M.event('imagefound', TARGET) })
  session.on('update', p => { pose = p })
  session.on('lost', () => { tracked = false; pose = null; M.setState('LOST'); M.event('imagelost') })
  session.on('frame', ({repeatFrame}) => {  // after found, update and lost of the same picture
    if (!repeatFrame) {
      if (tracked && pose) {
        const {position: p, rotation: r} = pose
        M.frame(true, [p.x, p.y, p.z], [r.w, r.x, r.y, r.z], pose.height, pose.ms)
      } else M.frame(false, null, null, 0, 0)
    }
    tick()
  })
  $('cam').addEventListener('click', onTap)
}
const run = () => {
  $('intro').style.display = 'none'
  hint('Point at the poster')
  L.started()
  if (!video) {  // inside the tap
    video = makeVideo()
    plane = buildPlane()
    anchor.add(plane)
  }
  M.start({engine: '@wavelaps/trakxr-sdk/marker', target: `image-targets/${TARGET}.mkt`})
  M.setState('SCANNING')
  session.start().catch(e => {  // most failures were shown already, by the SDK's error event (loader.js)
    M.note('start failed: ' + e.message)
    showError(L.text(e.code))
  })
}
const engine = L.task('engine', 3)
prepare().then(() => engine.done(), e => { M.note('load failed: ' + (e && e.message || e)); engine.fail(e, (e && e.code) || 'engine') })
// The picture to show on a screen: the upright copy <name>_horizontal.jpg of a target stored turned, else <name>_original.jpg.
fetch(`./image-targets/${TARGET}.json`).then(r => (r.ok ? r.json() : {}), () => ({})).then(info => {
  const rotated = !!(info.properties && info.properties.isRotated)
  $('poster').href = `./image-targets/${TARGET}_${rotated ? 'horizontal' : 'original'}.jpg`
})
$('start').onclick = run
$('retry').onclick = () => {
  const u = new URL(location.href)
  u.searchParams.set('autostart', '1')
  location.replace(u)
}
if (M.autostart) L.ready.then(run)
