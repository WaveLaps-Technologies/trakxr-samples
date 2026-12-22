// Copyright 2026 Wavelaps. All rights reserved.
// Proprietary and confidential: use only with a valid TrakXR licence key.
// No copying, reverse-engineering, or use to build or benchmark a competing product. See LICENSE.
// Markerless tap-to-place: look at the floor, a ring shows where the diorama goes, one tap places it, later taps
// move it, pinch scales, two-finger twist rotates, Reset recenters. Engine wiring is the same as demo-world.js.
// URL flags: ?autostart=1 skips the Start screen, ?autoplace=1 places the scene at the ring as soon as it shows,
// ?autoplace=0 keeps the ring up in debug, ?dist=<n> sets the debug camera distance,
// ?hud=1 shows the developer status line and raw errors, ?debug=1 runs without the engine or a camera (fixed camera
// pose, scene placed at once, status line on) for desktop and headless checks.
import {GLTFLoader} from './lib/loaders/GLTFLoader.js'

const q = new URLSearchParams(location.search)
const REC = null  // samples record nothing
const DEBUG = q.get('debug') === '1'
const SHOW_HUD = DEBUG || q.get('hud') === '1'
const AUTOPLACE = q.get('autoplace') === '1' || (DEBUG && q.get('autoplace') !== '0')
const $ = id => document.getElementById(id)
const hud = $('hud'), hint = $('hint'), hintText = $('hint-text'), hintIcon = $('hint-icon')
const startScreen = $('start-screen'), startBtn = $('start'), resetBtn = $('reset')
const errorScreen = $('error-screen'), errorText = $('error-text'), retryBtn = $('retry')
const cam = $('cam')
hud.classList.toggle('hidden', !SHOW_HUD)
const devLog = text => { if (SHOW_HUD) hud.textContent = text }
addEventListener('error', e => devLog('ERR ' + e.message))
addEventListener('unhandledrejection', e => devLog('ERR ' + (e.reason && e.reason.message || e.reason)))

// Diorama layout in Kenney kit units (1 = one Nature Kit tile). KIT_SCALE turns it into world units; the engine
// puts the camera 2 units above the floor, so the patch ends up about 0.8 units across.
const KIT_SCALE = 0.28
const PATCH_R = 1.45, PATCH_TOP = 0.08
const PIECES = [ // file, x, z, rotY, scale, contact-shadow radius (0 = none)
  ['tree_pineRoundC', -0.8, -0.5, 0.3, 1.0, 0.32],
  ['tree_oak', 0.7, -0.75, 1.2, 1.1, 0.38],
  ['tree_default', -0.15, -1.1, 2.0, 0.9, 0.34],
  ['stump_round', 1.0, 0.3, 0.0, 1.0, 0.2],
  ['rock_largeA', -1.0, 0.5, 0.8, 0.9, 0.36],
  ['rock_smallC', 0.45, 0.95, 0.4, 1.0, 0.18],
  ['grass_large', -0.45, 1.0, 0.0, 1.0, 0],
  ['grass_large', 1.15, -0.2, 1.5, 0.8, 0],
  ['mushroom_red', 0.0, 0.0, 0.0, 1.2, 0], // the fox walks around it
]
const FOX_LENGTH = 0.85, FOX_PATH_R = 0.5, FOX_SPEED = 0.45 // kit units, rad/s

// ---------- scene content (shared by the engine path and the debug path) ----------
const blobTexture = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.55, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = r; g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
})()
const blob = (radius, opacity) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({map: blobTexture, transparent: true, opacity, depthWrite: false}))
  m.rotation.x = -Math.PI / 2
  m.renderOrder = 1
  return m
}

const anchor = new THREE.Group()   // world position, tap-placed; scale and rotation from gestures
const pop = new THREE.Group()      // placement pop-in animation
const diorama = new THREE.Group()  // kit units
anchor.visible = false
anchor.add(pop); pop.add(diorama); diorama.scale.setScalar(KIT_SCALE)

