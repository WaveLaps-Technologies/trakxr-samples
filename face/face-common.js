// Copyright 2026 Wavelaps. All rights reserved.
// Proprietary and confidential: use only with a valid TrakXR licence key.
// No copying, reverse-engineering, or use to build or benchmark a competing product. See LICENSE.
// Shared code of the face sample pages: front camera, mirrored full-screen view, licence check and face tracker start,
// the three.js set-up that lines up with the camera picture, and small helpers for the face mesh, head pose and
// expressions. Each page only adds its own effect (setup + onFrame).
//
// Two three.js cameras draw over the video, on one canvas that covers exactly the video picture:
//   flat   OrthographicCamera(0, 1, 0, 1): x, y of result.landmarks (0..1 across the frame, y down) used as they are.
//          For things stuck to the face surface (paint, stickers on a landmark).
//   pose   PerspectiveCamera(63 deg vertical, video aspect, at the origin looking down -z): the head-pose matrix
//          (headPose: true, 4x4 column-major, cm) put on a Group places anything modelled in canonical face cm
//          (assets/canonical-face.obj space) on the head. For 3D things (glasses, hats) and occluders.
// The view is mirrored with CSS (selfie view), never by changing the matrices.
/* global THREE */
const q = new URLSearchParams(location.search)
const $ = id => document.getElementById(id)
export const params = q
export const stats = window.faceSample = {state: 'intro', frames: 0, framesWithFace: 0, maxFacesSeen: 0, facesNow: 0,
  engine: '', delegate: '', error: null, errorCode: null, cameraOpens: 0, fps: 0}

function setStatus(text) { const s = $('status'); if (s) { s.textContent = text; s.style.display = text ? '' : 'none' } }
function showError(text, code) {
  stats.state = 'error'; stats.error = text; stats.errorCode = code || null
  setStatus(''); $('intro').style.display = 'none'; $('error-text').textContent = text; $('error').style.display = 'flex'
}
// What each SDK refusal means for the person holding the phone (code is e.code from createFaceSession)
const WHY = {
  'no-key': 'No licence key: put your API key in this page (apiKey).',
  'licence-refused': 'The licence key was refused for this website (wrong site, ended or switched off).',
  'no-product': 'Face tracking is not switched on for this licence key.',
  'unsupported': 'Face effects do not work on this device or browser.',
  'network': 'Could not reach the licence server. Check the connection, then tap Retry.',
}

/**
 * Starts the page. createFaceSession: from '@wavelaps/trakxr-sdk/face'. apiKey: the key (in code, never in the page link).
 * faceOptions: extra session options (expressions, headPose, maxFaces). setup(view) once the session runs;
 * onFrame(result, view) on every camera frame, before drawing. view: {THREE scenes and cameras, session, video}.
 */
export function startFace({createFaceSession, apiKey, server, faceOptions = {}, setup, onFrame}) {
  // a test harness may set window.TRAKXR_TEST = {apiKey, server, delegate} before the page loads
  const test = window.TRAKXR_TEST || {}
  const key = test.apiKey !== undefined ? test.apiKey : apiKey
  const start = async () => {
    $('intro').style.display = 'none'
    if (!key || key === 'YOUR_API_KEY')
      return showError('Put your TrakXR API key in this page first (API_KEY at the top of the script). Keys come from the TrakXR console.', 'no-key')
    let stream = null
    try {
      stats.state = 'camera'; setStatus('Starting the camera…')
      const video = $('vid')
      try {
        stream = await navigator.mediaDevices.getUserMedia({audio: false,
          video: {facingMode: 'user', width: {ideal: 1280}, height: {ideal: 720}}})
      } catch (e) { return showError('The camera is blocked. Allow the camera for this site, then tap Retry.', 'camera') }
      stats.cameraOpens++
      video.srcObject = stream
      await video.play()

      stats.state = 'licence'; setStatus('Checking the licence and loading face tracking…')
      let session
      try {
        session = await createFaceSession({apiKey: key, server: test.server || server, engine: 'trakxr',
          delegate: test.delegate || q.get('delegate') || undefined, maxFaces: 2, ...faceOptions})
      } catch (e) {
        stream.getTracks().forEach(t => t.stop())
        return showError(WHY[e.code] || ('Face tracking could not start: ' + (e.message || e)), e.code || 'start')
      }
      stats.session = session; stats.engine = session.engine; stats.delegate = session.delegate
      const view = makeView(video, session)
      if (setup) await setup(view)
      stats.state = 'running'; setStatus('')
      addEventListener('pagehide', () => { session.dispose(); stream.getTracks().forEach(t => t.stop()) })

      let n = 0, t0 = performance.now()
      const frame = () => {
        const r = session.detect(video, performance.now())
        const faces = r.landmarks.length
        stats.frames++; stats.facesNow = faces
        if (faces) stats.framesWithFace++
        stats.maxFacesSeen = Math.max(stats.maxFacesSeen, faces)
        if (onFrame) onFrame(r, view)
        view.render()
        n++
        const now = performance.now()
        if (now - t0 > 1000) { stats.fps = Math.round(n * 10000 / (now - t0)) / 10; n = 0; t0 = now }
        const hud = $('hud')
        if (hud && document.documentElement.classList.contains('debug'))
          hud.textContent = `${session.engine}/${session.delegate}  faces ${faces}  ${stats.fps} fps\n${view.hudExtra || ''}`
        next()
      }
      const next = () => video.requestVideoFrameCallback ? video.requestVideoFrameCallback(frame) : requestAnimationFrame(frame)
      next()
    } catch (e) { if (stream) stream.getTracks().forEach(t => t.stop()); showError('Something went wrong: ' + (e.message || e), 'page') }
  }
  if (q.get('debug') === '1') document.documentElement.classList.add('debug')
  $('start').onclick = start
  $('retry').onclick = () => location.reload()
  if (q.get('autostart') === '1') start()
}

