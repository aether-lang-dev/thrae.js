<!-- SPDX-FileCopyrightText: 2026 Aether language developers and contributors -->
<!-- SPDX-License-Identifier: MIT -->
# thrae.js's own accelerators

Routes for thrae.js's own code, carried by thrae.js as a package ships its
own types (sae-accelerators, docs/design.md: "A package's owner can carry
its own routes"). Same format as sae-accelerators' packs: a directory per
function under its module's path, each with a `meta.txt` (`source
github.com/aether-lang-dev/thrae.js`, the function's content hash, the
kernel's checks), `orig.js` (the function as written, which the build
checks), a `shell.js` and `aot.ae`.

| Function (src/renderers/sae/AeRenderer.js) | What it does |
|---|---|
| `scaled`, `addScaled` | blend's loops: the base weighted, each morph target added |
| `unshare` | a mesh unshared for flat shading, a vertex a corner |
| `faceNormals` | each triangle's face normal, for its corners |

| Function (sae-port/instancing/instances.js) | What it does |
|---|---|
| `moveInstances` | the dynamic instancing example's whole loop: every instance read back, decomposed, moved, recomposed, written, and recoloured while the sweep runs |

The first four were the horse's frame: `_mesh` was 96% of it. AeRenderer's
loops were split out into these functions (no change to a single byte it
sends; and by itself 0.93 -> 0.78 ms, blend now reading typed arrays
rather than calling getX), so each can be routed whole.

The horse (sae-accelerators' harness/horse.js, 300 frames, the batches
held byte-identical routed and not), whole frame, median of 5:

| machine | as it was | routed | Node (V8 JIT) |
|---|--:|--:|--:|
| Mac (M6) | 0.96 ms | 0.052 ms | 0.041 ms |
| cachyos (N100) | 2.31 ms | 0.163 ms | 0.167 ms |
| ae-x64 (VM) | 4.26 ms | 0.31 ms | - |

`moveInstances` is the example's loop moved into a function (the page
calls it where the example has the loop), so that it can be routed whole:
the library's own functions routed one by one left the frame at 15 ms on
the Mac, ten interpreted calls an instance. Its kernel does what each of
those calls does (InstancedMesh, Matrix4, Quaternion, Euler, Color and
ColorManagement, transcribed: `covers` in its meta.txt names each, by
hash, and the build skips the route if one has changed), after checking,
before it writes anything, that every method on the way is the original,
that the quaternion's change callback is Object3D's own for this dummy
(`closure`), that Math is (`global`), that every store the loop makes
outside its arrays is to an own writable data property (`writable`: the
shell stores the last instance's values once, after the kernel), and that
nothing it writes is something it reads (`distinct`). When any check
fails, the loop runs as written. The frame (sae-accelerators'
harness/instancing-thrae.sh: 10,000 instances, the colour sweep running,
200 frames; the median of 5 runs, the hash line identical all four ways):

| machine | unrouted | library functions routed | loop routed | Node (V8 JIT) |
|---|--:|--:|--:|--:|
| Mac (M6) | 43.9 ms | 16.9 ms | 0.49 ms | 1.11 ms |
| ghostbsd (i3-8109U, FreeBSD) | 163 ms | 62.5 ms | 3.40 ms | 5.19 ms |
| cachyos (N100) | 155 ms | 58.0 ms | 2.04 ms | 3.46 ms |
| ae-x64 (VM) | 223 ms | 89.3 ms | 2.41 ms | - |

All idle, 2026-12-01; the hash line `845ca468` on every machine, every way.
The three lab hosts' "functions" column is from before Math's checks were
added to the library routes (on the Mac they cost about 1 ms of it: 15.9
before, 16.9 after). ae-x64 has no Node.

| Function (sae-port/drawrange/particles.js) | What it does |
|---|---|
| `connectParticles` | the drawrange example's whole loop: every particle moved and turned back at the walls, every pair within minDistance joined into the lines' positions and colours, the connections counted |

`connectParticles` is the drawrange example's loop moved into a function,
as `moveInstances` is. Its kernel does every particle and every pair in
one call; the particles' velocities and connection counts live in an
Array of small objects, which sae-accelerators' `objarr:w` gathers (each
element's `velocity.x`, `velocity.y`, `velocity.z` and `numConnections`,
own writable data properties holding Numbers, no slot twice) and stores
back where the kernel changed them. It checks before it writes that Math
and its sqrt are the originals, that particleCount is no more than the
particles there are, that the places are there and the positions and
colours have room for every pair (the JavaScript drops a store past their
end; the kernel declines instead), and that none of the arrays it writes
share a byte. The frame (sae-accelerators' harness/drawrange-thrae.sh:
the loop, then AeRenderer.render with a stand-in gfx, 200 frames; the
median of 5 runs, the hash line identical all three ways, and the same as
sae's saejs):

| ms a frame (loop / loop + render) | unrouted | the loop routed | Node (V8 JIT) |
|---|--:|--:|--:|
| Mac (M6), 500 particles | 12.1 / 12.3 | 0.25 / 0.40 | 0.19 / 0.36 |
| Mac (M6), 1,000 particles | 48.1 / 48.3 | 0.72 / 0.88 | 0.78 / 0.95 |
| cachyos (N100), 500 particles | 26.0 / 27.4 | 0.82 / 1.98 | 0.61 / 1.82 |
| cachyos (N100), 1,000 particles | 106.7 / 108.2 | 2.39 / 3.74 | 2.40 / 3.69 |

All idle, 2026-12-02 (cachyos's load average 0.07 when it began); the hash
lines `9a433f95` (500) and `d8aa7d35` (1,000) on both machines, every way,
and on sae's saejs. At 500 particles the routed loop is 48 (Mac) and 32
(cachyos) times quicker than QuickJS's, and within a third of V8's; at
1,000 it is level with V8. The render (the batch written: the drawn parts
copied into it) is what is left of the frame, and on the N100 it is now
more than the loop.

`drawrange-test.js` runs `connectParticles` on small boxes: frames with
the particles turning back at the walls, limitConnections at several
maxima (0, NaN, negative, fractional), minDistance met exactly and just
missed, -0 and NaN velocities, particleCount below the particles,
fractional, 0, NaN and negative, the controls object being a particle's
velocity, the places and positions side by side in one buffer; and 26
cases it must refuse (getters, setters, read-only and inherited counts, a
frozen velocity, two particles sharing a velocity, a particle twice, a
proxy, a hole, a number among the particles, counts past the particles,
arrays of the wrong type, too short or sharing bytes, Math patched or
replaced). sae-accelerators' harness/planted-drawrange.sh breaks the
kernel and objarr:w's checks twelve ways, and the test catches each.

| Function (examples/jsm/objects/MarchingCubes.js, made by its constructor) | What it does |
|---|---|
| `MarchingCubes.this.reset` | the field, the palette and the normal cache's first components zeroed |
| `MarchingCubes.this.addBall` | a metaball added to the field and its colour to the palette over its box |
| `MarchingCubes.this.addPlaneX`, `addPlaneY`, `addPlaneZ` | a plane's falloff added to the field |
| `MarchingCubes.this.update` | the triangulation: every cell polygonized (polygonize, compNorm, VIntX/Y/Z, posnormtriv), the vertices counted |

The marching cubes example's frame (sae-port/marchingcubes) is the
examples' `MarchingCubes`, run as upstream ships it, and its methods are
functions its constructor makes (`this.update = function () {...}`,
closures over its tables, its scratch lists and `vertexCount`).
sae-accelerators' marker takes them as `MarchingCubes.this.<name>`, each
hashed with the constructor around it (so the closures its kernel
transcribes, the tables included, are in its hash), and marks each as a
shell route whose shell stands where the body was: `update`'s passes the
constructor's own `scope`, `vlist`, `nlist`, `clist`, `edgeTable` and
`triTable` to its kernel, only when `this` is that scope, and sets
`vertexCount` from the result; there are four kernels for it, one for each
way `enableUvs` and `enableColors` can be (each takes the arrays that way
writes). `addBall`'s shell works out the ball's colour and box as written
and hands the loop over the box to its kernel (Math and its sqrt checked);
the planes' hand over their loops after the locals before them. Every
kernel checks before it writes: the sizes and strides whole numbers,
every index the cells reach inside the field, the cache and the palette,
the tables (each of triTable's rows meeting -1 as the loop walks it, every
entry before it 0 to 11), no written array sharing a byte with another;
a store past the end of the positions, normals, uvs or colours is dropped,
as a typed array drops it. The spec words are num, enum, ta, global and
same, all of which sae's own dispatcher has. The frame
(sae-accelerators' harness/marchingcubes-thrae.sh: the example's
updateCubes on a fixed clock, then AeRenderer.render with a stand-in gfx,
200 frames; the median of 5 runs; the hash line identical unrouted and
routed):

| ms a frame (updateCubes / with render) | unrouted | routed | Node (V8 JIT) |
|---|--:|--:|--:|
| Mac (M6), resolution 28 (the example's) | 12.73 / 12.77 | 0.28 / 0.31 | 0.26 / 0.28 |
| Mac (M6), resolution 56 | 93.1 / 93.2 | 1.89 / 1.94 | 1.82 / 1.87 |
| cachyos (N100), resolution 28 | 33.3 / 33.5 | 1.12 / 1.23 | 0.99 / 1.08 |
| cachyos (N100), resolution 56 | 230.6 / 231.1 | 7.76 / 8.11 | 6.85 / 7.26 |

2026-12-02. The hash lines are each machine's (`e4ccff6` and `5c4ea522` on
the Mac, the first the same on sae's saejs; `498dd0c0` and `c72bf493` on
cachyos), and Node's its own (`3964dbbb`, `6d835b5a`): the blobs' places
come from Math.sin and Math.cos, which QuickJS takes from the C library
(macOS's and glibc's differ in the last bit for some arguments) and V8
from its own fdlibm. The kernels call neither.

`marchingcubes-test.js` runs the six on small fields (129 cases): the
example's frames at resolutions 8 to 28, 3 to 50 blobs, floors and walls,
uvs and colours off and on and the multiColors palette, flat shading, the
isolation varied (0, -0, NaN, infinite), balls at and past the edges,
negative, of no strength or no subtract, coloured by a Color, an Array and
a number, fields set by setCell (NaN, -0, infinities) and blurred, sizes 3
to 6, positions too short for the triangles, size3, size, yd and zd that
are not the field's; and 23 cases that must fall back (getters on size,
field, isolation and flatShading, flatShading and enableUvs not booleans,
a proxy material, strings for size3 and halfsize, a Float64Array field, an
Array of positions, the normal cache, the palette or the normals sharing
bytes with another array, a short field or palette, a negative yd, a
fractional size2, a colour with a getter, Math.sqrt patched or Math
replaced, one object's update called on another). sae-accelerators'
harness/planted-marchingcubes.sh breaks the kernels and update's shell
twenty ways, and the test catches each. Not reachable from the page's
bundle, so not tested: a triTable edited at run time (the module exports
it; the kernel checks it all the same).

| Function | What it does |
|---|---|
| `generateHeight` (sae-port/terrain/terrain.js) | the terrain example's heightmap: its four octaves of ImprovedNoise (`ImprovedNoise.noise`, its table, fade and grad, and `MathUtils.lerp` transcribed) added to the heights in one call |
| `generateTexture` (sae-port/terrain/terrain.js) | two kernels: `shade`, every pixel of the heightmap's canvas shaded by its slope toward the sun (`Vector3`'s normalize, divideScalar, multiplyScalar, length and dot transcribed; a height outside the array NaN, its pixel 0); `noise`, every pixel of the canvas four times the size lifted by `~~(Math.random() * 5)`, the example's seeded generator (`seededRandom`: `Math.sin(seed++) * 10000`'s fraction), the seed it leaves stored back by the shell |
| `drawScaled` (src/renderers/sae/AeCanvas.js) | AeCanvas's drawImage, magnified: every destination pixel read between the four source pixels around its centre, held at the edges, rounded; an opaque source only (else the loop) |

The terrain example's cost is at start-up, once (sae-port/terrain): its
generation is two functions of thrae.js's (`terrain.js`), the example's
line for line but for the generator's seed on an object (`random.seed`,
where the example keeps it in a closure: a kernel reads it, the shell
stores it back) and the canvas made by a function passed in. Its stores go
into a Uint8Array (the heights) and Uint8ClampedArrays (the pixels), so
sae-accelerators' io gained `io.set_int`, which converts a Number as the
typed array's store does. The spec words are global, same, num, enum,
writable and ta (u8, u8c, f64), all in sae's own dispatcher; no objarr:w.
Each kernel checks before it writes: whole widths and sizes, finite
offsets, scales and seed, an opaque source, no array it writes sharing a
byte with one it reads (drawScaled's is defensive: it goes through the
pixels in the loop's own order, so a canvas drawn onto itself comes out
the same either way). The start-up (sae-accelerators'
harness/terrain-thrae.sh: profile.js, a process a run, the median of 5;
the hash line `f1f960d2` identical unrouted, routed and under Node, on
both machines), ms:

| ms | heightmap | texture (its drawImage) | the start-up, to the first batch |
|---|--:|--:|--:|
| Mac (M6), unrouted | 231.7 | 553.5 (425.1) | 873.6 |
| Mac (M6), routed | 2.8 | 25.3 (12.7) | 115.2 |
| Mac (M6), Node (V8 JIT) | 12.6 | 19.1 (9.6) | 41.7 |
| cachyos (N100), unrouted | 556.0 | 1460.1 (1114.9) | 2239.5 |
| cachyos (N100), routed | 26.0 | 147.4 (85.8) | 407.1 |
| cachyos (N100), Node (V8 JIT) | 35.7 | 70.7 (32.2) | 142.7 |

The routed heightmap is quicker than V8's (its noise inlined), the
texture close to it; what is left is the geometry (PlaneGeometry's
vertices and rotateX, about 87 ms on the Mac, 229 on the N100, not
routed). In sae, a routes build takes the page's first picture from about
4.6 s to 1.1 s on cachyos (sae-port/terrain/README.md).

`terrain-test.js` runs the three: the example's sizes and small ones
(heights 1 by 1 to 700 by 2, fractional, 0, NaN and negative sizes;
textures of 1 by 1 to 9 by 4, heights shorter and longer than the canvas,
every height 0 and 255, the generator seeded at 0, -0, fractions, 2^52;
drawImage at 4, 2.5 by 3 and 0.5 times, offset, into a rectangle, without
smoothing, clipped, a pixel wide, an ImageData of Uint8Array bytes) and the
cases that must fall back (a source not opaque, a canvas drawn onto
itself, NaN and infinite transforms, smoothing not a boolean, Float32
sources, a short source, heights an Array or a Float32Array, heights
sharing the pixels' bytes, a fractional width, pixels a Uint8Array,
Vector3's normalize, dot and length patched, Math's sqrt, sin, floor, abs,
min and random replaced or patched, the seed a string, behind a getter,
read-only, ImprovedNoise.noise patched, Math replaced). 184 lines,
identical routed, marked unrouted and unmarked; sae-accelerators'
harness/planted-terrain.sh breaks the kernels, the shell and io.set_int 26
ways, and the test catches each.

`test.js` drives the first four through `_mesh`: morphed and flat meshes of
every shape they take, and the cases they must refuse. `instancing-test.js`
runs `moveInstances` on small meshes: frames with the sweep off and on,
each instance's f exactly at t, counts below the capacity and zero, NaN
and infinite seeds, base colours past 24 bits and 2^53, degenerate
matrices (zero determinants, +0 and -0, NaN), every rotation order, colour
management off and in sRGB; and 34 cases it must refuse (a getter on the
dummy, read-only stores, patched prototypes and Math, a callback of its
own or another object's, a pivot, aliases, overlapping arrays, indices out
of range). Both run routed, marked unrouted and unmarked, with identical
output; sae-accelerators' harness/planted-instancing.sh breaks the kernel
and the dispatcher's checks one at a time, and the test catches each.
From sae-accelerators:

```sh
ESBUILD=/path/to/esbuild THRAE=../three.js harness/thrae.sh   # marks a copy, bundles three-sae.js three ways, links run_js
for t in ../three.js/sae-port/accel/test.js ../three.js/sae-port/accel/instancing-test.js; do
  BUNDLE=target/thrae-loop.js RUN_JS=target/run_js_loop harness/difftest.sh $t; done
NODE=node harness/instancing-thrae.sh
BUNDLE=target/thrae-dr-loop.js RUN_JS=target/run_js_loop harness/difftest.sh ../three.js/sae-port/accel/drawrange-test.js
NODE=node harness/drawrange-thrae.sh
BUNDLE=target/thrae-mc-loop.js RUN_JS=target/run_js_loop harness/difftest.sh ../three.js/sae-port/accel/marchingcubes-test.js
NODE=node harness/marchingcubes-thrae.sh
BUNDLE=target/thrae-tr-loop.js RUN_JS=target/run_js_loop harness/difftest.sh ../three.js/sae-port/accel/terrain-test.js
NODE=node harness/terrain-thrae.sh
```

Not measured: the GPU helper's side, sae's page host (these are the
JavaScript frame's numbers: sae does not run routes yet, sae-accelerators'
TODO.md, "Getting into sae"), and the hemisphere demo (the flamingo takes
the same path).
