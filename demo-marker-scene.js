// Copyright 2026 Wavelaps. All rights reserved.
// Proprietary and confidential: use only with a valid TrakXR licence key.
// No copying, reverse-engineering, or use to build or benchmark a competing product. See LICENSE.
// Marker business card demo: an AR business card lies flat on the tracked poster, facing the viewer.
// First find: the card scales and fades in, then three round buttons (Call, Email, Website) pop out above it; after
// that the card floats gently just off the poster. Tap a button: tel:, mailto: or the website (new tab).
// Lost: it hides at once. Found again: it shows at once as it was.
// Tracking: a marker session of @wavelaps/trakxr-sdk, drawn with three.js through the SDK's adapter (attachThree).
// On screen: a start screen, one hint line and a camera error with Retry. The tracker HUD and notes show only with ?debug=1.
// URL options (plus common.js's): ?m=<target> (default skylark), ?name= ?title= ?phone= ?email= ?site= ?company=
// ?tagline= (the card's text; defaults in CARD below), ?debug=1.
//
// The poster is upright in the adapter's group, target.width x target.height around its centre, for any target and with
// no per-target numbers. The card and buttons are laid out in that rectangle, sized from it (about 80 percent), lying in
// its plane with +z towards the viewer.
import {Marker as M} from './common.js'
import {createLoader} from './loader.js'

const API_KEY = 'YOUR_API_KEY'  // your key from the TrakXR console, with marker tracking switched on

