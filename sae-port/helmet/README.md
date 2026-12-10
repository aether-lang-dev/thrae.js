# three.js's glTF loader example on sae

`examples/webgl_loader_gltf.html`, as a sae page (`page/index.ts`): the
Damaged Helmet (three.js's own `GLTFLoader`, this checkout's copy in
`examples/models/gltf/DamagedHelmet/glTF/`), its `MeshStandardMaterial`
with all five of its maps (colour, normal, metalness and roughness,
ambient occlusion, emissive), lit by and set against
`royal_esplanade_2k.hdr.jpg`, an Ultra HDR image (a JPEG with a gain map),
as `scene.environment` and `scene.background`, `ACESFilmicToneMapping`,
the camera on `OrbitControls` with damping, and the example's
`backgroundBlurriness` slider. three.js's JS runs unmodified on sae's
engine; sae's GPU helper (sae-gfx: ae3d in a process of its own) decodes
the images, makes three.js's PMREM of the HDR image and the background's
cube, and draws the frame's one batch; `gfx.view` shows it.

## Screenshots

![the helmet in sae's window](screenshots/sae-window.png)

*The page in sae's window, the reference pose (the camera where the example's `fitCameraToSelection` puts it); the window as sae's test driver saves it (`b.screenshot`), on cachyos (CachyOS, Mesa 26.3 llvmpipe, Xvfb), 2026-12-02.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x410.png) |

*The same pose, the view's exact pixels: left from sae, on cachyos; right three.js's own WebGLRenderer (`reference/make_ref.sh`, headless Chromium on SwiftShader). `reference/check.py` holds the two together in the spec.*

What it took, beyond the dynamic instancing example:

- **The standard material's maps** (ae3d.batch version 7: a draw grows
  from 48 words to 86): a tangent-space normal map, a roughness map (its
  green), a metalness map (its blue), an ambient occlusion map (its red)
  and an emissive map, each with its own uv matrix, as GLTFLoader sets
  them. ae3d reads them as three.js's chunks do: the normal map in the
  frame `getTangentFrame` makes from the screen derivatives (the helmet's
  glTF has no tangents, so three.js makes one too, and GLTFLoader flips
  the normal scale's y for it), the occlusion on the indirect light raised
  for the bounces (`computeMultiBounceOcclusion`, and
  `computeSpecularOcclusion` for the specular), the emissive map times the
  emissive. The standard's roughness gains the geometry's (how fast the
  normal turns across the pixel), as three.js's `lights_physical_fragment`
  has it; the earlier pages lacked it.
- **A glTF's images as three.js uploads them**: `flipY` false (each image's
  first row at v = 0), and held at its edges where its wrapping is
  `ClampToEdgeWrapping` (ae3d repeated every texture before; three.js's
  default is to clamp, which the crate's edges now show: 99.99% within
  6/255, was 99.56%).
- **The Ultra HDR image** (`AeUltraHDRLoader`,
  `src/renderers/sae/AeUltraHDRLoader.js`): three.js's `UltraHDRLoader`
  with its parse kept (its JPEG segment scan, its MPF and ISO 21496-1
  readers, its metadata; the XMP read from its attributes, there being no
  `DOMParser`), and its decoding left to the GPU helper. In a browser the
  two JPEGs are decoded natively (`createImageBitmap`, a canvas) and the
  loader's JavaScript loop works out each texel's light from them; a sae
  page has neither and cannot see decoded pixels, so the texture keeps the
  file, where its two images are in it and the metadata, and ae3d decodes
  both and works out the light as the loader's loop does (its weight, its
  sRGB curve and table, rounded toward zero to half floats), below.
- **Environments of a texture**: three.js makes a PMREM of an
  equirectangular `scene.environment` itself; ae3d makes it as
  `PMREMGenerator.fromEquirectangular` does (each cube texel the average
  of four reads a quarter of the pixel's step apart, through `equirectUv`,
  then the levels as the instancing page's RoomEnvironment's). For the
  background with no blur, three.js draws a plain cube of the image
  (`WebGLCubeRenderTarget.fromEquirectangularTexture`, the image's height
  a side); ae3d makes that too, 1024 a side, mipmapped.
