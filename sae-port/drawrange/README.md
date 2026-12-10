# three.js's drawrange example on sae

`examples/webgl_buffergeometry_drawrange.html`, as a sae page
(`page/index.ts`): 500 of 1,000 particles moving inside an 800-unit box,
each joined by a line to every other particle within `minDistance` (150),
the line fading with the distance; the points (`PointsMaterial`, 3 pixels,
no size attenuation), the lines (`LineBasicMaterial` with vertex colours)
and the box's outline (a `BoxHelper`) each added to what is there
(`AdditiveBlending`), the whole turning slowly; the camera on three.js's
own `OrbitControls`. Every frame the example's JavaScript goes over every
pair of particles, writes the lines' positions and colours into two
3-million-float buffers and counts the connections, and the lines
geometry's `drawRange` is set to them. three.js's JS runs unmodified on
sae's engine; `AeRenderer` sends the points' and the lines' drawn parts as
bare meshes (positions and colours alone) in the frame's one batch; sae's
GPU helper (sae-gfx: ae3d in a process of its own) draws them, adding
each; `gfx.view` shows it.

The example's lil-gui panel is sae's toggles and sliders (its six controls,
in its order).

## Screenshots

![drawrange in sae's window](screenshots/sae-window.png)

*The page in sae's window, the reference pose (the particles made from the seed and moved 120 frames, the group turned 0.4 radians), on cachyos (CachyOS, Mesa 26.3 llvmpipe, Xvfb), 2026-12-02.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer (SwiftShader) |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x350.png) |

*The same pose, the view's exact pixels: left from sae on cachyos; right three.js's own WebGLRenderer in a headless Chromium (`reference/make_ref.sh`).*

What it took:

- **Points** (ae3d.batch version 8): a mesh of points, each a square of its
  size in pixels about the point, as WebGL draws a `gl_PointSize` point:
  the pixels whose centres the square covers, a point whose centre is
  outside the clip volume not drawn at all. ae3d makes each point four
  vertices and two triangles and its vertex shader moves the corners out in
  clip space (`size` pixels, or with `sizeAttenuation` the size times
  three.js's scale over the point's distance).
- **drawRange**: `AeRenderer` sends the part of a geometry
  `WebGLRenderer.renderBufferDirect` draws (of its index, or of its
  vertices), whole segments or triangles, as the mesh, again whenever the
  range or the attributes move. A line's or a point's mesh goes **bare**:
  its positions and colours alone, 6 words a vertex where a mesh sent
  whole takes 11; and `LineSegments` that are not indexed go in order, a
  pair a segment, with no index made. So a frame of 2,800 connections is a
  batch of about 140 KB, not the 3-million-float buffers.
- **Blending**: a transparent material is blended over what is there by
  its alpha (`NormalBlending`), and an `AdditiveBlending` one is added to
  it, as WebGL's `blendFunc(SRC_ALPHA, ONE)` adds it; the depth is tested
  and written either way, as three.js leaves it. ae3d's canvas draw blends
  one way and a canvas of bytes clamps what a pixel shader writes, so a
  batch with an adding draw is drawn on a float canvas of its size first,
  each adding draw writing its colour times its alpha over 2^-20, blended
  over by 2^-20, then copied onto the canvas, clamped there as WebGL's
  byte canvas clamps (the same for colours that only add).
- **Draw order**: the transparent draws go after the opaque ones in
  three.js's order for them (`reversePainterSortStable`: group order,
  `renderOrder`, the farthest bounding-sphere centre first, then the id).
  With depth written, which of two crossing lines is added first decides
  what shows, so the order is three.js's to the draw.
- **sae**: `gfx.submit` takes version 8.

Differences from the example, each said in `page/index.ts`: the loop is a
function, `connectParticles` (`particles.js`, in the bundle), the example's
loop line for line with its free variables passed in, returning the
connections, so that thrae.js can route it whole (below); the particles'
places and velocities come from a seeded generator, in the example's
order, so `reference/ref.html` can make the same particles; lil-gui is
sae's toggles and sliders; no Stats panel; the group's turn is the page's
clock (Pause and Resume stop it); the page times its own JavaScript.

