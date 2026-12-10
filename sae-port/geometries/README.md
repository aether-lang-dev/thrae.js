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

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer (Mesa 26.3 llvmpipe, anisotropy 16) | three.js's WebGLRenderer (the same, anisotropy 1) |
|---|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x460-llvmpipe.png) | ![three.js's picture, anisotropy 1](reference/three-776x460-llvmpipe-aniso1.png) |

*The same pose, the view's exact pixels: left from sae on cachyos; the others three.js's own WebGLRenderer in a headless Chromium on the same llvmpipe (`reference/make_ref.sh`). The grid's lines are sharper in the middle picture, seen at a slant.*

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
- **Anisotropy: the one thing it cannot draw (stopped; ae3d.batch has no
  field for it).** The example sets `map.anisotropy = 16`. three.js passes it
  to `TEXTURE_MAX_ANISOTROPY_EXT` when it uploads the texture; ae3d does
  that for the textures its own loader makes (`filter_across`, 16 by
  default: gl/module.ae `renderer_set_anisotropy`), but a batch's textures
  are made by `renderer_picture_texture_new` (`gl_texture_from_image_filtered`),
  which does not, and a batch's texture record has no word for it. So a
  batch texture is read as with anisotropy 1 whatever the page asks: the
  grid's lines, at the slant most of these surfaces are seen at, come out a
  level or two blurrier. The fix is in ae3d, not here: a texture flag (or a
  word) for the anisotropy, which `AeRenderer` would fill from
  `texture.anisotropy` (a line in `_map`/`_textureRecord`) and the helper
  would pass to `filter_across`. Left for the batch's next version (another
  agent owns version 12); the spec holds the pose to three.js's picture with
  `anisotropy = 1` and prints the example's own (16) beside it. When the batch
  has it, the printed one becomes the held one and `-aniso1` goes.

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
| llvmpipe, anisotropy 1 (held) | 100.00% | 100.00% | 99.98% | 99.99% (of 52,580) | 57/255 |
| SwiftShader, anisotropy 1 (held) | 97.68% | 99.97% | 84.23% | 99.77% (of 52,602) | 204/255 |
| llvmpipe, anisotropy 16 (the example's; printed) | 90.16% | 94.02% | 33.22% | 59.40% | 145/255 |
| SwiftShader, anisotropy 16 (printed) | 89.90% | 94.76% | 31.45% | 64.47% | 207/255 |

The last two rows are the anisotropy above: three.js's own llvmpipe picture
with anisotropy 1 against its own with 16 is 59.39% of the geometries'
pixels within 6/255 (33.19% within 1/255), the same pixels, so sae with
anisotropy 1 is three.js with anisotropy 1. three.js's own llvmpipe against its
own SwiftShader picture, at 16, keeps 98.48% of all pixels and 89.72% of the
geometries within 6/255 (the filters differ), and at 1 99.97% / 99.77%.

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
  three.js's pictures with anisotropy 1 (above), and the example's own
  printed.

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
