# three.js's displacement map example on sae

`examples/webgl_materials_displacementmap.html`, as a sae page
(`page/index.ts`): the ninja head (`examples/models/obj/ninja/ninjaHead_Low.obj`,
26,652 vertices once `OBJLoader` has parsed it) in one `MeshStandardMaterial`
(colour 0xc1c1c1, metalness 1, roughness 0.4, both sides) with a
tangent-space normal map (`normalScale` (1, -1)), an ambient occlusion map, a
displacement map (scale 2.436143, bias -0.428408: the original model's) and
the SwedishRoyalCastle cube texture as its `envMap`; seen by an
`OrthographicCamera` on three.js's own `OrbitControls` (no zoom, damped),
under an `AmbientLight` of intensity 0 and three `PointLight`s of decay 0:
red, going round the head; pink, carried by the camera; blue, still. three.js's
JS runs unmodified on sae's engine; `AeRenderer` sends the mesh once, its
three maps and the cube texture once, and each frame one draw; sae's GPU
helper (sae-gfx: ae3d in a process of its own) moves each vertex along its
normal by the displacement map and lights the head as three.js's physical
model does; `gfx.view` shows it.

## Screenshots

![the displacement map example in sae's window](screenshots/sae-window.png)

*The page in sae's window, the reference pose (the camera where the example starts it, the red light where its first frame has it), on cachyos (CachyOS, Mesa 26.3 llvmpipe, Xvfb), 2026-12-10.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer (Mesa 26.3 llvmpipe) |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x460-llvmpipe.png) |

*The same pose, the view's exact pixels: left from sae on cachyos; right three.js's own WebGLRenderer in a headless Chromium on the same llvmpipe (`reference/make_ref.sh`).*

What it took (ae3d.batch version 12, aether-lang-dev/ae3d#1411, merged
2026-12-10, ae3d main 194607a7):

- **A displacement map.** three.js's `displacementmap_vertex` moves each
  vertex along its normal (`normalize( objectNormal )`, in the object's
  space, before its instance's and world matrices) by the map's red, read
  in the vertex shader (`texture2D`: level 0), times `displacementScale`
  plus `displacementBias`; the normal itself is not moved (the normal map
  does the detail). A draw now carries the map, its uv matrix
  (`displacementMapTransform`), the scale and the bias (nine words: draws
  are 110 words), and ae3d's lit and shadow vertex shaders move the vertex
  so. ae3d's GL pairs give each shader's textures their units from 0 in the
  order it reads them, so its pixel shaders name the displacement map first
  and it sits at unit 0 in both (ae3d's `batch_unit_zero`), with no change to
  ae3d's `gl/module.ae`.
- **An OrthographicCamera.** three.js takes the view direction as
  (0, 0, 1) everywhere for one (`geometryViewDir`, `isOrthographic`), not the
  direction to the eye; the specular and the envMap's radiance read it.
  ae3d knows one by its projection's last row, (0, 0, 0, 1), so the batch
  needed no word for it.
- **Three point lights** (ae3d took two).
- **The ambient occlusion map** was there (version 7), and on the right uv:
  in current three.js an `aoMap` reads the uv of its texture's `channel`
  (`getChannel` in WebGLPrograms), 0 by default, the mesh's own uv, not `uv1`
  as it once was. Its maths, `computeMultiBounceOcclusion` on the indirect
  diffuse and `computeSpecularOcclusion` on the indirect specular, matched.
  So were the normal map's scale (`normalScale` (1, -1): its y turned round)
  and a standard material's own cube envMap (its PMREM, as
  `PMREMGenerator.fromCubemap` makes it; version 9).
- **sae**: `gfx.submit` takes version 12 (sae main).

Not drawn: vertex colours with a map (a mesh's colours ride in ae3d's
vertex's uv; PORT.md "Still to come"). The example has neither.

Differences from the example, each said in `page/index.ts`: the model's
text by sae's http to `OBJLoader.parse`; no lil-gui: "Reference pose" (the
camera back, the example's settings, the red light held at r = 0),
"Displacement 1" and "Displacement 3" (displacementScale, held likewise) and
"Run" (the light goes round again); no Stats panel; the page times its own
JavaScript.

`build.sh` bundles `three-sae.js` (the core, `AeRenderer`, `AePointerSurface`,
`AeTextureLoader`, `AeCubeTextureLoader`, the examples' `OrbitControls` and
`OBJLoader`) with esbuild (0.25) into `dist/three-sae.js` and copies it to
`page/`; and `dist/profile.js`, the same as a classic script with the model as
a string and `profile.js` after it.

## Held to three.js's picture

The reference pose (the camera at (0, 0, 1500) looking at the origin, the
red light at (2500, 0, 0)), 776 by 460, at the example's displacementScale
and at 1 and 3, every pixel held to three.js's own `WebGLRenderer`'s picture
of it, and the head on its own (`reference/check.py`; the masks
`three-776x460*-mask*.png`, the head drawn plain red by a black Lambert with a
red emissive and the same displacement, say which pixels are the head's).
On cachyos (Mesa 26.3 llvmpipe), % of pixels within 1/255 and within 6/255
(the worst):

| against three.js on the same llvmpipe | every pixel | the head |
|---|--:|--:|
| the pose, displacementScale 2.436143 | 100.00 / 100.00 (6) | 99.97 / 100.00 (6) |
| displacementScale 1 | 100.00 / 100.00 (9) | 99.98 / 100.00 (9) |
| displacementScale 3 | 100.00 / 100.00 (7) | 99.97 / 100.00 (7) |

| against three.js on SwiftShader (the whole held, the head printed) | every pixel | the head |
|---|--:|--:|
| the pose | 96.81 / 99.72 | 79.94 / 98.28 |
| displacementScale 1 | 97.06 / 99.79 | 80.70 / 98.63 |
| displacementScale 3 | 96.72 / 99.73 | 79.73 / 98.33 |

The median is 0/255 throughout on llvmpipe (1/255 on the head against
SwiftShader). On ae-x64 (Ubuntu 22.04, Mesa 23.2.1 llvmpipe) against the
Mesa 26.3 pictures: every pixel 99.71 / 99.70 / 99.69% within 6/255, the
head 98.15 / 98.01 / 98.11% (the pose, 1, 3; the older llvmpipe's own
rounding; against three.js drawn on ae-x64's own llvmpipe, held there with
`SAE_DISPLACEMENT_RASTER=llvmpipe-mesa23`, every pixel is within 1/255: last
section); against SwiftShader 99.57 / 99.63 / 99.55%. Against SwiftShader the head parts by a level here and there
(a normal-mapped metal's reflection: two rasterisers' derivatives and
cube-level choices), as the earlier pages' metal does.

## Its JavaScript's time

The example's JavaScript on sae's QuickJS: the model parsed once
(`OBJLoader.parse` of 652,915 bytes of text), and each frame
`controls.update` and `render` (the red light moved, the scene's world
matrices, the scene walked, one draw written and handed over, 1,472 bytes;
the mesh, 1.9 MB, its maps and the cube texture go in the first batch alone),
ms:

| ms | parse, once | first render | a frame |
|---|--:|--:|--:|
| in the page, cachyos (N100) | 308 | | 0.30 |
| in the page, ae-x64 (Ryzen 5 3500U VM) | 571 | | 0.70 |
| `profile.js` on saejs, Mac (M6) | 49.8 | 15.1 | 0.035 |
| `profile.js` on Node (V8 JIT), Mac | 6.84 | 1.64 | 0.008 |
| `profile.js` on saejs, cachyos | 166 | 36.7 | 0.107 |
| `profile.js` on Node, cachyos | 23.5 | 5.7 | 0.040 |

In the page: the model's line ("displacement model") and the median of 60
frames ("displacement js") from `spec_displacement.ae`'s run, sae built with
Aether 0.974.0, 2026-12-10. `profile.js`: the parse 5 times and 200 frames on
a stand-in gfx, the medians (the frame's after the first 20), the median of 5
runs; its hash line, `829aa413` (the parsed positions, normals and uvs and
the first two batches), is the same on QuickJS and Node.

No route: a frame's JavaScript is a third of a millisecond, and the one long
piece, `OBJLoader.parse`, runs once at start-up, well inside sae's limit.

## Verified (2026-12-10)

`spec_displacement.ae`, on cachyos (CachyOS, Mesa 26.3.1 llvmpipe under Xvfb,
`SAE_DISPLACEMENT_RASTER=llvmpipe`), an 800x600 window (a 776x460 view under
the buttons), sae and sae-gfx built with Aether 0.974.0, ae3d at its branch
`feat/batch-displacement`, since merged (ae3d.batch version 12, aether-lang-dev/ae3d#1411):

- the cube texture's six faces (512 a side), the three maps and the model
  come (26,652 vertices, parsed by OBJLoader in 308 ms);
- each frame one draw, four textures, the envMap's PMREM, no background, no
  error from the helper;
- the page's JavaScript timed (above);
- a drag over the view turns the camera round the head (OrbitControls), and
  the picture changes;
- "Reference pose", "Displacement 1" and "Displacement 3" each hold their
  pose, and every pixel and the head are held to three.js's pictures (above).

The same on ae-x64 (Mesa 23.2.1 llvmpipe under Xvfb; the numbers above).
Every earlier page's spec passes on cachyos on version 12 (each page's
bundle built again), their numbers as they were: cube, crate (99.99%),
horse (99.69%), spotlight (99.88%), hemisphere (99.96%), pointlight
(99.96%), instancing (99.73%), helmet (98.97%), drawrange (99.64%),
marchingcubes (99.98%), terrain (100.00%), interactive (99.90%), text
(99.95%), cubemap (97.93% against SwiftShader, as before), geometries (now
at its anisotropy 16); sae's `spec_nav` (51), `spec_gfx_service` (3) on
cachyos and ae-x64, `spec_gfx_queue` (16) and `tests/check_gate.sh` on
cachyos; ae3d's `tests/test_batch` (with its version 12 checks) on the Mac
(CGL, headless), cachyos and ae-x64. The cube's and the crate's specs
count a batch's bytes: a draw is 36 bytes longer in version 12 (1,696 and
768 bytes now).

```sh
ESBUILD=/path/to/esbuild sae-port/displacement/build.sh
cd ~/scm/sae && SAE_DISPLACEMENT_RASTER=llvmpipe SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/displacement/spec_displacement.ae ~/scm/three.js/sae-port/displacement/page
SAEJS=~/scm/sae/target/saejs; $SAEJS sae-port/displacement/dist/profile.js   # or: node sae-port/displacement/dist/profile.js
```

To watch it:

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/displacement/page 8090 &
~/scm/sae/target/build/bin/sae http://127.0.0.1:8090/ --uncontained-gfx
```

A reference picture for another view size: `reference/make_ref.sh W H`
(python3 and chromium; it serves this checkout on 127.0.0.1 while it runs),
and with `RASTER=llvmpipe` under `xvfb-run` the llvmpipe ones.

## ae-x64's own llvmpipe (2026-12-10)

ae-x64's Mesa 23.2.1 llvmpipe (LLVM 15) is not cachyos's Mesa 26.3, so the
page also has pictures of three.js drawn on ae-x64's own llvmpipe
(`reference/three-*-llvmpipe-mesa23*.png`, from `make_ref.sh` with
`RASTER=llvmpipe-mesa23` and a Chrome for Testing that draws on the host's
Mesa; `../REFERENCES.md` has the recipe and the proof). With
`SAE_DISPLACEMENT_RASTER=llvmpipe-mesa23` the spec holds sae's picture to them (with
`SAE_DISPLACEMENT_RASTER=llvmpipe` to the Mesa 26.3 ones, cachyos, unchanged).

The pose, scale 1 and scale 3: every pixel 100.00% within 1/255 (worst 27, 5 and
8/255), the head 99.98 / 99.98 / 99.97% within 1/255 and 100.00% within
6/255, median 0. (Against Mesa 26.3's pictures it was 99.7% whole, the head
98.0 to 98.2%.) Against SwiftShader, printed as before: 99.57 / 99.63 / 99.55%
whole, the head 97.31 / 97.59 / 97.25% within 6/255.