function makeView(video, session) {
  const box = $('box'), canvas = $('gl')
  const renderer = new THREE.WebGLRenderer({canvas, alpha: true, antialias: true, preserveDrawingBuffer: q.get('debug') === '1'})
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.autoClear = false
  const aspect = () => video.videoWidth / video.videoHeight
  const flat = {scene: new THREE.Scene(), camera: new THREE.OrthographicCamera(0, 1, 0, 1, -10, 10)}
  const pose = {scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(63, aspect(), 1, 10000)}
  pose.scene.add(new THREE.HemisphereLight(0xffffff, 0x444466, 2.2))
  const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(0, 50, 100); pose.scene.add(sun)
  // The canvas covers exactly the video picture; the picture covers the screen (cut at the sides or top and bottom)
  const fit = () => {
    const a = aspect(), w = Math.max(innerWidth, innerHeight * a)
    box.style.width = w + 'px'; box.style.height = w / a + 'px'
    renderer.setSize(w, w / a, false)
    pose.camera.aspect = a; pose.camera.updateProjectionMatrix()
  }
  fit(); addEventListener('resize', fit); video.addEventListener('resize', fit)
  if (q.get('mirror') !== '0') box.classList.add('mirror')
  return {THREE, renderer, flat, pose, session, video, fit,
    render() { renderer.clear(); renderer.render(pose.scene, pose.camera); renderer.clearDepth(); renderer.render(flat.scene, flat.camera) }}
}

// A face-surface mesh in the flat scene: positions = result.landmarks[i] 0..467, UVs and triangles from the SDK's faceMesh.
export function makeFaceSurface(faceMesh, material) {
  const {triangles, uvs, uvCount} = faceMesh
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(uvCount * 3), 3).setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geo.setIndex(new THREE.BufferAttribute(triangles, 1))
  const mesh = new THREE.Mesh(geo, material); mesh.frustumCulled = false; mesh.visible = false
  mesh.update = pts => {   // pts: result.landmarks[i], or undefined to hide
    mesh.visible = !!pts
    if (!pts) return
    const p = geo.attributes.position
    for (let k = 0; k < uvCount; k++) p.setXYZ(k, pts[k].x, pts[k].y, -pts[k].z)
    p.needsUpdate = true
  }
  return mesh
}

// A Group in the pose scene that follows result.headMatrices[i]: model children in canonical face cm.
export function makeHeadGroup() {
  const g = new THREE.Group(); g.matrixAutoUpdate = false; g.visible = false
  g.update = m => { g.visible = !!m; if (m) { g.matrix.fromArray(m); g.matrixWorldNeedsUpdate = true } }
  return g
}

// The developer kit (assets/): canonical positions, regions and anchors
export async function loadLandmarkKit() { return (await fetch(new URL('./assets/face-landmarks.json', import.meta.url))).json() }

// Occluders for a head group: the canonical face mesh and the head ellipsoid, depth only (hide what is behind the head).
// head: 'head-occluder.obj' (glasses, earrings) or 'head-occluder-hat.obj' (hats, crowns: also fills the skull top)
export async function makeOccluders(faceMesh, kit, head = 'head-occluder.obj') {
  const depthOnly = new THREE.MeshBasicMaterial({colorWrite: false, side: THREE.DoubleSide})
  const face = new THREE.BufferGeometry()
  face.setAttribute('position', new THREE.BufferAttribute(new Float32Array(kit.canonical), 3))
  face.setIndex(new THREE.BufferAttribute(faceMesh.triangles, 1))
  const objText = await (await fetch(new URL('./assets/' + head, import.meta.url))).text()
  const v = [], f = []
  for (const l of objText.split('\n')) {
    const p = l.trim().split(/\s+/)
    if (p[0] === 'v') v.push(+p[1], +p[2], +p[3]); else if (p[0] === 'f') f.push(+p[1] - 1, +p[2] - 1, +p[3] - 1)
  }
  const skull = new THREE.BufferGeometry()
  skull.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); skull.setIndex(f)
  return [face, skull].map(geo => { const m = new THREE.Mesh(geo, depthOnly); m.renderOrder = -1; return m })
}

// One expression score by name (0..1) for face i; 0 when expressions are not there (yet) for that face
export function score(result, i, name) {
  const b = result.blendshapes[i]
  const c = b && b.categories.find(c => c.categoryName === name)
  return c ? c.score : 0
}
