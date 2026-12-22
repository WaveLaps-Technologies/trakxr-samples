# TrakXR samples (HTML + three.js)

Four starter web pages showing the [TrakXR SDK](https://www.npmjs.com/package/@wavelaps/trakxr-sdk) (`^0.1.6`) on phone browsers: a menu page, an AR business card on a printed poster (**marker tracking**), a video playing on the poster, and a tap-to-place floor scene (**world tracking**).

- **Docs & glossary:** [trakxrdocs.wavelaps.com](https://trakxrdocs.wavelaps.com)
- **Get an API key & build targets:** [console.trakxr.wavelaps.com](https://console.trakxr.wavelaps.com)
- **Public SDK build files:** [github.com/WaveLaps-Technologies/trakxr-sdk](https://github.com/WaveLaps-Technologies/trakxr-sdk)

## Run locally

```sh
npm install          # installs @wavelaps/trakxr-sdk
node serve.mjs       # opens a local server at http://localhost:8791/
```

There is no build step.

1. Get an `apiKey` for your domain (and `localhost` for testing) from [console.trakxr.wavelaps.com](https://console.trakxr.wavelaps.com).
2. Replace `'YOUR_API_KEY'` in each HTML page's `TrakXR.init({apiKey: 'YOUR_API_KEY', ...})` call.
3. For **phone testing**, serve this folder over **HTTPS** (mobile browsers block camera access on plain HTTP). For desktop checks, `http://localhost:8791/` works as-is.
4. For the poster pages, open `image-targets/skylark_horizontal.jpg` on a screen (or print it) and point your phone camera at it.

## Two ways to load the SDK

Three pages load TrakXR as an ES module using an **import map** (a small `<script type="importmap">` block telling the browser where `@wavelaps/trakxr-sdk` lives without needing a bundler):

```html
<script type="importmap">{"imports": {"@wavelaps/trakxr-sdk": "/node_modules/@wavelaps/trakxr-sdk/dist/trakxr-sdk.js"}}</script>
<script type="module">
import {TrakXR} from '@wavelaps/trakxr-sdk'
TrakXR.init({apiKey: 'YOUR_API_KEY', product: 'marker'})
</script>
```

`world-place.html` uses the **global build** — a single self-contained `<script>` tag that exposes `window.TrakXR` (no import map or bundler needed):

```html
<script src="./node_modules/@wavelaps/trakxr-sdk/dist/trakxr.global.js"></script>
<script>
TrakXR.init({apiKey: 'YOUR_API_KEY', product: 'world'})
</script>
```

Both ways give you the exact same API (`slam()`, `loadMarker()`, `status()`, `onLock()`). Once your key is verified, the SDK automatically downloads the fast compiled tracking engine (**WASM** / WebAssembly).

## Files in this repo

- `landing.html` — menu page linking to the demos (`marker` key).
- `marker-business-card.html` — AR business card anchored to the poster (`marker` key).
- `marker-video.html` — video playing on top of the poster (`marker` key).
- `world-place.html` — aiming ring (reticle) on the floor; tap to place a 3D scene (`world` key, script-tag build).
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
| **SLAM** | TrakXR's camera engine that tracks phone motion and provides helpers (`FullWindowCanvas`, `GlTextureRenderer`, `Threejs`). |
| **Reticle** | The aiming ring shown on the floor so users see exactly where their 3D object will land when they tap. |
| **`.mkt` / `_luminance.jpg` / `.json`** | Target files created in the TrakXR Console: visual landmarks, grayscale alignment copy, and image dimension info. |
| **Import map** | A `<script type="importmap">` block letting plain HTML use `import ... from '@wavelaps/trakxr-sdk'` with no build tool. |
| **Global build** | Single-file script tag (`trakxr.global.js`) exposing `window.TrakXR` directly. |
| **WASM (WebAssembly)** | Compact, fast compiled tracking code downloaded automatically after your key is checked. |
| **`trakxr:stage` / `progress` / `ready` / `error`** | Window events used by `loader.js` to show loading progress, errors, and when AR is live. |

More terms: [trakxrdocs.wavelaps.com/glossary.html](https://trakxrdocs.wavelaps.com/glossary.html).

See `LICENSE` and `THIRD_PARTY_NOTICES.md`.
