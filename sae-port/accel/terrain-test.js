// SPDX-FileCopyrightText: 2026 Aether language developers and contributors
// SPDX-License-Identifier: MIT
// thrae.js's terrain routes (sae-port/accel/sae-port/terrain/terrain.js/
// generateHeight and generateTexture, src/renderers/sae/AeCanvas.js/
// drawScaled): the terrain example's start-up, run at its own size and on
// small ones, and everything it leaves, as bit patterns or, for the large
// arrays, an FNV-1a hash of their bytes: the heights, the texture's pixels,
// the seed the example's generator leaves, and canvases drawn magnified.
// Heights of several widths and heights (whole, fractional, 0, NaN),
// textures of them (heights shorter than the canvas, every edge pixel's
// NaN neighbours, heights of every value), drawImage at several scales,
// offsets, with and without smoothing, onto canvases already drawn on and
// clipped; then the cases the kernels must refuse, each run both ways with
// a log of what the JavaScript observed. Run on the marked bundle of the
// terrain page's three-sae.js (THREE) with the routes and without
// (sae-accelerators' harness/difftest.sh), and unmarked.
"use strict";
const { generateHeight, generateTexture, random, seededRandom, AeCanvas, Vector3 } = THREE;
const RealMath = Math;

function fnv(bytes) {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16);
}
function show(label, a) {
  if (!a || typeof a.length !== "number") { print(label + " " + typeof a); return; }
  if (a.length <= 256) out(label, a);
  else print(label + " " + a.length + " bytes, fnv " + fnv(a));
}
const canvas = () => new AeCanvas();

// The heights: the example's 256 by 256, then small ones.
let data;
function heights(label, w, h) {
  data = undefined;
  observe(label, () => { data = generateHeight(w, h); return data; }, undefined);
  show(label + " heights", data);
  print(label + " seed " + bits(random.seed));
}
heights("the example's", 256, 256);
const example = data;
for (const [w, h] of [[1, 1], [2, 3], [7, 5], [16, 16], [33, 2], [700, 2], [3, 0], [0, 4], [2.5, 4], [4, 2.5], [NaN, 3], [-2, 3]]) heights(`heights ${w} by ${h}`, w, h);

// The textures: the example's, then small ones (every pixel near an edge:
// heights two away outside the array are NaN, and those pixels 0 0 0).
let tex;
function texture(label, d, w, h, make) {
  tex = undefined;
  const seed = random.seed;
  observe(label, () => { tex = generateTexture(d, w, h, make || canvas); return tex; }, undefined);
  if (tex && tex.data) show(label + " pixels", tex.data);
  else if (tex && tex.getContext) show(label + " pixels", tex.getContext("2d").getImageData(0, 0, tex.width, tex.height).data);
  print(label + " seed " + bits(seed) + " -> " + bits(random.seed));
}
random.seed = Math.PI / 4 + 5;
Math.random = seededRandom;
texture("the example's texture", example, 256, 256);
for (const [w, h] of [[1, 1], [2, 2], [4, 3], [5, 5], [9, 4]]) {
  const d = new Uint8Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = Math.floor(rnd() * 256);
  texture(`texture ${w} by ${h}`, d, w, h);
}
{
  // heights shorter than the canvas, and longer; every height 0 and 255
  const short = new Uint8Array(10).fill(200);
  texture("heights shorter than the canvas", short, 4, 4);
  texture("heights longer than the canvas", new Uint8Array(64).map((x, i) => i * 4), 4, 4);
  texture("every height 0", new Uint8Array(36), 6, 6);
  texture("every height 255", new Uint8Array(36).fill(255), 6, 6);
}
// The generator's seed, not where the example leaves it: fractional,
// negative, large.
for (const s of [0, -0, 0.5, -1000.25, 1e15, 2 ** 52]) {
  random.seed = s;
  texture("seeded at " + s, new Uint8Array(16).fill(100), 4, 4);
}

