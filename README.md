# TrakXR samples

Four small web pages that use the [TrakXR SDK](https://www.npmjs.com/package/@wavelaps/trakxr-sdk) for marker and
world tracking on phone browsers: a landing page, an AR business card on a poster, a video on the poster, and a
markerless "place a forest on your floor" world-tracking scene. They are the same scenes as the TrakXR demos - just
the engine, no extra code.

## Run them

```sh
npm install                          # gets the SDK
node serve.mjs                       # serves this folder at http://localhost:8791/
```

There is no build step. Write your key into each page's `TrakXR.init({apiKey: 'YOUR_API_KEY', ...})` line first.
The camera needs https on a phone; open the pages on your phone through whatever https address serves this folder.
For desktop checks, `http://localhost:8791/` is enough.

## The two ways to load the SDK

Three samples import the package as an ES module (the import map points at the installed package):

```html
<script type="importmap">{"imports": {"@wavelaps/trakxr-sdk": "/node_modules/@wavelaps/trakxr-sdk/dist/trakxr-sdk.js"}}</script>
<script type="module">
import {TrakXR} from '@wavelaps/trakxr-sdk'
TrakXR.init({apiKey: 'YOUR_API_KEY', product: 'marker'})
</script>
```

`world-place.html` shows the other way - one script tag, no import map, no module:

```html
<script src="./node_modules/@wavelaps/trakxr-sdk/dist/trakxr.global.js"></script>
<script>
TrakXR.init({apiKey: 'YOUR_API_KEY', product: 'world'})
</script>
```

Both give the same `window.TrakXR` / imported `TrakXR` object and the same returned session (`slam()`, `loadMarker()`,
`status()`, `onLock()`, ...). Only the Wasm engines come from the TrakXR licence server, downloaded with the token
your key earns - the JavaScript carries no engine bytes.

## What is where

- `landing.html` - the menu page (marker key).
- `marker-business-card.html` - AR business card on the poster (marker key).
- `marker-video.html` - poster video on the poster (marker key).
- `world-place.html` - reticle on the floor, tap to place a diorama (world key); loads the SDK by script tag.
- `common.js` - the shared HUD helper.
- `loader.js` - the one loader from page open until AR runs (Start shows the download, a status until the first tracked frame, errors with Retry), on the SDK's loading events.
- `demo-marker.js`, `demo-marker-scene.js`, `world-place.js`, `fixed-lens.js` - the scene scripts, unchanged from the demos.
- `vendor/three.min.js`, `lib/` - three.js r160 and its GLTFLoader (see THIRD_PARTY_NOTICES.md).
- `assets/`, `image-targets/` - the video, models and marker target pictures the scenes load.
- `serve.mjs` - the tiny static server above.

See LICENSE and THIRD_PARTY_NOTICES.md.