// On-screen sizing. The page sizes things by the camera-space depth of the point they stand on: at depth d the screen
// is 2 * d / P[0][0] world units wide (P = camera projection, which the engine sets from the camera intrinsics), so
// "a fraction f of the screen width" is depth times a constant.
const SCENE_SCREEN_FRACTION = 0.30          // the forest spans this much of the screen width when placed
const SCENE_SCALE_MIN = 0.15, SCENE_SCALE_MAX = 3 // base scale clamp (1 = patch 0.81 world units across)
const USER_SCALE_MIN = 0.3, USER_SCALE_MAX = 4    // pinch range on top of the base scale
const RING_SCREEN_FRACTION = 0.2            // ring diameter as a fraction of the screen width, at any distance
const RING_R = 0.21
const camPoint = new THREE.Vector3()
const screenWidthAt = p => { // world units across the screen at the depth of world point p
  camPoint.copy(p).applyMatrix4(camera.matrixWorldInverse)
  return 2 * Math.max(0.05, -camPoint.z) / camera.projectionMatrix.elements[0]
}
const sceneDiameter = () => 2 * PATCH_R * KIT_SCALE
let baseScale = 1, userScale = 1
const applyScale = () => anchor.scale.setScalar(baseScale * userScale)

const reticle = new THREE.Group()
{
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.17, RING_R, 48),
    new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false}))
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.17, 48),
    new THREE.MeshBasicMaterial({color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false}))
  for (const m of [ring, disc]) { m.rotation.x = -Math.PI / 2; m.renderOrder = 2; reticle.add(m) }
  reticle.visible = false
}

let mixer = null, fox = null, foxShadow = null, modelsReady = false
const loadModels = async (onProgress = () => {}) => {
  const loader = new GLTFLoader()
  const names = [...new Set(PIECES.map(p => p[0]))]
  let done = 0
  const load = name => loader.loadAsync(`./assets/models/${name}.glb`).then(g => { onProgress(++done / (names.length + 1)); return g })
  const [foxGltf, ...kit] = await Promise.all([load('fox'), ...names.map(load)])
  const byName = Object.fromEntries(names.map((n, i) => [n, kit[i].scene]))

  // Ground patch: a low-poly grass disc with a dirt rim, and one soft contact shadow under it.
  const patch = new THREE.Mesh(new THREE.CylinderGeometry(PATCH_R, PATCH_R * 0.94, PATCH_TOP, 14),
    [new THREE.MeshLambertMaterial({color: 0x8a6440, flatShading: true}),
     new THREE.MeshLambertMaterial({color: 0x79b84a, flatShading: true}),
     new THREE.MeshLambertMaterial({color: 0x6b4c30})])
  patch.position.y = PATCH_TOP / 2
  diorama.add(patch)
  const ground = blob(PATCH_R * 1.35, 0.5); ground.position.y = 0.002; diorama.add(ground)

  for (const [name, x, z, rot, s, shadowR] of PIECES) {
    const m = byName[name].clone()
    m.position.set(x, PATCH_TOP, z); m.rotation.y = rot; m.scale.setScalar(s)
    diorama.add(m)
    if (shadowR) { const b = blob(shadowR * s, 0.45); b.position.set(x, PATCH_TOP + 0.003, z); diorama.add(b) }
  }

  fox = foxGltf.scene
  const box = new THREE.Box3().setFromObject(fox), size = box.getSize(new THREE.Vector3())
  fox.scale.setScalar(FOX_LENGTH / Math.max(size.x, size.z))
  fox.position.y = PATCH_TOP
  diorama.add(fox)
  foxShadow = blob(0.32, 0.5); foxShadow.scale.set(0.7, 1.4, 1); foxShadow.position.y = PATCH_TOP + 0.004
  diorama.add(foxShadow)
  mixer = new THREE.AnimationMixer(fox)
  mixer.clipAction(THREE.AnimationClip.findByName(foxGltf.animations, 'Walk')).play()
  modelsReady = true
}

// ---------- friendly messages ----------
const ICONS = {
  phone: '<svg class="sway" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
  tap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="8"/></svg>',
  pinch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 5l5 5M19 19l-5-5M5 5v4M5 5h4M19 19v-4M19 19h-4"/></svg>',
}
const HINTS = {
  scan: ['phone', 'Move your phone slowly to scan the floor'],
  tap: ['tap', 'Tap to place'],
  gestures: ['pinch', 'Pinch to resize · twist to rotate'],
  lost: ['phone', 'Move slowly to find the floor again'],
}
let hintState = null
const setHint = state => {
  if (state === hintState) return
  hintState = state
  if (!state) return hint.classList.add('off')
  const [icon, text] = HINTS[state]
  hintIcon.innerHTML = ICONS[icon]; hintText.textContent = text
  hint.classList.remove('off')
}

