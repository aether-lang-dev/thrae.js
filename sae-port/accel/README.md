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
```

Not measured: the GPU helper's side, sae's page host (these are the
JavaScript frame's numbers: sae does not run routes yet, sae-accelerators'
TODO.md, "Getting into sae"), and the hemisphere demo (the flamingo takes
the same path).
