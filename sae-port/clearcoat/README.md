# three.js's clearcoat example on sae

`examples/webgl_materials_physical_clearcoat.html`, as a sae page
(`page/index.ts`): four spheres (`SphereGeometry` 0.8, 64 by 32: 2,145
vertices) in `MeshPhysicalMaterial`s with a clearcoat of 1: the car paint
(blue, metalness 0.9, roughness 0.5, `FlakesTexture`'s canvas as its normal
map at 0.15, repeated 10 by 6, anisotropy 16, its clearcoat roughness 0.1),
the fibers (the carbon map and normal map repeated 10 times, roughness 0.5,
clearcoat roughness 0.1), the golf ball (its normal map, roughness 0.1, and a
scratched gold normal map as its `clearcoatNormalMap` at (2, -2)) and the red
metal (a water normal map at 0.15 under the same scratched clearcoat); the
pisaHDR cube (six Radiance `.hdr` files, `HDRCubeTextureLoader`'s half-float
`CubeTexture`) as `scene.environment` and `scene.background`; a `PointLight`
of 30 carried by a small white sphere going round them;
`ACESFilmicToneMapping` at 1.25; `OrbitControls`. three.js's JS runs
unmodified on sae's engine: `HDRLoader` parses the six files, `FlakesTexture`
draws its 4,000 flakes; `AeRenderer` sends the spheres' mesh once, the maps,
the flakes' pixels and the cube's half floats once, and each frame four or
five draws (the light's sphere when it is in view), the physical ones with
their clearcoat words and maps in slots (ae3d.batch version 13); sae's GPU
helper (sae-gfx: ae3d in a process of its own) makes the cube's PMREM as
`PMREMGenerator.fromCubemap` makes it and a plain cube of it for the
background, and lights the spheres as three.js's `meshphysical.glsl.js`
does; `gfx.view` shows it.

## Screenshots

![the clearcoat example in sae's window](screenshots/sae-window.png)

*The page in sae's window, the reference pose (the camera where the example starts it, the spheres unturned, the light where the example's timer 0 has it, above the view), on cachyos (CachyOS, Mesa 26.3 llvmpipe, Xvfb), 2026-12-10.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer (Mesa 26.3 llvmpipe) |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x460-llvmpipe.png) |

*The same pose, the view's exact pixels: left from sae on cachyos; right three.js's own WebGLRenderer in a headless Chromium on the same llvmpipe (`reference/make_ref.sh`).*

What it took (ae3d.batch version 13, aether-lang-dev/ae3d#1418, merged
2026-12-10, ae3d main 476cf084):

- **MeshPhysicalMaterial** (material 7). A draw grows to 166 words, its last
  56 the physical material's (0 for any other): four slots, each a texture
  and its uv matrix, which its physical maps name (the maps of one texture
  and one matrix share a slot, as a glTF's clearcoat and clearcoat roughness
  textures often are one); the clearcoat (`clearcoat`, `clearcoatRoughness`,
  its map, roughness map and normal map, `clearcoatNormalScale`); the sheen
  (step 20); the specular (`ior`, `specularIntensity`, `specularColor`, their
  maps); and the transmission's words, refused unless 0 until step 21.
  ae3d draws it with a pixel shader of its own beside the lit vertex shader
  (`batchmaterials.physical_pixel`): the standard's maps, lights, shadows,
  environment and output step, and, as `lights_physical_pars_fragment` and
  `meshphysical.glsl.js` do, the specular colour from the ior (0.04 at 1.5),
  the clearcoat's own normal (its normal map in `getTangentFrame`'s frame of
  its own uv), its roughness, `BRDF_GGX_Clearcoat` on each light, its
  radiance from the environment along its own bent reflection times
  `EnvironmentBRDF`, and the rest of the light times one less the
  clearcoat's Fresnel. Its sixteen samplers are the standard's but for a
  spot light's projected map (which does not reach a physical draw:
  AeRenderer warns) and the four slots: the most an OpenGL context must
  have, macOS's included.
