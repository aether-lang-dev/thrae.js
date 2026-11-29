# three.js's hemisphere light example on sae

`examples/webgl_lights_hemisphere.html`, as a sae page (`page/index.ts`):
the flamingo (`Flamingo.glb`: vertex colours, fourteen morph targets, one
flap, read by three.js's own `GLTFLoader` and played by its
`AnimationMixer`) over a `MeshLambertMaterial` ground, under a
`HemisphereLight` and a `DirectionalLight` casting a PCF shadow, in a
linear `Fog`, inside the example's sky dome (a `ShaderMaterial`), with both
lights' helpers, drawn through `AeRenderer`. three.js's JS runs unmodified
on sae's engine; sae's GPU helper (sae-gfx: ae3d in a process of its own)
draws the shadow map and then each frame's one batch, and `gfx.view` shows
it.

## Screenshots

![hemisphere in sae's window](screenshots/sae-window.png)

*The page in sae's window, the reference pose, 0.3 s into the clip; the window as sae's test driver saves it (`b.screenshot`), on ae-x64 (Ubuntu 22.04, Mesa llvmpipe, Xvfb), 2026-11-29.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x410.png) |

*The same pose, the view's exact pixels: left from sae, on ae-x64 (Ubuntu 22.04, Mesa llvmpipe, Xvfb), 2026-11-29; right three.js's own WebGLRenderer (`reference/make_ref.sh`). `reference/check.py` holds the two together in the spec.*

What it took, beyond the spot light:

- **The sky.** A host cannot send shader text to the GPU helper, so ae3d
  keeps a copy of this one `ShaderMaterial`, its GLSL ported by hand to a
  quote shader pair (`batchmaterials.sky_vertex` and `sky_pixel`, material
  5 in `ae3d.batch`, aether-lang-dev/ae3d#1111). `AeRenderer` draws it for
  a `ShaderMaterial` the page marks `userData.aeShader = 'sky'` that has the
  sky's four uniforms (`topColor`, `bottomColor`, `offset`, `exponent`); it
  does not read the GLSL, which stays in the page as the example has it.
  Any other `ShaderMaterial` is left out with a warning. A general answer
  for `ShaderMaterial` can replace the mark.
- **The standard material's indirect specular** (ae3d#1111): three.js's
  `RE_IndirectSpecular_Physical` with no environment map, the ambient and
  hemisphere light's radiance along the reflection
  (`getIndirectLightRadiance`) times the single and multiple scattering.
  The flamingo is a `MeshStandardMaterial` (roughness 1, metalness 0) under
  the hemisphere light, so it was darker than three.js's without it.
- **`AeRenderer`** makes a shadow's camera's projection when it first makes
  that light's shadow, as `WebGLShadowMap` does. The example sets the
  directional shadow camera's frustum (±50, far 3500) after making the
  light and never calls `updateProjectionMatrix`; without this,
  `AeRenderer` sent the default ±5 frustum and only a sliver of the
  flamingo's shadow landed. (A `SpotLight`'s shadow makes its own
  projection each frame, which is why the spot light example did not show
  it.)
- **sae**: `gfx.submit` takes material 5 and refuses it with a mesh's
  colours or a map, as ae3d does.

`THREE.Timer` is left out (it listens on `document`, which sae has not):
the page keeps the clock and passes each frame's delta to the mixer, so
Pause stops it. There is no Stats panel. The lil-gui panel is sae's own
controls: the two toggle buttons and the shadow intensity slider. The
helpers' lines, the light toggles and Pause print once the GPU helper has
shown the frame they changed.

`build.sh` bundles `three-sae.js` (the core, `AeRenderer`, `GLTFLoader`)
with esbuild (0.25) into `dist/three-sae.js` and copies it to `page/`.
`page/models/gltf/Flamingo.glb` links to the example's model.

## Verified (2026-11-29)

`spec_hemisphere.ae`, on ae-x64 (Ubuntu 22.04, Mesa 23.2.1 llvmpipe under
Xvfb, an 800x600 window: a 776x410 view under the buttons):

- `Flamingo.glb` (77,428 bytes: 337 vertices, 14 morph targets, a
  flat-shaded `MeshStandardMaterial` with vertex colours) fetched from the
  page's origin; six draws (the sky, the ground, the flamingo, the two
  helpers' lines), two lights, the flamingo sent again each frame as its
  morph influences change, drawn by the helper in 70 to 90 ms with its
  2048-a-side shadow map;
- the picture moves as the flamingo flaps; Pause and Resume (each greyed
  out while the other applies) stop it where it is and carry on; each
  light switched off changes the picture, and switched on again puts it
  back as it was;
- "Reference pose" puts the flap 0.3 s into its clip, and every pixel of
  that pose is held to three.js's own `WebGLRenderer`'s picture of it
  (`reference/three-776x410.png`, from `reference/ref.html` in a headless
  Chromium on cachyos, without antialiasing) by `reference/check.py`; so
  are the flamingo's and its shadow's pixels on their own (where three.js's
  picture differs from its picture without the flamingo,
  `reference/three-776x410-empty.png`):

```
776x410, every pixel: within 6/255 99.96% (at least 97%); median 0/255 (at most 2); 99th 0/255, worst 209/255
  the flamingo and its shadow, 3398 pixels: within 6/255 98.15% (at least 97%); median 0/255 (at most 2); 99th 27/255, worst 209/255
```

The pixels that differ most are on the flamingo's flat triangles' edges and
the helpers' one-pixel lines, which two rasterisers round differently.
Before `AeRenderer` made the shadow's projection, the flamingo's own pixels
held only 81.34% within 6/255 (its shadow a sliver).

```sh
ESBUILD=/path/to/esbuild sae-port/hemisphere/build.sh
cd ~/scm/sae && SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/hemisphere/spec_hemisphere.ae ~/scm/three.js/sae-port/hemisphere/page
```

To watch it:

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/hemisphere/page 8090 &
~/scm/sae/target/build/bin/sae http://127.0.0.1:8090/ --uncontained-gfx
```

A reference picture for another view size: `reference/make_ref.sh W H`
(python3 and chromium; it serves this checkout on 127.0.0.1 while it runs).
