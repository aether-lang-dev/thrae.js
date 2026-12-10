# three.js's marching cubes example on sae

`examples/webgl_marchingcubes.html`, as a sae page (`page/index.ts`):
metaballs. Ten blobs move in a 28-cubed scalar field over a floor; every
frame the examples' `MarchingCubes` (`examples/jsm/objects/MarchingCubes.js`,
as upstream ships it) fills the field (`reset`, `addBall` a blob,
`addPlaneY` for the floor) and polygonizes it (`update`: every cell's
corners against the isolation, the triangles made, their normals from the
field's gradient), all in JavaScript, and the geometry's `drawRange` is the
triangles made. The surface is drawn with the example's default material,
"shiny": a red `MeshStandardMaterial`, metalness 1, roughness 0.1, its
`envMap` the SwedishRoyalCastle cube texture (`CubeTextureLoader`, six
JPEGs, this checkout's `examples/textures/cube`), under a
`DirectionalLight`, an orange `PointLight` (no decay) and an
`AmbientLight`, on a near-black background; the camera on three.js's own
`OrbitControls`. three.js's JS runs unmodified on sae's engine;
`AeRenderer` sends the drawn part of the geometry as the mesh each frame,
and the cube texture once; sae's GPU helper (sae-gfx: ae3d in a process of
its own) decodes the six faces, makes three.js's PMREM of them as
`PMREMGenerator.fromCubemap` makes it, and draws the blobs lit by it as
the material's own environment; `gfx.view` shows it.

The example's lil-gui panel is sae's buttons, toggles and sliders: the
materials AeRenderer draws (shiny, chrome, liquid, matte, flat, plastic,
colors), and the
simulation's seven controls in its order.

## Screenshots

![marching cubes in sae's window](screenshots/sae-window.png)

*The page in sae's window, the reference pose (the field filled at time 3, the example's default controls), on cachyos (CachyOS, Mesa 26.3 llvmpipe, Xvfb), 2026-12-03.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer (SwiftShader) |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x350.png) |

*The same pose, the view's exact pixels: left from sae on cachyos; right three.js's own WebGLRenderer in a headless Chromium (`reference/make_ref.sh`).*

What it took:

- **Cube textures** (ae3d.batch version 9, aether-lang-dev/ae3d PR
  `feat/batch-cube`): `AeCubeTextureLoader` (three-sae.js's
  `CubeTextureLoader`) fetches the six files and keeps their bytes, with
  the size their headers give; `AeRenderer` sends them as one cube texture
  (each face's place in the file), and ae3d keeps its faces three across
  and two down, each read as OpenGL reads a cube's face (three.js uploads a
  CubeTexture with flipY false).
