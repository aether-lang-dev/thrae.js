# three.js's interactive cubes example on sae

`examples/webgl_interactive_cubes.html`, as a sae page (`page/index.ts`):
picking. 2,000 cubes, each its own `Mesh` of one `BoxGeometry` with a
`MeshLambertMaterial` of its own colour, scattered, turned and stretched at
random, under a `DirectionalLight`, on a light grey background; the camera
goes slowly round the origin (a tenth of a degree a frame), and every frame
a `Raycaster` from the pointer goes through all 2,000 (three.js's
`Raycaster.intersectObjects`: `Mesh.raycast` on each, the geometry's
bounding sphere in world space first, then the twelve triangles of the few
the ray comes near) and the nearest cube is lit with emissive red. three.js's
JS runs unmodified on sae's engine; the pointer is sae's `vg.on_move` over
the view; `AeRenderer` sends the box once and each frame the draws in view;
sae's GPU helper (sae-gfx: ae3d in a process of its own) draws them;
`gfx.view` shows it.

Unlike the earlier pages, the JavaScript that costs is three.js's own
library code, not the page's: `Raycaster.intersectObjects` over 2,000 meshes
and the renderer's `scene.updateMatrixWorld` over them all, each frame. So
the routes it takes are in the public collection (sae-accelerators'
`packs/github.com/mrdoob/three.js/`), where any three.js app that raycasts
takes them too, not in thrae.js's own `sae-port/accel` (below, "The
accelerators").

## Screenshots