`build.sh` bundles `three-sae.js` (the core, `AeRenderer`,
`AePointerSurface`, the examples' `OrbitControls`, and the loop) with
esbuild (0.25) into `dist/three-sae.js` and copies it to `page/`; and
`dist/profile.js`, the same as a classic script with `profile.js` after it.

## Its JavaScript's time

The example's frame on sae's QuickJS: the loop over every pair, then
`renderer.render` (the batch written), ms a frame.

| ms a frame | in the page, cachyos | in the page, ae-x64 | `profile.js` on saejs, Mac (M6) | `profile.js` on Node, Mac |
|---|--:|--:|--:|--:|
| 500 particles: the loop | 64.9 | 105.5 | 11.6 | 0.19 |
| 500 particles: render | 0.4 | 0.5 | 0.17 | 0.16 |
| 1,000 particles: the loop | 257.8 | 406.9 | 47.0 | 0.77 |
| 1,000 particles: render | 0.6 | 0.7 | 0.19 | 0.18 |

In the page: the median of 60 frames ("drawrange js", printed every 60)
from `spec_drawrange.ae`'s run, sae built with Aether 0.958.0, 2026-12-02:
cachyos (an N100, Xvfb, the GPU helper on llvmpipe sharing its four
cores) and ae-x64 (Ubuntu 22.04 VM, 4 vCPU of a Ryzen 5 3500U). `profile.js`:
200 frames, the median after the first 20, no window, sae's `saejs`
(sae's engine with only `print`) built with Aether 0.958.0; its hash line
(every frame's connections, lines, particles and batch) is the same on
saejs and Node. sae's QuickJS takes about 60 times Node's time for the
loop; the page's frame on cachyos is 15 frames a second at 500 particles
and 4 at 1,000. The batch costs nothing to speak of: the drawn parts go in
as typed-array copies (142 KB at the reference pose). The loop is the
frame.

## The accelerators

The loop as one route: `sae-port/accel/sae-port/drawrange/particles.js/
connectParticles` (its README), a kernel doing every particle and every
pair in one call once its checks hold. The frame's JavaScript
(sae-accelerators' `harness/drawrange-thrae.sh`: the loop, then
`renderer.render` with a stand-in gfx, 200 frames, the median of 5 runs;
the hash line identical every way):

| ms a frame (loop / loop + render) | unrouted | the loop routed | Node (V8 JIT) |
|---|--:|--:|--:|
| Mac (M6), 500 particles | 12.1 / 12.3 | 0.25 / 0.40 | 0.19 / 0.36 |
| Mac (M6), 1,000 particles | 48.1 / 48.3 | 0.72 / 0.88 | 0.78 / 0.95 |
| cachyos (N100), 500 particles | 26.0 / 27.4 | 0.82 / 1.98 | 0.61 / 1.82 |
| cachyos (N100), 1,000 particles | 106.7 / 108.2 | 2.39 / 3.74 | 2.40 / 3.69 |

So on sae's QuickJS, routed, the frame would take about what V8 takes.
**sae does not run routes yet** (sae-accelerators' TODO.md, "Getting into
sae"), so in the page these are not the numbers yet. The page's bundle can
be built marked, and runs as before, the marked function falling back to
its JavaScript:

```sh
# in sae-accelerators, after harness/thrae.sh
THRAE_ROOT=$PWD/target/build-thrae-loop/github.com/aether-lang-dev/thrae.js ESBUILD=... ../three.js/sae-port/drawrange/build.sh
```

## Held to three.js's picture

The reference pose (the particles made from the seed, moved 120 frames by
the loop: 2,806 connections; the group turned 0.4 radians), 776 by 350,
every pixel held to three.js's own `WebGLRenderer`'s picture of it
(`reference/check.py`: at least 97% within 6/255, the median at most
2/255), and what is drawn on its own (the pixels where either picture is
brighter than 3/255): the pose, the pose without the lines (showLines off)
and without the points (showDots off).

| sae on cachyos (Mesa 26.3 llvmpipe) and on ae-x64 (Mesa 23.2), alike | every pixel within 6/255 | what is drawn within 6/255, median |
|---|--:|--:|
| the pose, against three.js on the same llvmpipe | 99.99% | 99.93% of 27,021, 0/255 |
| without the lines, against the same llvmpipe | 100.00% | 100.00% of 6,026, 0/255 |
| without the points, against the same llvmpipe | 100.00% | 99.95% of 26,403, 0/255 |
| the pose, against three.js on SwiftShader | 99.64% | 96.43% of 27,187, 0/255 |
| without the lines, against SwiftShader | 99.93% | 97.08% of 6,120, 0/255 |
| without the points, against SwiftShader | 99.64% | 96.29% of 26,571, 0/255 |

**Why what is drawn falls short of 97% against SwiftShader.** The lines
are one pixel wide, and two rasterisers step along a line differently: a
pixel of it lands one over, and a pixel one over on black is a whole
difference. three.js's own `WebGLRenderer` on llvmpipe (Chromium's ANGLE on
OpenGL) against the same on SwiftShader keeps 96.45% of what is drawn
within 6/255 (the dots alone 97.08%, the lines alone 96.30%), the same
shortfall as sae's, so it is the rasterisers', not the maths: against
three.js on the same llvmpipe sae holds at 99.93% (the dots to the pixel).
The 19 pixels past 6/255 there were not traced; the one known
difference that can make them is that WebGL rounds each draw's sum to a
byte where ae3d keeps floats till the copy, which moves a sum by a level,
not by 6. The spec holds the whole picture to SwiftShader's, as the
earlier pages' references are drawn, and what is drawn to three.js on the
same llvmpipe where the lane's llvmpipe is the reference's
(`SAE_DRAWRANGE_RASTER=llvmpipe`, cachyos); it prints both either way.
On ae-x64 (Mesa 23.2) the numbers are cachyos's to the pixel.

## Verified (2026-12-02)

`spec_drawrange.ae`, on cachyos (CachyOS, Mesa 26.3.1 llvmpipe under
Xvfb, `SAE_DRAWRANGE_RASTER=llvmpipe`) and on ae-x64 (Ubuntu 22.04, Mesa
23.2.1 llvmpipe under Xvfb), an 800x600 window (a 776x350 view under the
buttons and the controls), sae and sae-gfx built with Aether 0.958.0, ae3d
at `feat/batch-points` (ae3d.batch version 8, merged to main as aether-lang-dev/ae3d#1226):

- each frame three draws (the box's outline, the points, the lines), no
  error from the helper;
- the page's JavaScript timed a frame, at 500 particles and, the
  particleCount slider moved, at 1,000 (above);
- the picture moves as the particles move and the group turns; Pause and
  Resume (each greyed out while the other applies) stop it where it is
  and carry on;
- "Reference pose" makes the particles anew, moves them 120 frames and
  holds the group's turn; every pixel is held to three.js's pictures, and
  so are the pose without the lines and without the points (the showLines
  and showDots toggles), above.

The earlier pages hold on version 8 (the same builds, ae-x64 and cachyos):
cube, crate (99.99%), horse (99.69%), spotlight (99.88%), hemisphere
(99.96%), pointlight (99.96%), instancing (99.73%) and helmet (98.39% on
ae-x64, 98.97% on cachyos); sae's `spec_nav` (51, with version 8's points,
blending and their refusals) and `spec_gfx_service` (3); ae3d's
`tests/test_batch` and `tests/test_canvas`. One pointlight run on cachyos
lost its helper (it did not draw frame 124 within 3 s, with another agent's
specs on the machine); the rerun passed.

```sh
ESBUILD=/path/to/esbuild sae-port/drawrange/build.sh
cd ~/scm/sae && SAE_DRAWRANGE_RASTER=llvmpipe SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/drawrange/spec_drawrange.ae ~/scm/three.js/sae-port/drawrange/page
SAEJS=~/scm/sae/target/saejs; $SAEJS sae-port/drawrange/dist/profile.js   # or: node sae-port/drawrange/dist/profile.js
```

To watch it:

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/drawrange/page 8090 &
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
`SAE_DRAWRANGE_RASTER=llvmpipe-mesa23` the spec holds sae's picture to them (with
`SAE_DRAWRANGE_RASTER=llvmpipe` to the Mesa 26.3 ones, cachyos, unchanged).

The pose: every pixel 99.99% within 6/255, what is drawn 99.93% (dots 100.00%,
lines 99.95%, worst 180/255); against SwiftShader 99.64% whole as before, what
is drawn printed (96.43%).
