# Spike step 2: the README's cube through AeRenderer

`src/renderers/sae/AeRenderer.js` stands in for `WebGLRenderer`. Its
`render(scene, camera)` walks the scene once and hands the host one batch a
frame (`gfx.submit`): the camera, each visible mesh's world matrix and
material, and the geometry that is new or whose attributes changed
(`version`). The layout is ae3d's (`ae3d.batch`, version 3 since 2026-11-29: textures; version 2 added lights, aether-lang-dev/ae3d#1109; version 1 was aether-lang-dev/ae3d#1102).
This first cut draws `Mesh` + `MeshNormalMaterial`, front or both sides,
and warns once for anything else.

## Screenshots

![cube in sae's window](screenshots/sae-window.png)

*The page in sae's window, the last pose, t = 2600 ms; the window as sae's test driver saves it (`b.screenshot`), on ae-x64 (Ubuntu 22.04, Mesa llvmpipe, Xvfb), 2026-11-29.*

![sae's view](screenshots/sae-view.png)

*The view's exact pixels at the same pose, from sae, on ae-x64 (Ubuntu 22.04, Mesa llvmpipe, Xvfb), 2026-11-29. This example has no WebGLRenderer picture to set beside it: its spec holds each face's colour to what three.js's own maths says (see below).*

- `three-sae.js` is what a page imports: the scene graph, cameras,
  geometries, `MeshNormalMaterial` and `AeRenderer`, three.js's files
  unmodified. `build.sh` bundles it with esbuild as an ES module
  (`dist/three-sae.js`, which sae's lowerer takes as a module in 30 ms) and
  as a classic script with `readme_cube.js` after it.
- `readme_cube.js` is the README's example (fov 70, `BoxGeometry(0.2)`,
  `rotation.x = t/2000`, `rotation.y = t/1000`) on a stand-in `gfx` that
  keeps each batch. For t = 1200 and 2600 ms it prints the batch and what
  three.js itself says the picture must be: each face the eye sees, its
  centre's pixel, and its colour through three.js's own normal matrix.
  Its output is byte-identical on Node and on sae's engine (`tools/saejs`).
- `check_frame.py` splits that output into batch files and holds ae3d's
  pictures of them to it.

## Verified (2026-11-26)

On cachyos (Mesa 26.3.1 llvmpipe under Xvfb, ae3d#1102's `test_batch`):

```
  ok   t=1200: face 1 at (120, 138) is (81, 60, 226), three.js says (81, 60, 226)
  ok   t=1200: face 2 at (128, 112) is (128, 233, 199), three.js says (127, 233, 199)
  ok   t=1200: face 4 at (145, 131) is (246, 101, 166), three.js says (246, 101, 166)
  ok   t=1200: 2192 pixels covered, the corners clear
  ok   t=2600: face 2 at (128, 122) is (128, 162, 250), three.js says (128, 162, 250)
  ok   t=2600: 1812 pixels covered, the corners clear
  ok   the frames differ in 1633 pixels
```

The first batch is 1,328 bytes (the cube's 24 vertices and 36 indices
with its draw); the second, the mesh kept, is 400. (Version 3's were
1,284 and 356: version 4 added eleven words a draw for the Phong's
specular, an alpha map and an alpha test. Version 3 before its header grew to 48 words: 1,252 and 324. Version 2's were 1,216
and 288: version 3 added a textures count, a texture frees count and seven
words a draw for its map. Version 1's were
1,176 and 252: version 2 added a lights count, a mesh's attributes word
and eight words a draw for the standard material.)

```sh
ESBUILD=/path/to/esbuild sae-port/cube/build.sh
SAEJS=~/scm/sae/target/saejs; $SAEJS sae-port/cube/dist/readme_cube.js > out/dump.txt
files=$(python3 check_frame.py split out/dump.txt out)
AE3D_BATCH_FILES="$files" AE3D_BATCH_OUT=out xvfb-run -a ~/ae3d/build/test_batch
python3 check_frame.py check out/dump.txt out
```

## On sae itself

`page/index.ts` is the same README example as a sae page, importing
`./three-sae.js` (copied there by `build.sh`), and shown with `gfx.view`:
sae's GPU helper, sae-gfx (ae3d in a process of its own, over std.ipc; sae's
`docs/gpu-pages.md`, "The GPU helper"), draws each batch offscreen and sends
the picture back. The page turns the cube for 60 frames, then holds two
poses (t = 1200 and 2600 ms) and prints, for each, what three.js's own
maths says the picture must be (each face the eye sees: its centre's pixel
and colour, as `readme_cube.js` works it out), then turns it until its scene
is lost. "New scene" disposes of the renderer and draws a new one in the
same place (a new gfx scene, and a new helper if the last one went).

The view follows the window, as the README's canvas does
(`renderer.setSize(window.innerWidth, window.innerHeight)`): `ui.on_resize`
gives the window's size, less sae's chrome and the row above the view, and
the camera's aspect and the renderer's size follow it once the size has
rested for 150 ms. A gfx scene's size is fixed when it is made, so
`AeRenderer.setSize` makes a new one, and the page shows it with a new
`gfx.view` in the same `vg.scene`; the old scene's view gives its pixels
back to the page (sae's `gfx.free`). Each pose's expectation is printed at
the view's size then (`cube expect 1200 at 776x460: ...`), which the spec
reads.

To watch it (the page served, then sae opened on it):

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/cube/page 8090 &
~/scm/sae/target/build/bin/sae http://127.0.0.1:8090/ --uncontained-gfx
```

`spec_cube.ae` runs on sae's harness, after sae's `gfx/build.sh`:

```sh
cd ~/scm/sae && SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/cube/spec_cube.ae ~/scm/three.js/sae-port/cube/page
```

It checks the batches (frame 1 is 1,328 bytes, frame 60 400, as on Node),
that the turning cube is drawn, each pose's faces at the view's pixels to
3/255 of three.js's colours, the two pictures differing, and the helper
killed mid-run (`kill -9`): the page is told its scene is lost and goes on,
and a new scene is drawn by a new helper. `--uncontained-gfx`: no process
sandbox can hold a GL driver yet (sae's `docs/gpu-pages.md`, "Containment").

Verified 2026-11-27 on cachyos, Mesa 26.3.1 llvmpipe under Xvfb: it
passes, every one of the 60 live frames drawn. With the view following the
window, 2026-11-28 on ae-x64 (Ubuntu 22.04, Mesa llvmpipe under Xvfb, an
800x600 window: a 776x460 view): it passes. Watched on macOS 27 (Apple M6,
OpenGL 4.1 on Metal), 2026-11-28: 60 frames in about 970 ms, each picture
drawn in 1 to 2 ms and back in 4.
