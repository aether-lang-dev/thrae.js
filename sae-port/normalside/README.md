# A normal map on the back side

Not a three.js example: a check, in the style of the example pages, for what
`AeRenderer` did not do. three.js's `WebGLMaterials` negates a material's
`normalScale` when its `side` is `BackSide` (`if ( material.side === BackSide )
uniforms.normalScale.value.negate()`), and `AeRenderer` sent it as it was, so a
back-sided material's normal map was lit the other way round (listed as open
in PORT.md after the displacement page).

`page/index.ts`: four open bowls (a quarter of a `SphereGeometry`), each a
`Mesh` of a `MeshStandardMaterial` with a bump pattern made in code as its
`normalMap` (a 128-square `DataTexture`, `normalScale` (1, 0.7)), under an
`AmbientLight` and a `DirectionalLight`. The top row opens toward the camera
and shows the inside, the back faces: `BackSide` on the left, `DoubleSide` on
the right. The bottom row shows the outside: `FrontSide`, `DoubleSide`.

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer (Mesa 26.3 llvmpipe) |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x460-llvmpipe.png) |

## What it took

`AeRenderer._draw` now sends `normalScale` negated for a `BackSide` material
(one line). ae3d already turns the normal and the normal map's frame round for
a back-sided draw (`FLAG_BACK_SIDE`) and, for a `DoubleSide` draw, for its back
faces (`tbn_turn`, three.js's `faceDirection`), so no batch change.

What holds, all on the same llvmpipe (cachyos, Mesa 26.3):

| pose (776 by 460) | every pixel within 1/255 | within 6/255 | worst | the bowls within 6/255 |
|---|--:|--:|--:|--:|
| `AeRenderer` before | 89.22% | 89.83% | 138/255 | 77.83% |
| after | 100.00% | 100.00% | 2/255 | 100.00% |

Before, one bowl in four was wrong (the `BackSide` one: 22% of the bowls'
pixels off). `DoubleSide`'s back faces (the top right bowl, seen from inside) were
right already, and so were the front faces of `FrontSide` and `DoubleSide`
(bottom row): sae's picture matched three.js's there with the fix and without
it. Against three.js on SwiftShader the numbers are printed, not held (README of
`geometries`: two rasterisers).

## Held

`spec_normalside.ae` holds the pose to `reference/three-776x460-llvmpipe.png`
with `SAE_NORMALSIDE_RASTER=llvmpipe` (it fails on `AeRenderer` without the
negate), and prints the SwiftShader comparison. `reference/make_ref.sh W H`
makes the references (`RASTER=llvmpipe` under `xvfb-run` for the llvmpipe one).

```sh
ESBUILD=/path/to/esbuild sae-port/normalside/build.sh
cd ~/scm/sae && SAE_NORMALSIDE_DIR=~/scm/three.js/sae-port/normalside SAE_NORMALSIDE_RASTER=llvmpipe SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/normalside/spec_normalside.ae ~/scm/three.js/sae-port/normalside/page
```