// drawImage magnified: scales, offsets, smoothing off, a canvas drawn on
// already, the drawing clipped by the canvas.
function draw(label, sw, sh, dw, dh, how) {
  const src = new AeCanvas(sw, sh);
  const s = src.getContext("2d").getImageData(0, 0, sw, sh);
  for (let i = 0; i < s.data.length; i++) s.data[i] = (i & 3) === 3 ? 255 : Math.floor(rnd() * 256);
  src.getContext("2d").putImageData(s, 0, 0);
  const dst = new AeCanvas(dw, dh);
  const c = dst.getContext("2d");
  c.fillStyle = "#123456";
  c.fillRect(0, 0, dw, dh);
  observe(label, () => how(c, src), undefined);
  show(label + " drawn", dst.data);
}
draw("4 times", 8, 8, 32, 32, (c, s) => { c.scale(4, 4); c.drawImage(s, 0, 0); });
draw("2.5 times across, 3 up", 6, 5, 15, 15, (c, s) => { c.scale(2.5, 3); c.drawImage(s, 0, 0); });
draw("offset by 1.25, 0.5", 4, 4, 20, 20, (c, s) => { c.translate(1.25, 0.5); c.scale(4, 4); c.drawImage(s, 0, 0); });
draw("into a rectangle", 5, 3, 30, 30, (c, s) => { c.drawImage(s, 2, 3, 17, 11); });
draw("without smoothing", 4, 4, 16, 16, (c, s) => { c.imageSmoothingEnabled = false; c.scale(4, 4); c.drawImage(s, 0, 0); });
draw("clipped by the canvas", 8, 8, 20, 12, (c, s) => { c.scale(4, 4); c.drawImage(s, 0, 0); });
draw("made smaller", 16, 16, 8, 8, (c, s) => { c.scale(0.5, 0.5); c.drawImage(s, 0, 0); });
draw("a pixel wide", 1, 1, 4, 4, (c, s) => { c.scale(4, 4); c.drawImage(s, 0, 0); });
draw("an ImageData of Uint8Array bytes", 3, 3, 9, 9, (c, s) => {
  c.scale(3, 3);
  c.drawImage({ width: 3, height: 3, data: new Uint8Array(s.data) }, 0, 0);
});

// The cases the kernels must refuse: each runs as written, routed or not.
draw("a source not opaque", 4, 4, 16, 16, (c, s) => {
  s.data[7] = 128;
  c.scale(4, 4); c.drawImage(s, 0, 0);
});
draw("a canvas drawn onto itself", 4, 4, 16, 16, (c, s) => { c.scale(1.5, 1.5); c.drawImage(c.canvas, 0, 0); });
draw("a NaN offset", 4, 4, 16, 16, (c, s) => { c.translate(NaN, 0); c.scale(4, 4); c.drawImage(s, 0, 0); });
draw("an infinite scale", 4, 4, 16, 16, (c, s) => { c.scale(Infinity, 4); c.drawImage(s, 0, 0); });
draw("smoothing a string", 4, 4, 16, 16, (c, s) => { c.imageSmoothingEnabled = "yes"; c.scale(4, 4); c.drawImage(s, 0, 0); });
draw("a source of Float32 bytes", 2, 2, 8, 8, (c, s) => {
  c.scale(4, 4);
  c.drawImage({ width: 2, height: 2, data: new Float32Array(s.data) }, 0, 0);
});
draw("a source shorter than its size", 4, 4, 16, 16, (c, s) => {
  c.scale(4, 4);
  c.drawImage({ width: 4, height: 4, data: s.data.subarray(0, 60), isAeCanvas: true }, 0, 0);
});
{
  const floor = Math.floor;
  draw("Math.floor patched", 4, 4, 16, 16, (c, s) => {
    Math.floor = (x) => floor(x) + (x > 1 ? 0 : 0);
    try { c.scale(4, 4); c.drawImage(s, 0, 0); } finally { Math.floor = floor; }
  });
  const min = Math.min;
  draw("Math.min patched", 4, 4, 16, 16, (c, s) => {
    Math.min = (a, b) => min(a, b + 1);
    try { c.scale(4, 4); c.drawImage(s, 0, 0); } finally { Math.min = min; }
  });
}