// The card's content. Sample data only; every field can be replaced by the URL option of the same name.
const CARD = {
  company: 'TrakXR',
  name: 'Alex Morgan',
  title: 'Head of Experiences',
  tagline: 'Web AR that tracks the real world',
  phone: '+1 555 0100',
  email: 'alex@example.com',
  site: 'example.com',
}
const q = M.q
const TARGET = (q.get('m') || 'skylark').replace(/[^a-zA-Z0-9_-]/g, '')
for (const k of Object.keys(CARD)) if (q.get(k)) CARD[k] = q.get(k).slice(0, 80)
let tracked = false, wasTracked = false, target = null
let anchor = null, camera = null, card = null, cardMesh = null, shadow = null, buttons = [], layout = null
let introT = -1, introDone = false, idleT = 0, maxAniso = 1, warmUp = true
const clock = new THREE.Clock()
const $ = id => document.getElementById(id)
const hint = text => { if (text) $('hint').textContent = text; $('hint').classList.toggle('on', !!text) }
const showError = text => { hint(''); $('error-text').textContent = text; $('error').style.display = 'flex' }
const FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif'
const ACTIONS = [
  {id: 'call', label: 'Call', color: ['#34d399', '#059669'], href: () => 'tel:' + CARD.phone.replace(/[^+\d]/g, '')},
  {id: 'email', label: 'Email', color: ['#60a5fa', '#2563eb'], href: () => 'mailto:' + CARD.email},
  {id: 'site', label: 'Website', color: ['#a78bfa', '#7c3aed'], href: () => (/^https?:\/\//i.test(CARD.site) ? CARD.site : 'https://' + CARD.site)},
]

// Layout in the upright poster (W x H, centre at 0): a row of buttons above the card, the whole block inside about
// 84 percent of the poster. The card takes the rest, its shape kept between 1.4:1 and 2.2:1 (a business card is 1.75:1).
const makeLayout = () => {
  const W = target.width, H = target.height
  const bw = 0.84 * W, bh = 0.84 * H
  const rowK = 0.34  // button row (gap + button) per card height
  let ch = bh / (1 + rowK), cw = Math.min(bw, ch * 2.2)
  if (cw / ch < 1.4) ch = cw / 1.4
  const d = 0.26 * ch, gap = rowK * ch - d
  const blockH = ch + gap + d, cardY = -blockH / 2 + ch / 2
  const rowY = cardY + ch / 2 + gap + d / 2, step = Math.min(1.45 * d, cw / 3)
  return {W, H, cw, ch, cardY, d, rowY, step}
}

const texture = canvas => {
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = maxAniso
  return t
}
const roundRect = (g, x, y, w, h, r) => {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}
// Largest font size up to max at which text fits in width.
const fit = (g, text, weight, max, width) => {
  let size = max
  for (; size > 8; size *= 0.94) {
    g.font = `${weight} ${Math.round(size)}px ${FONT}`
    if (g.measureText(text).width <= width) break
  }
  return Math.round(size)
}

// The card face, drawn at about 2048 px across for crisp text on the phone.
const drawCard = (cw, ch) => {
  const PW = 2048, PH = Math.round(PW * ch / cw)
  const c = document.createElement('canvas')
  c.width = PW
  c.height = PH
  const g = c.getContext('2d')
  const r = PH * 0.07
  // Card: white with a deep indigo brand panel on the left.
  roundRect(g, 0, 0, PW, PH, r)
  g.save()
  g.clip()
  const bg = g.createLinearGradient(0, 0, PW, PH)
  bg.addColorStop(0, '#ffffff')
  bg.addColorStop(1, '#eef0f7')
  g.fillStyle = bg
  g.fillRect(0, 0, PW, PH)
  const panelW = Math.min(PW * 0.34, PH * 0.78)
  const pg = g.createLinearGradient(0, 0, panelW, PH)
  pg.addColorStop(0, '#312e81')
  pg.addColorStop(1, '#1e1b4b')
  g.fillStyle = pg
  g.fillRect(0, 0, panelW, PH)
  // Soft rings in the panel.
  g.strokeStyle = 'rgba(255,255,255,0.07)'
  g.lineWidth = PH * 0.02
  for (let i = 1; i <= 3; i++) { g.beginPath(); g.arc(panelW * 0.1, PH * 1.02, PH * 0.28 * i, 0, Math.PI * 2); g.stroke() }
  // Gold accent bar along the panel edge.
  g.fillStyle = '#f0b43a'
  g.fillRect(panelW - PH * 0.018, 0, PH * 0.018, PH)
  g.restore()
  // Logo: a gold rounded mark with a white T, the company name under it.
  const lm = Math.min(panelW * 0.42, PH * 0.3), lx = panelW / 2 - lm / 2, ly = PH * 0.3 - lm / 2
  const lg = g.createLinearGradient(lx, ly, lx + lm, ly + lm)
  lg.addColorStop(0, '#ffd977')
  lg.addColorStop(1, '#f0b43a')
  g.fillStyle = lg
  roundRect(g, lx, ly, lm, lm, lm * 0.26)
  g.fill()
  g.fillStyle = '#1e1b4b'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `800 ${Math.round(lm * 0.62)}px ${FONT}`
  g.fillText(CARD.company.trim().charAt(0).toUpperCase() || 'T', panelW / 2, ly + lm * 0.53)
  g.fillStyle = '#ffffff'
  fit(g, CARD.company, 800, PH * 0.12, panelW * 0.8)
  g.fillText(CARD.company, panelW / 2, PH * 0.62)
  g.fillStyle = 'rgba(255,255,255,0.6)'
  fit(g, 'AR CARD', 600, PH * 0.05, panelW * 0.7)
  g.fillText('AR CARD', panelW / 2, PH * 0.74)
  // Person: name, title, tagline, then the contact lines.
  const tx = panelW + PH * 0.12, tw = PW - tx - PH * 0.1
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  g.fillStyle = '#111827'
  fit(g, CARD.name, 800, PH * 0.15, tw)
  g.fillText(CARD.name, tx, PH * 0.28)
  g.fillStyle = '#4f46e5'
  fit(g, CARD.title, 600, PH * 0.075, tw)
  g.fillText(CARD.title, tx, PH * 0.39)
  g.fillStyle = '#f0b43a'
  g.fillRect(tx, PH * 0.45, PH * 0.16, PH * 0.012)
  g.fillStyle = '#6b7280'
  fit(g, CARD.tagline, 400, PH * 0.06, tw)
  g.fillText(CARD.tagline, tx, PH * 0.55)
  const lines = [CARD.phone, CARD.email, CARD.site]
  const ls = Math.min(...lines.map(t => fit(g, t, 500, PH * 0.062, tw - PH * 0.09)))
  g.font = `500 ${ls}px ${FONT}`
  lines.forEach((t, i) => {
    const y = PH * (0.69 + i * 0.105)
    g.fillStyle = ACTIONS[i].color[1]
    g.beginPath()
    g.arc(tx + PH * 0.025, y - ls * 0.34, PH * 0.022, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#1f2937'
    g.fillText(t, tx + PH * 0.08, y)
  })
  return texture(c)
}

// Soft shadow under the card: a blurred dark rounded rectangle.
const drawShadow = (cw, ch) => {
  const PW = 512, PH = Math.round(PW * ch / cw), pad = 48
  const c = document.createElement('canvas')
  c.width = PW + pad * 2
  c.height = PH + pad * 2
  const g = c.getContext('2d')
  g.filter = 'blur(18px)'
  g.fillStyle = 'rgba(0,0,0,0.55)'
  roundRect(g, pad, pad, PW, PH, PH * 0.08)
  g.fill()
  return {tex: texture(c), sx: (PW + pad * 2) / PW, sy: (PH + pad * 2) / PH}
}

// A round button: coloured disc, white ring, icon and label.
const drawButton = action => {
  const S = 512, c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')
  g.fillStyle = 'rgba(0,0,0,0.28)'
  g.beginPath(); g.arc(S / 2, S / 2 + 10, S * 0.47, 0, Math.PI * 2); g.fill()
  const bg = g.createLinearGradient(0, 0, 0, S)
  bg.addColorStop(0, action.color[0])
  bg.addColorStop(1, action.color[1])
  g.fillStyle = bg
  g.beginPath(); g.arc(S / 2, S / 2, S * 0.45, 0, Math.PI * 2); g.fill()
  g.strokeStyle = 'rgba(255,255,255,0.9)'
  g.lineWidth = S * 0.025
  g.stroke()
  g.strokeStyle = g.fillStyle = '#ffffff'
  g.lineWidth = S * 0.035
  g.lineCap = g.lineJoin = 'round'
  const cx = S / 2, cy = S * 0.42, u = S * 0.14
  if (action.id === 'call') {
    // Handset: a thick arc bulging to the lower left, with ear and mouth pieces at its ends.
    const ox = cx + u * 0.6, oy = cy - u * 0.6, rr = u * 1.4, a0 = Math.PI * 0.56, a1 = Math.PI * 0.94
    g.lineWidth = u * 0.4
    g.beginPath(); g.arc(ox, oy, rr, a0, a1); g.stroke()
    for (const a of [a0, a1]) {
      g.save(); g.translate(ox + Math.cos(a) * rr, oy + Math.sin(a) * rr); g.rotate(a + Math.PI / 2)
      roundRect(g, -u * 0.42, -u * 0.27, u * 0.84, u * 0.54, u * 0.2); g.fill()
      g.restore()
    }
  } else if (action.id === 'email') {
    roundRect(g, cx - u * 1.15, cy - u * 0.78, u * 2.3, u * 1.56, u * 0.2); g.stroke()
    g.beginPath(); g.moveTo(cx - u * 1.05, cy - u * 0.62); g.lineTo(cx, cy + u * 0.12); g.lineTo(cx + u * 1.05, cy - u * 0.62); g.stroke()
  } else {
    g.beginPath(); g.arc(cx, cy, u * 1.05, 0, Math.PI * 2); g.stroke()
    g.beginPath(); g.ellipse(cx, cy, u * 0.45, u * 1.05, 0, 0, Math.PI * 2); g.stroke()
    g.beginPath(); g.moveTo(cx - u * 1.05, cy); g.lineTo(cx + u * 1.05, cy); g.stroke()
    g.beginPath(); g.moveTo(cx - u * 0.9, cy - u * 0.5); g.lineTo(cx + u * 0.9, cy - u * 0.5); g.stroke()
    g.beginPath(); g.moveTo(cx - u * 0.9, cy + u * 0.5); g.lineTo(cx + u * 0.9, cy + u * 0.5); g.stroke()
  }
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `700 ${Math.round(S * 0.13)}px ${FONT}`
  g.fillText(action.label, S / 2, S * 0.74)
  return texture(c)
}

const material = map => new THREE.MeshBasicMaterial({map, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide})

// The card group lies in the upright poster plane: z = 0 is the poster, +z towards the viewer.
const buildCard = () => {
  layout = makeLayout()
  const {cw, ch, cardY, d, rowY, step} = layout
  const root = new THREE.Group()
  card = new THREE.Group()
  card.position.y = cardY
  const sh = drawShadow(cw, ch)
  shadow = new THREE.Mesh(new THREE.PlaneGeometry(cw * sh.sx, ch * sh.sy), material(sh.tex))
  shadow.position.set(0, -ch * 0.03, 0.001)
  shadow.renderOrder = 1
  cardMesh = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), material(drawCard(cw, ch)))
  cardMesh.renderOrder = 2
  card.add(shadow, cardMesh)
  root.add(card)
  buttons = ACTIONS.map((a, i) => {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(d / 2, 48), material(drawButton(a)))
    mesh.renderOrder = 3
    mesh.userData = {action: a, home: new THREE.Vector3((i - 1) * step, rowY, 0.02), from: new THREE.Vector3(0, cardY + ch * 0.2, 0.005),
      pop: 0, delay: 0.45 + i * 0.12, press: 0}
    mesh.visible = false
    root.add(mesh)
    return mesh
  })
  return root
}

