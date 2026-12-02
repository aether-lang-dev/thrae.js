// Adversarial calls into sae's accelerator routes (docs/accelerator-routes.md),
// through the marked bundle's functions and straight at the two globals:
// malformed arrays (holes, getters, proxies, frozen, too short, too long),
// wrong types, detached and shared buffers, huge lengths and counts,
// replaced methods and closures, bad indices. Each case prints one line,
// "adv <case>: <what the page can observe>": the state it leaves (hashed),
// what it returned or threw, and how many getters, setters and traps ran.
// Run on a build with routes, on that build with --no-accel-routes and on
// a build without them, every line must be the same: anything unexpected
// falls back to the JavaScript, and the JavaScript is what the page sees.
// Then "adv done".
import * as THREE from "./three-sae.js";

const { moveInstances } = THREE;

let ran = 0; // getters, setters and traps that ran
const trap = { get(t: any, k: any) { ran++; return t[k]; }, set(t: any, k: any, v: any) { ran++; t[k] = v; return true; },
  getOwnPropertyDescriptor(t: any, k: any) { ran++; return Object.getOwnPropertyDescriptor(t, k); },
  has(t: any, k: any) { ran++; return k in t; } };

function fnvs(h: number, s: string) {
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
function hashArr(a: any) {
  let h = 0x811c9dc5;
  if (!a) return "none";
  const n = a.length;
  for (let i = 0; i < n; i++) h = fnvs(h, String(a[i]));
  return (h >>> 0).toString(16) + "/" + n;
}

// A small scene of the instancing page's: n instances, seeds and base colours
function world(n: number) {
  const geometry = new THREE.BoxGeometry();
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial(), n);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const colors = [new THREE.Color(0x00ffff), new THREE.Color(0xffff00), new THREE.Color(0xff00ff)];
  const seeds: any = [];
  const baseColors: any = [];
  for (let i = 0; i < n; i++) {
    dummy.position.set(i % 10 - 5, 0, Math.floor(i / 10) - 5);
    dummy.scale.set(1, 2, 1);
    dummy.updateMatrix();
    color.setHSL(1, 0.5 + ((i * 7919) % 100) / 200, 0.5 + ((i * 104729) % 100) / 200);
    baseColors.push(color.getHex());
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color.multiply(colors[0]));
    seeds.push(((i * 2654435761) % 1000) / 1000);
  }
  return { mesh, dummy, color, colors, seeds, baseColors, animation: { t: 0.5 }, ci: 0, ni: 1, time: 1.25 };
}

function state(w: any) {
  const d = w.dummy;
  return [hashArr(w.mesh.instanceMatrix.array), w.mesh.instanceColor ? hashArr(w.mesh.instanceColor.array) : "nocolour",
    d.position.x, d.position.y, d.position.z, d.quaternion.x, d.quaternion.w, d.rotation.x, d.scale.y, w.color.r, w.color.g, w.color.b].join(" ");
}

function run(name: string, setup: (w: any) => void, n = 100, undo?: () => void) {
  const w = world(n);
  ran = 0;
  let out = "";
  try {
    setup(w);
    const r = moveInstances(w.mesh, w.dummy, w.time, w.seeds, w.baseColors, w.color, w.colors, w.ci, w.ni, w.animation, 75);
    out = "returned " + String(r) + " | " + state(w);
  } catch (e: any) {
    out = "threw " + (e && e.name) + ": " + (e && e.message) + " | " + state(w);
  }
  if (undo) undo();
  print(`adv ${name}: ${out} | ran ${ran}`);
}

function direct(name: string, f: () => any) {
  ran = 0;
  let out = "";
  try { out = "returned " + String(f()); } catch (e: any) { out = "threw " + (e && e.name) + ": " + (e && e.message); }
  print(`adv ${name}: ${out} | ran ${ran}`);
}

const g: any = globalThis;
print(`adv globals: ${typeof g.__ae_route} ${typeof g.__ae_kernel}`);

