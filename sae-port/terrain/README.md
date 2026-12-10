# three.js's terrain example on sae

`examples/webgl_geometry_terrain.html`, as a sae page (`page/index.ts`):
terrain in fog. A 7500 by 7500 `PlaneGeometry` of 256 by 256 vertices,
laid flat and raised to a heightmap made of four octaves of the examples'
`ImprovedNoise` (`examples/jsm/math/ImprovedNoise.js`, as upstream ships
it), drawn with a `MeshBasicMaterial` whose map is that heightmap shaded
pixel by pixel (the slope toward the sun) on a 256-pixel 2D canvas, drawn
four times the size on a second (1024 by 1024) and lifted pixel by pixel by
the example's seeded noise; a `FogExp2` the colour of the background
(density 0.0025); the camera on the examples' `FirstPersonControls`. three.js's
JS runs unmodified on sae's engine; `AeRenderer` sends the mesh and the
texture's pixels once, in the first batch (7.85 MB), and each frame after
only the view (716 bytes); sae's GPU helper (sae-gfx: ae3d in a process of
its own) keeps them and draws each frame; `gfx.view` shows it.

Unlike the earlier pages, the JavaScript that costs runs once, at start-up:
262,144 calls of `ImprovedNoise.noise` for the heightmap, 65,536 pixels
shaded, a million pixels drawn between the small canvas's and a million
lifted by the generator. So what the accelerators shorten here is the time
to the first picture.

## Screenshots

