# three.js's dynamic instancing example on sae

`examples/webgl_instancing_dynamic.html`, as a sae page (`page/index.ts`):
10,000 boxes of one `InstancedMesh` (`BoxGeometry`, `MeshStandardMaterial`
with the example's texture map, `NeutralToneMapping`, a light blue
background), each bobbing on its own seed, their matrices rewritten every
frame, their colours swept by the example's TWEEN every three seconds, the
camera going round on a `THREE.Timer`, lit by the example's
`scene.environment` alone (`PMREMGenerator.fromScene(new RoomEnvironment(),
0.04)`). three.js's JS runs unmodified on sae's engine; `AeRenderer` sends
the instances' matrices and colours as an instance set in the frame's one
batch, and the RoomEnvironment's scene once; sae's GPU helper (sae-gfx:
ae3d in a process of its own) makes three.js's PMREM of that scene and
draws the boxes lit by it in one instanced draw; `gfx.view` shows it.

Three steps: instanced drawing, the environment map, and the accelerators
(`sae-accelerators`), for which the page's per-frame JavaScript is the
baseline.

## Screenshots

![instancing in sae's window](screenshots/sae-window.png)

*The page in sae's window, the reference pose (3 s into the example's clock, the colour sweep half way from cyan to yellow), lit by the example's RoomEnvironment; the window as sae's test driver saves it (`b.screenshot`), on ae-x64 (Ubuntu 22.04, Mesa llvmpipe, Xvfb), 2026-12-01.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x410.png) |

*The same pose, the view's exact pixels: left from sae, on ae-x64 (Ubuntu 22.04, Mesa llvmpipe, Xvfb), 2026-12-01; right three.js's own WebGLRenderer (`reference/make_ref.sh`). `reference/check.py` holds the two together in the spec.*

What it took:

- **Instanced draws** (ae3d.batch version 5): a batch carries instance
  sets, each an id, a count and each instance's matrix and colour, which
  ae3d keeps till they are freed. A draw names a set and how many of its
  instances it draws (`InstancedMesh.count`). ae3d draws them with one
  `glDrawElementsInstanced`, as three.js's shader chunks take them: the
  instance's matrix before the object's (`instancing_vertex`), the normal
  through the matrix's turn divided by each column's length squared
  (`defaultnormal_vertex`), the material's colour times the instance's
  (`color_vertex`). In the shadow maps too, though this page has none.
- **Sent only when changed, copied whole**: `AeRenderer` sends a set's
  `instanceMatrix` when its version moves (`needsUpdate`), and its
  `instanceColor` likewise, each as one typed-array copy into the batch;
  ae3d hands each to the GPU in one copy too. A frame of 10,000 matrices
  and colours is a 761 KB batch; writing it takes under a millisecond of
  the page's time.
- **sae**: `gfx.submit` takes version 5, with a page's live instance sets
  (256) and instances (131,072) held to limits. A batch is now often more
  than the helper's socket holds, and a page whose frames take half a
  second ticks seldom, so the batches piled up behind one another till the
  helper was taken for hung ("did not draw frame 15 within 3000 ms"). Each
  tick now waits up to 25 ms for the helper to take what is queued
  (`gfx.flush`).
- **The environment** (ae3d.batch version 6): `AePMREMGenerator`
  (`src/renderers/sae/AePMREMGenerator.js`, the bundle's
  `PMREMGenerator`) keeps three.js's PMREMGenerator's shape, so the
  example's code runs as written; its texture keeps the scene it was made
  from, the blur, near and far. `AeRenderer` sends that scene once, in the
  first frame's batch: the RoomEnvironment's point light and its draws (the
  room seen from inside, its six boxes as an instance set, its six light
  panels, each emissive Lambert). The GPU helper makes three.js's PMREM of
  it as three.js's PMREMGenerator does, in quoted passes of ae3d's own: the
  scene drawn into a cube of six 256-texel faces (half floats, linear),
  blurred twice by the spherical Gaussian of sigma 0.04, mipmapped, then
  its six levels filtered (the sharp ones by 256 GGX samples a texel, the
  last three integrated over the 16-texel level). Each box's standard
  material takes its irradiance and its radiance (roughness 1: both from
  the last level, 8 texels a face) as three.js's lights_fragment_maps
  does. The cube is kept in a 2D texture and read as OpenGL reads a cube,
  seamlessly; across a corner it reads one face's texel where OpenGL
  averages three. Making it is the helper's one long piece of work (below);
  sae allows a batch carrying one that time (docs/gpu-pages.md).

Differences from the example, each said in `page/index.ts`: the
instances' loop is a function, `moveInstances` (`instances.js`, in the
bundle), the example's loop line for line with its free variables passed
in, so that thrae.js can route it whole (below); the
seeds and base colours come from a seeded generator so `reference/ref.html`
can make the same boxes; no `timer.connect(document)` (a sae page has no
document); the reference pose takes the first frame's `camera.up` (the
example tilts it after `lookAt`, so each frame takes the frame before's
tilt); the page times its own JavaScript.