const ERRORS = {
  denied: 'Camera access is blocked. Allow the camera for this page, then tap Retry.',
  nocamera: 'No camera was found on this device.',
  camera: 'The camera could not start. Close other apps that use it, then tap Retry.',
  motion: 'Motion access is needed to track the floor. Allow it, then tap Retry.',
  unsupported: 'This demo needs a phone or tablet. Open this link on your phone.',
  scene: 'The scene could not load. Check your connection, then tap Retry.',
  other: 'Something went wrong starting the camera. Tap Retry.',
}
let failed = null
const showError = (kind, raw, text) => {
  if (raw) console.warn('[world-place]', kind, raw)
  devLog('ERR ' + kind + (raw ? ': ' + (raw.message || raw) : ''))
  failed = kind
  if (REC) REC.event('error', kind + (raw ? ': ' + (raw.message || raw) : ''))
  setHint(null)
  L.hide()
  startScreen.classList.add('hidden')
  errorText.textContent = ERRORS[kind] || text || ERRORS.other
  errorScreen.classList.remove('hidden')
}
const errorKind = e => {
  const m = String(e && (e.message || e)) + ' ' + String(e && e.cause && (e.cause.message || e.cause))
  if (/phone or tablet|compatib|unsupported|not supported|browser/i.test(m)) return 'unsupported'
  if (/NotAllowed|denied|DENY_CAMERA/i.test(m)) return 'denied'
  if (/orientation|motion/i.test(m)) return 'motion'
  if (/NotFound|NO_CAMERA/i.test(m)) return 'nocamera'
  return 'other'
}

// One loader (loader.js) for the engine and the models: Start goes live when both are in, and a status pill stays up
// after the tap until the first tracked frame. The SDK's errors (download, licence, camera) come to showError too.
const SDK_KIND = {'camera-denied': 'denied', 'no-camera': 'nocamera', 'motion-denied': 'motion', assets: 'scene'}
const L = DemoLoader({start: startBtn, onError: (reason, text, raw) => showError(SDK_KIND[reason] || reason, raw, text)})
const models = L.task('models', 2)
const modelsLoaded = loadModels(f => models.progress(f)).then(() => models.done(), e => models.fail(e))
if (!DEBUG) L.track('engine', window.trakxrReady.then(t => t.slam()), 3, 'engine')

// Licence: the SDK (TrakXR.init in world-place.html) attaches the tracker Wasm to its session token and sets
// window.SLAM once the tracking Wasm is loaded.

let foxAngle = 0
const animate = dt => {
  if (mixer && anchor.visible) {
    mixer.update(dt)
    foxAngle += dt * FOX_SPEED
    const x = Math.cos(foxAngle) * FOX_PATH_R, z = -Math.sin(foxAngle) * FOX_PATH_R
    fox.position.x = foxShadow.position.x = x
    fox.position.z = foxShadow.position.z = z
    fox.rotation.y = foxShadow.rotation.z = foxAngle + Math.PI // fox faces +z; walk counter-clockwise seen from above
  }
  if (pop.userData.t !== undefined) {
    const t = Math.min(1, (pop.userData.t += dt) / 0.35)
    const k = 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2) // ease-out with a small overshoot
    pop.scale.setScalar(Math.max(0.001, k))
    if (t === 1) delete pop.userData.t
  }
  if (reticle.visible) { // constant on-screen size, with a gentle pulse
    const k = RING_SCREEN_FRACTION * screenWidthAt(reticle.position) / (2 * RING_R)
    reticle.scale.setScalar(k * (1 + 0.06 * Math.sin(performance.now() / 250)))
  }
}

// ---------- tracking state and placement ----------
const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0) // the engine's floor is y = 0
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitPoint = new THREE.Vector3()
const SETTLE_S = 1.5 // tracking must be NORMAL this long before the ring shows
let camera = null, placed = false, running = false, lastHit = '-', ringHit = null
let tracking = DEBUG ? 'NORMAL' : '-', normalSince = DEBUG ? 0 : null, lostSince = 0, everNormal = DEBUG, gestureHintUntil = 0
let sessionStart = 0, modelsReadyAt = 0 // recording clocks: session start and when the diorama models finished loading

