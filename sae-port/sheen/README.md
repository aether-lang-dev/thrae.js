# three.js's glTF sheen example on sae

`examples/webgl_loader_gltf_sheen.html`, as a sae page (`page/index.ts`): the
Khronos SheenChair (`examples/models/gltf/SheenChair.glb`, 4.4 MB, its seven
PNGs inside the GLB), loaded by three.js's own `GLTFLoader`:
`KHR_materials_sheen` makes its fabric a `MeshPhysicalMaterial` (sheen 1,
`sheenColor` (1, 0.329, 0.1), `sheenRoughness` 0.8), `KHR_texture_transform`
its maps' uv matrices; lit by its `scene.environment` alone, the
`RoomEnvironment`'s PMREM (`PMREMGenerator.fromScene( new RoomEnvironment(),
0.04 )`), on a grey background, `ACESFilmicToneMapping`, damped
`OrbitControls` round (0, 0.35, 0). three.js's JS runs unmodified on sae's
engine; `AeRenderer` sends the chair's four meshes and six images once, the
environment's scene once (the GPU helper makes three.js's PMREM of it), and
each frame four draws, the fabric's with its sheen words (ae3d.batch version
13); sae's GPU helper (sae-gfx: ae3d in a process of its own) draws the
fabric as three.js's `meshphysical.glsl.js` does; `gfx.view` shows it.

## Screenshots

![the sheen example in sae's window](screenshots/sae-window.png)

*The page in sae's window, the reference pose (the camera where the example starts it, the fabric's sheen 1, the glTF's), on cachyos (CachyOS, Mesa 26.3 llvmpipe, Xvfb; the spec run beside another on ports 8191 and 9322), 2026-12-10.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer (Mesa 26.3 llvmpipe) |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x460-llvmpipe.png) |

*The same pose, the view's exact pixels: left from sae on cachyos; right three.js's own WebGLRenderer in a headless Chromium on the same llvmpipe (`reference/make_ref.sh`).*

What it took (ae3d.batch version 13, aether-lang-dev/ae3d#1418, merged 2026-12-10, ae3d main 476cf084; step 19's
format):

- **The sheen.** `AeRenderer` sends a `MeshPhysicalMaterial`'s `sheenColor`
  times `sheen` and its `sheenRoughness` (and its colour and roughness maps'
  slots; this chair has none), 0 when `sheen` is 0 (three.js's program then
  has no `USE_SHEEN`); ae3d's physical pixel shader does what
  `lights_physical_pars_fragment` does: `BRDF_Sheen` (`D_Charlie` times
  `V_Neubelt`) on each light's irradiance and the irradiance below it scaled
  by `1 - max3(sheenColor) * max(IBLSheenBRDF(n, v), IBLSheenBRDF(n, l))`;
  `IBLSheenBRDF` on the environment's irradiance, the indirect diffuse and
  specular scaled by its compensation; the sheen's light added before the
  clearcoat's. This chair is lit by its environment alone, so the
  indirect half is what shows.
- **A GLB's own images.** `GLTFLoader` makes an image held in a GLB's buffer
  a `Blob`, then an object URL, for its `TextureLoader`. A page has neither:
  `AeBlob` (src/renderers/sae/AeBlob.js, injected as `Blob` by `build.sh`)
  keeps the bytes, `AeURL.createObjectURL` names them `blob:ae/N`, and
  `AeTextureLoader` takes a texture of such a name from there instead of
  fetching it; the page gives `GLTFLoader` a `self` whose `URL` is `AeURL`.
- **sae**: nothing new beyond version 13's `gfx.submit`.

Not drawn: the chair's ambient occlusion maps, which read its second uv
(glTF's `texCoord` 1, three.js's `channel` 1): ae3d's meshes have one uv,
and a second is a change to `ae3d.gl` (PORT.md, "Still to come"); AeRenderer
leaves them out with a warning, and `reference/ref.html` draws three.js's
pictures without them too, so that what is held is the rest. The example
also has `KHR_materials_variants` (its other fabric colour), which it does
not use.

Differences from the example, each said in `page/index.ts`: the model by
sae's http to `GLTFLoader.parse`; the GLB's images through `AeBlob` and
`AeURL`; `PMREMGenerator` is `AePMREMGenerator`; no lil-gui: "Reference pose"
(the camera back, sheen 1), "Sheen 0.5" and "Sheen 0" (the slider's sheen,
held likewise); the page times its own JavaScript; no antialias.

`build.sh` bundles `three-sae.js` (the core with `AeTextureLoader` as its
`TextureLoader`, `AeRenderer`, `AePointerSurface`, `AePMREMGenerator`,
`AeURL`, the examples' `OrbitControls`, `GLTFLoader` and `RoomEnvironment`,
with `dom.js`'s `Blob` injected) with esbuild (0.25) into
`dist/three-sae.js` and copies it to `page/`; and `dist/profile.js`, the same
as a classic script with the chair as base64 and `profile.js` after it.

## Held to three.js's picture

The reference pose (the camera at (-0.75, 0.7, 1.25) looking at (0, 0.35,
0)) at the fabric's sheen 1, 0.5 and 0, 776 by 460, every pixel held to
three.js's own `WebGLRenderer`'s picture of it (both without the occlusion
maps), and the chair on its own (`reference/check.py`;
`three-776x460*-mask.png`, the chair drawn plain red, says which pixels are
its). On cachyos (Mesa 26.3 llvmpipe), % of pixels within 1/255 and within
6/255 (the worst):

| against three.js on the same llvmpipe | every pixel | the chair |
|---|--:|--:|
| the pose, sheen 1 | 100.00 / 100.00 (1) | 100.00 / 100.00 (1) |
| sheen 0.5 | 100.00 / 100.00 (1) | 100.00 / 100.00 (1) |
| sheen 0 | 100.00 / 100.00 (1) | 100.00 / 100.00 (1) |

| against three.js on the same llvmpipe, ae-x64 (Mesa 23.2.1, `-llvmpipe-mesa23`) | every pixel | the chair |
|---|--:|--:|
| the pose, sheen 1 | 100.00 / 100.00 (1) | 100.00 / 100.00 (1) |
| sheen 0.5 | 100.00 / 100.00 (1) | 100.00 / 100.00 (1) |
| sheen 0 | 100.00 / 100.00 (1) | 100.00 / 100.00 (1) |

| against three.js on SwiftShader (the whole held, the chair printed) | every pixel | the chair |
|---|--:|--:|
| the pose, sheen 1 | 99.91 / 99.98 | 99.26 / 99.90 |
| sheen 0.5 | 99.87 / 99.98 | 98.97 / 99.89 |
| sheen 0 | 99.29 / 99.98 | 94.16 / 99.87 |

On ae-x64 against cachyos's Mesa 26.3 pictures (printed): every pixel
99.62%, 99.50% and 99.32% within 1/255, 100.00% within 6/255. The sheen is
what these hold: three.js's own pictures at sheen 1 and at 0
part by more than 6/255 at 89.8% of the chair's pixels (by up to 61/255),
at 1 and 0.5 likewise (up to 25/255).

## Its JavaScript's time

The example's JavaScript on sae's QuickJS: the chair parsed once
(`GLTFLoader.parse` of 4.4 MB: its JSON, its accessors as views of the
buffer, its seven images handed over as bytes), and each frame
`controls.update` and `render` (the scene's world matrices, the scene walked,
four draws written and handed over, 2,984 bytes; the first batch is 4.3 MB:
the four meshes, the six images and the environment's scene), ms:

| ms | parse, once | first render | a frame |
|---|--:|--:|--:|
| in the page, cachyos (N100) | 11.7 | | 0.50 |
| `profile.js` on saejs, Mac (M6) | 2.0 | 0.8 | 0.065 |
| `profile.js` on Node (V8 JIT), Mac | 1.1 | 1.9 | 0.016 |
| `profile.js` on saejs, cachyos | 10.9 | 3.9 | 0.234 |
| `profile.js` on Node, cachyos | 8.3 | 8.6 | 0.086 |

In the page: the model's line ("sheen model") and the median of 60 frames
("sheen js") from `spec_sheen.ae`'s run, sae built with Aether 0.974.0,
2026-12-10. `profile.js`: the parse 5 times and 200 frames on a stand-in gfx
(saejs has no `TextDecoder` or `AbortController`, which a page has:
`profile.js` brings stand-ins), the medians (the frame's after the first
20), the median of 3 runs; its hash line, `af979a29` (the fabric's
positions, normals and uvs and the first two batches), is the same on
QuickJS and Node. No route: nothing here is hot.

## Verified (2026-12-10)

`spec_sheen.ae`, on cachyos (CachyOS, Mesa 26.3.1 llvmpipe under Xvfb,
`SAE_SHEEN_RASTER=llvmpipe`), an 800x600 window (a 776x460 view under the
buttons), sae and sae-gfx built with Aether 0.974.0, ae3d at its branch
`feat/batch-physical` (ae3d.batch version 13, aether-lang-dev/ae3d#1418, merged
2026-12-10, ae3d main 476cf084):

- the chair comes and GLTFLoader parses it, its fabric a
  MeshPhysicalMaterial with the glTF's sheen;
- each frame four draws, the environment's PMREM, no error from the helper;
- the page's JavaScript timed (above);
- a drag over the view turns the camera round the chair (OrbitControls), and
  the picture changes;
- "Reference pose", "Sheen 0.5" and "Sheen 0" each hold their pose, and
  every pixel and the chair are held to three.js's pictures (above).

The same on ae-x64 (Ubuntu 22.04, Mesa 23.2.1 llvmpipe under Xvfb,
`SAE_SHEEN_RASTER=llvmpipe-mesa23`, sae-port/REFERENCES.md).

```sh
ESBUILD=/path/to/esbuild sae-port/sheen/build.sh
cd ~/scm/sae && SAE_SHEEN_RASTER=llvmpipe SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/sheen/spec_sheen.ae ~/scm/three.js/sae-port/sheen/page
SAEJS=~/scm/sae/target/saejs; $SAEJS sae-port/sheen/dist/profile.js   # or: node sae-port/sheen/dist/profile.js
```

To watch it:

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/sheen/page 8090 &
~/scm/sae/target/build/bin/sae http://127.0.0.1:8090/ --uncontained-gfx
```

A reference picture for another view size: `reference/make_ref.sh W H`
(python3 and chromium; it serves this checkout on 127.0.0.1 while it runs),
and with `RASTER=llvmpipe` under `xvfb-run` the llvmpipe ones.