`build.sh` bundles `three-sae.js` (the core, `AeRenderer`,
`AeTextureLoader` as `TextureLoader`, `AePMREMGenerator` as
`PMREMGenerator`, and the example's `RoomEnvironment` and
`tween.module.js` as upstream ships them) with esbuild (0.25) into
`dist/three-sae.js` and copies it to `page/`; and `dist/profile.js`, the
same as a classic script with `profile.js` after it.

## Its JavaScript's time (the accelerators' baseline)

The example's frame on sae's QuickJS, 10,000 instances, the colour sweep
running (it sets every instance's colour while it runs):

| ms a frame | in the page, ae-x64 | `profile.js` on saejs, ae-x64 | `profile.js` on saejs, Mac (M6) | `profile.js` on Node, Mac |
|---|--:|--:|--:|--:|
| the whole frame | 534 | 237 | 45.6 | 1.6 |
| the instances' loop | 377 | 163 | 30.6 | 1.1 |
| `computeBoundingSphere` | 158 | 73 | 14.9 | 0.4 |
| `renderer.render` (the batch written) | 0.7 | 0.3 | 0.1 | 0.1 |

In the page: the median of 60 frames, printed every 60 ("instancing js"),
from `spec_instancing.ae`'s run on ae-x64 (Ubuntu 22.04 VM, 4 vCPU of a
Ryzen 5 3500U, sae built with Aether 0.958.0), 2026-12-01. `profile.js`:
the median of 9 frames, no window, `sae/target/saejs` (sae's engine with
only `print`) built with Aether 0.958.0. sae's QuickJS is about 30 times
Node on the Mac, and ae-x64 about 5 times slower than the Mac again. In the
page the same frame takes about twice what it takes on saejs: the page
shares the VM's four cores with sae's window and the GPU helper (llvmpipe
draws on all of them). So the page runs at about two frames a second
there.

Where the loop's time goes (`profile.js`, each step on its own over all
10,000 instances, ms):

| step | saejs, ae-x64 | saejs, Mac |
|---|--:|--:|
| `matrix.decompose` | 74.5 | 14.2 |
| the colour (`color.set(hex).multiply`, `setColorAt`) | 26.9 | 5.3 |
| `getMatrixAt` | 10.9 | 3.2 |
| `updateMatrix` (compose) | 12.2 | 2.8 |
| `setMatrixAt` | 9.2 | 2.3 |
| `position.length()` | 4.8 | 0.9 |
| the sine | 3.0 | 0.7 |

`decompose` (a determinant, three square roots, a rotation matrix's
quaternion) is half of the loop, and `computeBoundingSphere` (every
instance's matrix read back and a box through it) is a third of the frame.
The batch itself costs nothing to speak of. The GPU helper drew each
picture in 120 to 260 ms on llvmpipe, so the JavaScript, not the drawing,
sets the frame rate.

## The accelerators (2026-12-01)

The loop as one route: `sae-port/accel/sae-port/instancing/instances.js/
moveInstances` (its README), a kernel doing all 10,000 instances in one
call once its checks hold, the library's own routes (sae-accelerators'
three.js packs, which apply to thrae.js where its functions hash as r187's)
for the rest. The frame's JavaScript without the render (sae-accelerators'
`harness/instancing-thrae.sh`, 200 frames, the median of 5 runs, every
frame's matrices, colours and bounding sphere identical every way):

| machine | unrouted | library functions routed | the loop routed | Node (V8 JIT) |
|---|--:|--:|--:|--:|
| Mac (M6) | 43.9 ms | 16.9 ms | 0.49 ms | 1.11 ms |
| ghostbsd (i3-8109U, FreeBSD) | 163 ms | 62.5 ms | 3.40 ms | 5.19 ms |
| cachyos (N100) | 155 ms | 58.0 ms | 2.04 ms | 3.46 ms |
| ae-x64 (VM) | 223 ms | 89.3 ms | 2.41 ms | - |

So on sae's QuickJS the frame would take under half of what V8 takes.
**sae did not run routes then**: it had no `__ae_route`/`__ae_kernel`, its
contrib.quickjs lacked the engine change, and no route table was linked into
it (below, "In sae").
The page's bundle can be built marked, and runs
as before, every marked function falling back to its JavaScript:

```sh
# in sae-accelerators, after harness/thrae.sh
THRAE_ROOT=$PWD/target/build-thrae-loop/github.com/aether-lang-dev/thrae.js ESBUILD=... ../three.js/sae-port/instancing/build.sh
```

`spec_instancing.ae` passes on that bundle on ae-x64 (the same build of
sae and sae-gfx, ae3d at `feat/batch-environment`), the reference pose
unchanged: 99.72% of all pixels within 6/255 and 99.68% of the boxes',
median 1/255; the page's JavaScript 455 ms a frame there, as before.

### In sae (2026-12-02, behind a build switch that is off)

sae can now run them, in a build made for it: `SAE_ACCEL_ROUTES=<accel
build dir> ./build.sh` makes `sae-accel` beside `sae`, with the two globals,
the dispatcher and the route table of that `accel build` linked in (sae's
`docs/accelerator-routes.md`, a review note for Paul and Nic: the security
boundary changes only when they turn it on). It needs an Aether with
contrib.quickjs's raw host functions (aether#3970). `routes.sh` runs this
page four ways (sae with the bundle as written, sae with the marked bundle,
`sae-accel --no-accel-routes`, `sae-accel`) on Linux under Xvfb:

- `page/adversarial.ts`: 56 malformed calls through the marked functions
  (holes, getters, proxies, frozen, short and huge arrays, detached, shared
  and resized buffers, replaced methods and closures, bad indices) and 151
  straight calls of the two globals: every line the same all four ways, no
  crash, no route disabled;
- `page/bench.ts`: the page's frame on a fixed clock (frame k at k/60 s),
  every batch hashed: byte-identical every way, every run; the frame's
  JavaScript on cachyos 259-303 ms (sae), 3.3-7.6 ms (`sae-accel`).

```sh
SAE=~/scm/sae ACCEL=<sae-accelerators>/target/build-thrae-loop ESBUILD=... R=3 sae-port/instancing/routes.sh
```

## Verified (2026-12-01)

`spec_instancing.ae`, on ae-x64 (Ubuntu 22.04, Mesa 23.2.1 llvmpipe under
Xvfb, an 800x600 window: a 776x410 view under the buttons):

- one draw of one set of 10,000 instances, no light but the environment,
  and the map, each frame's batch 760,480 bytes (640,480 while no sweep
  runs: the matrices alone), no error from the helper; the environment
  sent once with the first frame and made by the helper in 2.9 to 3.6 s
  (Mesa's llvmpipe, a CPU: three of them, one for each view size the
  window gave the page);