const setTracking = status => {
  if (status === tracking) return
  tracking = status
  if (REC) REC.event('tracking', status)
  if (status === 'NORMAL') { normalSince = performance.now() / 1000; everNormal = true } else { normalSince = null; lostSince = performance.now() / 1000 }
}
const settled = () => normalSince !== null && performance.now() / 1000 - normalSince >= SETTLE_S
const lost = () => everNormal && tracking !== 'NORMAL' && performance.now() / 1000 - lostSince > 0.7 // ignore short blips

const floorHit = (nx, ny) => { // normalized 0..1 screen coordinates
  ndc.set(nx * 2 - 1, -(ny * 2) + 1)
  ray.setFromCamera(ndc, camera)
  const p = ray.ray.intersectPlane(floor, hitPoint)
  return p && p.distanceTo(ray.ray.origin) < 12 ? p : null
}

// What the finger is on: the engine's hit test (the real floor, table, bed or other flat surface its map shows, else
// its ground plane y = 0, same as floorHit). The type only goes to the log. The debug path has no engine: y = 0.
const hitAt = (nx, ny) => {
  const xr = !DEBUG && window.SLAM && SLAM.XrController
  const hit = xr && xr.hitTest ? xr.hitTest(nx, ny) : null
  if (!hit) {
    const p = floorHit(nx, ny)
    return p && {p: p.clone(), type: 'ground'}
  }
  const p = new THREE.Vector3(hit.position.x, hit.position.y, hit.position.z)
  return p.distanceTo(camera.position) < 12 ? {p, type: hit.type, distance: hit.distance} : null
}

// Where a world point lands on the view, 0..1, for the recording's screen field.
const screenOf = p => {
  if (!p || !camera) return null
  camera.updateMatrixWorld()
  const s = p.clone().project(camera)
  return [(s.x + 1) / 2, (1 - s.y) / 2]
}

const placeAt = p => { // first placement and every move: size from the distance, pinch factor kept on top
  anchor.position.copy(p)
  camera.updateMatrixWorld()
  baseScale = THREE.MathUtils.clamp(SCENE_SCREEN_FRACTION * screenWidthAt(anchor.position) / sceneDiameter(),
    SCENE_SCALE_MIN, SCENE_SCALE_MAX)
  applyScale()
  if (!placed) {
    placed = true; anchor.visible = true; reticle.visible = false
    pop.userData.t = 0; pop.scale.setScalar(0.001)
    gestureHintUntil = performance.now() + 4000
    resetBtn.classList.remove('hidden')
  }
}

const onTap = (nx, ny, touchMs = 0) => {
  if (!camera || failed) return
  // The first placement puts the scene exactly where the ring is shown, wherever the finger lands. No ring yet means
  // the tap does nothing and nothing is queued, so the scan hint stays. Later taps move the scene to the finger.
  if (!placed) {
    if (!reticle.visible) return
    const p = reticle.position.clone()
    const type = ringHit ? ringHit.type : 'ring'
    const distance = ringHit && ringHit.distance !== undefined ? ringHit.distance : p.distanceTo(camera.position)
    if (REC) REC.tap(nx, ny, {p, type, distance}, camera,
      {touchMs: +touchMs.toFixed(1), queued: false, modelsReadyMs: modelsReadyAt || null,
       placed: p.toArray(), placedType: type, placedScreen: screenOf(p)})
    console.log(`[world-place] first tap -> ring ${type} y ${p.y.toFixed(3)}` + (distance ? ` at ${distance.toFixed(2)}` : ''))
    lastHit = type
    placeAt(p)
    return
  }
  const hit = hitAt(nx, ny)
  if (REC) REC.tap(nx, ny, hit, camera,
    {touchMs: +touchMs.toFixed(1), queued: false, modelsReadyMs: modelsReadyAt || null,
     placed: hit ? hit.p.toArray() : null, placedType: hit ? hit.type : null, placedScreen: hit ? screenOf(hit.p) : null})
  if (!hit) return
  console.log(`[world-place] tap ${nx.toFixed(3)} ${ny.toFixed(3)} -> ${hit.type} y ${hit.p.y.toFixed(3)}` +
    (hit.distance ? ` at ${hit.distance.toFixed(2)}` : ''))
  lastHit = hit.type
  placeAt(hit.p)
}
modelsLoaded.then(() => {
  modelsReadyAt = performance.now() - sessionStart
  if (REC) REC.event('models', {readyMs: +modelsReadyAt.toFixed(1)})
})