const small = new Uint8Array(25).map((x, i) => (i * 37) & 255);
random.seed = 3.25;
Math.random = seededRandom;
texture("heights an Array", Array.from(small), 5, 5);
texture("heights a Float32Array", new Float32Array(small), 5, 5);
{
  // the heights a view of the pixels' own bytes
  const bytes = new ArrayBuffer(64);
  const d = new Uint8Array(bytes, 0, 16).map((x, i) => i * 13);
  texture("heights sharing the pixels' bytes", d, 4, 4, () => {
    const c = new AeCanvas();
    const getContext = c.getContext.bind(c);
    c.getContext = (k) => {
      const x = getContext(k);
      const get = x.getImageData.bind(x);
      x.getImageData = (a, b, w, h) => {
        const img = get(a, b, w, h);
        if (img.data.length !== 64) return img;
        const shared = new Uint8ClampedArray(bytes);
        shared.set(img.data);
        return { width: img.width, height: img.height, data: shared };
      };
      return x;
    };
    return c;
  });
}
texture("a width of 2.5", small, 2.5, 4);
texture("pixels a Uint8Array", small, 5, 5, () => {
  const c = new AeCanvas();
  const getContext = c.getContext.bind(c);
  c.getContext = (k) => {
    const x = getContext(k);
    const get = x.getImageData.bind(x);
    x.getImageData = (a, b, w, h) => { const img = get(a, b, w, h); return { width: img.width, height: img.height, data: new Uint8Array(img.data) }; };
    x.putImageData = () => {};
    return x;
  };
  return c;
});
{
  const normalize = Vector3.prototype.normalize;
  Vector3.prototype.normalize = function () { return normalize.call(this).multiplyScalar(0.5); };
  try { texture("Vector3.normalize patched", small, 5, 5); } finally { Vector3.prototype.normalize = normalize; }
  const dot = Vector3.prototype.dot;
  Vector3.prototype.dot = function (v) { return dot.call(this, v) + 0.25; };
  try { texture("Vector3.dot patched", small, 5, 5); } finally { Vector3.prototype.dot = dot; }
  const length = Vector3.prototype.length;
  Vector3.prototype.length = function () { return length.call(this) * 2; };
  try { texture("Vector3.length patched", small, 5, 5); } finally { Vector3.prototype.length = length; }
  const sqrt = Math.sqrt;
  Math.sqrt = (x) => sqrt(x) + 1;
  try { texture("Math.sqrt patched", small, 5, 5); } finally { Math.sqrt = sqrt; }
}
{
  // the per-pixel noise: Math.random not the example's, sin or floor
  // patched, the seed not a number, behind a getter, read-only
  let n = 0;
  Math.random = () => (n++ % 7) / 7;
  texture("Math.random another", small, 5, 5);
  Math.random = seededRandom;
  const sin = Math.sin;
  Math.sin = (x) => sin(x + 1);
  try { texture("Math.sin patched", small, 5, 5); } finally { Math.sin = sin; }
  const floor = Math.floor;
  Math.floor = (x) => floor(x);
  try { texture("Math.floor patched (a wrapper)", small, 5, 5); } finally { Math.floor = floor; }
  random.seed = "7";
  texture("the seed a string", small, 5, 5);
  random.seed = 7;
  let held = 9;
  Object.defineProperty(random, "seed", { get() { return held; }, set(v) { held = v; }, configurable: true });
  texture("the seed behind a getter", small, 5, 5);
  Object.defineProperty(random, "seed", { value: 11, writable: false, configurable: true });
  texture("the seed read-only", small, 5, 5);
  Object.defineProperty(random, "seed", { value: 11, writable: true, configurable: true, enumerable: true });
}
{
  // the heights' noise, Math.abs or Math replaced
  const noise = THREE.ImprovedNoise.prototype.noise;
  THREE.ImprovedNoise.prototype.noise = function (x, y, z) { return noise.call(this, x, y, z) * 2; };
  try { heights("ImprovedNoise.noise patched", 9, 9); } finally { THREE.ImprovedNoise.prototype.noise = noise; }
  const abs = Math.abs;
  Math.abs = (x) => abs(x) + 1;
  try { heights("Math.abs patched", 9, 9); } finally { Math.abs = abs; }
  const floor = Math.floor;
  Math.floor = (x) => floor(x);
  try { heights("Math.floor patched", 9, 9); } finally { Math.floor = floor; }
  const M = globalThis.Math;
  globalThis.Math = Object.assign(Object.create(Object.getPrototypeOf(M)), { floor: M.floor, abs: M.abs, sin: M.sin, sqrt: M.sqrt, min: M.min, max: M.max, round: M.round, ceil: M.ceil, trunc: M.trunc, PI: M.PI, imul: M.imul });
  try {
    heights("Math replaced", 9, 9);
    texture("Math replaced, the texture", small, 5, 5);
  } finally { globalThis.Math = M; }
}
print("Math " + (Math === RealMath ? "as it was" : "replaced"));
