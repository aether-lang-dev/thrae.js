# three.js's spot light example on sae

`examples/webgl_lights_spotlight.html`, as a sae page (`page/index.ts`):
Lucy (`Lucy100k.ply`, read by three.js's own `PLYLoader`) on a floor, both
`MeshLambertMaterial`, under a `HemisphereLight` and a `SpotLight` that
goes round with `disturb.jpg` projected through it and a PCF shadow,
tone mapped by `NeutralToneMapping`, drawn through `AeRenderer`. three.js's
JS runs unmodified on sae's engine; sae's GPU helper (sae-gfx: ae3d in a
process of its own) draws the shadow map and then each frame's one batch
with ae3d's copy of three.js's Lambert model, and `gfx.view` shows it.

## Screenshots

![spotlight in sae's window](screenshots/sae-window.png)

*The page in sae's 800x600 window (the controls take the top, so it cuts the view off at the bottom; the view PNG below is whole), the reference pose, time 1; the window as sae's test driver saves it (`b.screenshot`), on ae-x64 (Ubuntu 22.04, Mesa llvmpipe, Xvfb), 2026-11-29.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x350.png) |

*The same pose, the view's exact pixels: left from sae, on ae-x64 (Ubuntu 22.04, Mesa llvmpipe, Xvfb), 2026-11-29; right three.js's own WebGLRenderer (`reference/make_ref.sh`). `reference/check.py` holds the two together in the spec.*

What it took, beyond the crate:

- **`AeRenderer`** writes the grown `ae3d.batch` version 3: the tone
  mapping and its exposure, a linear `Fog`, `HemisphereLight`s and up to two
  `SpotLight`s (position, cone and penumbra cosines, distance, decay, a
  projected `map`), shadows from up to two lights (`shadow.updateMatrices`,
  then its camera's projection times view, bias, normal bias, radius,
  intensity, map size), `MeshLambertMaterial`, a draw's casting and
  receiving, its back side only, and `toneMapped`/`fog` off; `Line`,
  `LineLoop` and `LineSegments` with `LineBasicMaterial`, and wireframe
  basic meshes, sent as line pairs (the light helpers); textures read
  without mipmaps where three.js's are.
- **ae3d** (aether-lang-dev/ae3d#1110): the Lambert material, spot and
  hemisphere lights, a spot's projected map, PCF shadow maps (three.js's
  five compares on a Vogel disk, each a linear depth compare's four texels
  weighted bilinearly, the depths packed into a data canvas as three.js's
  packDepthToRGBA packs them), NeutralToneMapping, fog and lines.
- **sae**: `gfx.submit` checks the grown version 3.

The example's `OrbitControls` are left out (sae has no DOM pointer events
for them): the camera is where they put it, looking at their target. Its
lil-gui panel is sae's own controls for the same settings (a picker for the
map, a field for the colour, sliders, the helpers' check box).

Lucy is parsed in a worker (`ply-worker.js`, sae's `Worker`: a runtime of
its own on a thread of its own, sae's `docs/design/workers.md`): three.js's
`PLYLoader` parses her bytes, and her normals and bounding sphere are
computed there; the arrays come back transferred, and the page makes her
geometry of them. On the page's thread that work was one entry of more than
sae's 5 s limit for one (`SAE_PAGE_TIME_MS`) on ae-x64, and the window
froze while it ran; in the worker no entry of the page's runs long, and the
spec runs with sae's default limit.

`build.sh` bundles `three-sae.js` (the core, `AeRenderer`,
`AeTextureLoader` as `TextureLoader`, `PLYLoader`) with esbuild (0.25) into
`dist/three-sae.js` (1.18 MB), and `ply-worker.js` (`PLYLoader` and what it
needs of the core) into `dist/ply-worker.js` (325 KB, one classic script),
and copies both to `page/`. `page/textures/`
and `page/models/` link to the example's files.

## Verified (2026-11-29)

`spec_spotlight.ae`, on ae-x64 (Ubuntu 22.04, Mesa 23.2.1 llvmpipe under
Xvfb, an 800x600 window: a 776x350 view under the panel):

- `Lucy100k.ply` (1,900,227 bytes: 50,002 vertices, 100,000 triangles)
  and the three textures fetched from the page's origin; two meshes kept
  (100,002 triangles), two draws, two lights, the spot's map, drawn by the
  helper in about 60 ms with its 1024-a-side shadow map;
- Lucy parsed in the worker in 3.4 to 4.3 s while the page went on: its
  50 ms interval ticked 71 times meanwhile, and the page's one entry for
  her (her geometry made of the arrays) took under a millisecond. The same
  parse on the page's thread was one entry of 3.2 s with the page frozen
  (no tick), and past sae's 5 s limit on another run (interrupted); the
  spec runs with sae's default limit;
- the picture moves as the light goes round; Pause and Resume (each greyed
  out while the other applies) stop it where it is and carry on; the
  helpers ticked draw their lines and unticked are gone again;
- "Reference pose" puts the light at 1.0 on the example's clock, and every
  pixel of that pose is held to three.js's own `WebGLRenderer`'s picture
  of it (`reference/three-776x350.png`, from `reference/ref.html` in a
  headless Chromium on cachyos, without antialiasing) by
  `reference/check.py`:

```
776x350: the scene in both 101418 pixels, in one only 23 (0.02%, at most 0.5%)
  within 6/255: 99.88% (at least 97%); median 0/255 (at most 2); 99th 2/255, worst 229/255
```

The pixels that differ most are on Lucy's silhouette and in the shadow's
penumbra, where the per-pixel noise that turns the PCF disk is read at
pixel positions the two rasterisers round differently. On the build before
(ae3d#1110's first two commits, sae `5d3cb4a`) the spec fails all ten of
its checks.

```sh
ESBUILD=/path/to/esbuild sae-port/spotlight/build.sh
cd ~/scm/sae && SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/spotlight/spec_spotlight.ae ~/scm/three.js/sae-port/spotlight/page
```

To watch it:

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/spotlight/page 8090 &
~/scm/sae/target/build/bin/sae http://127.0.0.1:8090/ --uncontained-gfx
```
