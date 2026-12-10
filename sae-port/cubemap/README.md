# three.js's cube map example on sae

`examples/webgl_materials_cubemap.html`, as a sae page (`page/index.ts`):
a Lambert's own envMap. Walt's head (`examples/models/obj/walt/WaltHead.obj`,
48,480 vertices, parsed by the examples' own `OBJLoader`) three times, each
a `MeshLambertMaterial` whose `envMap` is the SwedishRoyalCastle cube
texture (`CubeTextureLoader`, six JPEGs, this checkout's
`examples/textures/cube`): white, reflecting it, multiplied
(`MultiplyOperation`, reflectivity 1: the defaults); yellow, refracting it
(a second cube texture of the same files, `CubeRefractionMapping`,
`refractionRatio` 0.95); orange, reflecting it, mixed in at 0.3
(`MixOperation`); under an `AmbientLight` and a `PointLight` at the origin,
the reflecting cube the scene's background, the camera on three.js's own
`OrbitControls` (no zoom, no pan). three.js's JS runs unmodified on sae's
engine; `AeRenderer` sends the head's mesh once, each cube texture once,
and each frame three draws; sae's GPU helper (sae-gfx: ae3d in a process
of its own) decodes the faces and draws each head as three.js's
envmap_fragment does; `gfx.view` shows it.

## Screenshots