// ---- the honest call, then the loop's arguments made wrong one at a time ----
run("honest", (w) => {});
run("honest, no sweep", (w) => { w.animation.t = 0; });
run("seeds too short", (w) => { w.seeds.length = 10; });
run("seeds with a hole", (w) => { delete w.seeds[5]; });
run("seeds with a getter", (w) => { Object.defineProperty(w.seeds, 3, { get() { ran++; return 0.5; } }); });
run("seeds a proxy", (w) => { w.seeds = new Proxy(w.seeds, trap); });
run("seeds frozen", (w) => { Object.freeze(w.seeds); });
run("seeds a Float64Array", (w) => { w.seeds = Float64Array.from(w.seeds); });
run("seeds of strings", (w) => { w.seeds = w.seeds.map(String); });
run("seeds length past its elements", (w) => { w.seeds.length = 1000; });
run("seeds huge (4.5M floats)", (w) => { const s = new Float32Array(4500000); s.set(w.seeds); w.seeds = s; });
run("baseColors a proxy", (w) => { w.baseColors = new Proxy(w.baseColors, trap); });
run("baseColors too short", (w) => { w.baseColors.length = 3; });
run("mesh.count one past its arrays", (w) => { w.mesh.count = 101; });
run("mesh.count far past its arrays", (w) => { w.mesh.count = 20000; }, 1);
run("mesh.count negative", (w) => { w.mesh.count = -5; });
run("mesh.count a string", (w) => { w.mesh.count = "50"; });
run("mesh.count a getter", (w) => { Object.defineProperty(w.mesh, "count", { get() { ran++; return 100; } }); });
run("mesh a proxy", (w) => { w.mesh = new Proxy(w.mesh, trap); });
run("instanceMatrix detached", (w) => { w.mesh.instanceMatrix.array.buffer.transfer(); });
run("instanceMatrix shared", (w) => { const a = new Float32Array(new SharedArrayBuffer(1600 * 4)); a.set(w.mesh.instanceMatrix.array); w.mesh.instanceMatrix.array = a; });
run("instanceMatrix a Float64Array", (w) => { w.mesh.instanceMatrix.array = Float64Array.from(w.mesh.instanceMatrix.array); });
run("instanceMatrix a plain Array", (w) => { w.mesh.instanceMatrix.array = Array.from(w.mesh.instanceMatrix.array); });
run("instanceMatrix out of bounds", (w) => {
  const b = new ArrayBuffer(1600 * 4, { maxByteLength: 1600 * 4 });
  const a = new Float32Array(b, 0, 1600); a.set(w.mesh.instanceMatrix.array); w.mesh.instanceMatrix.array = a; b.resize(64);
});
run("instanceColor null", (w) => { w.mesh.instanceColor = null; });
run("instanceColor same buffer as instanceMatrix", (w) => { w.mesh.instanceColor.array = new Float32Array(w.mesh.instanceMatrix.array.buffer, 0, 300); });
run("dummy.position with a setter", (w) => { let y = 0; Object.defineProperty(w.dummy.position, "y", { get() { ran++; return y; }, set(v) { ran++; y = v; } }); });
run("dummy.position read-only", (w) => { Object.defineProperty(w.dummy.position, "x", { value: 3, writable: false }); });
run("dummy.position is dummy.scale", (w) => { w.dummy.position = w.dummy.scale; });
run("color is colors[1]", (w) => { w.color = w.colors[1]; });
run("colors[ci] a proxy", (w) => { w.colors[0] = new Proxy(w.colors[0], trap); });
run("ci 1.5", (w) => { w.ci = 1.5; });
run("ci -1", (w) => { w.ci = -1; });
run("ci 1e10", (w) => { w.ci = 1e10; });
run("ci a string", (w) => { w.ci = "1"; });
run("time NaN", (w) => { w.time = NaN; });
run("time a string", (w) => { w.time = "2"; });
run("time an object with valueOf", (w) => { w.time = { valueOf() { ran++; return 2; } }; });
run("animation.t a getter", (w) => { Object.defineProperty(w.animation, "t", { get() { ran++; return 0.5; } }); });
run("animation a proxy", (w) => { w.animation = new Proxy(w.animation, trap); });
const sin0 = Math.sin;
run("Math.sin replaced", (w) => { (Math as any).sin = (x: number) => { ran++; return sin0(x); }; }, 100, () => { (Math as any).sin = sin0; });
run("quaternion callback replaced", (w) => { w.dummy.quaternion._onChange(() => { ran++; }); });
run("dummy.matrix.decompose replaced on the object", (w) => { const d = w.dummy.matrix.decompose; w.dummy.matrix.decompose = function (a: any, b: any, c: any) { ran++; return d.call(this, a, b, c); }; });
const compose0 = THREE.Matrix4.prototype.compose;
run("Matrix4.prototype.compose replaced", (w) => { THREE.Matrix4.prototype.compose = function (this: any, a: any, b: any, c: any) { ran++; return compose0.call(this, a, b, c); }; }, 100, () => { THREE.Matrix4.prototype.compose = compose0; });
run("dummy.pivot set", (w) => { w.dummy.pivot = new THREE.Vector3(1, 0, 0); });
run("rotation order YXZ", (w) => { w.dummy.rotation.order = "YXZ"; });
run("rotation order bogus", (w) => { w.dummy.rotation._order = "QQQ"; });
run("the honest call again", (w) => {});

