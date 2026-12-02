// SPDX-FileCopyrightText: 2026 Aether language developers and contributors
// SPDX-License-Identifier: MIT
// thrae.js's connectParticles route (sae-port/accel/sae-port/drawrange/
// particles.js/connectParticles): the drawrange example's loop, run on
// small boxes of particles, and everything it leaves, as bit patterns: the
// connections it returns, every particle's place, velocity and connection
// count, and the lines' positions and colours. Frames with and without
// limitConnections, maxConnections at 0 and past every count, minDistance
// met exactly, particles at the walls turning back, -0 and NaN velocities,
// particleCount below the particles, fractional, 0 and NaN; then the cases
// the kernel must refuse, each run both ways with a log of what the
// JavaScript observed. Run on the marked bundle of the drawrange page's
// three-sae.js (THREE) with the routes and without (sae-accelerators'
// harness/difftest.sh), and unmarked.
"use strict";
const { Vector3 } = THREE;
const connectParticles = THREE.connectParticles;
const MIN = Math.min;   // the cases that replace Math show what the loop left with this

function box(n, opts) {
  opts = opts || {};
  const r = opts.r || 100;
  const particlesData = [];
  const particlePositions = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    particlePositions[i * 3] = rnd() * r - r / 2;
    particlePositions[i * 3 + 1] = rnd() * r - r / 2;
    particlePositions[i * 3 + 2] = rnd() * r - r / 2;
    particlesData.push({ velocity: new Vector3(-1 + rnd() * 2, -1 + rnd() * 2, -1 + rnd() * 2), numConnections: 0 });
  }
  const segments = n * n;
  return {
    particlesData, particlePositions,
    positions: new Float32Array(segments * 3), colors: new Float32Array(segments * 3),
    particleCount: n, rHalf: r / 2,
    effectController: { showDots: true, showLines: true, minDistance: opts.minDistance || 30, limitConnections: false, maxConnections: 20, particleCount: n }
  };
}
function show(label, s, made) {
  out(label + " places", s.particlePositions);
  const v = [];
  for (const p of s.particlesData) {
    if (p !== null && typeof p === "object" && p.velocity) v.push(p.velocity.x, p.velocity.y, p.velocity.z, p.numConnections);
    else v.push(p);
  }
  out(label + " particles", v);
  const k = typeof made === "number" && made === made ? MIN(made * 6, s.positions.length) : 0;
  out(label + " lines", s.positions.subarray(0, k), s.colors.subarray(0, k));
}
let made;
function run(label, s) {
  made = undefined;
  observe(label, () => { made = connectParticles(s.particlesData, s.particlePositions, s.positions, s.colors, s.particleCount, s.effectController, s.rHalf); return made; }, undefined);
  print(label + " made " + bits(made));
  show(label, s, made);
}

// The example, scaled down: frames with the particles moving and turning
// back at the walls, limitConnections off, then on at several maxima.
{
  const s = box(40, { r: 60, minDistance: 25 });
  for (let f = 0; f < 30; f++) run("frame " + f, s);
  s.effectController.limitConnections = true;
  for (const m of [0, 1, 3, 20, 1e9, -1, 2.5, NaN]) {
    s.effectController.maxConnections = m;
    run("limited to " + m, s);
  }
}
// minDistance met exactly (not under it: no line), and just past it.
{
  const s = box(2, { minDistance: 10 });
  s.particlePositions.set([0, 0, 0, 6, 8, 0]);
  s.particlesData[0].velocity.set(0, 0, 0);
  s.particlesData[1].velocity.set(0, 0, 0);
  run("distance exactly 10", s);
  s.effectController.minDistance = 10.000000000000002;
  run("distance just under", s);
}
// The walls: a particle past each, its velocity turned back; -0 and NaN
// velocities; a velocity that is an integer.
{
  const s = box(6, { r: 20 });
  s.particlePositions.set([10.5, 0, 0, 0, -10.5, 0, 0, 0, 10.5, 9.9, 9.9, 9.9, 0, 0, 0, 1, 1, 1]);
  s.particlesData[0].velocity.set(0.25, -0, 0);
  s.particlesData[1].velocity.set(-0, -0.75, 0);
  s.particlesData[2].velocity.set(0, 0, 1);
  s.particlesData[3].velocity.set(1, 1, 1);
  s.particlesData[4].velocity.set(NaN, 0, 0);
  s.particlesData[5].velocity.set(2, 0, -3);
  for (let f = 0; f < 4; f++) run("walls " + f, s);
}
// particleCount: below the particles, fractional, 0, NaN, negative.
for (const count of [0, 1, 7, 7.5, 15.000001, NaN, -3]) {
  const s = box(16, { r: 40, minDistance: 15 });
  s.particleCount = count;
  run("count " + count, s);
  run("count " + count + " again", s);
}
// What is not the example's but still the loop's: the controls an object
// that is also particle 0's velocity (other names, so no slot is shared).
{
  const s = box(12, { r: 30, minDistance: 12 });
  const v = s.particlesData[0].velocity;
  v.minDistance = 12; v.limitConnections = false; v.maxConnections = 20;
  s.effectController = v;
  run("the controls as a velocity", s);
}