- the page's JavaScript timed a frame (above);
- the picture moves as the boxes bob and the camera goes round; Pause and
  Resume (each greyed out while the other applies) stop it where it is and
  carry on;
- "Reference pose" holds the frame at 3 s with the sweep half way, and
  every pixel of that pose is held to three.js's own `WebGLRenderer`'s
  picture of it (`reference/three-776x410.png`, from `reference/ref.html`
  in a headless Chromium on cachyos, without antialiasing, its
  `scene.environment` three.js's own PMREM of the RoomEnvironment) by
  `reference/check.py`; so are the boxes' pixels on their own (where
  three.js's picture differs from its picture of the same view without
  them, `reference/three-776x410-flat.png`):

```
776x410, every pixel: within 6/255 99.72% (at least 97%); median 1/255 (at most 2); 99th 4/255, worst 235/255
  the boxes, 273262 pixels: within 6/255 99.68% (at least 97%); median 1/255 (at most 2); 99th 5/255, worst 235/255
```

The pixels that differ most are on the boxes' edges, where two rasterisers
round a triangle's edge differently. The environment itself, read along
the six axes (its last level, the irradiance a box face takes), is
three.js's to 0.02%, but for one row of one light panel: the +x panel's
top edge falls 0.014 of a texel past a texel's centre in its cube face,
and Chromium's SwiftShader, which draws the reference, covers that row
(its vertices on a coarser subpixel grid) where llvmpipe does not, so
three.js's environment is 1% brighter along +x and 0.26% elsewhere. The
boxes come out a little darker than three.js's (about 1/255 in red and
green, 0.8 in blue), as they did under phase 1's stand-in lights (1, 0.9
and 0.1): most of it is not the environment's. On the way, half-float
targets on llvmpipe (which rounds a colour written to one toward zero)
left the environment 0.24% dark and the boxes' median at 2/255; ae3d
keeps the cube and its levels in full floats.

The earlier pages hold on version 6 (the same build, ae-x64): cube, crate
(99.56%), horse (99.69%), spotlight (99.88%), hemisphere (99.96%) and
pointlight (99.96%), the cube's and crate's specs now expecting batches 52
bytes longer (version 6's 13 words of environments, none); sae's
`spec_nav` (51) and `spec_gfx_service` (3); ae3d's `tests/test_batch` and
`tests/test_canvas` pass.

```sh
ESBUILD=/path/to/esbuild sae-port/instancing/build.sh
cd ~/scm/sae && SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/instancing/spec_instancing.ae ~/scm/three.js/sae-port/instancing/page
SAEJS=~/scm/sae/target/saejs; $SAEJS sae-port/instancing/dist/profile.js   # or: node sae-port/instancing/dist/profile.js
```

To watch it:

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/instancing/page 8090 &
~/scm/sae/target/build/bin/sae http://127.0.0.1:8090/ --uncontained-gfx
```

A reference picture for another view size: `reference/make_ref.sh W H`
(python3 and chromium; it serves this checkout on 127.0.0.1 while it runs).