![terrain in sae's window](screenshots/sae-window.png)

*The page in sae's window, the reference pose (the camera where the example puts it, its controls at rest), on cachyos (CachyOS, Mesa 26.3 llvmpipe, Xvfb), 2026-12-03.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer (SwiftShader) |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x460.png) |

*The same pose, the view's exact pixels: left from sae on cachyos; right three.js's own WebGLRenderer in a headless Chromium, the example's texture drawn on Chromium's own canvas (`reference/make_ref.sh`).*

What it took:

- **FogExp2** (ae3d.batch version 10, aether-lang-dev/ae3d#1229,
  merged): the batch's fog word takes three.js's `FogExp2`, its
  density in the near's place, and ae3d mixes the fog's colour in as
  three.js's `fog_fragment` does, after tone mapping and sRGB: `1 -
  exp(-density² depth²)` of it, depth the point's distance in front of the
  eye. (A linear `Fog` was there since version 3.)
- **A texture of pixels** (version 10): texture flag 512 sends RGBA bytes
  as they are, its width and height before them. `AeRenderer` sends a
  `DataTexture` of RGBA bytes so (no longer as a TGA made in JavaScript, a
  pixel at a time) and a `CanvasTexture` whose image is an `AeCanvas`
  (below), the first row read at v = 1 unless `flipY` is false, as three.js
  uploads them.
- **AeCanvas, the 2D canvas's stand-in** (`src/renderers/sae/AeCanvas.js`):
  sae has no canvas, so the page draws its texture on one written in
  JavaScript: a bitmap of RGBA bytes and the few things of
  `CanvasRenderingContext2D` three.js's examples use to make pixels:
  `fillStyle`/`fillRect` (solid colours, whole pixels), `getImageData` and
  `putImageData` (the bytes as they are), `scale`, `translate` and
  `setTransform` (scales and offsets, no rotation), and `drawImage` of
  another AeCanvas (or an ImageData) under the transform, read between its
  pixels (`imageSmoothingEnabled`, the default; or the nearest), held at its
  edges, each channel rounded to the nearest byte, a half up. Anything else
  throws, saying it is not in the stand-in. How close to a browser's, below.
- **FirstPersonControls** on an `AePointerSurface`: a drag on the view is
  its left button held (move forward, looking toward the drag), or its
  right one while the page's "backward" toggle is on (the surface's new
  `button`); keys (W, A, S, D, the arrows, R, F) come from `vg.on_key` while
  the view has the keyboard focus, each press a keydown and a keyup a
  quarter of a second after the last. The controls name `window` (for
  keys) and `document`; `build.sh` injects `dom.js`'s (esbuild `--inject`),
  a window of listeners the page hands the keys to.
- **sae**: `gfx.submit` takes version 10 (and its queue walks a texture of
  pixels by its width and height).

Differences from the example, each said in `page/index.ts`:
generateHeight and generateTexture are functions of thrae.js's
(`terrain.js`), the example's line for line, so that `profile.js`,
`reference/ref.html` and `sae-port/accel`'s tests run the same code; the
example's seeded `Math.random` (it replaces `Math.random` with
`Math.sin(seed++) * 10000`'s fraction from `Math.PI / 4`, and everything
after it draws from that, the geometry's uuid included) is kept, its seed
on an object (`terrain.js`'s `random`) where the example keeps it in a
closure, so that a kernel can read it and store it back; generateTexture
takes the function that makes a canvas (`() => new THREE.AeCanvas()`)
where the example calls `document.createElement( 'canvas' )`; the Timer is
not connected to a document; no Stats panel; "Pause", "Resume" and
"Reference pose" buttons; the page times its start-up.

`build.sh` bundles `three-sae.js` (the core, `AeRenderer`,
`AePointerSurface`, `AeCanvas`, the examples' `FirstPersonControls` and
`ImprovedNoise`, terrain.js) with esbuild (0.24 or 0.25), `dom.js`
injected, into `dist/three-sae.js` and copies it to `page/`; and
`dist/profile.js`, the same as a classic script with `profile.js` after it.

## The seed, and engines

The heightmap and the texture are the same on every engine but for the
generator: `Math.sin` is the C library's in QuickJS and V8's own fdlibm in
Node and Chromium, and they differ in the last bit for some arguments. Here
it does not show: `profile.js`'s hash line (the heights, the vertices, the
texture's pixels and the first batch) is `f1f960d2` on QuickJS on the Mac
(macOS's libm) and on cachyos (glibc), routed and not, and under Node on
both. (The upstream example's own generator, kept: replacing it with an
integer one would have made this certain, and the example no longer the
example.)

## AeCanvas against a browser's canvas

`reference/ref.html` draws the texture twice from the same seed, on
Chromium's canvas (as the example does) and on AeCanvas, and counts the
bytes that differ (1024 by 1024, 4,194,304 bytes; Chromium 158 on cachyos):

| Chromium's 2D canvas | bytes that differ | by how much |
|---|--:|--:|
| on the GPU, SwiftShader (`--use-angle=swiftshader`, the references') | 9,557 (0.23%) | 1 |
| on the GPU, Mesa's llvmpipe (`--use-angle=gl`) | 489,071 (11.66%) | 1 |
| in software (`--disable-gpu`) | 1,247,935 (29.75%) | 1 |

Every other byte is the same, and no byte is more than a level apart. The
differences are all in drawImage's magnification: a browser's filtering is
its graphics library's (Skia) and, on the GPU, the GPU's, and they round
differently from each other: Skia in software truncates each channel (every
byte at or under the stand-in's), SwiftShader rounds to the nearest with a
half mostly up (424 of 3,644 exact halves down in a 64-pixel probe), and
llvmpipe filters at its own precision. AeCanvas rounds to the nearest, a
half up: the closest of the three to the canvas the references use. So
the references are drawn both ways (`three-WxH.png` on Chromium's canvas,
`three-WxH-standin.png` with AeCanvas's pixels put on a browser canvas as
they are), and the spec holds sae's picture to both.

## Held to three.js's picture

The reference pose (the camera at (100, 800, -800) looking at (-100, 810,
-800), as the example puts it, then FirstPersonControls made and updated
once with no time, as the example's first frame has them), 776 by 470,
every pixel held to three.js's own `WebGLRenderer`'s picture of it
(`reference/check.py`: at least 97% within 6/255, the median at most
2/255), and the terrain on its own (the pixels where either picture is
more than 3/255 from the background):

| sae on cachyos (Mesa 26.3 llvmpipe) | every pixel within 6/255, worst | the terrain within 6/255, worst |
|---|--:|--:|
| against three.js on the same llvmpipe, its texture on Chromium's canvas | 100.00%, 1/255 | 100.00% of 238,622, 1/255 |
| against three.js on the same llvmpipe, its texture AeCanvas's | 100.00%, 1/255 (99th 0) | 100.00% of 238,617, 1/255 |
| against three.js on SwiftShader, its texture on Chromium's canvas | 100.00%, 24/255 | 100.00% of 238,645, 24/255 |
| against three.js on SwiftShader, its texture AeCanvas's | 100.00%, 24/255 | 100.00% of 238,644, 24/255 |

On the same llvmpipe sae's picture is three.js's to a level, whichever
canvas drew the texture (the canvas's own level of difference, above, is
lost in the mipmaps and the fog). Against SwiftShader the few pixels past
a level are the rasterisers' (a triangle's edge pixel going one way or the
other on the ridges against the sky). The spec holds all four
(`SAE_TERRAIN_RASTER=llvmpipe`; elsewhere the llvmpipe ones are printed,
not held).

## The start-up's time

In the page: what it prints ("terrain start-up", "terrain first picture"),
ms after its script began (the bundle already evaluated), the median of 3
runs of `routes.sh` (a sae each, under sae's own 5 s limit an entry, which
the whole start-up, one entry, must fit in): A sae, the bundle as written;
C sae-accel (a build of sae with the routes) with `--no-accel-routes`, the
bundle marked; D sae-accel, routes on.

| ms | heightmap | geometry | texture | the first batch handed over | the first picture |
|---|--:|--:|--:|--:|--:|
| cachyos (N100), A, sae | 1,031 | 410 | 2,582 | 4,083 | 4,556 |
| cachyos, C, routes off | 1,058 | 412 | 2,635 | 4,166 | 4,647 |
| cachyos, D, routes on | 26 | 408 | 171 | 670 | 1,138 |
| cachyos, D, routes on, rotateX's too (below) | 28 | 165 | 165 | 441 | 929 |
| ae-x64 (VM), A, sae | stopped at 5 s | | | none | none |
| ae-x64, C, routes off | stopped at 5 s | | | none | none |
| ae-x64, D, routes on | 24 | 732 | 210 | 1,064 | 1,749 |

On cachyos, routed, the first picture comes four times sooner: 4.6 s to
1.1 s, of which about 470 ms are the GPU helper's (the 7.85 MB batch taken,
the 4 MB texture uploaded and mipmapped, the first frame drawn on
llvmpipe) and 410 ms the geometry's JavaScript (PlaneGeometry's 65,536
vertices made, then `rotateX`: BufferAttribute's applyMatrix4 and
applyNormalMatrix a vertex at a time), which was not routed then. Those two
are three's own, so their routes are sae-accelerators' (its three.js pack,
2026-12-03): with them in the routes build (`sae-accel` built with
`SAE_ACCEL_ROUTES=<sae-accelerators>/target/build-thrae-loop`, the page's
bundle marked the same way; `spec_terrain` passes, its pixels as before),
the geometry's JavaScript is 165 ms and the first picture 929 ms after the
page began. What is left of the geometry is PlaneGeometry's constructor,
which no route can take yet. Unrouted the page is inside the 5 s limit on
the N100, with not a second to spare.

**On ae-x64 it is not.** QuickJS there runs about twice as slowly as on the
N100, and the start-up (heightmap about 2.0 s, geometry 0.75 s, texture 4.5 s
with the limit lifted) passes 5 s in generateTexture: the limit stops the
page's first entry ("InternalError: interrupted", in AeCanvas's drawScaled
under drawImage, uncaught), so `init` never finishes, no renderer is made
and no picture ever comes; the page's buttons are there and do nothing
useful (Pause and Resume name a renderer that is not there). sae says so
once, as an uncaught exception in the page. With `SAE_PAGE_TIME_MS` lifted
(the lanes use 120 s) it draws: the first batch at about 7.4 s, every pixel
as on cachyos. Routed, the same start-up fits with room (above: the first picture at
1.75 s, the geometry's JavaScript 0.73 s of it). (The page's clock on
ae-x64, a VM, put the first picture before the batch it is of in one run
with the limit lifted, 7,265 ms against 7,417: its Date.now is not to be
trusted to the tenth of a second there.)

Off the page (sae-accelerators' `harness/terrain-thrae.sh`, thrae.js's
`profile.js` on sae's engine without a window, a process a run, the median
of 5; QuickJS's own `run_js`, so a little quicker than the page's):

| ms | heightmap | geometry | texture (its drawImage) | to the first batch |
|---|--:|--:|--:|--:|
| Mac (M6), unrouted | 231.7 | 87.3 | 553.5 (425.1) | 873.6 |
| Mac (M6), routed | 2.8 | 86.4 | 25.3 (12.7) | 115.2 |
| Mac (M6), routed, rotateX's too | 3.0 | 36.7 | 26.9 (13.7) | 66.5 |
| Mac (M6), Node (V8 JIT) | 12.6 | 8.5 | 19.1 (9.6) | 41.7 |
| cachyos (N100), unrouted | 556.0 | 226.8 | 1,460.1 (1,114.9) | 2,239.5 |
| cachyos (N100), routed | 26.0 | 229.2 | 147.4 (85.8) | 407.1 |
| cachyos (N100), routed, rotateX's too | 25.9 | 104.5 | 150.6 (87.7) | 282.6 |
| cachyos (N100), Node (V8 JIT) | 35.7 | 31.4 | 70.7 (32.2) | 142.7 |

"rotateX's too": with sae-accelerators' BufferAttribute.applyMatrix4 and
applyNormalMatrix routes (2026-12-03; the hash line `f1f960d2` as before,
every way; the Mac's load average 5 to 10 from other work). The heightmap
routed is quicker than V8 (the noise inlined in its loop), the texture
within a factor of two of it. Each frame after the start-up is
cheap (a 716-byte batch, 0.02 ms of JavaScript on the Mac).

## Verified (2026-12-03)

`spec_terrain.ae` on cachyos (CachyOS, Mesa 26.3.1 llvmpipe under Xvfb,
`SAE_TERRAIN_RASTER=llvmpipe`) and on ae-x64 (Ubuntu 22.04, Mesa 23.2.1
llvmpipe under Xvfb, its numbers cachyos's to the pixel, the llvmpipe ones
printed, not held), an 800x600 window (a 776x460 view under the buttons),
sae and sae-gfx built with Aether 0.964.0, ae3d at `feat/batch-fog`
(ae3d.batch version 10, aether-lang-dev/ae3d#1229, since merged), `SAE_PAGE_TIME_MS`
lifted to 120 s:

- the start-up timed and the first picture shown (above);
- each frame one draw of 65,536 vertices and 130,050 triangles, no error
  from the helper; nothing moving it, the view stays;
- a drag over the view moves the camera forward, toward the drag (from
  (100, 800, -800) to about (-78, 809, -807)), and W on from there;
- Pause and Resume, each greyed out while the other applies;
- "Reference pose": every pixel held to three.js's four pictures (above).

The earlier pages hold on version 10 (the same builds): cube, crate
(99.99%), horse (99.69%), spotlight (99.88%), hemisphere (99.96%),
pointlight (99.96%; its alpha map, a DataTexture, now goes as pixels),
instancing (99.73%), helmet (98.97% on cachyos), drawrange (99.64%) and
marchingcubes (99.98%); sae's `spec_nav` (51, with version 10's pixels, the
FogExp2 and their refusals), `spec_gfx_service` (3), `spec_gfx_queue` (14)
and `tests/check_gate.sh`; ae3d's `tests/test_batch` and
`tests/test_canvas`.

The page specs ran twice on ae-x64; spotlight (Lucy not yet parsed in
her worker at frame 240) and drawrange (the GPU helper not taking a frame
for 5 s) each failed once there and passed when run again, as they had passed on the first pass (pre-existing timing on a slow VM, not version 10).

```sh
ESBUILD=/path/to/esbuild sae-port/terrain/build.sh
cd ~/scm/sae && SAE_TERRAIN_RASTER=llvmpipe SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/terrain/spec_terrain.ae ~/scm/three.js/sae-port/terrain/page
SAEJS=~/scm/sae/target/saejs; $SAEJS sae-port/terrain/dist/profile.js   # or: node sae-port/terrain/dist/profile.js
```

To watch it:

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/terrain/page 8090 &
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
`SAE_TERRAIN_RASTER=llvmpipe-mesa23` the spec holds sae's picture to them (with
`SAE_TERRAIN_RASTER=llvmpipe` to the Mesa 26.3 ones, cachyos, unchanged).

Within 6/255 of three.js on that llvmpipe: 100.00% of every pixel and of the
terrain, worst 1/255, for the page's own texture and for the stand-in one
(the canvas's 12.17% of bytes off by one against Chromium's, as the Mesa 26.3
run's figure). Start-up on ae-x64 needs `SAE_PAGE_TIME_MS=120000` (the 5 s page
limit stops the unrouted generator there, see the open notes above).
