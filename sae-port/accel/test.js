// SPDX-FileCopyrightText: 2026 Aether language developers and contributors
// SPDX-License-Identifier: MIT
// thrae.js's own accelerators (sae-port/accel: scaled, addScaled, unshare,
// faceNormals), through AeRenderer's _mesh, which calls them: what it
// returns, as bit patterns, for morphed and flat meshes of every shape the
// kernels take, and the cases they must refuse. Run on the marked bundle
// with the routes and without (sae-accelerators' harness/difftest.sh).
"use strict";
const { AeRenderer, BufferGeometry, BufferAttribute, InterleavedBuffer, InterleavedBufferAttribute } = THREE;
globalThis.gfx = globalThis.gfx || { scene() { return 1; }, free() {}, view() {}, submit() {}, stats() { return {}; } };
const r = new AeRenderer({ width: 4, height: 4 });
function f32(n, kind) { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = value(kind); return a; }
function geometry(count, opts) {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(f32(count * 3, opts.kind), 3));
  if (opts.normal) g.setAttribute("normal", new BufferAttribute(f32(count * 3, opts.kind), 3));
  if (opts.uv) g.setAttribute("uv", new BufferAttribute(f32(count * 2, opts.kind), 2));
  if (opts.colour) g.setAttribute("color", new BufferAttribute(f32(count * 3, opts.kind), 3));
  if (opts.index) {
    const idx = new opts.index(opts.tris * 3);
    for (let i = 0; i < idx.length; i++) idx[i] = Math.floor(rnd() * count);
    g.setIndex(new BufferAttribute(idx, 1));
  }
  if (opts.targets) {
    g.morphAttributes.position = [];
    for (let t = 0; t < opts.targets; t++) g.morphAttributes.position.push(new BufferAttribute(f32(count * 3, opts.kind), 3));
    if (opts.normal) { g.morphAttributes.normal = []; for (let t = 0; t < opts.targets; t++) g.morphAttributes.normal.push(new BufferAttribute(f32(count * 3, opts.kind), 3)); }
    g.morphTargetsRelative = !!opts.relative;
  }
  return g;
}
function show(label, res) {
  out(label + " position", res.position); out(label + " normal", res.normal); out(label + " uv", res.uv);
  out(label + " colour", res.colour || []); out(label + " index", res.index || []); print(label + " vertices " + res.vertices);
}
function mesh(label, g, m) { observe(label, () => show(label, r._mesh(Object.assign({ id: 1, geometry: g, object: { morphTargetInfluences: m.influences || [] }, coloured: !!m.coloured, morphed: !!m.morphed, flat: !!m.flat, shape: "" }, m))), undefined); }

for (let n = 0; n < 90; n++) {
  const kind = n % 3, types = [Uint16Array, Uint32Array, Uint8Array, null];
  const IndexType = types[n % 4];
  const count = 30 + (n % 7);
  const opts = { kind, normal: n % 2 === 0, uv: n % 3 !== 0, colour: n % 5 === 0, index: IndexType, tris: 13 + (n % 4), targets: 1 + (n % 4), relative: n % 2 === 1 };
  const g = geometry(count, opts);
  const influences = [];
  for (let t = 0; t < opts.targets; t++) influences.push(t % 3 === 0 ? 0 : value(kind === 2 ? 2 : 0));
  mesh("case " + n, g, { morphed: true, flat: n % 3 !== 2, coloured: opts.colour, influences });
}
// Vertex counts that leave a partial triangle (unshared without an index).
for (const count of [1, 2, 3, 4, 5, 7, 8]) mesh("count " + count, geometry(count, { kind: 0, uv: true }), { flat: true });

// What the kernels must refuse: the loops then run as written.
const refuse = {
  "an index past the vertices": () => { const g = geometry(10, { kind: 0, uv: true, index: Uint16Array, tris: 4 }); g.index.array[5] = 400; return [g, { flat: true }]; },
  "a uv shorter than the positions": () => { const g = geometry(10, { kind: 0, index: Uint16Array, tris: 4 }); g.setAttribute("uv", new BufferAttribute(new Float32Array(6), 2)); return [g, { flat: true }]; },
  "colours missing while coloured": () => [geometry(10, { kind: 0, uv: true, index: Uint16Array, tris: 4 }), { flat: true, coloured: true }],
  "an Int32Array index": () => { const g = geometry(10, { kind: 0, uv: true, index: Uint16Array, tris: 4 }); g.setIndex(new BufferAttribute(Int32Array.from(g.index.array), 1)); return [g, { flat: true }]; },
  "interleaved positions": () => { const g = geometry(10, { kind: 0, uv: true }); g.setAttribute("position", new InterleavedBufferAttribute(new InterleavedBuffer(f32(40, 0), 4), 3, 0)); return [g, { flat: true }]; },
  "normalized Int16 positions": () => { const g = geometry(10, { kind: 0, uv: true }); g.setAttribute("position", new BufferAttribute(new Int16Array(30).map(() => Math.floor(rnd() * 60000 - 30000)), 3, true)); return [g, { flat: true }]; },
  "a morph target shorter than the base": () => { const g = geometry(10, { kind: 0, uv: true, targets: 1 }); g.morphAttributes.position[0] = new BufferAttribute(f32(12, 0), 3); return [g, { morphed: true, influences: [0.5] }]; },
  "a NaN influence and an undefined one": () => [geometry(10, { kind: 0, uv: true, targets: 3 }), { morphed: true, influences: [NaN, undefined, 0.25] }],
};
for (const name of Object.keys(refuse)) { const [g, m] = refuse[name](); mesh(name, g, m); }
// Math.hypot replaced: faceNormals' kernel declines, and the loop calls it.
{
  const hypot = Math.hypot;
  let n = 0;
  Math.hypot = function (x, y, z) { n++; return hypot(x, y, z); };
  mesh("Math.hypot replaced", geometry(10, { kind: 0, uv: true, index: Uint16Array, tris: 4 }), { flat: true });
  Math.hypot = hypot;
  print("Math.hypot replaced calls " + n);
}