// ---- a plain route: Matrix4.multiplyMatrices ----
function mm(name: string, f: (a: any, b: any) => void) {
  const a = new THREE.Matrix4().makeRotationX(0.3), b = new THREE.Matrix4().makeTranslation(1, 2, 3), c = new THREE.Matrix4();
  ran = 0;
  let out = "";
  try { f(a, b); c.multiplyMatrices(a, b); out = hashArr(c.elements) + " " + hashArr(a.elements); } catch (e: any) { out = "threw " + e.name + ": " + e.message; }
  print(`adv multiplyMatrices ${name}: ${out} | ran ${ran}`);
}
mm("honest", () => {});
mm("elements a proxy", (a) => { a.elements = new Proxy(a.elements, trap); });
mm("elements short", (a) => { a.elements.length = 8; });
mm("elements with a hole", (a) => { delete a.elements[4]; });
mm("elements of strings", (a) => { a.elements = a.elements.map(String); });
mm("elements a Float64Array", (a) => { a.elements = Float64Array.from(a.elements); });
mm("elements a getter", (a) => { const e = a.elements; Object.defineProperty(a, "elements", { get() { ran++; return e; } }); });
mm("b is a number", (a, b) => { b.elements = 7; });

// ---- the globals, called straight with whatever a page likes ----
direct("__ae_kernel()", () => g.__ae_kernel());
direct("__ae_kernel('0')", () => g.__ae_kernel("0"));
direct("__ae_kernel(-1)", () => g.__ae_kernel(-1));
direct("__ae_kernel(1.5)", () => g.__ae_kernel(1.5));
direct("__ae_kernel(2**31)", () => g.__ae_kernel(2 ** 31));
direct("__ae_kernel(NaN)", () => g.__ae_kernel(NaN));
direct("__ae_kernel({valueOf})", () => g.__ae_kernel({ valueOf() { ran++; return 0; } }));
for (let i = 0; i < 20; i++) {
  direct(`__ae_kernel(${i}) bare`, () => g.__ae_kernel(i));
  direct(`__ae_kernel(${i}, junk)`, () => g.__ae_kernel(i, {}, [], null, 1, "x", undefined, new Proxy({}, trap), new Float32Array(2)));
  direct(`__ae_kernel(${i}, proxies)`, () => g.__ae_kernel(i, new Proxy([], trap), new Proxy({}, trap), new Proxy({}, trap), new Proxy({}, trap), new Proxy({}, trap)));
  const big = new Float32Array(16);
  direct(`__ae_kernel(${i}, short arrays, huge counts)`, () => [g.__ae_kernel(i, big, big, 1e9, 1e9, 1e9, 1e9, 1e9, 1e9, 1e9, 1e9), hashArr(big)].join(" "));
  const d = new Float32Array(64); d.buffer.transfer();
  direct(`__ae_kernel(${i}, detached)`, () => g.__ae_kernel(i, d, d, 4, 4, 4, 4, 4, 4, 4, 4));
  direct(`__ae_route(${i}, ...) with a fallback`, () => g.__ae_route(i, { elements: [] }, function (this: any, x: any) { return "fell back " + typeof this + " " + x; }, 7));
  direct(`__ae_route(${i}, ...) with no function`, () => g.__ae_route(i, {}, "not a function", 1, 2));
}
direct("__ae_route()", () => g.__ae_route());
direct("__ae_route(0, this)", () => g.__ae_route(0, {}));
direct("__ae_route with 10,000 arguments", () => g.__ae_route.apply(null, [0, {}, () => "fell back"].concat(new Array(10000).fill(1))));
direct("__ae_kernel with 10,000 arguments", () => g.__ae_kernel.apply(null, [0].concat(new Array(10000).fill(new Float32Array(4)))));
print("adv done");
// the page goes (and with it its routes, whose counts --accel-stats prints)
browserContext.reload();
