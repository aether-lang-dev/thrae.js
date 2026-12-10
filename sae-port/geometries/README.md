# three.js's geometries example on sae

`examples/webgl_geometries.html`, as a sae page (`page/index.ts`): the
built-in geometries in a grid of four by five, 19 `Mesh`es sharing one
`MeshPhongMaterial` with the UV-grid texture (`textures/uv_grid_opengl.jpg`,
a 1024-square JPEG: `RepeatWrapping`, `anisotropy` 16, sRGB) on both sides
(`DoubleSide`): a sphere, icosahedron, octahedron and tetrahedron; a plane,
box, circle and ring; a cylinder, lathe, torus and torus knot; a capsule and
the examples' `ParametricGeometry` of `plane`, `klein` and `mobius`. An
`AmbientLight` and a `PointLight` carried by the camera light them; the
camera goes round the grid and every mesh turns (`rotation.x = timer * 5`,
`rotation.y = timer * 2.5`). three.js's JS runs unmodified on sae's engine;
`AeRenderer` sends each geometry's mesh once, the image's file once and each
frame the draws (16 of the 19: the others are out of the camera's frustum,
as `WebGLRenderer` culls them too: 16 draw calls there); sae's GPU helper
(sae-gfx: ae3d in a process of its own) decodes the JPEG, mipmaps it and
draws; `gfx.view` shows it. No change to ae3d or to the batch's format was
needed (version 11).

## Screenshots

![the geometries example in sae's window](screenshots/sae-window.png)

*The page in sae's window, the reference pose (the clock held at 0.6: the example's `Date.now() * 0.0001`), on cachyos (CachyOS, Mesa 26.3 llvmpipe, Xvfb), 2026-12-10.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer (Mesa 26.3 llvmpipe, anisotropy 16) |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x460-llvmpipe.png) |

*The same pose, the view's exact pixels: left from sae on cachyos (ae3d.batch version 12, the map's anisotropy 16); right three.js's own WebGLRenderer in a headless Chromium on the same llvmpipe (`reference/make_ref.sh`).*

What it took, and what AeRenderer lacked:

- **Nothing in AeRenderer for the scene itself.** `DoubleSide` (the back
  faces lit with the normal turned round, as three.js's `faceDirection` does:
  `FLAG_DOUBLE_SIDE`, ae3d.batch version 4), `RepeatWrapping` (the batch's
  default; `ClampToEdgeWrapping` is the flag), the sRGB map (flag, version
  3), the JPEG (ae3d.picture decodes it in the helper; its size is not known
  to the page, so the texture's `image.width` is 0 and the page prints the
  file's bytes) and Phong under an ambient and a camera-carried point light
  were all there. Against three.js with the map's anisotropy at 1 (three.js's
  default), every pixel is within 1/255 (100.00%, worst 57/255 of 356,960 on
  the same llvmpipe: the geometries' 52,580 pixels 99.98% within 1/255).
  Which also means the back faces are right: three.js's own picture with the
  material `FrontSide` (`reference/three-776x460-llvmpipe-front.png`) differs
  from the `DoubleSide` one by more than 6/255 in 3.4% of the geometries'
  pixels (the back faces), and sae matches the `DoubleSide` one.
- **Anisotropy (ae3d.batch version 12).** The example sets
  `map.anisotropy = 16`. three.js passes it to `TEXTURE_MAX_ANISOTROPY_EXT`
  when it uploads the texture. Under version 11 a batch's texture record had
  no word for it, and its textures (`renderer_picture_texture_new`) were read
  as with anisotropy 1, the grid's lines at a slant a level or two blurrier
  (59.4% of the geometries' pixels within 6/255 of three.js's picture at 16).
  Version 12 (aether-lang-dev/ae3d#1411, made with the displacement page,
  `sae-port/displacement/`) carries it in the texture's flags (bits 16 to
  20): `AeRenderer` sends `texture.anisotropy` and the helper sets
  `TEXTURE_MAX_ANISOTROPY` on a mipmapped texture, capped at the context's
  most, as `WebGLTextures` does; `gl/module.ae` untouched. The pose with the
  example's 16 is now held, and the `-aniso1` pictures are gone.

Differences from the example, each said in `page/index.ts`: the clock is the
page's (Pause and Resume stop it; "Reference pose" holds it at 0.6); the
texture is loaded by `AeTextureLoader` (sae's http, the file's bytes to the
helper); no Stats panel; the page times its own JavaScript.

`build.sh` bundles `three-sae.js` (the core, `AeRenderer`, `AeTextureLoader`
as `TextureLoader`, and the examples' `ParametricGeometry` and
`ParametricFunctions`) with esbuild (0.25) into `dist/three-sae.js` and
copies it to `page/`; and `dist/profile.js`, the same as a classic script
with `profile.js` after it.

## Held to three.js's picture

The reference pose (the clock at 0.6: the camera at (660, 500, 452), the
meshes turned 3 and 1.5 radians), 776 by 460, every pixel held to three.js's
own `WebGLRenderer`'s picture of it (`reference/check.py`: at least 97% within
6/255, the median at most 2/255), and the geometries on their own (the
pixels where either picture is more than 3/255 from the black background).
sae's picture on cachyos (Mesa 26.3 llvmpipe):