- **The background** (three.js's `backgroundCube` material): drawn first,
  each pixel's direction read from the plain cube at the level the pixel's
  footprint asks, or with `backgroundBlurriness` from the PMREM at
  `roughnessToMip` of it, times `backgroundIntensity`, turned by
  `backgroundRotation`, tone mapped.
- **ACES Filmic** tone mapping, three.js's.
- **sae**: `gfx.submit` takes version 7, the textures' new flags and an
  Ultra HDR image's metadata checked, the maps checked against what each
  material takes, environments of a texture and plain cubes (1024 a side
  at most) and the background checked and held to the page's limits.

Differences from the example, each said in `page/index.ts`: the model is
the local copy, with no model-picker GUI and no fetch of the Khronos
index; its glTF and buffer go to `GLTFLoader.parse` as one GLB (sae pages
have no `fetch()`), its images through `AeTextureLoader`; the page sets
`self` for GLTFLoader; no `compileAsync`; the blurriness slider is sae's;
no `THREE.Timer` (no animation).

`build.sh` bundles `three-sae.js` with esbuild (0.25), `three` resolved to
`three-core.js` (three.js's core with `AeTextureLoader` as its
`TextureLoader`, which GLTFLoader uses on sae).

## The Ultra HDR image on QuickJS

What three.js's own decoding would cost on sae's engine, had the page the
decoded pixels: `hdr-time.js` runs the loader's parse and its
`_applyGainmapToSDR` loop (2048 by 1024, three channels each, half floats)
with stand-ins handing it the two JPEGs' pixels as libjpeg-turbo decodes
them (`hdr_pixels.py`). The light came out the same on both engines
(checksum 112404789).

| ms | QuickJS (tools/saejs) | Node |
|---|--:|--:|
| Mac (M6): the loop / the parse | 1,320 / 13 | 40 / 1 |
| cachyos (N100): the loop / the parse | 3,620 / 34 | 150 / 3 |

So about 30 times Node, and on the slower lab hosts close to sae's 5 s
limit for one entry into a page; a Worker would carry it. But the page
cannot have the pixels: decoding the JPEGs is the browser's native
`createImageBitmap` in three.js too, and a sae page has no image decoder,
only the GPU helper has one. So the loop runs where the decoder is, in the
helper, natively, beside the helmet's five JPEGs: the batch carrying all
of them (4.4 MB) is decoded and its two environments made (the PMREM of
512 a side and the 1024 cube, 210 to 360 ms of it) before the first
picture: 3.2 s after the model on cachyos, 9.3 s on ae-x64 (the seven
JPEGs, 2048 a side or 2048 by 1024, decoded by ae3d's own decoder take
most of it; sae allows a batch carrying environments that long). In the
page, the loader's parse took 77 ms on cachyos and 122 to 134 ms on
ae-x64. No route in
sae-accelerators was needed: the page's JavaScript for a frame is the
controls and a 672-byte batch.

## Held to three.js's picture

The reference pose, 776 by 410, every pixel held to three.js's own
`WebGLRenderer`'s picture of it (`reference/check.py`: at least 97% of the
pixels within 6/255, the median at most 2/255), the helmet's pixels on
their own too:

| the reference pose, 776x410 | every pixel within 6/255, median | the helmet's 69,657 within 6/255, median |
|---|--:|--:|
| cachyos (Mesa 26.3 llvmpipe) against three.js on SwiftShader | 98.97%, 0/255 | 95.31%, 1/255 (99th 23/255) |
| cachyos against three.js on the same llvmpipe | 99.88%, 0/255 | 99.44%, 0/255 (99th 3/255) |
| ae-x64 (Mesa 23.2 llvmpipe) against three.js on SwiftShader | 98.39%, 0/255 | 92.71%, 1/255 (99th 31/255) |
| ae-x64 against three.js on cachyos's llvmpipe | 98.62%, 0/255 | 93.73%, 1/255 (99th 29/255) |
| ae-x64 against three.js on ae-x64's own llvmpipe (`llvmpipe-mesa23`, held) | 99.82%, 0/255 | 99.19%, 0/255 (99th 5/255) |

The background blurred (`backgroundBlurriness` 0.5, the whole picture):
98.97% within 6/255, median 0/255, against SwiftShader on cachyos
(98.40% on ae-x64), and 99.88%, median 0/255, against the same llvmpipe.