- **fromCubemap**: a `MeshStandardMaterial`'s own `envMap` is a PMREM
  (WebGLCubeUVMaps makes it with `PMREMGenerator.fromCubemap`, its
  cubeSize the faces' width, 512 here); ae3d makes the cube's faces as its
  cubemap material does (the texture read along each texel's direction
  with x turned round, flipEnvMap -1 for a CubeTexture, between texels at
  its first level), then its levels as the earlier pages' PMREMs. A cube
  texture can be `scene.environment` and `scene.background` too (a plain
  cube of it, or its PMREM when blurred).
- **A draw's own environment**: a draw names the environment it is lit by
  (the material's envMap) with its `envMapIntensity` and `envMapRotation`,
  in the scene's environment's place; the standard material's alone.
- **Normals made unit each vertex**: MarchingCubes' normals are the
  field's gradients, of all lengths. three.js makes each a unit normal in
  its vertex shader (`normal_vertex`: `vNormal = normalize(transformedNormal)`)
  before it is interpolated; ae3d's vertex shaders did not, so the normal
  between two vertices leaned toward the longer one, and the blobs' sharp
  reflections and highlights moved by a pixel or so: 97.37% of the blobs'
  pixels within 6/255 of three.js on the same llvmpipe, 100.00% (the worst
  1/255) once ae3d made them unit too. Every earlier page's mesh has unit
  normals, and their pictures are as they were.
- **sae**: `gfx.submit` takes version 9.

Differences from the example, each said in `page/index.ts`: updateCubes
is a function of thrae.js's (`cubes.js`, in the bundle), the example's
line for line, its free variable `current_material` passed in, so that
`profile.js` runs the same code (sae-accelerators' MarchingCubes test
carries it too); the
materials not drawn yet (textured; the toon, hatching and dotted
ShaderMaterials) are left off the panel (chrome and liquid are the
example's, each a `MeshLambertMaterial` of colour 0xffffff with the cube as
its `envMap`, reflecting it, and, from a second `CubeTexture` of the same
files whose `mapping` is `CubeRefractionMapping`, with `refractionRatio`
0.85, refracting it: since ae3d.batch version 11 a Lambert's own cube
envMap is drawn, as three.js's envmap_fragment reads it, not as a PMREM); the clock is the page's (Pause and Resume stop it); no Stats panel;
the page times its own JavaScript.

`build.sh` bundles `three-sae.js` (the core, `AeRenderer`,
`AePointerSurface`, `AeCubeTextureLoader`, the examples' `OrbitControls`
and `MarchingCubes`, and updateCubes) with esbuild (0.25) into
`dist/three-sae.js` and copies it to `page/`; and `dist/profile.js`, the
same as a classic script with `profile.js` after it.

## Its JavaScript's time

The example's frame on sae's QuickJS: updateCubes (reset, ten addBalls,
addPlaneY, update), then `renderer.render` (the batch written), ms a
frame.

| ms a frame | in the page, cachyos | in the page, ae-x64 | `profile.js` on saejs, Mac (M6) | `profile.js` on Node, Mac |
|---|--:|--:|--:|--:|
| resolution 28 (the example's): updateCubes | 60.9 | 112.0 | 12.2 | 0.26 |
| resolution 28: render | 0.4 | 0.5 | 0.04 | 0.02 |
| resolution 56: updateCubes | 442.9 | 787.1 | 88.9 | 1.78 |
| resolution 56: render | 1.2 | 1.4 | 0.06 | 0.07 |

In the page: the median of 60 frames ("marchingcubes js", printed every
60) from `spec_marchingcubes.ae`'s run, sae built with Aether 0.958.0,
2026-12-03: cachyos (an N100, Xvfb, the GPU helper on llvmpipe sharing
its four cores) and ae-x64 (Ubuntu 22.04 VM, 4 vCPU of a Ryzen 5 3500U).
`profile.js`: 60 frames (`MCUBES_FRAMES`; 200 of 89 ms would run past
saejs's time limit), the median after the first 20, no window, sae's
`saejs` built with Aether 0.958.0. At 28 the page draws about 3,200 triangles (16 a frame at most a
second on the N100) and at 56 about 14,600 (2). The polygonizing is the
frame; the batch (the drawn part's positions and normals, 300 KB at 28)
costs little.

Its hash line (every frame's vertex count, positions and normals, the
field, the normal cache, the palette and the batch) is each engine's own:
the blobs' places come from `Math.sin` and `Math.cos`, which QuickJS takes
from the C library and V8 from its own fdlibm, and the two differ in the
last bit for some arguments (so do macOS's and glibc's). Held the same
routed and unrouted on each.

## The accelerators

MarchingCubes' six methods, each a route, from sae-accelerators' three.js
pack (`packs/github.com/mrdoob/three.js/examples/jsm/objects/
MarchingCubes.js/MarchingCubes.this.<name>`): written here for this page
(sae-port/accel) and moved there on 2026-12-03, since MarchingCubes is an
addon three ships (npm `three/addons/objects/MarchingCubes.js`) and its
routes serve any three.js app; this page takes them as it takes three's
core routes (`harness/thrae.sh`'s builds: the collection's packs apply to
thrae.js where its functions hash as upstream's). The
methods are closures its constructor makes, which sae-accelerators'
marker now takes (`<Class>.this.<name>`, hashed with the constructor
around it, shell routes only); `update`'s kernel polygonizes every cell in
one call. Spec words: num, enum, ta (f32, f32w, i32, f64w), global and
same, all of which sae's own dispatcher (`sae/accel`) has; no `objarr:w`.
The frame (sae-accelerators' `harness/marchingcubes-thrae.sh`: updateCubes
on a fixed clock, then AeRenderer.render with a stand-in gfx, 200 frames,
the median of 5 runs; the hash line identical unrouted and routed):

| ms a frame (updateCubes / with render) | unrouted | routed | Node (V8 JIT) |
|---|--:|--:|--:|
| Mac (M6), resolution 28 | 12.73 / 12.77 | 0.28 / 0.31 | 0.26 / 0.28 |
| Mac (M6), resolution 56 | 93.1 / 93.2 | 1.89 / 1.94 | 1.82 / 1.87 |
| cachyos (N100), resolution 28 | 33.3 / 33.5 | 1.12 / 1.23 | 0.99 / 1.08 |
| cachyos (N100), resolution 56 | 230.6 / 231.1 | 7.76 / 8.11 | 6.85 / 7.26 |

So on sae's QuickJS, routed, the frame takes about what V8 takes (within
an eighth). The default sae runs no routes (sae's
docs/accelerator-routes.md: a routes build, `sae-accel`, is built only on
request). The page's bundle can be built marked, and runs as before in
`sae`, each marked method falling back to its JavaScript:

```sh
# in sae-accelerators, after harness/thrae.sh: build-thrae-fn is marked with
# the collection's packs alone, which is every route this page has
THRAE_ROOT=$PWD/target/build-thrae-fn/github.com/aether-lang-dev/thrae.js ESBUILD=... ../three.js/sae-port/marchingcubes/build.sh
```

In a routes build, with the collection's routes (2026-12-03, cachyos,
Xvfb, llvmpipe; `sae-accel` built with `SAE_ACCEL_ROUTES=<sae-accelerators>/target/build-thrae-fn`,
the bundle above, `SAE_TEST_BIN=.../sae-driver-accel`): `spec_marchingcubes`
passes, in `sae` with the marked bundle and in `sae-driver-accel`, the
pose's pixels the same as unrouted (every pixel within 6/255 of three.js
on the same llvmpipe, the worst 1/255), and the page's own timing of its
JavaScript a frame:

| ms a frame, in the page, cachyos | sae (routes fall back) | sae-accel |
|---|--:|--:|
| resolution 28: updateCubes / with render | 61.8 / 62.2 | 2.2 / 2.8 |
| resolution 56: updateCubes / with render | 443.3 / 444.3 | 7.8 / 8.6 |

`--accel-stats`: every MarchingCubes kernel the page's settings reach
taken (reset, addBall, addPlaneY, update's plain one), none falling back.

## Held to three.js's picture

The reference pose (the field filled at time 3 by the example's
updateCubes: ten blobs and the floor, 3,174 triangles; the camera where
the example starts it), 776 by 350, every pixel held to three.js's own
`WebGLRenderer`'s picture of it (`reference/check.py`: at least 97% within
6/255, the median at most 2/255), and the blobs on their own (the pixels
where either picture is more than 3/255 from the background), with the
shiny material and with the matte one (`MeshPhongMaterial`, no envMap).

| sae on cachyos (Mesa 26.3 llvmpipe) | every pixel within 6/255 | the blobs within 6/255, worst |
|---|--:|--:|
| shiny, against three.js on the same llvmpipe | 100.00% | 100.00% of 58,070, 1/255 |
| matte, against three.js on the same llvmpipe | 100.00% | 100.00% of 58,070, 1/255 |
| shiny, against three.js on SwiftShader | 99.98% | 99.90% of 58,079, 120/255 |
| matte, against three.js on SwiftShader | 99.99% | 99.96% of 58,079, 250/255 |

Chrome and liquid (2026-12-10), the same pose with the example's other two
envMap materials, each held to three.js on the same llvmpipe (every pixel
within 6/255 at least 97%, the median at most 2/255):

| sae on cachyos (Mesa 26.3 llvmpipe), against three.js on the same llvmpipe | within 1/255 | within 6/255 | worst |
|---|--:|--:|--:|
| chrome, every pixel | 99.32% | 100.00% | 5/255 |
| chrome, the blobs (57,848 pixels) | 96.82% | 100.00% | 5/255 |
| liquid, every pixel | 99.91% | 100.00% | 3/255 |
| liquid, the blobs (56,574 pixels) | 99.55% | 100.00% | 3/255 |

Against SwiftShader these two are printed, not held: three.js's own
llvmpipe picture against its SwiftShader one keeps only 95.97% of the chrome
blobs and 25.14% of the liquid ones within 6/255 (the cube read at a level
the pixel's footprint asks, which differs between rasterisers wherever the
refracted or reflected direction turns fast; liquid's refracted, near
black views of the castle are the extreme), and sae's against SwiftShader's
are 96.36% and 25.56%, the same pixels.

Against SwiftShader the difference is the rasterisers': three.js's own
`WebGLRenderer` on llvmpipe against the same on SwiftShader keeps 99.90%
of the shiny blobs (99.96% of the matte) within 6/255, the same pixels
(the edges, where a triangle's pixel goes one way or the other, and a
highlight's rim). The spec holds both pictures to SwiftShader's, as the
earlier pages' are drawn, and to three.js on the same llvmpipe where the
lane's llvmpipe is the reference's (`SAE_MCUBES_RASTER=llvmpipe`,
cachyos); it prints both either way. On ae-x64 (Mesa 23.2) the numbers
are cachyos's to the pixel, against the llvmpipe pictures too (printed
there, not held).

## Verified (2026-12-03)

`spec_marchingcubes.ae`, on cachyos (CachyOS, Mesa 26.3.1 llvmpipe under
Xvfb, `SAE_MCUBES_RASTER=llvmpipe`) and on ae-x64 (Ubuntu 22.04, Mesa
23.2.1 llvmpipe under Xvfb), an 800x600 window (a 776x350 view under the
buttons and the controls), sae and sae-gfx built with Aether 0.958.0, ae3d
at `feat/batch-cube` (ae3d.batch version 9, merged to main as aether-lang-dev/ae3d#1227):

- the cube texture's six faces come, 512 a side;
- each frame one draw, its environment made (the cube's PMREM), no error
  from the helper;
- the page's JavaScript timed a frame at resolution 28 and, the
  resolution slider moved, at 56 (above);
- the picture moves as the blobs move; Pause and Resume (each greyed out
  while the other applies) stop it where it is and carry on;
- "Reference pose" sets the example's controls back and fills the field
  at time 3; every pixel is held to three.js's pictures, shiny and matte,
  above.

The earlier pages hold on version 9 (the same builds, ae-x64 and cachyos),
their numbers as they were: cube, crate (99.99%), horse (99.69%),
spotlight (99.88%), hemisphere (99.96%), pointlight (99.96%), instancing
(99.73%), helmet (98.39% on ae-x64, 98.97% on cachyos) and drawrange
(99.64%; what is drawn 99.93% against the same llvmpipe); sae's `spec_nav`
(51, with version 9's cube textures, a draw's own environment and their
refusals), `spec_gfx_service` (3), `spec_gfx_queue` (13) and
`tests/check_gate.sh` (cachyos); ae3d's `tests/test_batch` and
`tests/test_canvas`. The cube's and the crate's specs count a batch's
bytes, and a draw is 44 bytes longer in version 9 (1,644 and 716 bytes
now). One instancing run on cachyos lost its pause check (a frame still
coming from the helper half a second after Pause, with another agent's
sae-gfx on the machine, before sae's gfx queue was bounded); the rerun
passed.

```sh
ESBUILD=/path/to/esbuild sae-port/marchingcubes/build.sh
cd ~/scm/sae && SAE_MCUBES_RASTER=llvmpipe SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/marchingcubes/spec_marchingcubes.ae ~/scm/three.js/sae-port/marchingcubes/page
SAEJS=~/scm/sae/target/saejs; $SAEJS sae-port/marchingcubes/dist/profile.js   # or: node sae-port/marchingcubes/dist/profile.js
```

To watch it:

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/marchingcubes/page 8090 &
~/scm/sae/target/build/bin/sae http://127.0.0.1:8090/ --uncontained-gfx
```

A reference picture for another view size: `reference/make_ref.sh W H`
(python3 and chromium; it serves this checkout on 127.0.0.1 while it
runs), and with `RASTER=llvmpipe` under `xvfb-run` the llvmpipe ones.

## ae-x64's own llvmpipe (2026-12-10)

ae-x64's Mesa 23.2.1 llvmpipe (LLVM 15) is not cachyos's Mesa 26.3, so the
page also has pictures of three.js drawn on ae-x64's own llvmpipe
(`reference/three-*-llvmpipe-mesa23*.png`, from `make_ref.sh` with
`RASTER=llvmpipe-mesa23` and a Chrome for Testing that draws on the host's
Mesa; `../REFERENCES.md` has the recipe and the proof). With
`SAE_MCUBES_RASTER=llvmpipe-mesa23` the spec holds sae's picture to them (with
`SAE_MCUBES_RASTER=llvmpipe` to the Mesa 26.3 ones, cachyos, unchanged).

Every pixel within 6/255 of three.js on that llvmpipe: pose 100.00% (worst 1/255), chrome
100.00% (worst 5, 99.28% within 1/255), liquid 100.00% (worst 3, 99.90% within
1/255), matte 100.00% (worst 1). The liquid and chrome have to be made with the
refraction cube in: `reference/ref.html` waits for both cube loads now (it
drew the liquid black on this lane's Chrome before, and the spec failed on it).
