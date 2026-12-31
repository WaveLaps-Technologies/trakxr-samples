# Third-party notices

These samples use third-party code and assets under their own licences. Our own
code is covered by LICENSE in this folder.

## three.js

The pages load the three.js r160 global build (`vendor/three.min.js`) and the
`GLTFLoader` example module (`lib/loaders/GLTFLoader.js`).

```
/**
 * @license
 * Copyright 2010-2023 Three.js Authors
 * SPDX-License-Identifier: MIT
 */
```

The MIT License (MIT):

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

Source: https://github.com/mrdoob/three.js (r160). The deprecation warning at
the top of `vendor/three.min.js` is three.js's own; the file is used as shipped.

## Models (`assets/models/`)

Every file in `assets/models/` is used unmodified. Credits as given by the sources:

| File | Title | Author | Source | Licence |
|---|---|---|---|---|
| `fox.glb` | Fox (animations Survey, Walk, Run) | Model: PixelMannen. Rigging and animation: tomkranis. Conversion to glTF: @AsoboStudio and @scurest | https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Fox | Model: CC0-1.0, © 2014 Public, PixelMannen. Rigging/animation: CC-BY-4.0, © 2014 tomkranis. Conversion: CC-BY-4.0, © 2017 @AsoboStudio and @scurest |
| `tree_pineRoundC.glb`, `tree_oak.glb`, `tree_default.glb`, `rock_largeA.glb`, `rock_smallC.glb`, `stump_round.glb`, `grass_large.glb`, `mushroom_red.glb` | Nature Kit 2.1 | Kenney (www.kenney.nl) | https://kenney.nl/assets/nature-kit | Creative Commons Zero, CC0 (http://creativecommons.org/publicdomain/zero/1.0/) |

## Face kit (`face/assets/`)

The canonical face mesh, UV coordinates, triangle indices and landmark region index sets (`canonical-face.obj`,
`face-uv-template.png`, `face-landmarks.json`, `face-landmark-map.svg`, `face-landmark-map.png`) are derived from the
MediaPipe canonical face model, Copyright The MediaPipe Authors (Google LLC), Apache License 2.0. See `face/NOTICE` and
`face/licenses/Apache-2.0.txt`. The two head occluders are Wavelaps files, covered by LICENSE.

## Poster and video (`image-targets/skylark*`, `assets/skylark.mp4`)

The "Skylark Festival" poster, its tracking file and the video are sample artwork drawn by Wavelaps for these
demos. The event is invented. They are covered by LICENSE. The business-card content is sample data too.