- **A cube of half floats.** `HDRCubeTextureLoader` (the examples', on sae as
  `AeHDRCubeTextureLoader`: its six files by sae's http, each through the
  loader's own `HDRLoader.parse`) makes a `CubeTexture` of six `DataTexture`s
  of half floats, `LinearFilter`, no mipmaps. AeRenderer sends it as a cube
  of pixels (flags 256 + 512 + 32 + 2: its faces' half floats as they are);
  ae3d makes the PMREM of it, and the background's plain cube of its first
  level alone (three.js reads a `LinearFilter` cube at level 0).
- **FlakesTexture's canvas.** The examples' `FlakesTexture` draws 4,000
  filled circles on a 2D canvas (`document.createElement( 'canvas' )`, `arc`,
  `fill`, an `rgb()` of fractions). On sae it draws on an `AeCanvas`
  (`dom.js`'s `document`), which now fills whole circles, their edges
  anti-aliased by each pixel's distance from the edge (the radius plus a
  half less its centre's distance from the circle's, held to 0 to 1) and
  rounds an `rgb()`'s fractions. Chromium's canvas on cachyos's llvmpipe
  draws the same flakes (`reference/three-776x460-llvmpipe-flakes.png`, the
  same seeded `Math.random`) within 1/255 of AeCanvas's at 90.3% of its
  pixels and within 6/255 at 97.7% (an exact area coverage, or 16 samples
  a pixel, came to 85%: a GPU canvas covers a circle's edge by its
  distance); on ae-x64's llvmpipe and on SwiftShader 79.8% and 79.7%
  (95.0% within 6/255): Chromium on the two Mesas parts from itself as
  much (88.9%). Under a normal scale of 0.15 the difference does not reach
  the picture: the car paint is within 1/255 of three.js's as the other
  spheres are.
- **sae**: `gfx.submit` takes version 13 (sae main).

Not drawn: a spot light's projected map on a physical draw (warned); a
transmission, iridescence, anisotropy, dispersion, diffuseRoughness or
retroreflectivity (warned; the transmission is step 21). The example has
none of them.

Differences from the example, each said in `page/index.ts`: the loaders'
files by sae's http; `FlakesTexture` on an `AeCanvas`, its `Math.random`
seeded (so that its flakes are the same each time and in three.js's
picture); no Stats panel; buttons: "Reference pose" (the camera back, the
spheres unturned, the light held at the example's timer 0), "Light 2" (the
light at timer 0.25), "Rough coat" (timer 0, every `clearcoatRoughness` 0.6)
and "Run"; the page times its own JavaScript; no antialias (ae3d's canvas has
no multisampling yet, so three.js's pictures are drawn without it too).

`build.sh` bundles `three-sae.js` (the core, `AeRenderer`,
`AePointerSurface`, `AeTextureLoader`, `AeHDRCubeTextureLoader`, `AeCanvas`,
the examples' `OrbitControls` and `FlakesTexture`, with `dom.js`'s `document`
injected) with esbuild (0.25) into `dist/three-sae.js` and copies it to
`page/`; and `dist/profile.js`, the same as a classic script with the six
faces as base64 and `profile.js` after it.

## Held to three.js's picture

The reference pose (the camera at (0, 0, 10), the spheres unturned, the
light at the example's timer 0: (0, 4, 3), its sphere above the view and
culled, as WebGLRenderer culls it), the light at timer 0.25 ((2.95, 1.26,
2.19), its sphere in view), and every `clearcoatRoughness` 0.6, 776 by 460,
every pixel held to three.js's own `WebGLRenderer`'s picture of it, and the
spheres on their own (`reference/check.py`; `three-776x460*-mask.png`, the
spheres drawn plain red, says which pixels are theirs). On cachyos (Mesa 26.3
llvmpipe), % of pixels within 1/255 and within 6/255 (the worst):

| against three.js on the same llvmpipe | every pixel | the spheres |
|---|--:|--:|
| the pose | 99.98 / 100.00 (6) | 99.92 / 100.00 (6) |
| the light at timer 0.25 | 99.99 / 100.00 (3) | 99.96 / 100.00 (3) |
| every clearcoatRoughness 0.6 | 99.98 / 100.00 (5) | 99.91 / 100.00 (5) |

| against three.js on the same llvmpipe, ae-x64 (Mesa 23.2.1, `-llvmpipe-mesa23`) | every pixel | the spheres |
|---|--:|--:|
| the pose | 99.99 / 100.00 (5) | 99.95 / 100.00 (5) |
| the light at timer 0.25 | 99.99 / 100.00 (5) | 99.95 / 100.00 (5) |
| every clearcoatRoughness 0.6 | 99.99 / 100.00 (5) | 99.95 / 100.00 (5) |

| against three.js on SwiftShader (the whole held, the spheres printed) | every pixel | the spheres |
|---|--:|--:|
| the pose | 97.62 / 99.75 | 88.65 / 98.79 |
| the light at timer 0.25 | 96.93 / 99.77 | 85.39 / 98.92 |
| every clearcoatRoughness 0.6 | 98.56 / 99.95 | 93.16 / 99.75 |

The median is 0/255 throughout on llvmpipe (1/255 on the spheres against
SwiftShader, whose rasteriser parts from llvmpipe's on the normal-mapped
metal and the golf ball's dimples, as the earlier pages' metal does). On
ae-x64 against cachyos's Mesa 26.3 pictures (printed): every pixel 96.30%,
96.04% and 97.30% within 1/255, 99.39%, 99.41% and 99.83% within 6/255;
against SwiftShader 99.46%, 99.47% and 99.86% within 6/255.

## Its JavaScript's time

The example's JavaScript on sae's QuickJS: the cube's six `.hdr` files parsed
by `HDRLoader` (1.4 MB of run-length RGBE, 393,216 texels made half floats),
`FlakesTexture`'s 4,000 flakes on a 512-square `AeCanvas`, once, and each
frame `render` (the light moved, the spheres turned, the scene's world
matrices, the scene walked, four or five draws written and handed over, 3,160
bytes; the first batch is 6.3 MB: the spheres' mesh, the five maps' files,
the flakes' pixels and the cube's half floats), ms:

| ms | the cube's parse, once | the flakes, once | first render | a frame |
|---|--:|--:|--:|--:|
| in the page, cachyos (N100) | 1,305 | 520 | | 0.60 |
| `profile.js` on saejs, Mac (M6) | 258 | 104 | 2.2 | 0.075 |
| `profile.js` on Node (V8 JIT), Mac | 7.7 | 4.3 | 2.3 | 0.016 |
| `profile.js` on saejs, cachyos | 837 | 329 | 8.5 | 0.281 |
| `profile.js` on Node, cachyos | 41.8 | 21.6 | 10.8 | 0.085 |

In the page: the spheres' line ("clearcoat spheres", the six faces' parses
added up: each runs in its own callback, the longest well inside sae's 5 s
limit), the flakes' line and the median of 60 frames ("clearcoat js") from
`spec_clearcoat.ae`'s run, sae built with Aether 0.974.0, 2026-12-10.
`profile.js`: the parse and the flakes 5 times and 200 frames on a stand-in
gfx, the medians (the frame's after the first 20), the median of 3 runs; its
hash line, `b3946ea9` (the cube's half floats, the flakes' pixels and the
first two batches), is the same on QuickJS and Node.

No route: a frame's JavaScript is under a millisecond, and the two long
pieces run once at start-up, inside sae's limit (the flakes were 3 s with
4-by-4 samples on each edge pixel; by the distance they are 0.5 s).

## Verified (2026-12-10)

`spec_clearcoat.ae`, on cachyos (CachyOS, Mesa 26.3.1 llvmpipe under Xvfb,
`SAE_CLEARCOAT_RASTER=llvmpipe`), an 800x600 window (a 776x460 view under
the buttons), sae and sae-gfx built with Aether 0.974.0, ae3d at its branch
`feat/batch-physical`, since merged (ae3d.batch version 13, aether-lang-dev/ae3d#1418):

- the cube's six faces (256 a side, half floats), the five maps and the
  flakes come;
- each frame four or five draws, seven textures, the cube's PMREM and plain
  cube, the background, no error from the helper;
- the page's JavaScript timed (above);
- a drag over the view turns the camera round the spheres (OrbitControls),
  and the picture changes;
- "Reference pose", "Light 2" and "Rough coat" each hold their pose, and
  every pixel and the spheres are held to three.js's pictures (above).

The same on ae-x64 (Ubuntu 22.04, Mesa 23.2.1 llvmpipe under Xvfb,
`SAE_CLEARCOAT_RASTER=llvmpipe-mesa23`: three.js's pictures made there by
`make_ref.sh` with `RASTER=llvmpipe-mesa23`, sae-port/REFERENCES.md), and
`spec_sheen.ae` on both. Every earlier page's spec passes on cachyos on
version 13 (each page's bundle built again; cube and crate count a draw's
224 more bytes: 1,920 and 992), normalside and buffergeometry (its mesh in
pieces, 8 draws of 166 words) included, after rebasing on their commits, as do sae's `spec_nav`, `spec_gfx_service`
and `spec_gfx_queue` on cachyos and ae-x64; ae3d's `tests/test_batch` (its
version 13 checks) on the Mac (CGL, headless), cachyos and ae-x64.

```sh
ESBUILD=/path/to/esbuild sae-port/clearcoat/build.sh
cd ~/scm/sae && SAE_CLEARCOAT_RASTER=llvmpipe SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/clearcoat/spec_clearcoat.ae ~/scm/three.js/sae-port/clearcoat/page
SAEJS=~/scm/sae/target/saejs; $SAEJS sae-port/clearcoat/dist/profile.js   # or: node sae-port/clearcoat/dist/profile.js
```

To watch it:

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/clearcoat/page 8090 &
~/scm/sae/target/build/bin/sae http://127.0.0.1:8090/ --uncontained-gfx
```

A reference picture for another view size: `reference/make_ref.sh W H`
(python3 and chromium; it serves this checkout on 127.0.0.1 while it runs),
and with `RASTER=llvmpipe` under `xvfb-run` the llvmpipe ones.