// Called every frame: the ring, the hint sequence and the developer status line.
const updateUi = () => {
  if (!placed && camera) {
    const hit = modelsReady && settled() ? hitAt(0.5, 0.5) : null
    const p = hit && hit.p
    reticle.visible = !!p
    ringHit = hit
    if (p) {
      reticle.position.copy(p)
      if (AUTOPLACE) placeAt(p)
    }
  }
  if (failed || !running) setHint(null)
  else if (lost()) setHint('lost')
  else if (placed) setHint(performance.now() < gestureHintUntil ? 'gestures' : null)
  else setHint(reticle.visible ? 'tap' : 'scan')
  if (SHOW_HUD) {
    const w = placed ? sceneDiameter() * anchor.scale.x / screenWidthAt(anchor.position) : 0
    devLog(`${DEBUG ? `debug (no camera) · depth ${(-camPoint.copy(placed ? anchor.position : reticle.position).applyMatrix4(camera.matrixWorldInverse).z).toFixed(2)}` : 'tracking ' + tracking}` +
      (placed ? `\nbase ${baseScale.toFixed(2)} × pinch ${userScale.toFixed(2)} · forest ${(w * 100).toFixed(0)}% of screen width · on ${lastHit}` : ''))
  }
}

// ---------- gestures ----------
const pointers = new Map()
let tapStart = null, twoStart = null
const twoFingers = () => {
  const [a, b] = [...pointers.values()]
  return {dist: Math.hypot(b.x - a.x, b.y - a.y), angle: Math.atan2(b.y - a.y, b.x - a.x)}
}
cam.addEventListener('pointerdown', e => {
  pointers.set(e.pointerId, {x: e.clientX, y: e.clientY})
  if (pointers.size === 1) tapStart = {id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now()}
  else {
    tapStart = null
    if (pointers.size === 2) twoStart = {...twoFingers(), scale: userScale, rot: anchor.rotation.y}
  }
})
cam.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) return
  pointers.set(e.pointerId, {x: e.clientX, y: e.clientY})
  if (tapStart && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) > 14) tapStart = null
  if (twoStart && pointers.size === 2 && placed) {
    const {dist, angle} = twoFingers()
    userScale = THREE.MathUtils.clamp(twoStart.scale * dist / twoStart.dist, USER_SCALE_MIN, USER_SCALE_MAX); applyScale()
    anchor.rotation.y = twoStart.rot - (angle - twoStart.angle) // clockwise twist on screen turns the scene clockwise
  }
})
const pointerEnd = e => {
  if (tapStart && tapStart.id === e.pointerId && performance.now() - tapStart.t < 500) {
    const touchMs = sessionStart ? tapStart.t - sessionStart : performance.now()
    onTap(e.clientX / innerWidth, e.clientY / innerHeight, touchMs)
  }
  tapStart = null
  pointers.delete(e.pointerId)
  if (pointers.size < 2) twoStart = null
}
cam.addEventListener('pointerup', pointerEnd)
cam.addEventListener('pointercancel', e => { tapStart = null; pointerEnd(e) })
cam.addEventListener('wheel', e => { // desktop: wheel scales, shift+wheel rotates
  if (!placed) return
  e.preventDefault()
  if (e.shiftKey) anchor.rotation.y += e.deltaY * 0.003
  else { userScale = THREE.MathUtils.clamp(userScale * Math.exp(-e.deltaY * 0.0015), USER_SCALE_MIN, USER_SCALE_MAX); applyScale() }
}, {passive: false})

const unplace = () => {
  placed = false; anchor.visible = false
  userScale = 1; anchor.rotation.y = 0 // the next placement sets the distance-based size again
  resetBtn.classList.add('hidden')
}

// Small read-only hook so headless checks can see where the scene actually landed.
window.__worldPlace = {
  get placed() { return placed },
  get anchorPos() { return anchor.position.toArray() },
  get reticleVisible() { return reticle.visible },
  get reticlePos() { return reticle.position.toArray() },
}

const addContent = scene => {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x556644, 2.2))
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(1.5, 3, 2)
  scene.add(sun, reticle, anchor)
}

