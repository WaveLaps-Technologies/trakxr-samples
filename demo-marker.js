// Copyright 2026 Wavelaps. All rights reserved.
// Proprietary and confidential: use only with a valid TrakXR licence key.
// No copying, reverse-engineering, or use to build or benchmark a competing product. See LICENSE.
// Marker video demo: a video plays on the tracked poster, upright and filling it (the video keeps its own shape,
// fitted inside and centred). Default: target skylark with its video assets/skylark.mp4.
// Start: the tap that starts the camera also unlocks the video (muted, inline, as iPhone Safari requires).
// Found: the video fades in on the poster (first find only) and plays; a tap turns the sound on. Lost: it hides at once
// (as the outline on ../ours.html clears) and pauses; found again: it shows at once and goes on from there.
// The tracker is the same Rust/Wasm marker tracker as ../ours.html. Its pose is the marker in the camera frame,
// row major, camera axes x right, y up, z forward; marker frame x right, y up, one marker height per unit.
// On screen: a start screen, one hint line and a camera error with Retry. The tracker HUD and notes show only with ?debug=1.
// URL options (plus common.js's): ?m=<target> (default skylark), ?video=<url> (default assets/skylark.mp4), ?debug=1.
//
// Where the poster is, for any target and with no per-target numbers:
//  - The poster is the target picture, image-targets/<name>_luminance.jpg (the picture the image alignment matches to
//    the whole target). A .mkt trained from a stretched copy of it is
//    given to the tracker with its true shape (MarkerAlign.unstretch), so the pose is the poster's real pose. In the
//    pose frame (one unit = the poster's picture height) the poster is then w = mkt width / mkt height wide, 1 high.
//  - The .json's isRotated says the picture is stored turned a quarter clockwise: upright, the poster's up is the
//    picture's +x (image-targets/skylark_horizontal.jpg is the stored target turned a quarter anticlockwise),
//    so the plane turns -90 degrees about the poster's normal.
(() => {
  const M = window.Marker
  const q = M.q
  const VIDEO_URL = q.get('video') || './assets/skylark.mp4'
  window.__slamRec = true
  window.__slamRecChunks = []

  let mk = null, align = null, lastShown = false, tracked = false, target = null
  let anchor = null, plane = null, fade = 0, video = null, videoReady = false
  const clock = new THREE.Clock()
  // The tracker Wasm loads with the page so its licence check (lib/licence.js) runs before Start.
  const mkReady = window.trakxrReady.then(t => t.loadMarker())  // the SDK attaches it to the licence
  mkReady.catch(() => {})
  const $ = id => document.getElementById(id)
  const hint = text => { if (text) $('hint').textContent = text; $('hint').classList.toggle('on', !!text) }
  const showError = text => { hint(''); $('error-text').textContent = text; $('error').style.display = 'flex' }
  const cameraError = {DENY_CAMERA: 'Camera access is blocked. Allow it and retry.', NO_CAMERA: 'No camera was found.'}
  const trackedHint = () => (video && video.muted ? 'Tap for sound' : '')

  // Tracker pose to three.js: flip z on the camera side (three.js cameras look down -z) and, if that leaves a
  // mirror, on the marker side too, so the marker's local +z points out of the poster towards the viewer.
  const flipZ = new THREE.Matrix4().makeScale(1, 1, -1)
  const poseMatrix = new THREE.Matrix4()
  const setAnchor = pose => {
    poseMatrix.set(...pose).premultiply(flipZ)
    if (poseMatrix.determinant() < 0) poseMatrix.multiply(flipZ)
    poseMatrix.decompose(anchor.position, anchor.quaternion, anchor.scale)
  }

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

  // The poster as people see it (see the top of this file): target.w x target.h in the pose frame, turned upright.
  // The video keeps its own shape and fits inside, centred.
  const fitPlane = () => {
    const w = target.rotated ? target.h : target.w, h = target.rotated ? target.w : target.h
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
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat)
    if (target.rotated) mesh.rotation.z = -Math.PI / 2
    return mesh
  }

  // Once per frame: show or hide with the tracker (a miss hides at once; only the first find fades in), play or pause.
  const tick = () => {
    const dt = Math.min(clock.getDelta(), 0.1)
    if (!anchor) return
    if (lastShown !== tracked) {
      tracked = lastShown
      hint(tracked ? trackedHint() : 'Find the poster again')
      if (tracked) video.play().catch(() => {})
      else video.pause()
    }
    anchor.visible = tracked && videoReady
    if (anchor.visible) fade = Math.min(1, fade + dt / 0.3)
    plane.material.opacity = fade * fade * (3 - 2 * fade)
  }

  const onTap = () => {
    if (!tracked || !video.muted) return
    video.muted = false
    video.play().catch(() => {})
    hint(trackedHint())
  }

  const quat = m => {
    const t = m[0] + m[5] + m[10]
    if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [s / 4, (m[9] - m[6]) / s, (m[2] - m[8]) / s, (m[4] - m[1]) / s] }
    if (m[0] > m[5] && m[0] > m[10]) { const s = Math.sqrt(1 + m[0] - m[5] - m[10]) * 2; return [(m[9] - m[6]) / s, s / 4, (m[1] + m[4]) / s, (m[2] + m[8]) / s] }
    if (m[5] > m[10]) { const s = Math.sqrt(1 + m[5] - m[0] - m[10]) * 2; return [(m[2] - m[8]) / s, (m[1] + m[4]) / s, s / 4, (m[6] + m[9]) / s] }
    const s = Math.sqrt(1 + m[10] - m[0] - m[5]) * 2; return [(m[4] - m[1]) / s, (m[2] + m[8]) / s, (m[6] + m[9]) / s, s / 4]
  }

  // Live log extra columns, after common.js's [ms, state, x, y, z, qw, qx, qy, qz, scale, fps, trackerMs].
  const EXTRA = ['status', 'localInliers', 'globalInliers', 'set (1 orb, 2 gorb, 0 none)', 'keypoints',
    'alignment (0 not tried, 1 from tracker pose, 2 from last aligned picture, 3 kept by alignment alone, -1 rejected)', 'alignment score (zncc)',
    'grabMs', 'alignMs', 'phone rotation of the feature record qw', 'qx', 'qy', 'qz',
    'screen turn of the feature record (0, 90, -90, 180 degrees; the pose is in the frame of the picture on screen)']
  const sha256 = async bytes => {
    try { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('') } catch (e) { return null }
  }
  // The tracker's files as loaded: .mkt name and sha256, wasm sha256 (filled in by run() before the camera starts).
  const files = {mkt: '', mktSha256: null, wasmSha256: null}

  const markerModule = targetName => ({
    name: 'marker',
    onStart: ({videoWidth, videoHeight}) => {
      align.setVideo(videoWidth, videoHeight)
      M.start({engine: 'SLAM ' + SLAM.version() + ' loader+detector, marker_core.wasm tracker', target: `image-targets/${files.mkt}`,
        mktSha256: files.mktSha256, wasmSha256: files.wasmSha256, extra: EXTRA})
      M.setState('SCANNING')
    },
    onVideoSizeChange: ({videoWidth, videoHeight}) => align.setVideo(videoWidth, videoHeight),
    onUpdate: args => {
      const chunks = window.__slamRecChunks
      if (!chunks.length) return
      const record = chunks[chunks.length - 1]
      window.__slamRecChunks = []
      const t0 = M.now()
      const hits = align.locate(record, args)  // tracker plus image alignment, as on ours.html
      const ms = M.now() - t0
      const hit = hits.find(h => h.shown) || null
      if (hit && !lastShown) { M.setState('FOUND'); M.event('imagefound', hit.name) }
      if (!hit && lastShown) { M.setState('LOST'); M.event('imagelost') }
      lastShown = !!hit
      if (hit && anchor) setAnchor(hit.pose)
      const best = hit || hits[0]
      M.stats.extra = align.stats() + (best ? ` ${best.name.split('/')[1]} st ${best.status} inl ${best.localInliers}/${best.globalInliers}` : '')
      const rv = new DataView(record.buffer, record.byteOffset), r5 = v => +v.toFixed(5)
      M.frame(!!hit, hit && [hit.pose[3], hit.pose[7], hit.pose[11]], hit ? quat(hit.pose) : null, hit ? hit.height : 0, ms,
        [...(best ? [best.status, best.localInliers, best.globalInliers, best.name.endsWith('/orb') ? 1 : 2] : [0, 0, 0, 0]), mk.keypoints(),
          mk.refined || 0, r5(mk.refineScore()), +mk.lastGrabMs.toFixed(2), +mk.lastAlignMs.toFixed(2), ...[16, 20, 24, 28].map(o => r5(rv.getFloat32(o, true))), align.turn])
    },
    onCameraStatusChange: ({status, reason}) => {
      M.note('camera ' + status + (reason ? ' ' + reason : ''))
      if (status === 'failed') { L.hide(); showError(cameraError[reason] || 'The camera could not start.') }
    },
    onException: e => M.note('EXC ' + (e && e.message || e)),
  })

  const sceneModule = () => ({
    name: 'demo-video',
    onStart: ({canvas}) => {
      const {camera} = SLAM.Threejs.xrScene()
      // The marker pose is relative to the camera, so the video hangs off the camera.
      anchor = new THREE.Group()
      anchor.visible = false
      camera.add(anchor)
      plane = buildPlane()
      anchor.add(plane)
      if (videoReady) fitPlane()
      canvas.addEventListener('click', onTap)
      // For headless checks: what is on screen now, and the plane's corners on screen (css pixels, tl tr br bl).
      const corner = new THREE.Vector3()
      window.__demoVideo = {anchor, target, now: () => ({tracked, fade, videoReady, playing: !video.paused, muted: video.muted,
        time: +video.currentTime.toFixed(2), size: [video.videoWidth, video.videoHeight], plane: plane.scale.toArray()}),
        screenCorners: () => {
          camera.updateMatrixWorld(true)
          return [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]].map(([x, y]) => {
            corner.set(x, y, 0).applyMatrix4(plane.matrixWorld).project(camera)
            return [+((corner.x + 1) / 2 * canvas.clientWidth).toFixed(1), +((1 - corner.y) / 2 * canvas.clientHeight).toFixed(1)]
          })
        }}
    },
    onUpdate: tick,
  })

  // Everything before the camera loads with the page (loader.js shows it on Start), so the Start tap goes straight to
  // SLAM.run: the camera is asked for inside the tap, and Start never waits silently.
  const L = DemoLoader({start: $('start'), onError: (reason, text) => showError(text)})
  let targetName = ''
  const prepare = async () => {
    mk = await mkReady
    targetName = (q.get('m') || 'skylark').replace(/[^a-zA-Z0-9_-]/g, '')
    const picture = await new Promise(resolve => {
      const img = new Image()
      img.onload = () => resolve([img.naturalWidth, img.naturalHeight])
      img.onerror = () => resolve([0, 0])
      img.src = `./image-targets/${targetName}_luminance.jpg`
    })
    // ?mkt=old tracks the previous build of the target, ./image-targets/<name>.mkt.stretched-old.
    files.mkt = `${targetName}.mkt${q.get('mkt') === 'old' ? '.stretched-old' : ''}`
    const {MarkerAlign} = await window.trakxrReady
    const wasmHash = window.trakxrReady.then(t => t.wasm('marker_core.wasm')).then(sha256, () => null)
    const mktRes = await fetch(`./image-targets/${files.mkt}`)
    if (!mktRes.ok) throw Object.assign(new Error(`${files.mkt}: http ${mktRes.status}`), {trakxrReason: 'no-target'})
    const raw = new Uint8Array(await mktRes.arrayBuffer())
    files.mktSha256 = await sha256(raw)
    files.wasmSha256 = await wasmHash
    const mkt = MarkerAlign.unstretch(raw, picture[0], picture[1])
    const sets = mk.addTarget(targetName, mkt.bytes)
    if (sets <= 0) throw Object.assign(new Error('target load failed'), {trakxrReason: 'no-target'})
    align = MarkerAlign.create(mk, targetName, './image-targets/')
    await align.loadTemplate()
    const info = await fetch(`./image-targets/${targetName}.json`).then(r => (r.ok ? r.json() : {}), () => ({}))
    target = {rotated: !!(info.properties && info.properties.isRotated), w: mkt.w / mkt.h, h: 1, picture,
      mkt: [mkt.stretchedW || mkt.w, mkt.h, mkt.w]}
    M.note('poster ' + JSON.stringify(target))
    await (await window.trakxrReady).slam()
    await SLAM.loadChunk('slam')
  }
  const run = () => {
    $('intro').style.display = 'none'
    hint('Point at the poster')
    L.started()
    SLAM.addCameraPipelineModules([
      SLAM.FullWindowCanvas.pipelineModule(),
      SLAM.GlTextureRenderer.pipelineModule(),
      SLAM.Threejs.pipelineModule(),
      SLAM.XrController.pipelineModule(),
      markerModule(targetName),
      sceneModule(),
    ])
    SLAM.run({canvas: $('cam')})
  }
  const engine = L.task('engine', 3)
  mkReady.then(() => engine.progress(0.5), () => {})
  const ready = prepare().then(() => engine.done())
  ready.catch(e => { M.note('load failed: ' + (e && e.message || e)); engine.fail(e, (e && e.trakxrReason) || 'engine') })
  const go = () => {
    if (!video) video = makeVideo()  // inside the tap
    try { run() } catch (e) { M.note('start failed: ' + (e && e.message || e)); showError('The demo could not start. Tap Retry.') }
  }
  // The picture to show on a screen: the upright copy <name>_horizontal.jpg of a target stored turned, else <name>_original.jpg.
  {
    const name = (q.get('m') || 'skylark').replace(/[^a-zA-Z0-9_-]/g, '')
    fetch(`./image-targets/${name}.json`).then(r => (r.ok ? r.json() : {}), () => ({})).then(info => {
      const rotated = !!(info.properties && info.properties.isRotated)
      $('poster').href = `./image-targets/${name}_${rotated ? 'horizontal' : 'original'}.jpg`
    })
  }
  $('start').onclick = go
  $('retry').onclick = () => {
    const u = new URL(location.href)
    u.searchParams.set('autostart', '1')
    location.replace(u)
  }
  if (M.autostart) L.ready.then(go)
})()
