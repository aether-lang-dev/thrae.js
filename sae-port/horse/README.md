# three.js's morph-target horse on sae

`examples/webgl_morphtargets_horse.html`, as a sae page (`page/index.ts`):
`Horse.glb` (796 vertices, vertex colours, fifteen morph targets, one
galloping clip) loaded by three.js's own `GLTFLoader`, played by its
`AnimationMixer`, lit by its two `DirectionalLight`s, and drawn through
`AeRenderer`. three.js's JS runs unmodified on sae's engine; sae's GPU helper
(sae-gfx: ae3d in a process of its own) draws each frame's one batch with
ae3d's copy of three.js's `MeshStandardMaterial`, and `gfx.view` shows it.

## Screenshots

![horse in sae's window](screenshots/sae-window.png)

*The page in sae's window, the reference pose, 37° round, 0.37 s into the clip; the window as sae's test driver saves it (`b.screenshot`), on ae-x64 (Ubuntu 22.04, Mesa llvmpipe, Xvfb), 2026-11-29.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x460.png) |

*The same pose, the view's exact pixels: left from sae, on ae-x64 (Ubuntu 22.04, Mesa llvmpipe, Xvfb), 2026-11-29; right three.js's own WebGLRenderer (`reference/make_ref.sh`). `reference/check.py` holds the two together in the spec.*

What it took, beyond the cube:

- **`AeRenderer`** (`src/renderers/sae/AeRenderer.js`) writes `ae3d.batch`
  version 2: the scene's `AmbientLight`s and up to four `DirectionalLight`s,
  `MeshStandardMaterial` without maps (colour, roughness, metalness,
  emissive, opacity, vertex colours), and the background as the clear
  colour in the output colour space. Two things WebGLRenderer does on the
  GPU it does on the CPU before sending the mesh: **morph targets**,
  blended by the object's influences as `morphtarget_vertex` blends them
  (the mesh is sent again whenever they change: 130 KB a frame here), and
  **flat shading**, the mesh unshared with each triangle's face normal
  (three.js's derivative normal). No ae3d motion code is involved.
- **ae3d** (aether-lang-dev/ae3d#1109): the lights, vertex colours and the
  standard material, three.js's physical model with its DFG table.
- **sae**: `gfx.submit` checks version 2; `res.bytes()` gives the page the
  model's bytes, from its own origin (which a page reaches without a seek);
  the page server serves a page's assets; and every page has the web's
  `TextDecoder` (`GLTFLoader` reads the `.glb`'s JSON with it) and
  `AbortController` (three.js's `FileLoader` makes one to cancel its
  fetches; here it makes none).

`three-sae.js` is what the page imports: three.js's core
(`src/Three.Core.js`, everything but the renderers), the `AeRenderer` and
the `GLTFLoader`. `build.sh` bundles it with esbuild (0.25), `three`
resolved to the core, into `dist/three-sae.js` (1.25 MB) and copies it to
`page/`. `page/models/Horse.glb` is a link to the example's model.

## Verified (2026-11-29)

`spec_horse.ae`, on ae-x64 (Ubuntu 22.04, Mesa 23.2.1 llvmpipe under Xvfb,
an 800x600 window: a 776x460 view):

- `GLTFLoader` reads the model as three.js says: 796 vertices, 15 morph
  targets, a flat-shaded `MeshStandardMaterial` with vertex colours;
- each frame sends the horse unshared, 984 triangles (2,952 vertices), in
  one draw, drawn by the helper in 2 to 3 ms;
- the picture moves as the horse gallops and the eye goes round;
- "Reference pose" stops at 37 degrees round and 0.37 s into the clip, and every
  pixel of that pose is held to three.js's own `WebGLRenderer`'s picture of
  it (`reference/three-776x460.png`, from `reference/ref.html` in a headless
  Chromium on cachyos) by `reference/check.py`:

```
776x460: the horse in both 19970 pixels, in one only 9 (0.05%, at most 0.5%)
  within 6/255: 99.69% (at least 97%); median 0/255 (at most 2); 99th 0/255, worst 124/255
```

The few pixels that differ are on triangles' edges, where two rasterisers
round an edge differently. Before ae3d#1109's fix for a light's direction
(turned by the view's transpose), the median was 31/255.

```sh
ESBUILD=/path/to/esbuild sae-port/horse/build.sh
cd ~/scm/sae && SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/horse/spec_horse.ae ~/scm/three.js/sae-port/horse/page
```

To watch it (the page served, then sae opened on it). "Pause" and "Resume"
(each greyed out while the other applies) stop the horse where it is and
carry on; "Reference pose" jumps to the pose
the spec holds to three.js's picture, and "Resume" carries on from it.

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/horse/page 8090 &
~/scm/sae/target/build/bin/sae http://127.0.0.1:8090/ --uncontained-gfx
```

A reference picture for another view size: `reference/make_ref.sh W H`
(python3 and chromium; it serves this checkout on 127.0.0.1 while it runs),
saved as `reference/three-WxH.png`, which the spec then holds that size to.
