# TrakXR face samples and face kit

Plain HTML + three.js pages for **face tracking** with the TrakXR SDK, plus the files you need to make your own face
effects. Same style as the marker and world samples in the folder above, using the isolated `@wavelaps/trakxr-sdk/face` loader (`0.2.0`).

| Page | Shows | Face options |
|---|---|---|
| `face-paint.html` | A texture painted on the live face (up to 2 faces on the CPU delegate, 1 on WebGPU/WebGL2) | `maxFaces: 2` |
| `face-expressions.html` | Smile turns the cheeks pink, an open mouth blows a bubble, closed eyes hide the eye stars, raised brows lift two "!" marks; score bars | `expressions: true`, `maxFaces: 1` |
| `face-glasses.html` | 3D glasses on the head (up to 2 heads on CPU), hidden behind the head when you turn | `headPose: true`, `maxFaces: 2` |

## Run locally

1. In the folder above this one, run `npm install`. The pages load `@wavelaps/trakxr-sdk/face` from `node_modules`
   (import map at the top of each page).
2. Put your key in each page: `const API_KEY = 'YOUR_API_KEY'`. The key needs **face tracking switched on** and your
   site (and `localhost`) in its websites.
3. Run `node serve.mjs` in the folder above and open `http://localhost:8791/face/`. A phone needs **https** for the camera.

URL switches: `?debug=1` (HUD: engine, faces, fps), `?mirror=0` (no selfie mirror), `?autostart=1` (skip Start),
`?delegate=CPU` (or `WebGPU`, `WebGL2`: force one delegate; CPU is the one that tracks several faces).
`face-paint.html`: `?look=template` (the UV template on your face), `?texture=assets/your-paint.png`.
`face-glasses.html`: `?anchors=1` (show the anchor points), `?occluder=0`.

## The face kit (`assets/`)

| File | What it is | Source |
|---|---|---|
| `canonical-face.obj` | The face mesh: 468 vertices (cm), UVs, 898 triangles. Vertex k = landmark k. Opens in Blender. | MediaPipe canonical face, Apache-2.0 |
| `face-uv-template.png` | 1024 x 1024 picture of the mesh in UV space: paint masks and make-up over it | Drawn from the same UVs |
| `face-landmark-map.png` / `.svg` | Every landmark number at its place (4096 px; the SVG zooms) | Drawn from the same UVs |
| `face-landmarks.json` | Units, axes, canonical positions (cm), regions (lips, eyes, brows, face oval, irises), named anchors (index + cm) | MediaPipe index sets; anchor names ours |
| `head-occluder.obj` | A plain ellipsoid inside the head (centre and radii in its first lines), same space, for hiding 3D parts behind the head (draw depth only). For glasses and earrings. | Wavelaps (generated) |
| `head-occluder-hat.obj` | A taller ellipsoid that also fills the top and back of the skull (top 13 cm above the face centre): for hats, crowns, hair. Our estimate of an average head. | Wavelaps (generated) |

The same files are in the SDK package's `assets/` folder.

### Coordinates in one place
- `result.landmarks[i][k]`: `x`, `y` from 0 to 1 across the camera picture (y down); `z` relative depth, same scale
  as x, smaller is nearer. 478 points: 0-467 the mesh, 468-472 your right iris, 473-477 your left iris.
- Left/right are always the person's own. On the mirrored selfie view their left eye is on the left of the screen.
- `result.headMatrices[i]` (with `headPose: true`): 16 numbers, a 4x4 matrix, column-major, cm, scale included. It
  maps canonical-face cm into camera space for a `PerspectiveCamera(63, videoWidth / videoHeight, 1, 10000)` at the
  origin looking down -z. Mirror with CSS, not the matrix. `new THREE.Matrix4().fromArray(result.headMatrices[i])`.
- UVs: v up (three.js). Texture pixel of a UV: `(u * width, (1 - v) * height)`.
- `blendshapes[i]` can be missing and `headMatrices[i]` can be `null` for a face even when `landmarks[i]` is there
  (expressions start a few seconds late): always check before use.

## For tests and your own pages
- `face-common.js` is shared by the three pages: camera, Start / error / Retry screen, licence errors, the two three.js
  scenes (flat for face paint, pose for 3D on the head) and small helpers. Use it as a starting point.
- The pages open the camera themselves and call `session.detect(video, time)` once per camera frame. If you do not need
  that control, give `createFaceSession` a `video` and call `session.start()`: the SDK then runs the camera and the loop.
- The pages refuse to start while `API_KEY` is still `'YOUR_API_KEY'` (error code `no-key`).
- Test hook: set `window.TRAKXR_TEST = {apiKey, server, delegate}` before the page loads to give a key, a licence
  server and a delegate without editing the page.
- Live state for tests is on `window.faceSample`: `state` (`intro`, `camera`, `licence`, `running`, `error`), `frames`,
  `framesWithFace`, `facesNow`, `maxFacesSeen`, `engine`, `delegate`, `fps`, `error`, `errorCode`, `cameraOpens`, `session` (the face session).

## Licences
- Canonical face mesh, UVs, triangles and region index sets: MediaPipe, Copyright The MediaPipe Authors, Apache
  License 2.0 (`NOTICE` and `licenses/Apache-2.0.txt` in this folder; also `faceMesh.credit`).
- three.js r160 (`../vendor/three.min.js`): MIT, see `../THIRD_PARTY_NOTICES.md`.
- Everything else: Wavelaps, see `../LICENSE`.