const easeOutBack = t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2) }
const smooth = t => t * t * (3 - 2 * t)

// Once per frame: show or hide with the tracker (a miss hides at once; the intro runs on the first find only),
// then the intro and the idle float. Only scale, opacity and a small z off the poster change.
const tick = () => {
  const dt = Math.min(clock.getDelta(), 0.1)
  if (wasTracked !== tracked) {
    wasTracked = tracked
    hint(tracked ? '' : 'Find the poster again')
  }
  if (tracked && !introDone) { introDone = true; introT = 0 }
  anchor.visible = tracked
  if (!tracked) {
    // One frame before the first find, the card and buttons are drawn unseen (every material starts at opacity 0),
    // in front of the camera: a material's and a texture's first draw is slow (shader and GPU pipeline built,
    // texture uploaded), and it was the frame the card first appeared on.
    if (warmUp) { warmUp = false; anchor.position.set(0, 0, -2); anchor.visible = true; buttons.forEach(b => { b.visible = true }) }
    return
  }
  if (introT >= 0) introT += dt
  const t = introT >= 0 ? introT : 99
  // Card: scale from 0.6 with a little overshoot and fade in over 0.45 s.
  const k = Math.min(t / 0.45, 1)
  card.scale.setScalar(0.6 + 0.4 * easeOutBack(k))
  cardMesh.material.opacity = smooth(k)
  shadow.material.opacity = smooth(k) * 0.9
  // Idle float: the card rises a little off the poster and sways; the shadow stays on the poster.
  idleT += dt
  const f = Math.min(Math.max((t - 0.5) / 0.6, 0), 1)
  cardMesh.position.z = 0.012 * f + 0.006 * f * Math.sin(idleT * 1.6)
  // Buttons pop out from the card one after another, move out to their places and bob gently.
  for (const b of buttons) {
    const u = b.userData, p = Math.min(Math.max((t - u.delay) / 0.5, 0), 1)
    b.visible = p > 0
    if (!b.visible) continue
    const e = easeOutBack(p), m = smooth(p)
    b.position.lerpVectors(u.from, u.home, m)
    b.position.z = u.home.z * m + 0.008 * f * Math.sin(idleT * 2 + u.delay * 9)
    u.press = Math.max(0, u.press - dt / 0.25)
    b.scale.setScalar(Math.max(e, 0.001) * (1 - 0.15 * Math.sin(u.press * Math.PI)))
    b.material.opacity = Math.min(p * 2, 1)
  }
  if (introT > 3) introT = -1
}

