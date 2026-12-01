// SPDX-FileCopyrightText: 2026 Aether language developers and contributors
// SPDX-License-Identifier: MIT
// thrae.js's moveInstances route (sae-port/accel/sae-port/instancing/
// instances.js/moveInstances): the dynamic instancing example's loop, run
// on small meshes, and everything it leaves, as bit patterns: every
// instance's matrix and colour, and the dummy and the colour as the last
// instance leaves them. Frames with the colour sweep off and on, the sweep
// exactly at an instance's f, counts below the capacity and zero, special
// seeds and colours, degenerate matrices, every rotation order, colour
// management off and in sRGB; then the cases the kernel must refuse, each
// run both ways with a log of what the JavaScript observed. Run on the
// marked bundle of three-sae.js (THREE) with the routes and without
// (sae-accelerators' harness/difftest.sh), and unmarked.
"use strict";
const { Object3D, Color, InstancedMesh, BoxGeometry, MeshBasicMaterial, Matrix4, Vector3, Quaternion, Euler, ColorManagement } = THREE;
const moveInstances = THREE.moveInstances;

function scene(n, opts) {
  opts = opts || {};
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), n);
  const dummy = new Object3D();
  if (opts.order) dummy.rotation.order = opts.order;
  const seeds = [], baseColors = [];
  const color = new Color();
  const colors = [new Color(0x00ffff), new Color(0xffff00), new Color(0xff00ff)];
  const side = Math.ceil(Math.sqrt(n)), offset = (side - 1) / 2;
  for (let i = 0; i < n; i++) {
    dummy.position.set(offset - (i % side), 0, offset - Math.floor(i / side));
    dummy.scale.set(1, 2, 1);
    if (opts.turn) dummy.rotation.set(value(0), value(0), value(0));
    dummy.updateMatrix();
    color.setHSL(1, 0.5 + rnd() * 0.5, 0.5 + rnd() * 0.5);
    baseColors.push(color.getHex());
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color.multiply(colors[0]));
    seeds.push(rnd());
  }
  return { mesh, dummy, seeds, baseColors, color, colors, animation: { t: 0 }, ci: 0, ni: 1, maxDistance: 75 };
}
function show(label, s) {
  const d = s.dummy;
  out(label + " matrices", s.mesh.instanceMatrix.array);
  out(label + " colours", s.mesh.instanceColor ? s.mesh.instanceColor.array : []);
  out(label + " dummy", [d.position.x, d.position.y, d.position.z, d.quaternion.x, d.quaternion.y, d.quaternion.z, d.quaternion.w,
    d.rotation.x, d.rotation.y, d.rotation.z, d.scale.x, d.scale.y, d.scale.z, s.color.r, s.color.g, s.color.b], d.matrix.elements);
  print(label + " flags " + d.matrixWorldNeedsUpdate + " " + d.rotation.order);
}
function run(label, s, time) {
  observe(label, () => moveInstances(s.mesh, s.dummy, time, s.seeds, s.baseColors, s.color, s.colors, s.ci, s.ni, s.animation, s.maxDistance), undefined);
  show(label, s);
}

