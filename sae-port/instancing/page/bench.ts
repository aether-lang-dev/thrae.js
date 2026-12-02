// The dynamic instancing page's frame, timed and its batches hashed, on a
// fixed clock: frame k is the example's frame at k/60 s, the colour sweep
// at a fixed point of its own, so two runs (accelerator routes on, routes
// off) make the same frames and can be held to each other byte for byte.
// The scene, the camera and the loop are page/index.ts's; only the clock
// and the TWEEN are replaced, and the renderer's gfx is wrapped so each
// batch is hashed (FNV-1a over its bytes) before it goes to sae.
// Prints "bench js: ..." (the frame's JavaScript, timed with no hashing),
// one "bench batch ..." line a hashed frame, then "bench done".
import * as THREE from "./three-sae.js";

const { moveInstances, RoomEnvironment } = THREE;

const W = 640, H = 360;
const TIMED = 300, WARM = 30, HASHED = 120;

// FNV-1a over a batch's bytes, 32-bit
function fnv(bytes: Uint8Array): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

let hashing = false;
let lastHash = 0, lastBytes = 0;
const wrapped = {
  scene: (w: number, h: number) => gfx.scene(w, h),
  free: (s: number) => gfx.free(s),
  view: (s: number, body: any) => gfx.view(s, body),
  stats: (s: number) => gfx.stats(s),
  submit: (s: number, batch: Uint8Array) => {
    if (hashing) { lastHash = fnv(batch); lastBytes = batch.length; }
    gfx.submit(s, batch);
  },
};

const amount = 100;
const count = Math.pow(amount, 2);
const dummy = new THREE.Object3D();
const seeds: number[] = [];
const baseColors: number[] = [];
const color = new THREE.Color();
const colors = [new THREE.Color(0x00ffff), new THREE.Color(0xffff00), new THREE.Color(0xff00ff)];
const animation = { t: 0 };
let currentColorIndex = 0;
let nextColorIndex = 1;
const maxDistance = 75;
const cameraTarget = new THREE.Vector3();

let rng = 1;
function random() {
  rng = (rng + 0x6d2b79f5) | 0;
  let t = rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const renderer = new THREE.AeRenderer({ width: W, height: H, gfx: wrapped });
renderer.toneMapping = THREE.NeutralToneMapping;
const camera = new THREE.PerspectiveCamera(60, W / H, 0.1, 100);
camera.position.set(10, 10, 10);
camera.lookAt(0, 0, 0);
const pmremGenerator = new THREE.PMREMGenerator(renderer);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xadd8e6);
scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
const texture = new THREE.TextureLoader().load('textures/edge3.jpg');
texture.colorSpace = THREE.SRGBColorSpace;
const geometry = new THREE.BoxGeometry();
const material = new THREE.MeshStandardMaterial({ map: texture });
const mesh = new THREE.InstancedMesh(geometry, material, count);
mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(mesh);
let i = 0;
const offset = (amount - 1) / 2;
for (let x = 0; x < amount; x++) {
  for (let z = 0; z < amount; z++) {
    dummy.position.set(offset - x, 0, offset - z);
    dummy.scale.set(1, 2, 1);
    dummy.updateMatrix();
    color.setHSL(1, 0.5 + (random() * 0.5), 0.5 + (random() * 0.5));
    baseColors.push(color.getHex());
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color.multiply(colors[0]));
    i++;
    seeds.push(random());
  }
}
vg.scene(`0 0 ${W} ${H}`, W, H, () => { gfx.view(renderer.handle, () => {}); });

// The example's sweep, on the fixed clock: every 180 frames (3 s) a sweep
// of 120 frames (2 s), animation.t from 0 toward 1 (Sinusoidal.In), then
// the colours move on, as its onComplete does.
function sweep(k: number) {
  const s = k % 180;
  if (s < 120) {
    animation.t = 1 - Math.cos((s / 120) * Math.PI / 2);
  } else if (s === 120) {
    animation.t = 0;
    currentColorIndex = nextColorIndex;
    nextColorIndex++;
    if (nextColorIndex >= colors.length) nextColorIndex = 0;
  }
}

const spent = { loop: [] as number[], bounds: [] as number[], render: [] as number[], frame: [] as number[] };
function median(a: number[]) {
  const s = a.slice().sort((x, y) => x - y);
  return s[s.length >> 1];
}

// page/index.ts's frame(time), the instances' loop and the bounds and the render timed
function frame(time: number) {
  const t0 = performance.now();
  camera.position.x = Math.sin(time / 4) * 10;
  camera.position.z = Math.cos(time / 4) * 10;
  camera.position.y = 8 + Math.cos(time / 2) * 2;
  cameraTarget.x = Math.sin(time / 4) * - 8;
  cameraTarget.z = Math.cos(time / 2) * - 8;
  camera.lookAt(cameraTarget);
  camera.up.x = Math.sin(time / 400);
  moveInstances(mesh, dummy, time, seeds, baseColors, color, colors, currentColorIndex, nextColorIndex, animation, maxDistance);
  mesh.instanceMatrix.needsUpdate = true;
  if (animation.t > 0) mesh.instanceColor.needsUpdate = true;
  const t1 = performance.now();
  mesh.computeBoundingSphere();
  const t2 = performance.now();
  renderer.render(scene, camera);
  const t3 = performance.now();
  return [t1 - t0, t2 - t1, t3 - t2, t3 - t0];
}

let k = 0;
let digest = 0x811c9dc5;
function step() {
  sweep(k);
  hashing = k >= TIMED;
  const [l, b, r, f] = frame(k / 60);
  if (k >= WARM && k < TIMED) {
    spent.loop.push(l); spent.bounds.push(b); spent.render.push(r); spent.frame.push(f);
  }
  if (k === TIMED - 1) {
    print(`bench js: ${median(spent.frame).toFixed(3)} ms a frame (median of ${spent.frame.length}): the instances' loop ${median(spent.loop).toFixed(3)} ms, computeBoundingSphere ${median(spent.bounds).toFixed(3)} ms, render ${median(spent.render).toFixed(3)} ms`);
  }
  if (hashing) {
    const s = mesh.boundingSphere;
    const line = `${k} ${lastBytes} ${lastHash.toString(16)} ${s.center.x} ${s.center.y} ${s.center.z} ${s.radius} ${dummy.position.y} ${color.r} ${color.g} ${color.b}`;
    for (let c = 0; c < line.length; c++) { digest ^= line.charCodeAt(c); digest = Math.imul(digest, 0x01000193); }
    print(`bench batch ${line}`);
  }
  k++;
  if (k < TIMED + HASHED) requestAnimationFrame(step);
  else {
    print(`bench done: digest ${(digest >>> 0).toString(16)}`);
    // the page goes (and with it its routes, whose counts --accel-stats prints)
    browserContext.reload();
  }
}
requestAnimationFrame(step);
