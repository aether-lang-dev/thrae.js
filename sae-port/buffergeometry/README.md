# three.js's buffergeometry example on sae

`examples/webgl_buffergeometry.html`, as a sae page (`page/index.ts`): **160,000
triangles in one `BufferGeometry`**, 480,000 vertices with a position, a flat
face normal and a colour each, scattered through a cube, one `Mesh` of a
`MeshPhongMaterial` (specular white, shininess 250, `DoubleSide`,
`vertexColors`) under an `AmbientLight` and two `DirectionalLight`s, in a
`Fog`, rotating (`rotation.x = time * 0.25`, `rotation.y = time * 0.5`). It is a
size test: what gives when one mesh is 21 MB. The example's loop is
`triangles.js` (`triangleBuilder`, `makeGeometry`), line for line, its
`Math.random` a seeded generator (mulberry32) so that pictures and hash lines
compare; the page, `profile.js` and `reference/ref.html` all run it.

All 160,000 go through. The count was never reduced.

## Screenshots

![the buffergeometry example in sae's window](screenshots/buffergeometry-sae-window.png)

*The page in sae's window, the reference pose (the clock held at 2 s), on cachyos (CachyOS, Mesa 26.3 llvmpipe, Xvfb), 2026-12-10.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer (Mesa 26.3 llvmpipe) |
|---|---|
| ![sae's view](screenshots/buffergeometry-sae-view.png) | ![three.js's picture](reference/three-776x460-llvmpipe.png) |

## What gave, and where it lives

Each is a number somewhere; the first three had to be worked around, the rest
are ceilings the page does not reach.

| limit | where | the page needs | what was done |
|---|---|---|---|
| **A batch is 16 MB** (`GFX_BATCH_MAX` 16,777,216; and 8 MB may wait for the helper, `docs/gpu-pages.md`) | sae `src/sae_host.ae` | the one mesh is 480,000 vertices x 44 bytes (position, normal, uv, colour: ae3d.batch has no mesh without a uv) = 21,121,312 bytes: `TypeError: gfx.submit: a batch of 21121312 bytes is over the 16777216 limit` | **`AeRenderer` sends a big mesh in pieces** (below). No batch or sae change |
| **A page's heap is 32 MB** | sae (`"memory N"` line, `docs/app-capabilities.md`) | the example's three `positions.push(...)` arrays of 1.44 million numbers, and `Float32BufferAttribute` copying them: between 128 and 144 MB (`saejs` with `SAE_PAGE_MEM`: 128 MB out of memory, 144 MB runs) | the page asks `"memory 256";`. The person grants it once per origin (a bar under the address); the spec sets `SAE_PAGE_MEM` |
| **5 s an entry** into a page's JavaScript | sae `PAGE_TIME_MS` | the loop is 0.75 s (`saejs`, cachyos) to 3.1 s (in the page, cachyos) to 3.4 s (`saejs`, ae-x64: about 12 times the Mac's on QuickJS, so more in a page there) | the page makes the triangles 10,000 an entry (a timer turn each), then the attributes, then `computeBoundingSphere`, an entry each; the longest is under a second on cachyos. **The loop is page code: a candidate for sae-accelerators' "page loop" route** (its `positions.push` into three growing arrays is what a route would have to change: a `numarr` output) |
| 1,048,576 vertices a scene (`GFX_VERTICES_MAX`) | sae `src/sae_host.ae` | 480,000 | not reached: 349,525 triangles would be the most through sae's budget (not tried) |
| 4,194,304 vertices (`max_vertices`), 16,384 draws | ae3d `src/ae3d/batch/module.ae` | 480,000, 8 | not reached |
| a vertex colour of 3 numbers (no alpha) | ae3d.batch and `gl/module.ae` (a mesh's colours ride in its uv) | the example's colours are **4 numbers** (a random alpha a triangle) on a `transparent: true` material | **stopped, see below** |

### Pieces

`AeRenderer` (this commit) sends a mesh of more than 65,520 vertices (not
indexed, not morphed, not flat-shaded, not instanced) in pieces of that many,
each its own mesh (the `drawRange` mechanism: a derived mesh of a range of the
vertices) drawn where the mesh was. Of one frame's pieces at most 6 MB go in a
batch (two of 2.9 MB), and only once the helper has drawn the batch that last
carried pieces (a picture of it or a later one is back, `gfx.stats().picture_frame`):
the helper takes 150 ms or more to draw a frame, and a batch of 5.8 MB
for each 16 ms frame of the page's loop would pass the 8 MB the queue holds
(not tried: sae refuses such a batch with a TypeError, the pacing keeps it
from being sent). The pieces not sent yet are not drawn
(`renderer.info.pending` counts them: the cube grows over 29 frames on cachyos,
about half a second); a renderer with no frame loop schedules its own frames
till they are all sent. An indexed geometry is not split (each piece would carry
all its vertices).

### Stopped for want of a batch change: the colours' alpha

`webgl_buffergeometry.html` in this checkout's three.js has a `color`
attribute of **four** numbers a vertex (a random `alpha` a triangle) and
`transparent: true` on the material, so that the triangles are blended by their
vertex alpha, unsorted inside the one mesh. ae3d.batch's vertex colour is red,
green and blue: `AeRenderer` reads three of four (it always did: "colours of
four keep three") and ae3d's GL mesh has no alpha to put it in (its colours
ride in the vertex's uv, `gl/module.ae`, which version 12 leaves). The page
therefore makes **three** numbers a vertex and a material that is not
`transparent`, and the reference (`reference/ref.html`) is drawn so too. What
the page does not show is the example's translucency. What is missing: a
per-vertex alpha in ae3d's mesh (in `gl/module.ae`, shared with Vulkan and the
GL work of Nic's that is open) and a flag in the batch to say a mesh has it,
for the pixel shaders to multiply `opacity` by.

## Held to three.js's picture

The reference pose (the clock held at 2 s: `rotation.x` 0.5, `rotation.y` 1.0),
776 by 460, every pixel held to three.js's own `WebGLRenderer`'s picture of it
(`reference/check.py`: at least 97% within 6/255, the median at most 2/255), and
the triangles on their own (the pixels where either picture is more than 3/255
from the background (5, 5, 5)). sae's picture on cachyos (Mesa 26.3 llvmpipe):

| against three.js's | every pixel within 1/255 | within 6/255 | the triangles within 1/255 | within 6/255 | worst |
|---|--:|--:|--:|--:|--:|
| llvmpipe (held) | 99.99% | 99.99% | 99.94% | 99.95% (of 90,389) | 174/255 |
| SwiftShader (printed) | 98.61% | 98.65% | 94.59% | 94.73% (of 91,310) | 252/255 |

Where it differs, it is where the triangles are about a pixel in size and a
rasteriser rounds an edge or a depth tie its own way (against SwiftShader, whose
rasteriser is not the helper's, more so). The median is 0/255. The same llvmpipe agrees to the pixel almost
everywhere, flat normals, vertex colours, Phong's specular at shininess 250, the
two directional lights and the fog included.

## Its JavaScript's time

In the page (cachyos, an N100, Xvfb, the GPU helper on llvmpipe sharing its
four cores), 2026-12-10, from `spec_buffergeometry.ae`'s run:

| | |
|---|--:|
| the 160,000 triangles made (16 entries of 10,000, then attributes, then the bounding sphere) | 3.0 to 3.1 s |
| first render (two pieces, 5.8 MB, 2.9 ms of JavaScript) | 2.7-2.9 ms |
| every piece sent | 29 frames (about 0.5 s) |
| a frame after (the mesh turned, `renderer.render`, a 4,376-byte batch) | 0.50-0.60 ms |
| the helper drawing a frame (480,000 vertices, two passes for `DoubleSide`, llvmpipe) | 154-170 ms |

So the page's JavaScript is not the limit after start-up: a frame is half a
millisecond of it, and what bounds the rate is the GPU helper, about six
pictures a second on llvmpipe (`gfx.stats().pictures`: 8 in the first 61 frames).
`profile.js` (the scene as the page makes it, `makeGeometry` in one go, a
stand-in gfx that keeps nothing; the median of 3 makes, the renders that send
the 21 MB summed, then 200 frames after 20):

| ms | `saejs` Mac (M6) | `saejs` cachyos | `saejs` ae-x64 | Node, Mac | Node, cachyos |
|---|--:|--:|--:|--:|--:|
| the triangles made | 617 | 2,606-2,721 | 3,425-3,462 | 25 | 113 |
| the renders that send 21 MB (4 renders, summed) | 1.0 | 6.9-9.9 | 9.1-9.4 | 2.6 | 15.3 |
| a frame after | 0.062 | 0.25-0.30 | 0.33-0.35 | 0.013 | 0.11 |

The hash line (the positions, normals and colours, and the first two batches'
bytes) is the same on every engine (`77a8c17d` with ae3d.batch version 12's
draws, `11cfded9` with version 13's, which AeRenderer sends since 2026-12-10;
the tables here are version 12's): the generator uses no `sin` or `cos`, only
`sqrt`.

Hot functions (Node `--cpu-prof`, 60 makes and 20,000 frames, self time):
`triangleBuilder.step` 51.9% (the loop), the seeded generator 9.2%,
`Float32BufferAttribute` 8.1% (three arrays of 1.44 million numbers copied
into typed arrays), garbage collection 6.1%, `makeGeometry` 3.7%, `Color.setRGB`
2.4%, `computeBoundingSphere` 1.7% (about a second of cachyos's QuickJS time:
sae-accelerators' `BufferGeometry.computeBoundingSphere` route is already
level with V8, 24.5 ms for a million vertices). No routes are written for this
page; the loop (`step`) is the one to route ("Page code: when the loop is the
cost").

## Verified (2026-12-10)

`spec_buffergeometry.ae`, on cachyos (CachyOS, Mesa 26.3.1 llvmpipe under Xvfb,
`SAE_BUFGEO_RASTER=llvmpipe`), an 800x600 window (a 776x460 view), sae (main
725dd98) and sae-gfx built with Aether 0.974.0, ae3d at main 194607a7
(ae3d.batch version 12):

- the triangles made; eight meshes, 480,000 vertices, eight draws, every
  piece sent, none refused, no error from the helper;
- the page's JavaScript timed (above);
- the picture moves as the mesh turns;
- "Reference pose" holds the clock and the pose is held to three.js's picture
  (above).

The spec runs with `SAE_PAGE_MEM=268435456` (the memory grant, as a person
would give it) and `SAE_PAGE_TIME_MS=5000` (sae's own limit: `tests/run_spec.sh`
shortens it to 1 s for its specs, which the page's entries would not meet).

```sh
ESBUILD=/path/to/esbuild sae-port/buffergeometry/build.sh
cd ~/scm/sae && SAE_PAGE_MEM=268435456 SAE_PAGE_TIME_MS=5000 SAE_BUFGEO_RASTER=llvmpipe SAE_BUFGEO_DIR=~/scm/three.js/sae-port/buffergeometry SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/buffergeometry/spec_buffergeometry.ae ~/scm/three.js/sae-port/buffergeometry/page
SAEJS=~/scm/sae/target/saejs; SAE_PAGE_MEM=536870912 SAE_TIME_LIMIT=900000 $SAEJS sae-port/buffergeometry/dist/profile.js   # or: node sae-port/buffergeometry/dist/profile.js
```

To watch it (it asks for its memory the first time):

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/buffergeometry/page 8090 &
~/scm/sae/target/build/bin/sae http://127.0.0.1:8090/ --uncontained-gfx
```

A reference picture for another view size: `reference/make_ref.sh W H`
(python3 and chromium; it serves this checkout on 127.0.0.1 while it runs; `N=`
the triangles), and with `RASTER=llvmpipe` under `xvfb-run` the llvmpipe ones.