// The example, scaled down: frames with the sweep off and on, the colours
// moving on as the tween does.
{
  const s = scene(64);
  for (let f = 0; f < 40; f++) {
    const k = f % 12;
    s.animation.t = k < 8 ? 1 - Math.cos((k / 8) * Math.PI / 2) : 0;
    if (k === 8) { s.ci = s.ni; s.ni = (s.ni + 1) % 3; }
    run("frame " + f, s, f / 60);
  }
}
// Each instance's f exactly at t: the next colour (f <= t). An f a last
// bit off (its sum of squares in another order) takes the other colour.
{
  const s = scene(48, { turn: true });
  moveInstances(s.mesh, s.dummy, 0, s.seeds, s.baseColors, s.color, s.colors, 0, 1, { t: 0 }, 75);
  const m = new Matrix4(), p = new Vector3(), q = new Quaternion(), sc = new Vector3();
  for (let i = 0; i < 48; i++) {
    s.mesh.getMatrixAt(i, m); m.decompose(p, q, sc);
    p.y = Math.abs(Math.sin((0.25 + s.seeds[i]) * 2 + s.seeds[i]));
    s.animation.t = p.length() / 75;
    run("f at t " + i, s, 0.25);
  }
}
// Counts: below the capacity, zero, one; a count with the sweep on.
for (const count of [0, 1, 7, 63]) {
  const s = scene(64);
  s.mesh.count = count;
  s.animation.t = 0.4;
  run("count " + count, s, 1.5);
}
// Seeds: NaN, infinities, -0, huge; and as a Float32Array.
{
  const s = scene(16);
  s.seeds = [NaN, Infinity, -Infinity, -0, 0, 1e308, -1e308, 5e-324, 2 ** 53, 0.5, NaN, 3, -3, 1e-300, 7, 8];
  s.animation.t = 0.7;
  run("special seeds", s, 0.3);
  run("special seeds again", s, 0.4);
  const s2 = scene(16);
  s2.seeds = Float32Array.from(s2.seeds);
  s2.animation.t = 0.2;
  run("Float32Array seeds", s2, 0.9);
}
// Base colours setHex must take: fractions, negatives, past 24 bits, past
// 2^32 and 2^53, NaN, infinities.
{
  const s = scene(16);
  s.baseColors = [0.5, 1.9, -1, -0.5, 0x1ffffff, 2 ** 32 + 0x123456, 2 ** 53 + 2, -(2 ** 40) - 7, NaN, Infinity, -Infinity, 0, -0, 0xffffff, 2 ** 31, 1e300];
  s.animation.t = 2;
  run("special base colours", s, 0.1);
}
// Instance matrices the kernel must take as they are: a zero scale (a zero
// determinant, +0 and -0), mirrored, NaN, infinite, huge and tiny.
{
  const s = scene(13, { turn: true });
  const a = s.mesh.instanceMatrix.array;
  const set = (i, m) => { for (let k = 0; k < 16; k++) a[i * 16 + k] = m.elements[k]; };
  set(0, new Matrix4().makeScale(0, 2, 3));
  set(1, new Matrix4().makeScale(-0, 2, 3));
  set(2, new Matrix4().makeScale(-1, 2, 3));
  set(3, new Matrix4().makeRotationY(0.7).multiply(new Matrix4().makeScale(1, -1, 1)));
  a[4 * 16 + 5] = NaN;
  a[5 * 16 + 0] = Infinity;
  set(6, new Matrix4().makeScale(1e30, 1e30, 1e30));
  set(7, new Matrix4().makeScale(1e-30, 1e-30, 1e-30));
  set(8, new Matrix4().makeRotationX(Math.PI));
  set(9, new Matrix4().makeRotationZ(Math.PI / 2));
  set(10, new Matrix4().set(1, 2, 3, 4, 2, 4, 6, 8, 1, 1, 1, 1, 0, 0, 0, 1));
  // a half turn about (0, 1, 1): the rotation's m22 and m33 tie, which
  // setFromRotationMatrix's branches must break as three's do
  set(11, new Matrix4().makeRotationAxis(new Vector3(0, 1, 1).normalize(), Math.PI));
  // a determinant of -0 (zero, as three's det === 0 takes it)
  set(12, new Matrix4().fromArray([-0, 1, -0, 0, -0, -0, 0, 0, -1, 2, -1, 0, 0, 0, 0, 1]));
  s.animation.t = 0.5;
  run("degenerate", s, 2.5);
  // each as the last instance, which the dummy is left as
  for (const c of [13, 12, 11, 6, 5, 4]) {
    s.mesh.count = c;
    run("degenerate, the last instance " + (c - 1), s, 2.6);
  }
}
// Every rotation order, turned instances.
for (const order of ["XYZ", "YXZ", "ZXY", "ZYX", "YZX", "XZY"]) {
  const s = scene(20, { order, turn: true });
  s.animation.t = 0.6;
  run("order " + order, s, 0.75);
}
// Colour management: off, and working in sRGB.
{
  const s = scene(16);
  s.animation.t = 0.5;
  ColorManagement.enabled = false;
  run("colour management off", s, 1.1);
  ColorManagement.enabled = true;
  const w = ColorManagement.workingColorSpace;
  ColorManagement.workingColorSpace = "srgb";
  run("working in sRGB", s, 1.2);
  ColorManagement.workingColorSpace = w;
  // linear sRGB redefined with sRGB's transfer: convert applies both
  const ls = ColorManagement.spaces["srgb-linear"], tr = ls.transfer;
  ls.transfer = "srgb";
  run("both transfers", s, 1.3);
  ls.transfer = tr;
}

