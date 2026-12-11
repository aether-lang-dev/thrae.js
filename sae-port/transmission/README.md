# three.js's transmission example on sae

`examples/webgl_materials_physical_transmission.html`, as a sae page
(`page/index.ts`): a glass sphere (`SphereGeometry` 20, 64 by 32: 2,145
vertices) in a `MeshPhysicalMaterial` with `transmission` 1 (white,
metalness 0, roughness 0, ior 1.5, specularIntensity 1, `DoubleSide`,
`transparent`, an `alphaMap` of stripes: the example's 2-pixel canvas,
repeated 1 by 3.5, magnified to the nearest texel), over
`royal_esplanade_2k.hdr.jpg` (an Ultra HDR image, `UltraHDRLoader`'s), which
is `scene.background` and the material's own `envMap`;
`ACESFilmicToneMapping`; `OrbitControls`. three.js's JS runs unmodified on
sae's engine; `AeRenderer` sends the sphere's mesh, the stripes' pixels and
the image once, and each frame one draw, its transmission words in its
physical words (ae3d.batch version 13, no new version); sae's GPU helper
(sae-gfx: ae3d in a process of its own) makes the image's PMREM (the
envMap) and the background's plain cube, draws three.js's transmission
target (the background, then the sphere's back faces through it) and the
sphere through that, as three.js's `WebGLRenderer` and
`meshphysical.glsl.js` do; `gfx.view` shows it.

## Screenshots

![the transmission example in sae's window](screenshots/sae-window.png)

*The page in sae's window, the reference pose (the camera where the example starts it, the example's parameters), on cachyos (CachyOS, Mesa 26.3 llvmpipe, Xvfb), 2026-12-11.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer (Mesa 26.3 llvmpipe) |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x460-llvmpipe.png) |

*The same pose, the view's exact pixels: left from sae on cachyos; right three.js's own WebGLRenderer in a headless Chromium on the same llvmpipe (`reference/make_ref.sh`).*

