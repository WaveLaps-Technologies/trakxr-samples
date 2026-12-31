# TrakXR samples (HTML + three.js)

Starter web pages showing the [TrakXR SDK](https://www.npmjs.com/package/@wavelaps/trakxr-sdk) (`^0.2.0`) on phone browsers: an AR business card on a printed poster (**marker tracking**), a video playing on the poster, a tap-to-place floor scene (**world tracking**), and three **face tracking** pages (face paint, 3D glasses, expressions).

- **Docs & glossary:** [trakxrdocs.wavelaps.com](https://trakxrdocs.wavelaps.com)
- **Get an API key & build targets:** [console.trakxr.wavelaps.com](https://console.trakxr.wavelaps.com)
- **Public SDK build files:** [github.com/WaveLaps-Technologies/trakxr-sdk](https://github.com/WaveLaps-Technologies/trakxr-sdk)

## Run locally

```sh
npm install          # installs @wavelaps/trakxr-sdk
node serve.mjs       # local server: open http://localhost:8791/landing.html
```

There is no build step.

1. Get an `apiKey` for your domain (and `localhost` for testing) from [console.trakxr.wavelaps.com](https://console.trakxr.wavelaps.com).
2. Replace `'YOUR_API_KEY'` in `demo-marker.js`, `demo-marker-scene.js`, `world-place.js` and the three pages in `face/` (one `const API_KEY` line in each). The key needs the products you use switched on: marker, world, face.
3. For **phone testing**, serve this folder over **HTTPS** (mobile browsers block camera access on plain HTTP). For desktop checks, `http://localhost:8791/` works as-is.
4. For the poster pages, open `image-targets/skylark_horizontal.jpg` on a screen (or print it) and point your phone camera at it.

## How the SDK is loaded

Each tracker has its own import, so a page downloads only what it uses. The pages find it with an **import map** (a small `<script type="importmap">` block telling the browser where the package lives, no bundler needed). Then: make a session, attach three.js, and start inside a tap.

```html
<script type="importmap">{"imports": {
  "@wavelaps/trakxr-sdk/marker": "/node_modules/@wavelaps/trakxr-sdk/dist/marker.js",
  "@wavelaps/trakxr-sdk/three": "/node_modules/@wavelaps/trakxr-sdk/dist/three.js"}}</script>
<script src="./vendor/three.min.js"></script>
<script type="module">
import {createMarkerSession} from '@wavelaps/trakxr-sdk/marker'
import {attachThree} from '@wavelaps/trakxr-sdk/three'

const session = await createMarkerSession({
  apiKey: 'YOUR_API_KEY',
  canvas: document.getElementById('cam'),
  targets: [{id: 'skylark', src: './image-targets/skylark'}],
})
const {group} = attachThree(session, {THREE, target: 'skylark'})  // add your 3D objects to group
startButton.onclick = () => session.start()
</script>
```

| Page needs | Import | Makes a session with |
| --- | --- | --- |
| Poster tracking | `@wavelaps/trakxr-sdk/marker` | `createMarkerSession` |
| Floor tracking | `@wavelaps/trakxr-sdk/world` | `createWorldSession` |
| Face tracking | `@wavelaps/trakxr-sdk/face` | `createFaceSession` |
| three.js drawing | `@wavelaps/trakxr-sdk/three` | `attachThree(session, {THREE})` |

Plain script tags work too: `dist/trakxr-marker.global.js`, `trakxr-world.global.js`, `trakxr-face.global.js` and `trakxr-three.global.js` in the package set `TrakXRMarker`, `TrakXRWorld`, `TrakXRFace` and `TrakXRThree`. Once your key is verified, the SDK downloads the fast compiled tracking engine (**WASM** / WebAssembly) by itself.

## Files in this repo

- `landing.html` — menu page linking to the demos.
- `marker-business-card.html` — AR business card anchored to the poster (`marker` key).
- `marker-video.html` — video playing on top of the poster (`marker` key).
- `world-place.html` — aiming ring (reticle) on the floor; tap to place a 3D scene (`world` key).
- `face/` — face paint, 3D glasses and expressions, plus the face kit (`face` key). See `face/README.md`.
- `loader.js` — shared loading UI (download progress, status text, and Retry button) driven by the SDK's `trakxr:*` loading events.
- `common.js`, `demo-marker.js`, `demo-marker-scene.js`, `world-place.js`, `fixed-lens.js` — shared HUD and scene code.
- `vendor/three.min.js`, `lib/` — three.js r160 and its GLTF 3D model loader (see `THIRD_PARTY_NOTICES.md`).
- `assets/`, `image-targets/` — video, 3D models, and poster target files (`.mkt`, `_luminance.jpg`, `.json`).
- `serve.mjs` — simple local HTTP server.

## Key terms

| Term | Plain-English meaning |
| --- | --- |
| **Marker tracking / image target** | Recognizing a flat printed poster, card, or picture in the camera view and pinning 3D content or video onto it. |
| **World tracking** | Detecting the real floor around the phone so users can tap to place 3D objects without a printed image. |
| **Session** | The one object a page works with: it opens the camera, tracks, and sends events (`frame`, `found`, `update`, `lost`, `tracking`). |
| **Face tracking** | Following a face in the front camera: 478 points, head position, and 52 expression scores. |
| **Reticle** | The aiming ring shown on the floor so users see exactly where their 3D object will land when they tap. |
| **`.mkt` / `_luminance.jpg` / `.json`** | Target files created in the TrakXR Console: visual landmarks, grayscale alignment copy, and image dimension info. |
| **Import map** | A `<script type="importmap">` block letting plain HTML use `import ... from '@wavelaps/trakxr-sdk/marker'` with no build tool. |
| **Global build** | Single-file script tags (`dist/trakxr-*.global.js`) that set one global each, for pages without imports. |
| **WASM (WebAssembly)** | Compact, fast compiled tracking code downloaded automatically after your key is checked. |
| **`trakxr:stage` / `progress` / `ready` / `error`** | Window events used by `loader.js` to show loading progress, errors, and when AR is live. |

More terms: [trakxrdocs.wavelaps.com/glossary.html](https://trakxrdocs.wavelaps.com/glossary.html).

See `LICENSE` and `THIRD_PARTY_NOTICES.md`.