// What the kernel must refuse: the loop then runs as written, and every
// getter, setter and method it calls is seen to run.
const log = [];
const refuse = {
  "a getter on the dummy's position.y": (s) => { let y = 0; Object.defineProperty(s.dummy.position, "y", { get() { log.push("get y"); return y; }, set(v) { log.push("set y"); y = v; } }); },
  "a read-only scale.z": (s) => { Object.defineProperty(s.dummy.scale, "z", { value: 1, writable: false }); },
  "a frozen colour": (s) => { s.animation.t = 0.5; Object.freeze(s.color); },
  "Matrix4.compose patched": (s) => { const c = Matrix4.prototype.compose; Matrix4.prototype.compose = function (p, q, sc) { log.push("compose"); return c.call(this, p, q, sc); }; return () => { Matrix4.prototype.compose = c; }; },
  "Vector3.length patched": (s) => { s.animation.t = 0.5; const l = Vector3.prototype.length; Vector3.prototype.length = function () { log.push("length"); return l.call(this); }; return () => { Vector3.prototype.length = l; }; },
  "Vector3.set patched (decompose's scratch)": () => { const f = Vector3.prototype.set; Vector3.prototype.set = function (x, y, z) { log.push("set"); return f.call(this, x, y, z); }; return () => { Vector3.prototype.set = f; }; },
  "Quaternion.setFromRotationMatrix patched": () => { const f = Quaternion.prototype.setFromRotationMatrix; Quaternion.prototype.setFromRotationMatrix = function (m) { log.push("q"); return f.call(this, m); }; return () => { Quaternion.prototype.setFromRotationMatrix = f; }; },
  "Euler.setFromRotationMatrix patched": () => { const f = Euler.prototype.setFromRotationMatrix; Euler.prototype.setFromRotationMatrix = function (m, o, u) { log.push("euler"); return f.call(this, m, o, u); }; return () => { Euler.prototype.setFromRotationMatrix = f; }; },
  "Color.multiply on the colour": (s) => { s.animation.t = 0.5; s.color.multiply = function (c) { log.push("multiply"); return Color.prototype.multiply.call(this, c); }; },
  "a callback of its own": (s) => { s.dummy.quaternion._onChange(() => log.push("changed")); },
  "a look-alike callback": (s) => { const rotation = s.dummy.rotation, quaternion = s.dummy.quaternion; quaternion._onChange(() => { log.push("mine"); rotation.setFromQuaternion(quaternion, undefined, false); }); },
  "another Object3D's callback": (s) => { s.dummy.quaternion._onChangeCallback = new Object3D().quaternion._onChangeCallback; },
  "the rotation replaced": (s) => { Object.defineProperty(s.dummy, "rotation", { value: new Euler(), configurable: true }); },
  "a pivot": (s) => { s.dummy.pivot = new Vector3(0.5, 0, 0); },
  "the position as the scale": (s) => { Object.defineProperty(s.dummy, "scale", { value: s.dummy.position, configurable: true }); },
  "the colour as the next colour": (s) => { s.animation.t = 0.5; s.colors[1] = s.color; },
  "Math.sin patched": () => { const f = Math.sin; Math.sin = function (x) { log.push("sin"); return f(x); }; return () => { Math.sin = f; }; },
  "Math replaced": () => { const M = Math; globalThis.Math = Object.assign(Object.create(null), { abs: M.abs, sin: (x) => { log.push("sin2"); return M.sin(x); }, sqrt: M.sqrt, asin: M.asin, atan2: M.atan2, max: M.max, min: M.min, floor: M.floor, pow: M.pow, cos: M.cos, PI: M.PI }); return () => { globalThis.Math = M; }; },
  "Number.prototype.isColor": (s) => { s.animation.t = 0.5; Object.defineProperty(Number.prototype, "isColor", { get() { log.push("isColor"); return false; }, configurable: true }); return () => { delete Number.prototype.isColor; }; },
  "an animation.t getter": (s) => { Object.defineProperty(s.animation, "t", { get() { log.push("t"); return 0.5; } }); },
  "a mesh.count getter": (s) => { Object.defineProperty(s.mesh, "count", { get() { log.push("count"); return 8; } }); },
  "a count past the capacity": (s) => { s.mesh.count = 17; },
  "no instance colours, sweeping": (s) => { s.animation.t = 0.5; s.mesh.instanceColor = null; },
  "colours sharing the matrices' bytes": (s) => { s.animation.t = 0.5; s.mesh.instanceColor.array = new Float32Array(s.mesh.instanceMatrix.array.buffer, 0, 48); },
  "seeds a view of the matrices": (s) => { s.seeds = new Float32Array(s.mesh.instanceMatrix.array.buffer, 64, 16); },
  "seeds shorter than the count": (s) => { s.seeds.length = 10; },
  "a string seed": (s) => { s.seeds[3] = "0.5"; },
  "a hole in the base colours": (s) => { s.animation.t = 0.5; delete s.baseColors[4]; },
  "a colour index out of range": (s) => { s.animation.t = 0.5; s.ni = 7; },
  "a colour index of 0.5": (s) => { s.animation.t = 0.5; s.ci = 0.5; },
  "a proxy colour": (s) => { s.animation.t = 0.5; s.color = new Proxy(s.color, { set(o, k, v) { log.push("p " + String(k)); o[k] = v; return true; } }); },
  "an unknown rotation order": (s) => { s.dummy.rotation._order = "XXX"; },
  "colour management's convert patched": (s) => { s.animation.t = 0.5; const f = ColorManagement.convert; ColorManagement.convert = function (c, a, b) { log.push("convert"); return f.call(this, c, a, b); }; return () => { ColorManagement.convert = f; }; },
  "instance matrices as a Float64Array": (s) => { s.mesh.instanceMatrix.array = Float64Array.from(s.mesh.instanceMatrix.array); },
};
for (const name of Object.keys(refuse)) {
  log.length = 0;
  const s = scene(16, { turn: true });
  const undo = refuse[name](s);
  run(name, s, 0.5);
  if (undo) undo();
  print(name + " log " + log.join("|"));
}