**Why the helmet falls short of 97% against the SwiftShader picture.** The
helmet's metal is glossy and normal-mapped, so it mirrors the HDR image's
bright, sharp detail through a normal that turns at every texel of a
2048-square map read far down its mipmaps: a different choice of mipmap
level, or a few bits more or less in a texture filter, moves a reflection
by a pixel and a pixel by tens of levels. Two rasterisers part there
whoever draws: three.js's own `WebGLRenderer` on Mesa's llvmpipe against
the same on SwiftShader keeps 95.43% of the helmet's pixels within 6/255
(the whole picture 98.99%), and ae3d on ae-x64's Mesa 23.2 against ae3d on
cachyos's Mesa 26.3, the same batches, 94.07%. Without the normal map,
ae3d against three.js on SwiftShader keeps 99.63% of the helmet. Against
three.js drawn by the same llvmpipe as ae3d (`make_ref.sh` with
`RASTER=llvmpipe`: Chromium's ANGLE on OpenGL, Mesa 26.3 on cachyos), the
helmet holds at 99.44%, so the shortfall is the rasterisers', not the
maths. The spec holds the whole picture to SwiftShader's (as the earlier
pages' references are drawn) and, where the lane's llvmpipe is the
reference's (`SAE_HELMET_RASTER=llvmpipe`, cachyos), the helmet's pixels
to three.js on it; it prints the helmet's numbers against both either way.
Also measured on the way: decoding the helmet's JPEGs with libjpeg-turbo
instead of ae3d's decoder (stb's) moves the helmet from 95.31% to 95.45%;
without mipmaps on both sides 96.76%.

## Verified (2026-12-02)

`spec_helmet.ae` passes on cachyos (CachyOS, Mesa 26.3.1 llvmpipe under
Xvfb, `SAE_HELMET_RASTER=llvmpipe`) and on ae-x64 (Ubuntu 22.04, Mesa
23.2.1 llvmpipe under Xvfb; the helmet's pixels printed, not held there),
an 800x600 window (a 776x410 view under the buttons), sae and sae-gfx
built with Aether 0.958.0, ae3d at `feat/batch-gltf-maps` (merged to main as aether-lang-dev/ae3d#1220):

- the Ultra HDR image parsed on the page, the helmet and its maps loaded
  by GLTFLoader, the first picture of the helmet (above);
- each frame one draw, six textures (the HDR image and the helmet's five),
  two environments (the PMREM and the background's cube), the background,
  a 672-byte batch once everything is sent, no error from the helper;
- a drag turns the camera and the turn carries on after it (damping); a
  wheel step dollies it;
- "Reference pose" puts the camera back where `fitCameraToSelection`
  put it, and every pixel is held to three.js's pictures (above); the
  slider at 0.5 blurs the background, held likewise.

The earlier pages hold on version 7 (the same builds, ae-x64): cube and
crate (99.99%, was 99.56%: its textures now held at their edges as
three.js's are), horse (99.69%), spotlight (99.88%), hemisphere (99.96%),
pointlight (99.96%) and instancing (99.73%), the cube's and crate's specs
now expecting batches 204 bytes longer (version 7's draw words and
background); sae's `spec_nav` and `spec_gfx_service`; ae3d's
`tests/test_batch` and `tests/test_canvas` (both hosts).

```sh
ESBUILD=/path/to/esbuild sae-port/helmet/build.sh
cd ~/scm/sae && SAE_HELMET_RASTER=llvmpipe SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/helmet/spec_helmet.ae ~/scm/three.js/sae-port/helmet/page
```

To watch it:

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/helmet/page 8090 &
~/scm/sae/target/build/bin/sae http://127.0.0.1:8090/ --uncontained-gfx
```

A reference picture for another view size: `reference/make_ref.sh W H`
(python3 and chromium), and with `RASTER=llvmpipe` under `xvfb-run` the
llvmpipe one. The QuickJS timing: `python3 hdr_pixels.py <the .hdr.jpg>
dist/hdr-pixels.js` (Pillow), then `HDR_PIXELS=dist/hdr-pixels.js
build.sh` and `SAE_PAGE_MEM=1073741824 SAE_TIME_LIMIT=900000 saejs
dist/hdr-time.js` (or `node dist/hdr-time.js`).

## ae-x64's own llvmpipe (2026-12-10)

ae-x64's Mesa 23.2.1 llvmpipe (LLVM 15) is not cachyos's Mesa 26.3, so the
page also has pictures of three.js drawn on ae-x64's own llvmpipe
(`reference/three-*-llvmpipe-mesa23*.png`, from `make_ref.sh` with
`RASTER=llvmpipe-mesa23` and a Chrome for Testing that draws on the host's
Mesa; `../REFERENCES.md` has the recipe and the proof). With
`SAE_HELMET_RASTER=llvmpipe-mesa23` the spec holds sae's picture to them (with
`SAE_HELMET_RASTER=llvmpipe` to the Mesa 26.3 ones, cachyos, unchanged).

The pose against three.js on that llvmpipe: every pixel 99.82% within 6/255
(median 0, 99th 2/255, worst 102), the helmet's 69,666 pixels 99.19% (median 0,
99th 5/255, worst 102), the blurred background 99.82%. On cachyos it is 99.88% /
99.44%: the same to a tenth. Against SwiftShader, as before: 98.39% whole,
92.71% the helmet (not held).