// The places and the positions in one buffer, side by side (sharing no
// byte): the kernel takes it.
{
  const s = box(16, { r: 40, minDistance: 15 });
  const b = new Float32Array(16 * 16 * 3 + 48);
  b.set(s.particlePositions);
  s.particlePositions = b.subarray(0, 48);
  s.positions = b.subarray(48);
  run("places and positions side by side", s);
}

// What the kernel must refuse: the loop then runs as written, and every
// getter, setter and method it calls is seen to run.
const log = [];
const refuse = {
  "a getter on a velocity's x": (s) => { let x = 0.5; Object.defineProperty(s.particlesData[3].velocity, "x", { get() { log.push("get x"); return x; }, set(v) { log.push("set x"); x = v; } }); },
  "a setter on numConnections": (s) => { let c = 0; Object.defineProperty(s.particlesData[2], "numConnections", { get() { log.push("get n"); return c; }, set(v) { log.push("set n"); c = v; } }); },
  "a read-only numConnections": (s) => { Object.defineProperty(s.particlesData[5], "numConnections", { value: 5, writable: false }); s.effectController.limitConnections = true; s.effectController.maxConnections = 3; s.particlePositions.copyWithin(15, 12, 15); s.particlePositions[15] += 1; },
  "a frozen velocity": (s) => { Object.freeze(s.particlesData[1].velocity); },
  "numConnections inherited": (s) => { s.particlesData[4] = Object.create({ numConnections: 0 }); s.particlesData[4].velocity = new Vector3(1, 0, 0); },
  "a string numConnections": (s) => { s.particlesData[6].numConnections = "0"; },
  "two particles sharing a velocity": (s) => { s.particlesData[7].velocity = s.particlesData[8].velocity; s.particlePositions[21] = 19.9; s.particlesData[7].velocity.x = 0.5; },
  "a particle twice": (s) => { s.particlesData[9] = s.particlesData[10]; s.effectController.minDistance = 30; },
  "a number among the particles": (s) => { s.particlesData[11] = 7; },
  "a proxy particle": (s) => { s.particlesData[1] = new Proxy(s.particlesData[1], { set(o, k, v) { log.push("p " + String(k)); o[k] = v; return true; } }); },
  "a proxy velocity": (s) => { s.particlesData[2].velocity = new Proxy(s.particlesData[2].velocity, { get(o, k) { if (k === "x") log.push("px"); return o[k]; } }); },
  "a hole in the particles": (s) => { delete s.particlesData[11]; },
  "no velocity": (s) => { delete s.particlesData[12].velocity; },
  "a count past the particles": (s) => { s.particleCount = 17; },
  "a string count": (s) => { s.particleCount = "16"; },
  "places as a Float64Array": (s) => { s.particlePositions = Float64Array.from(s.particlePositions); },
  "places too few": (s) => { s.particlePositions = s.particlePositions.subarray(0, 30); },
  "positions too short for every pair": (s) => { s.positions = new Float32Array(30); s.colors = new Float32Array(30); },
  "colours sharing the positions' bytes": (s) => { s.colors = new Float32Array(s.positions.buffer, 16, s.positions.length - 4); },
  "positions over the places' bytes": (s) => { const b = new Float32Array(16 * 16 * 3 + 48); b.set(s.particlePositions); s.particlePositions = b.subarray(0, 48); s.positions = b.subarray(24); },
  "Math.sqrt patched": () => { const f = Math.sqrt; Math.sqrt = function (x) { log.push("sqrt"); return f(x); }; return () => { Math.sqrt = f; }; },
  "Math replaced": () => { const M = Math; globalThis.Math = Object.assign(Object.create(null), { sqrt: (x) => { log.push("sqrt2"); return M.sqrt(x); } }); return () => { globalThis.Math = M; }; },
  "a minDistance getter": (s) => { Object.defineProperty(s.effectController, "minDistance", { get() { log.push("minDistance"); return 15; } }); },
  "limitConnections a number": (s) => { s.effectController.limitConnections = 1; s.effectController.maxConnections = 2; },
  "maxConnections a string": (s) => { s.effectController.maxConnections = "2"; },
  "the particles a typed array": (s) => { s.particlesData = new Float64Array(16); },
};
for (const name of Object.keys(refuse)) {
  log.length = 0;
  const s = box(16, { r: 40, minDistance: 15 });
  const undo = refuse[name](s);
  run(name, s);
  if (undo) undo();
  print(name + " log " + log.join("|"));
}
