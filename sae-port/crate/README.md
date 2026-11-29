# three.js's textured crate on sae

`examples/webgl_geometry_cube.html`, as a sae page (`page/index.ts`): a
`BoxGeometry` with a `MeshBasicMaterial` whose map is `textures/crate.gif`,
turning, drawn through `AeRenderer`. three.js's JS runs unmodified on sae's
engine; sae's GPU helper (sae-gfx: ae3d in a process of its own) decodes the
GIF and draws each frame's one batch with ae3d's copy of three.js's
`MeshBasicMaterial`, and `gfx.view` shows it.

## Screenshots

![crate in sae's window](screenshots/sae-window.png)

*The page in sae's window, the reference pose, rx 0.6, ry 0.9; the window as sae's test driver saves it (`b.screenshot`), on ae-x64 (Ubuntu 22.04, Mesa llvmpipe, Xvfb), 2026-11-29.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x460.png) |

*The same pose, the view's exact pixels: left from sae, on ae-x64 (Ubuntu 22.04, Mesa llvmpipe, Xvfb), 2026-11-29; right three.js's own WebGLRenderer (`reference/make_ref.sh`). `reference/check.py` holds the two together in the spec.*

What it took, beyond the horse:

- **`AeTextureLoader`** (`src/renderers/sae/AeTextureLoader.js`, exported
  by `three-sae.js` as `TextureLoader`, so the example's line stays as it
  is): sae has no `<img>`, so it fetches the file with sae's `http` from
  the page's own origin and keeps its bytes as the texture's image.
- **`AeRenderer`** writes `ae3d.batch` version 3: a texture's file bytes
  once (and again when its version changes), freed when the texture is
  disposed; `MeshBasicMaterial`; a colour map (basic and standard) with its
  uv matrix (offset, repeat, rotation, centre).
- **ae3d** (aether-lang-dev/ae3d#1110): the textures section, decoded by
  `ae3d.picture` (which gained GIF: stb_image's loader, followed step for
  step) and uploaded as three.js uploads an image (mipmapped, linear,
  repeating, sRGB decoded by the sampler); the basic material; maps.
- **sae**: `gfx.submit` checks version 3 and a scene's 64 textures.

The image is decoded in the GPU helper, not in sae: a file a page sends is
parsed inside the contained process, as its meshes are.

`build.sh` bundles `three-sae.js` with esbuild (0.25) into
`dist/three-sae.js` (1.15 MB) and copies it to `page/`.
`page/textures/crate.gif` is a link to the example's texture.

## Verified (2026-11-29)

`spec_crate.ae`, on ae-x64 (Ubuntu 22.04, Mesa 23.2.1 llvmpipe under Xvfb,
an 800x600 window: a 776x460 view):

- `crate.gif` fetched from the page's origin (67,585 bytes) and sent once;
  a later batch is the draw alone (356 bytes); one mesh, 12 triangles, one
  draw, one texture;
- the picture moves as the cube turns; Pause and Resume (each greyed out
  while the other applies) stop it where it is and carry on;
- "Reference pose" turns it 0.6 about x and 0.9 about y, and every pixel
  of that pose is held to three.js's own `WebGLRenderer`'s picture of it
  (`reference/three-776x460.png`, from `reference/ref.html` in a headless
  Chromium on cachyos, without antialiasing: ae3d's canvas has none yet)
  by `reference/check.py`:

```
776x460: the cube in both 47556 pixels, in one only 9 (0.02%, at most 0.5%)
  within 6/255: 99.56% (at least 97%); median 1/255 (at most 2); 99th 3/255, worst 33/255
```

The pixels that differ most are where two mipmap levels meet and on the
cube's edges. On the build before ae3d#1110 the spec fails: sae refuses the
version 3 batches.

```sh
ESBUILD=/path/to/esbuild sae-port/crate/build.sh
cd ~/scm/sae && SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/crate/spec_crate.ae ~/scm/three.js/sae-port/crate/page
```

To watch it:

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/crate/page 8090 &
~/scm/sae/target/build/bin/sae http://127.0.0.1:8090/ --uncontained-gfx
```