![interactive cubes in sae's window](screenshots/sae-window.png)

*The page in sae's window, the reference pose (the camera at 50 degrees round the origin, the pointer over cube 1995, lit red), on cachyos (CachyOS, Mesa 26.3 llvmpipe, Xvfb), 2026-12-03.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer (SwiftShader) |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x460.png) |

*The same pose, the view's exact pixels: left from sae on cachyos; right three.js's own WebGLRenderer in a headless Chromium (`reference/make_ref.sh`).*

What it took:

- **The pointer** (sae main 6ba9b18): `vg.on_move(fn(x, y))`, the pointer
  moving over a shape, a button down or not, in viewBox units (here the
  view's pixels). The page gives the view's to the example's
  `onPointerMove`, which makes the normalised pointer from it as the
  example does from `clientX` and `clientY`.
- **2,000 draws a frame.** ae3d.batch version 10 needed nothing new:
  `MeshLambertMaterial`'s emissive was in a draw already (since version
  3), a batch may carry 16,384 draws, and a draw is 97 words (388 bytes).
  Every cube a draw, the batch was 776,504 bytes a frame, the GPU helper
  took 245 to 281 ms to draw it on cachyos's llvmpipe, and
  `AeRenderer` (its scene walk and the draws written) about 7.0 ms of
  the page's JavaScript on the Mac (`profile.js`, 2,000 draws).
- **Culling** (`src/renderers/sae/AeRenderer.js`): as `WebGLRenderer`'s
  `projectObject` culls, a plain mesh with `frustumCulled` (three.js's
  default) whose geometry's bounding sphere, in world space, is outside the
  camera's frustum (`Frustum.intersectsObject`) is not sent. About 540 of
  the 2,000 cubes are in view at a time (three.js's own count, 540 draws at
  the reference pose, is AeRenderer's too): the batch is about 205,000
  bytes, the helper draws it in 135 to 165 ms, and AeRenderer
  takes 4.1 ms. A mesh casting a shadow (its shadow may fall
  in view), an instance set, a morphed, skinned or flat-shaded mesh (each a
  mesh of its own that culling would free and make again), lines and points
  are always sent, as before; the earlier pages draw what they drew.
  `renderer.info.culled` counts the meshes left out.

Differences from the example, each said in `page/index.ts`: the cubes and
the example's `render()` up to `renderer.render` are functions of thrae.js's
(`picking.js`: `addCubes` and `pick`), the example's line for line, so that
`profile.js`, `reference/ref.html` and the routes' tests run the same code;
`Math.random` is a seeded generator (mulberry32, seed `SEED`: whole
numbers, the same doubles on every engine), drawn in the example's order; the
example's free variables are on a state object; the pointer comes from
`vg.on_move`; no Stats panel; "Pause", "Resume" and "Reference pose"
buttons; the page times its JavaScript.

`build.sh` bundles `three-sae.js` (the core, `AeRenderer`, `picking.js`)
with esbuild (0.25) into `dist/three-sae.js` and copies it to `page/`; and
`dist/profile.js`, the same as a classic script with `profile.js` after
it. The committed `page/three-sae.js` is the bundle marked with the
routes (below), which falls back to the JavaScript in sae as it is today.

## Held to three.js's picture, and to its Raycaster

The reference pose: the camera where the example's clock puts it at theta
50 (degrees round the origin, its radius 5), looking at the origin, the
world matrices made, the pointer at (0.3, -0.2) of the example's
normalised pointer, the example's picking done once: the nearest cube there
is cube 1995 (the 1,996th made), lit red. 776 by 460, every pixel held to
three.js's own `WebGLRenderer`'s picture of it (`reference/check.py`: at
least 97% within 6/255, the median at most 2/255), and the cubes on their
own (the pixels where either picture is further than 3/255 from the
background):

| sae on cachyos (Mesa 26.3 llvmpipe) | every pixel within 6/255, worst | the cubes within 6/255 |
|---|--:|--:|
| against three.js on the same llvmpipe | 100.00%, 20/255 | 100.00% of 262,652 |
| against three.js on SwiftShader | 99.90%, 240/255 | 99.86% of 262,724 |

Against SwiftShader the pixels past 6/255 are the rasterisers' (an edge
pixel of a cube against another cube, or the sky, going one way or the
other); on the same llvmpipe the worst is 20/255 and the 99th percentile 0.

The cube picked is three.js's own `Raycaster`'s on every engine: cube 1995
in `ref.html` (Chromium's V8, three.js's `build/three.module.js`), in the
page (sae's QuickJS), and in `profile.js` under Node and QuickJS, routed and
not. The spec also moves the pointer through sae's events: to the view's
centre (the example's starting pointer), where cube 325 is picked and
drawn red, and back over cube 1995, whose picture is held again.

## Its JavaScript's time

The example's frame on sae's QuickJS: the picking (the example's `render()`
up to `renderer.render`: the camera, the ray, `intersectObjects` over
2,000 meshes, the highlight), then `renderer.render` (the scene's world
matrices, the scene walked and culled, the batch written and handed
over), ms a frame:

| ms a frame | picking | render | the frame |
|---|--:|--:|--:|
| in the page, cachyos, every cube a draw (before culling) | 12.7 | 49.6 | 62.4 |
| in the page, cachyos, culled | 15.7 | 42.1 | 57.8 |
| in the page, cachyos, culled, routed (`sae-accel`) | 6.0 | 27.1 | 33.1 |

In the page: the median of 60 frames ("interactive js", printed every
60) from `spec_interactive.ae`'s run on cachyos (an N100, Xvfb, the GPU
helper on llvmpipe sharing its four cores), sae built with Aether 0.964.0,
2026-12-03, the bundle marked with the routes: in `sae`, which runs none,
each falls back to its JavaScript; in `sae-accel` (sae's routes build,
docs/accelerator-routes.md, off by default, its route table the
collection's routes as `harness/thrae.sh` builds them) each runs (every
raycast, triangle, invert, compose and multiplyMatrices call taken, none
falling back: `--accel-stats`), the pose's pixels as before. The helper draws a picture in 135 to 165 ms there (about 520
draws), so it shows about one frame in six; ae3d's cost a draw on
llvmpipe (about a quarter of a millisecond) is now the page's limit, not
its JavaScript.

`profile.js` (sae-accelerators' `harness/interactive-thrae.sh`: 200
frames on a fixed clock, the pointer held at the pose's, the world
matrices timed apart from the batch, the median of 5 runs' medians; no
window), ms a frame:

| | picking | world matrices | batch | the frame |
|---|--:|--:|--:|--:|
| Mac (M6), unrouted | 2.39 | 1.89 | 4.12 | 8.49 |
| Mac (M6), marked, falling back (sae today) | 2.42 | 2.21 | 4.07 | 8.81 |
| Mac (M6), routed | 1.25 | 0.76 | 3.97 | 5.97 |
| Mac (M6), Node (V8 JIT) | 0.06 | 0.08 | 0.19 | 0.34 |
| cachyos (N100), unrouted | 7.40 | 5.07 | 14.18 | 26.65 |
| cachyos (N100), routed | 3.92 | 2.69 | 14.40 | 20.99 |
| cachyos (N100), Node (V8 JIT) | 0.21 | 0.34 | 0.82 | 1.37 |

2026-12-03 (cachyos's load average about 1.4). The hash line (each
frame's intersections, the cube picked, every world matrix and the batch)
is the same unrouted, marked and routed on each machine: `3cec1876` on the
Mac, `1cda245f` on cachyos, `85558962` under Node on both (the camera's
place comes from `Math.sin` and `Math.cos`: the C library's in QuickJS,
V8's own in Node). Routed, the picking takes about half the time and the
world matrices about 40% (`compose` and `multiplyMatrices` were in the
collection already; `invert` is new, for the camera and the meshes the
ray comes near). What is left is the batch: `AeRenderer`'s own JavaScript,
the scene walked (each mesh's frustum test) and 540-odd draws written,
which no route of the collection's covers (thrae.js's own; the draws are
records, not arrays). Culling took it from about 7.0 to 4.1 ms on the Mac.

## The accelerators

The hot JavaScript is three.js's library, so the routes are sae-accelerators'
(its three.js pack, `packs/github.com/mrdoob/three.js/`), each applying to
thrae.js where thrae.js's function still hashes as three r187's
(`fork-of`): `Mesh.raycast` (a shell: the bounding sphere test, the step
every mesh takes and nearly all fail, a kernel), `Mesh._computeIntersections`
(a shell: one material's triangles, indexed or not, the ray against each as
`Ray.intersectTriangle` and `checkIntersection` decide, a kernel; only the
triangles met make their intersections in the JavaScript) and
`Matrix4.invert` (a plain route), beside the collection's
`Matrix4.compose` and `multiplyMatrices`, which the renderer's
`updateMatrixWorld` calls for every cube. Spec words: same, num, numarr,
ta (f32, u8/u16/u32, f64w), false, absent and global for the kernels, in,
out and ret for invert; all of them sae's own dispatcher (`sae/accel`) has,
no `objarr:w`. The default `sae` runs no routes: the page's bundle is
built marked, and each marked function falls back to its JavaScript. sae's
routes build (`sae-accel`, off by default) runs them: on cachyos the
page's JavaScript a frame went from 57.8 to 33.1 ms (above), every route
taken, the pose's pixels and the cube picked as before.

```sh
# in sae-accelerators, after harness/thrae.sh
THRAE_ROOT=$PWD/target/build-thrae-fn/github.com/aether-lang-dev/thrae.js ESBUILD=... ../three.js/sae-port/interactive/build.sh
# in sae: the routes build, from the same accel build
SAE_ACCEL_ROUTES=../sae-accelerators/target/build-thrae-fn AETHER_UI_WITH_DRIVER=1 ./build.sh
SAE_TEST_BIN=$PWD/target/build/bin/sae-driver-accel SAE_TEST_FLAGS="--uncontained-gfx --accel-stats" tests/run_spec.sh ~/scm/three.js/sae-port/interactive/spec_interactive.ae ~/scm/three.js/sae-port/interactive/page
```

## Verified (2026-12-03)

`spec_interactive.ae`, on cachyos (CachyOS, Mesa 26.3.1 llvmpipe under
Xvfb, `SAE_INTERACTIVE_RASTER=llvmpipe`), an 800x600 window (a 776x460
view under the buttons), sae and sae-gfx built with Aether 0.964.0, ae3d at
main (ae3d.batch version 10):

- one mesh, the cubes in view drawn (about 520 of the 2,000 as the camera
  turns, 540 at the pose: three.js's own count there) and the rest culled,
  no error from the helper;
- the page's JavaScript timed ("interactive js", above);
- the picture moves as the camera turns; Pause and Resume (each greyed out
  while the other applies) stop it where it is and carry on;
- "Reference pose" picks cube 1995, and every pixel is held to three.js's
  pictures, above;
- the pointer moved over the view (sae's `vg.on_move`): cube 325 at the
  centre, then cube 1995 again, each drawn red.

On ae-x64 (Ubuntu 22.04 VM, Mesa 23.2.1 llvmpipe under Xvfb, the same
builds) the spec passes too: cube 1995 and cube 325 picked, the pose
100.00% within 6/255 of three.js on Mesa 26.3's llvmpipe (printed, not
held there) and 99.90% of SwiftShader's; the page's JavaScript 236 ms a
frame (picking 66, render 170), the helper 587 ms a picture.

The earlier pages hold with AeRenderer's culling (each page's bundle
built again; the same builds, cachyos): cube, crate (99.99%), horse
(99.69%), spotlight (99.88%), hemisphere (99.96%), pointlight (99.96%),
instancing (99.73%), helmet (98.97%), drawrange (99.64%; what is drawn
99.93% against the same llvmpipe), marchingcubes (99.98%) and terrain
(100.00%), their numbers as they were; sae's `spec_nav` (51),
`spec_aevg` (11, with `vg.on_move`), `spec_gfx_service` (3),
`spec_gfx_queue` (14) and `tests/check_gate.sh`; ae3d's `tests/test_batch`
and `tests/test_canvas` (ae3d main, unchanged).

```sh
ESBUILD=/path/to/esbuild sae-port/interactive/build.sh
cd ~/scm/sae && SAE_INTERACTIVE_RASTER=llvmpipe SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/interactive/spec_interactive.ae ~/scm/three.js/sae-port/interactive/page
SAEJS=~/scm/sae/target/saejs; $SAEJS sae-port/interactive/dist/profile.js   # or: node sae-port/interactive/dist/profile.js
```

To watch it:

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/interactive/page 8090 &
~/scm/sae/target/build/bin/sae http://127.0.0.1:8090/ --uncontained-gfx
```

A reference picture for another view size: `reference/make_ref.sh W H`
(python3 and chromium; it serves this checkout on 127.0.0.1 while it
runs), and with `RASTER=llvmpipe` under `xvfb-run` the llvmpipe one.

## ae-x64's own llvmpipe (2026-12-10)

ae-x64's Mesa 23.2.1 llvmpipe (LLVM 15) is not cachyos's Mesa 26.3, so the
page also has pictures of three.js drawn on ae-x64's own llvmpipe
(`reference/three-*-llvmpipe-mesa23*.png`, from `make_ref.sh` with
`RASTER=llvmpipe-mesa23` and a Chrome for Testing that draws on the host's
Mesa; `../REFERENCES.md` has the recipe and the proof). With
`SAE_INTERACTIVE_RASTER=llvmpipe-mesa23` the spec holds sae's picture to them (with
`SAE_INTERACTIVE_RASTER=llvmpipe` to the Mesa 26.3 ones, cachyos, unchanged).

The pose and the pose with the pointer moved: every pixel 100.00% within 6/255
(worst 20/255), the cubes 100.00%; against SwiftShader 99.90% as before.