![the cube map example in sae's window](screenshots/sae-window.png)

*The page in sae's window, the reference pose (the camera where the example starts it), on cachyos (CachyOS, Mesa 26.3 llvmpipe, Xvfb), 2026-12-10.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer (Mesa 26.3 llvmpipe) |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x460-llvmpipe.png) |

*The same pose, the view's exact pixels: left from sae on cachyos; right three.js's own WebGLRenderer in a headless Chromium on the same llvmpipe (`reference/make_ref.sh`).*

What it took:

- **A Lambert's or Phong's own envMap** (ae3d.batch version 11,
  aether-lang-dev/ae3d#1397, merged 2026-12-10, main 4669555a). three.js reads such an
  envMap as it is, not as a PMREM (`usePMREM` is false for
  `MeshLambertMaterial` and `MeshPhongMaterial` with an envMap): in
  envmap_fragment the view's direction to the pixel is reflected about
  its normal, or refracted through it at `refractionRatio`, read from the
  cube texture (`textureCube`, at the level its footprint asks, the
  texture mipmapped), and combined with the material's outgoing light:
  `mix(light, light * env, reflectivity)`, `mix(light, env,
  reflectivity)` or `light + env * reflectivity`. `AeRenderer` sends a
  plain cube of the texture (the one a cube texture background has) as
  the draw's own environment, its rotation `envMapRotation` as
  WebGLMaterials makes the uniform less the turn round of x it gives a
  CubeTexture (the plain cube has it), and four words more a draw: the
  mapping (reflection or refraction), `combine`, `reflectivity` and
  `refractionRatio`; ae3d's Lambert and Phong do the rest
  (`batchmaterials.batch_env_combine`). Draws are 101 words now.
- **sae**: `gfx.submit` takes version 11 (sae main).
- **Two cube textures at once**: `AeCubeTextureLoader` asked for a cube's
  six faces together; sae holds a page to eight requests in flight, and
  the example loads two cube textures at once, twelve requests. It now
  asks for them one after another.
- **The model** is text (`res.text` from sae's http) handed to
  `OBJLoader.parse`, which is what `OBJLoader.load` does after its fetch.
  It takes 0.46 s of the page's JavaScript on cachyos, once, well under
  sae's 5 s for an entry, so no Worker.

Differences from the example, each said in `page/index.ts`: the model's
text by sae's http; "Reference pose" puts the camera back where the
example starts it (`controls.reset`) and the orange head's combine back
to Mix; "Mix", "Add" and "Multiply" set the orange head's combine (the
example has Mix only; the other two show envmap_fragment's other ways,
each held to its own picture); no Stats panel; the page times its own
JavaScript.

`build.sh` bundles `three-sae.js` (the core, `AeRenderer`,
`AePointerSurface`, `AeCubeTextureLoader`, the examples' `OrbitControls`
and `OBJLoader`) with esbuild (0.25) into `dist/three-sae.js` and copies
it to `page/`; and `dist/profile.js`, the same as a classic script with
the model as a string and `profile.js` after it.

## Held to three.js's picture

The reference pose (the camera at (0, 0, 13) looking at the origin, as
the example starts it), 776 by 460, every pixel held to three.js's own
`WebGLRenderer`'s picture of it, and each head on its own
(`reference/check.py`; `three-776x460*-mask.png`, the heads drawn plain
red, green and blue by three.js, says which pixels are whose). Then the
same pose with the orange head's combine Add and Multiply. On cachyos
(Mesa 26.3 llvmpipe), against three.js on the same llvmpipe, % of pixels
within 1/255 and within 6/255 (the worst):

| | every pixel | refracting (left) | reflecting, Multiply (middle) | reflecting, orange (right) |
|---|--:|--:|--:|--:|
| the pose: orange Mix 0.3 | 97.46 / 99.99 (12) | 96.61 / 99.97 (9) | 87.91 / 99.98 (12) | 99.53 / 100.00 (4) |
| orange Add 0.3 | 97.46 / 99.99 (12) | 96.61 / 99.97 (9) | 87.91 / 99.98 (12) | 99.53 / 100.00 (4) |
| orange Multiply 0.3 | 97.52 / 99.99 (12) | 96.61 / 99.97 (9) | 87.91 / 99.98 (12) | 100.00 / 100.00 (1) |

The background (the cube, drawn as before) is 98.95% within 1/255 and
100.00% within 6/255. The white head's light is about three times one
(the ambient light at 3 and the point light), and multiplied by the cube
whole, so a level's difference in the cube's texel (two JPEG decoders,
mipmaps made in 8-bit sRGB by the GL and in floats by ae3d) shows as up to
three: hence its 87.91% within 1/255; within 6/255 it is 99.98%.

Against three.js on SwiftShader the whole picture is held (97.93% within
6/255 for the pose, 98.15% for Multiply), each head printed: 95.52% of
the refracting head, 89.06% of the white one, 98.28% of the orange one.
That is the two rasterisers' parting, not sae's: three.js's own
`WebGLRenderer` on llvmpipe against the same on SwiftShader keeps 95.01%,
87.76% and 97.92% of those heads within 6/255 (a cube texture's level of
detail and its filtering across the faces' edges are the GPU's own, and
the two pick them differently on a surface whose reflection turns fast).
So the spec holds the heads to three.js on the same llvmpipe where the
lane draws on it (`SAE_CUBEMAP_RASTER=llvmpipe`, cachyos), and prints them
otherwise.

## Its JavaScript's time

The example's JavaScript on sae's QuickJS: the model parsed once
(`OBJLoader.parse` of 1,071,914 bytes of text, 48,480 vertices), and each
frame `renderer.render` (the scene's world matrices, the scene walked,
three draws written and handed over; the mesh, 2.1 MB, and both cube
textures go in the first batch alone), ms:

| ms | parse, once | first render | a frame |
|---|--:|--:|--:|
| in the page, cachyos (N100) | 455 | | 0.40 |
| in the page, ae-x64 (Ryzen 5 3500U VM) | 799 | | 0.80 |
| `profile.js` on saejs, Mac (M6) | 87.1 | 28.2 | 0.050 |
| `profile.js` on Node (V8 JIT), Mac | 11.2 | 2.55 | 0.013 |
| `profile.js` on saejs, cachyos | 281.5 | 65.0 | 0.155 |
| `profile.js` on Node, cachyos | 36.9 | 8.49 | 0.055 |

In the page: the model's line ("cubemap model") and the median of 60
frames ("cubemap js", printed every 60) from `spec_cubemap.ae`'s run, sae
built with Aether 0.974.0, 2026-12-10. `profile.js`: the parse 5 times and
200 frames on a stand-in gfx, the medians (the frame's after the first
20), the median of 5 runs; its hash line, `e564181b` (the parsed positions
and normals and the first two batches), is the same on QuickJS and Node.

No route: the frame's JavaScript is `renderer.render` alone (three
draws, the mesh and the cube textures sent once), and the one long piece,
`OBJLoader.parse`, runs once at start-up, well inside sae's limit.

## Verified (2026-12-10)

`spec_cubemap.ae`, on cachyos (CachyOS, Mesa 26.3.1 llvmpipe under Xvfb,
`SAE_CUBEMAP_RASTER=llvmpipe`) and on ae-x64 (Ubuntu 22.04, Mesa 23.2.1
llvmpipe under Xvfb), an 800x600 window (a 776x460 view under the
buttons), sae and sae-gfx built with Aether 0.974.0, ae3d at
its branch `feat/batch-envmap`, since merged (ae3d.batch version 11, aether-lang-dev/ae3d#1397):

- both cube textures' six faces come, 512 a side, and the model (48,480
  vertices, parsed by OBJLoader in 455 ms on cachyos, 799 on ae-x64);
- each frame three draws, two textures, their two plain cubes, the
  background drawn, no error from the helper;
- the page's JavaScript timed (above);
- a drag over the view turns the camera round the heads (OrbitControls),
  and the picture changes;
- "Reference pose" puts the camera back, and every pixel and each head is
  held to three.js's pictures, then with the orange head's combine Add and
  Multiply (above). ae-x64's numbers against the Mesa 26.3 pictures are
  cachyos's to the pixel (printed there, not held).

The earlier pages hold on version 11 (each page's bundle built again; the
same builds, cachyos), their numbers as they were: cube, crate (99.99%),
horse (99.69%), spotlight (99.88%), hemisphere (99.96%), pointlight
(99.96%), instancing (99.73%), helmet (98.97%), drawrange (99.64%),
marchingcubes (99.98%), terrain (100.00%), interactive (99.90%) and text (99.95%, rebased onto it); sae's
`spec_nav` (51, with version 11's words and refusals), `spec_gfx_service`
(3), `spec_gfx_queue` (15) on ae-x64, `spec_aevg` (11) and
`tests/check_gate.sh` on cachyos; ae3d's `tests/test_batch` (with its new
version 11 checks) and `tests/test_canvas` on cachyos and ae-x64. The
cube's and the crate's specs count a batch's bytes, and a draw is 16
bytes longer in version 11 (1,660 and 732 bytes now).

```sh
ESBUILD=/path/to/esbuild sae-port/cubemap/build.sh
cd ~/scm/sae && SAE_CUBEMAP_RASTER=llvmpipe SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/cubemap/spec_cubemap.ae ~/scm/three.js/sae-port/cubemap/page
SAEJS=~/scm/sae/target/saejs; $SAEJS sae-port/cubemap/dist/profile.js   # or: node sae-port/cubemap/dist/profile.js
```

To watch it:

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/cubemap/page 8090 &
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
`SAE_CUBEMAP_RASTER=llvmpipe-mesa23` the spec holds sae's picture to them (with
`SAE_CUBEMAP_RASTER=llvmpipe` to the Mesa 26.3 ones, cachyos, unchanged).

The pose: every pixel 99.99% within 6/255 (97.40% within 1/255, worst 13/255),
the heads 99.97 / 99.98 / 100.00% (refracting, Multiply, the other); the added and
multiplied poses 99.99% whole alike. Against SwiftShader the whole picture holds
at 97.93% as before and the heads are printed.