// ---------- engine path (same calls as demo-world.js) ----------
const sceneModule = () => {
  let last = 0
  return {
    name: 'diorama',
    onStart: () => {
      const xr = SLAM.Threejs.xrScene()
      camera = xr.camera
      addContent(xr.scene)
      camera.position.set(0, 2, 0)
      SLAM.XrController.updateCameraProjectionMatrix({origin: camera.position, facing: camera.quaternion})
      if (REC) REC.start({engine: 'SLAM ' + (SLAM.version ? SLAM.version() : '?')})
      sessionStart = performance.now()
    },
    onCameraStatusChange: ({status, reason}) => {
      devLog('camera ' + status + (reason ? ' ' + reason : ''))
      if (status !== 'failed') return
      showError(reason === 'DENY_CAMERA' ? 'denied' : reason === 'NO_CAMERA' ? 'nocamera' : 'camera', reason)
    },
    onException: e => showError(errorKind(e), e),
    onUpdate: ({processCpuResult}) => {
      const r = processCpuResult && processCpuResult.reality
      if (r && r.trackingStatus) setTracking(r.trackingStatus)
      if (REC) REC.frame(tracking, camera)
      const now = performance.now() / 1000, dt = last ? Math.min(0.1, now - last) : 0
      last = now
      animate(dt)
      updateUi()
    },
  }
}

const startEngine = async () => {
  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return showError('unsupported')
  if (!window.SLAM) return void window.addEventListener('slamloaded', startEngine, {once: true})
  try {
    // Nothing awaited before run (the loader made sure the engine is in): the camera is asked for inside the tap.
    SLAM.addCameraPipelineModules([
      SLAM.FullWindowCanvas.pipelineModule(),
      SLAM.GlTextureRenderer.pipelineModule(),
      SLAM.Threejs.pipelineModule(),
      SLAM.XrController.pipelineModule(),
      sceneModule(),
    ])
    SLAM.run({canvas: cam})
  } catch (e) { showError(errorKind(e), e) }
}

// ---------- debug path: no engine, fixed camera pose over a plain floor ----------
const runDebug = () => {
  const renderer = new THREE.WebGLRenderer({canvas: cam, antialias: true})
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x9a958c)
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(40, 40),
    new THREE.MeshLambertMaterial({color: 0xb9b2a6}))
  floorMesh.rotation.x = -Math.PI / 2; floorMesh.position.y = -0.001
  scene.add(floorMesh, new THREE.GridHelper(40, 80, 0xa59d90, 0xa59d90))
  camera = new THREE.PerspectiveCamera(60, 1, 0.01, 100)
  // standing, phone tilted down at the floor; ?dist=<n> moves the camera along the same line of sight (default 2.0)
  const target = new THREE.Vector3(0, 0, -0.25), dir = new THREE.Vector3(0, 1.45, 1.65).normalize()
  camera.position.copy(target).addScaledVector(dir, Number(q.get('dist')) || 2.0); camera.lookAt(target)
  addContent(scene)
  let last = performance.now()
  const frame = now => {
    const w = innerWidth, h = innerHeight
    if (cam.width !== Math.round(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix() }
    animate(Math.min(0.1, (now - last) / 1000)); last = now
    updateUi()
    renderer.render(scene, camera)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}

// ---------- start, retry, reset ----------
const go = () => {
  running = true
  startScreen.classList.add('fade')
  setTimeout(() => startScreen.classList.add('hidden'), 400)
  if (DEBUG) return runDebug()
  L.started()
  startEngine()
}
retryBtn.onclick = () => {
  // Camera trouble: run again in this tap. Anything that failed to load: a fresh page.
  if (!['denied', 'camera', 'motion', 'other'].includes(failed) || !window.SLAM) return location.reload()
  failed = null
  errorScreen.classList.add('hidden')
  try { SLAM.stop(); SLAM.clearCameraPipelineModules() } catch (e) { console.warn('[world-place] stop', e) }
  L.reset(); L.started()
  startEngine()
}
resetBtn.onclick = () => {
  if (!DEBUG) SLAM.XrController.recenter()
  if (REC) REC.event('reset')
  unplace()
}
startBtn.onclick = go
if (DEBUG || q.get('autostart') === '1') L.ready.then(go)