What it took (ae3d.batch version 13's transmission words, drawn since
aether-lang-dev/ae3d#1433, merged 2026-12-11, ae3d main d8c3ef5c; PORT.md step 21):

- **The transmission target.** When a batch has a transmissive draw (the
  physical material, `transmission` over 0), ae3d draws
  `renderTransmissionPass`'s target before the frame: a float canvas of the
  view's size with its whole mip chain, the background and the opaque draws
  in linear light (not tone mapped, not sRGB encoded), its levels made; and
  for a `DoubleSide` transmissive draw (this one) a second such canvas: the
  background again, then the draw's back faces, reading the first. three.js
  draws those back faces into its one target, which is 4x multisampled: it
  draws into the samples while it reads the resolve. ae3d's canvases have
  no multisampling, so a target read while it is drawn into would be a
  feedback loop. And the back faces blend in their pixel shader, over what
  the first target holds at the pixel: a canvas's blending keeps the
  source's alpha where three.js's keeps the target's, and the stripes'
  clear halves made holes in the target's alpha, which the glass in front
  read as light let through (a band of the front's stripes missing, 37.8%
  of the sphere within 1/255 in the tinted pose before, 98.8% after).
- **The physical pixel shader** (`transmission_fragment`,
  `getIBLVolumeRefraction`, in the eye's space): the view's direction
  refracted through the normal at 1 / ior, times the thickness and the
  world matrix's scale, its exit point projected to the target, the target
  read with three.js's `textureBicubic` (four bilinear reads a level, two
  levels) at log2 of its width times `applyIorToRoughness`; Beer's law for
  an attenuation colour and distance; times the diffuse colour and one less
  `EnvironmentBRDF`; the total diffuse mixed to it by the transmission, the
  alpha by `transmissionAlpha`. The target takes the fourth slot's unit, so
  a transmissive draw's maps have three slots.
- **AeRenderer** sends a `MeshPhysicalMaterial`'s `transmission`,
  `thickness`, their maps' slots, `attenuationDistance` (0 for its
  Infinity) and `attenuationColor`, and puts transmissive draws after the
  opaque ones and before the transparent ones (three.js's `WebGLRenderList`);
  it warns at a `transmissionResolutionScale` other than 1 and at a
  transmission in an environment's scene. `AeCanvas` takes the CSS names
  `white`, `black`, `red`, `green` and `blue` (the example fills with
  `'white'`).
- **sae**: `gfx.submit` takes the transmission words (sae main): a
  transmission 0 to 1, a thickness, attenuation distance and colour at
  least 0, a transmissive draw's fourth slot empty, none in an environment.

Not drawn: `dispersion` (one more float, which version 13 has no word for:
warned); an orthographic camera's refraction is worked out as a perspective
one's. The example has neither.

Differences from the example, each said in `page/index.ts`: the image by
sae's http (`AeUltraHDRLoader`: the loader's own parse, the JPEGs decoded
and the light worked out by the GPU helper); the stripes' canvas an
`AeCanvas`; no lil-gui: "Reference pose" (the camera back, the example's
parameters), "Thick" (thickness 5, the GUI's most, and ior 2), "Rough"
(roughness 0.4) and "Tinted" (colour 0xff9966, transmission 0.6, opacity
0.7, specularColor 0x66ccff); it renders every frame (the example renders
when the controls change) so that its JavaScript is timed; no antialias.
The example's material starts at thickness 0: its GUI shows 0.01, which
reaches the material only when the slider moves.

`build.sh` bundles `three-sae.js` (the core, `AeRenderer`,
`AePointerSurface`, `AeUltraHDRLoader`, `AeCanvas` and `dom.js`'s
`document`, the examples' `OrbitControls`) with esbuild (0.25) into
`dist/three-sae.js` and copies it to `page/`; and `dist/profile.js`, the
same as a classic script with the image as base64 and `profile.js` after it.

## Held to three.js's picture

The reference pose (the camera at (0, 0, 120), the example's parameters),
thickness 5 with ior 2, roughness 0.4, and the tinted half-transmissive
glass, 776 by 460, every pixel held to three.js's own `WebGLRenderer`'s
picture of it, and the sphere on its own (`reference/check.py`;
`three-776x460*-mask.png`, the sphere drawn plain red, says which pixels are
its, its see-through stripes too). % of pixels within 1/255 and within
6/255 (the worst):

| against three.js on the same llvmpipe, cachyos (Mesa 26.3) | every pixel | the sphere |
|---|--:|--:|
| the pose | 98.63 / 100.00 (6) | 99.47 / 100.00 (5) |
| thickness 5, ior 2 | 98.61 / 100.00 (9) | 99.31 / 99.97 (9) |
| roughness 0.4 | 98.65 / 100.00 (6) | 99.64 / 100.00 (5) |
| tinted | 98.56 / 100.00 (6) | 98.79 / 100.00 (5) |

| against three.js on the same llvmpipe, ae-x64 (Mesa 23.2.1, `-llvmpipe-mesa23`) | every pixel | the sphere |
|---|--:|--:|
| the pose | 98.62 / 100.00 (16) | 99.43 / 99.98 (16) |
| thickness 5, ior 2 | 98.61 / 100.00 (11) | 99.28 / 99.96 (11) |
| roughness 0.4 | 98.63 / 100.00 (38) | 99.54 / 99.97 (38) |
| tinted | 98.57 / 100.00 (5) | 98.84 / 100.00 (5) |

| against three.js on SwiftShader, cachyos (the whole held, the sphere printed) | every pixel | the sphere |
|---|--:|--:|
| the pose | 98.51 / 99.99 | 98.55 / 99.91 |
| thickness 5, ior 2 | 98.43 / 99.98 | 97.76 / 99.85 |
| roughness 0.4 | 98.60 / 99.99 | 99.46 / 99.95 |
| tinted | 98.46 / 99.99 | 98.13 / 99.92 |

The median is 0/255 throughout. The background on its own is 98.54% within
1/255 and all within 6/255 on cachyos, in every pose: the Ultra HDR image's
plain cube, as the helmet page draws it, read without the glass. The
"every pixel" row above is held at 97% within 6/255 with a median of at
most 2, the sphere at 97%, as the earlier pages are.

**What three.js's four samples are worth.** three.js's transmission target
is always 4x multisampled (#26177); ae3d's has one sample a pixel. It could
not be measured by asking three.js for a one-sample target: ANGLE on
llvmpipe offers a half-float renderbuffer 4 or 8 samples (`ref.html` says
so: "RGBA16F renderbuffer sample counts 8 4"), and a request for 1 got 4.
So it is measured on the pictures: the samples smooth the edges of what the
target holds, which here are the sphere's outline (its back faces against
the background) and nothing else (the stripes are an alpha map's texels,
which multisampling does not smooth). Of the sphere's pixels more than
1/255 from three.js's on cachyos, 55 of 189 (the pose), 2 of 248, 1 of 128
and 44 of 433 are within 2 pixels of its outline (1,696 of its 35,780
pixels are), and none more than 6/255; on ae-x64, 70 of 204, 12 of 258, 15
of 166 and 39 of 414, and 6, 3, 7 and 0 more than 6/255. The samples cost
at most 0.2% of the sphere's pixels by a level, and on Mesa 23 a handful by
more; the thresholds are the earlier pages', not loosened.

## Its JavaScript's time

The example's JavaScript on sae's QuickJS: the image parsed once
(`UltraHDRLoader`'s parse of 552 KB: its JPEG segments, MPF and XMP; the two
JPEGs are the GPU helper's to decode), and each frame `render` (the scene's
world matrices, the scene walked, one draw written and handed over, 992
bytes; the first batch is 670 KB: the sphere's mesh, the stripes' pixels and
the image), ms:

| ms | the image's parse, once | first render | a frame |
|---|--:|--:|--:|
| in the page, cachyos (N100) | 82 | | 0.30 |
| in the page, ae-x64 | 269 | | 0.60 |
| `profile.js` on saejs, Mac (M6) | 13.2 | 1.4 | 0.039 |
| `profile.js` on Node (V8 JIT), Mac | 1.1 | 1.9 | 0.011 |
| `profile.js` on saejs, cachyos | 33.6 | 3.7 | 0.119 |
| `profile.js` on Node, cachyos | 1.8 | 5.9 | 0.056 |

In the page: "transmission hdr" (the parse, from the load's start to its
callback) and the median of 60 frames ("transmission js") from
`spec_transmission.ae`'s run, sae built with Aether 0.974.0, 2026-12-11.
`profile.js`: the parse 5 times and 200 frames on a stand-in gfx (the camera
turned a little each frame), the medians (the frame's after the first 20),
the median of 3 runs; saejs has no `TextDecoder` (a page has one), so
`profile.js` brings a stand-in for the XMP; its hash line, `46622118` (the
stripes' pixels and the first two batches), is the same on QuickJS and Node.
No route: nothing here is hot.

The GPU's side, the cost of the pass: ae3d's `test_batch` drawing the
page's own batches (written by AeRenderer on Node) at 776 by 460 on
cachyos's llvmpipe took 76 to 79 ms a frame to draw and read back with the
transmission (two targets, each with its mip chain), 36 to 37 ms with the
same scene at transmission 0; on the Mac's GPU, 4 ms and 2 ms.

## Verified (2026-12-11)

`spec_transmission.ae`, on cachyos (CachyOS, Mesa 26.3.1 llvmpipe under
Xvfb, `SAE_TRANSMISSION_RASTER=llvmpipe`), an 800x600 window (a 776x460
view under the buttons), sae and sae-gfx built with Aether 0.974.0, ae3d at
aether-lang-dev/ae3d#1433:

- the Ultra HDR image comes and `UltraHDRLoader` parses it; the sphere and
  its stripes are made;
- each frame one draw, two textures, the image's PMREM and plain cube, the
  background, no error from the helper;
- the page's JavaScript timed (above);
- a drag over the view turns the camera round the sphere (OrbitControls),
  and the picture changes;
- "Reference pose", "Thick", "Rough" and "Tinted" each hold their pose, and
  every pixel and the sphere are held to three.js's pictures (above).

The same on ae-x64 (Ubuntu 22.04, Mesa 23.2.1 llvmpipe under Xvfb,
`SAE_TRANSMISSION_RASTER=llvmpipe-mesa23`: three.js's pictures made there
by `make_ref.sh` with `RASTER=llvmpipe-mesa23`, sae-port/REFERENCES.md).

```sh
ESBUILD=/path/to/esbuild sae-port/transmission/build.sh
cd ~/scm/sae && SAE_TRANSMISSION_RASTER=llvmpipe SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/transmission/spec_transmission.ae ~/scm/three.js/sae-port/transmission/page
SAEJS=~/scm/sae/target/saejs; $SAEJS sae-port/transmission/dist/profile.js   # or: node sae-port/transmission/dist/profile.js
```

To watch it:

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/transmission/page 8090 &
~/scm/sae/target/build/bin/sae http://127.0.0.1:8090/ --uncontained-gfx
```

A reference picture for another view size: `reference/make_ref.sh W H`
(python3 and chromium; its own small server serves this checkout on
127.0.0.1 while it runs, and takes the pictures the page posts), and with
`RASTER=llvmpipe` under `xvfb-run` the llvmpipe ones.
