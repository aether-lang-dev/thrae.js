# three.js's point light shadow example on sae

`examples/webgl_shadowmap_pointlight.html`, as a sae page (`page/index.ts`):
two `PointLight`s going round inside a box (`MeshPhongMaterial`, its back
side), each in a striped cage (a Phong sphere, both sides, cut by an alpha
map at `alphaTest` 0.5) casting its cube's PCF shadow, so the stripes'
shadows sweep over the walls and the other cage; the camera turned and
dollied by three.js's own `OrbitControls`. three.js's JS runs unmodified on
sae's engine; sae's GPU helper (sae-gfx: ae3d in a process of its own)
draws each light's cube shadow map, then the frame's one batch, and
`gfx.view` shows it.

## Screenshots

![pointlight in sae's window](screenshots/sae-window.png)

*The page in sae's window, the reference pose, 2 s into the example's clock; the window as sae's test driver saves it (`b.screenshot`), on ae-x64 (Ubuntu 22.04, Mesa llvmpipe, Xvfb), 2026-11-30.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x410.png) |

*The same pose, the view's exact pixels: left from sae, on ae-x64 (Ubuntu 22.04, Mesa llvmpipe, Xvfb), 2026-11-30; right three.js's own WebGLRenderer (`reference/make_ref.sh`). `reference/check.py` holds the two together in the spec.*

What it took, beyond the hemisphere light example:

- **Point lights and their cube shadows** (ae3d.batch version 4): a point
  light is lit as three.js's `getPointLightInfo` lights it. Its shadow is
  the six faces of a cube, each drawn by a 90 degree camera at the light
  into its square of one map, three faces across and two down, and read as
  three.js's `getPointShadow` reads its cube depth texture for
  `PCFShadowMap`: five compares on a Vogel disk about the direction, each
  between four texels. `AeRenderer` sends the light's position, distance,
  decay and its shadow camera's near and far (the far set to its distance,
  as `WebGLShadowMap` sets it); ae3d makes the six cameras.
- **`MeshPhongMaterial`** (ae3d's material 6): the Lambert's diffuse with
  `RE_Direct_BlinnPhong`'s specular.
- **Alpha maps and `alphaTest`**, in the shadow maps too, as three.js's
  distance material takes them: the cages' stripes are cut out of the
  cages and out of their shadows.
- **A texture magnified to its nearest texel** (`NearestFilter`), and a
  `DataTexture` of RGBA bytes, which `AeRenderer` sends as an uncompressed
  TGA it makes.
- **OrbitControls**: an `AePointerSurface`
  (`src/renderers/sae/AePointerSurface.js`) is the element they listen on;
  the page passes it the view's drags and wheel steps (`vg.on_drag`,
  `on_drag_end`, `on_scroll`), and it hands the controls the pointer and
  wheel events a browser would.
- **Back faces lit as three.js lights them** (ae3d): a back-sided material's
  normals turned round (three.js's `FLIP_SIDED`), and a double-sided one
  drawn as its back faces turned round, then its front (three.js's
  `faceDirection`). Before, the box's walls (seen from inside, its back
  faces) and the cages' insides took no light but the ambient. The earlier
  pages had no lit back faces, which is why none showed it.
- **A frame's draws queued in a millisecond, not 27** (ae3d.gpu): writing a
  draw's uniforms found each one's offset afresh, a pass over the uniforms
  before it with a pass over the captures for each, so a pair of 75
  uniforms cost about 5 ms a draw. sae sends the helper every batch, sixty
  a second, so it fell behind and was stopped ("did not draw frame ... within
  3000 ms"); one pass now. The earlier pages drew faster for it too.
- **sae**: `gfx.submit` takes version 4: point lights (two at most, their
  cube faces square and at most 1365 a side), material 6, a draw's alpha
  map, and the nearest-texel flag.

Differences from the example, each said in `page/index.ts`: the cages'
alpha map is a `DataTexture` of the canvas's 2 by 2 texels (sae has no
canvas), its rows bottom first; `OrbitControls` take the pointer surface;
their state is saved once their target is set, so "Reference pose" puts
the camera back where the example starts it; no Stats panel; the clock is
the page's, so Pause stops the lights.

`build.sh` bundles `three-sae.js` (the core, `AeRenderer`,
`AePointerSurface`, `OrbitControls`) with esbuild (0.25) into
`dist/three-sae.js` and copies it to `page/`.

## Verified (2026-11-30)

`spec_pointlight.ae`, on ae-x64 (Ubuntu 22.04, Mesa 23.2.1 llvmpipe under
Xvfb, an 800x600 window: a 776x410 view under the buttons):

- five draws (the box, two cages, the lights' two spheres), three lights
  (the ambient and two point lights casting cube shadows, 128 a face), the
  two alpha maps sent as textures once; each frame's batch 1,664 bytes after
  the first, drawn by the helper in about 90 ms with its twelve cube faces;
- the picture moves as the lights go round; Pause and Resume (each greyed
  out while the other applies) stop it where it is and carry on;
- a drag across the paused view turns the camera round the target (from
  (0, 10, 40) to (-38.57, 10, -10.60)) and a wheel step dollies it in (to
  (-33.07, 10, -9.09)), each a new picture: OrbitControls through
  `AePointerSurface`;
- "Reference pose" puts the lights 2 s into the example's clock and the
  camera back where the example starts it, and every pixel of that pose is
  held to three.js's own `WebGLRenderer`'s picture of it
  (`reference/three-776x410.png`, from `reference/ref.html` in a headless
  Chromium on cachyos, without antialiasing) by `reference/check.py`; so
  are the shadows' pixels on their own (where three.js's picture differs
  from its picture of the same pose without shadows,
  `reference/three-776x410-flat.png`):

```
776x410, every pixel: within 6/255 99.96% (at least 97%); median 0/255 (at most 2); 99th 1/255, worst 249/255
  the shadows, 83403 pixels: within 6/255 99.87% (at least 97%); median 0/255 (at most 2); 99th 1/255, worst 242/255
```

The pixels that differ most are on the cages' stripes' edges, which the
alpha test cuts where two rasterisers round a texel's edge differently.
Before ae3d lit back faces, the walls took only the ambient light and the
picture held only 77.01% (the shadows' pixels 35.78%).

```sh
ESBUILD=/path/to/esbuild sae-port/pointlight/build.sh
cd ~/scm/sae && SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/pointlight/spec_pointlight.ae ~/scm/three.js/sae-port/pointlight/page
```

To watch it (drag over the picture to turn the camera, the wheel to
dolly it):

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/pointlight/page 8090 &
~/scm/sae/target/build/bin/sae http://127.0.0.1:8090/ --uncontained-gfx
```

A reference picture for another view size: `reference/make_ref.sh W H`
(python3 and chromium; it serves this checkout on 127.0.0.1 while it runs).