| against three.js's | every pixel within 1/255 | within 6/255 | the geometries within 1/255 | within 6/255 | worst |
|---|--:|--:|--:|--:|--:|
| llvmpipe (held) | 100.00% | 100.00% | 99.99% | 99.99% (of 52,580) | 55/255 |
| SwiftShader (printed) | 94.00% | 98.48% | 59.25% | 89.72% (of 52,602) | 207/255 |

Against SwiftShader the geometries part by as much as three.js's own: its
llvmpipe picture against its SwiftShader one, at anisotropy 16, keeps
98.48% of all pixels and 89.72% of the geometries within 6/255 (the two
filter across a slant differently; at anisotropy 1 they kept 99.97% /
99.77%), and on ae-x64 (Mesa 23.2.1 llvmpipe) sae's picture is neither
Mesa 26.3's at 16 (65.69% of the geometries within 6/255) nor at 1 (69.60%):
that llvmpipe's anisotropic filter is its own. So the spec holds the pose to
three.js on the same llvmpipe where the lane draws on it
(`SAE_GEOMS_RASTER=llvmpipe`, cachyos; `llvmpipe-mesa23`, ae-x64, against
three.js drawn on ae-x64's own llvmpipe: every pixel within 1/255, see the
last section) and prints the SwiftShader numbers. Before version 12 (sae
with anisotropy 1) the llvmpipe pose was every pixel within 1/255 of
three.js's own picture at anisotropy 1, and 59.40% of the geometries within
6/255 of its picture at 16.

## Its JavaScript's time

The example's frame (the camera put, 19 meshes turned, `renderer.render`: the
scene's world matrices, the walk and cull, the batch written), ms a frame,
and building the scene once (19 geometries, `ParametricGeometry`'s three
included), from `profile.js` (the scene as the page makes it, the texture a
stand-in; 300 frames, the median after the first 30; building, the median of
10):

| ms | in the page, cachyos (QuickJS) | `profile.js` on saejs, Mac (M6) | saejs, cachyos | Node, Mac | Node, cachyos |
|---|--:|--:|--:|--:|--:|
| a frame | 1.00 | 0.14 | 0.53 | 0.013 | 0.05-0.07 |
| first render (16 meshes + texture sent, 454 KB) | | 2.9 | 8.2 | 1.8-2.2 | 7.9-8.4 |
| building the scene | | 4.5 | 14.0 | 0.9-1.0 | 3.9-4.2 |

In the page: the median of 60 ("geometries js", printed every 60) from
`spec_geometries.ae`'s run, cachyos (an N100, Xvfb, the GPU helper on
llvmpipe sharing its four cores). The batch is 7,144 bytes a frame after the
first. Its hash line (every geometry's positions, normals and uvs and the
first two batches) is each engine's own, from `Math.sin`/`Math.cos` in the
geometry generators (QuickJS takes them from the C library, V8 from its
own fdlibm).

Hot functions (Node `--cpu-prof`, 100,000 frames, self time): `AeRenderer._visit`
27% (the frustum cull and the walk), `_write` 12% and `_draw` 12% (the batch),
`Quaternion.setFromEuler` 10% (the example's turning), `Object3D.updateMatrixWorld`
6%, `AeRenderer._visitOne` 4.5%. A frame this small is not worth a route: no
accelerator routes are written for this page.

## Verified (2026-12-10)

`spec_geometries.ae`, on cachyos (CachyOS, Mesa 26.3.1 llvmpipe under Xvfb,
`SAE_GEOMS_RASTER=llvmpipe`), an 800x600 window (a 776x460 view under the
buttons), sae (main 80b15db) and sae-gfx built on cachyos with `ae` 0.974.0, ae3d at main bf6b7724
(ae3d.batch version 11):

- the image file comes; each frame 16 draws of 16 meshes, one texture, no
  error from the helper;
- the page's JavaScript timed (above);
- the picture moves as the camera goes round and the meshes turn; Pause and
  Resume (each greyed out while the other applies) stop it where it is and
  carry on;
- "Reference pose" holds the clock; every pixel and the geometries are held to
  three.js's picture with the example's anisotropy 16 (above; re-run
  2026-12-10 on ae3d's branch `feat/batch-displacement`, ae3d.batch version
  12, since merged as aether-lang-dev/ae3d#1411, with sae's version 12).

Every earlier page's spec passes on cachyos with this checkout's AeRenderer
(the derived meshes a material array's groups share: see the text page), their
numbers as they were.

```sh
ESBUILD=/path/to/esbuild sae-port/geometries/build.sh
cd ~/scm/sae && SAE_GEOMS_RASTER=llvmpipe SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/geometries/spec_geometries.ae ~/scm/three.js/sae-port/geometries/page
SAEJS=~/scm/sae/target/saejs; $SAEJS sae-port/geometries/dist/profile.js   # or: node sae-port/geometries/dist/profile.js
```

To watch it:

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/geometries/page 8090 &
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
`SAE_GEOMS_RASTER=llvmpipe-mesa23` the spec holds sae's picture to them (with
`SAE_GEOMS_RASTER=llvmpipe` to the Mesa 26.3 ones, cachyos, unchanged).

Every pixel 100.00% within 1/255 and 6/255 (worst 58/255, as on cachyos), the
geometries 99.99% / 99.99% of 52,580. The same picture against three.js on
SwiftShader, printed: 96.07% of all pixels and 73.30% of the geometries within
6/255 (against cachyos's Mesa 26.3 picture it was 65.69%: the older llvmpipe's
anisotropic filter is its own, and so is three.js's on it, which sae matches).