// Tap: a ray from the tap point into the scene; a button hit opens its link (tel: and mailto: in place, the website
// in a new tab).
const raycaster = new THREE.Raycaster()
const ndc = new THREE.Vector2()
const onTap = e => {
  if (!tracked) return
  const r = e.currentTarget.getBoundingClientRect()
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  camera.updateMatrixWorld(true)
  raycaster.setFromCamera(ndc, camera)
  const hit = raycaster.intersectObjects(buttons.filter(b => b.visible && b.material.opacity > 0.5), false)[0]
  if (!hit) return
  const {action} = hit.object.userData
  hit.object.userData.press = 1
  const href = action.href()
  M.note('tap ' + action.id)
  if (action.id === 'site') window.open(href, '_blank', 'noopener')
  else location.href = href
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
  maxAniso = view.renderer.capabilities.getMaxAnisotropy()
  if (document.fonts && document.fonts.ready) await document.fonts.ready  // the card's text is drawn once
  anchor.add(buildCard())
  // For headless checks: what is on screen now, and the card's / buttons' corners on screen (css pixels).
  const canvas = session.canvas, v = new THREE.Vector3()
  const toScreen = (obj, pts) => pts.map(([x, y]) => {
    v.set(x, y, 0).applyMatrix4(obj.matrixWorld).project(camera)
    return [+((v.x + 1) / 2 * canvas.clientWidth).toFixed(1), +((1 - v.y) / 2 * canvas.clientHeight).toFixed(1)]
  })
  window.__demoCard = {session, stats: M.stats, anchor, target, layout, card: CARD,
    now: () => ({tracked, intro: introT, opacity: +cardMesh.material.opacity.toFixed(2),
      buttons: buttons.map(b => [b.userData.action.id, b.visible, +b.material.opacity.toFixed(2)])}),
    screen: () => {
      camera.updateMatrixWorld(true)
      const {cw, ch, d} = layout
      return {card: toScreen(cardMesh, [[-cw / 2, ch / 2], [cw / 2, ch / 2], [cw / 2, -ch / 2], [-cw / 2, -ch / 2]]),
        buttons: buttons.map(b => [b.userData.action.id, ...toScreen(b, [[0, 0]])]), d}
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
  M.start({engine: '@wavelaps/trakxr-sdk/marker', target: `image-targets/${TARGET}.mkt`})
  M.setState('SCANNING')
  session.start().catch(e => {  // most failures were shown already, by the SDK's error event (loader.js)
    M.note('start failed: ' + e.message)
    showError(L.text(e.code))
  })
}
const engine = L.task('engine', 3)
prepare().then(() => engine.done(), e => { M.note('load failed: ' + (e && e.message || e)); engine.fail(e, (e && e.code) || 'engine') })
$('start').onclick = run
$('retry').onclick = () => {
  const u = new URL(location.href)
  u.searchParams.set('autostart', '1')
  location.replace(u)
}
if (M.autostart) L.ready.then(run)
