// three.js's examples/webgl_instancing_dynamic.html as a sae page: 10,000
// boxes of one InstancedMesh (BoxGeometry, MeshStandardMaterial with a
// texture map), each bobbing on its own seed, their matrices rewritten
// every frame and their colours swept by a TWEEN every three seconds, the
// camera going round on a THREE.Timer; drawn through AeRenderer: the
// instances' matrices and colours go to sae's GPU helper (sae-gfx, ae3d in
// a process of its own) as an instance set in the frame's one batch, and
// ae3d draws them in one instanced draw; gfx.view shows the picture. The
// example's code is kept as it is, line for line where sae has the same
// thing; where it differs it says so.
// ./three-sae.js is sae-port/instancing/build.sh's bundle. MIT.
//
// Differences from the example:
// - scene.environment is made as the example makes it
//   (PMREMGenerator.fromScene(new RoomEnvironment(), 0.04)), but
//   PMREMGenerator is AePMREMGenerator (three-sae.js), which draws nothing,
//   and AeRenderer does not draw an environment map yet (it says so once).
//   Until it does, a HemisphereLight and a DirectionalLight (STAND_IN) stand
//   in for the room's light, so the boxes' map and colours show; without
//   them the boxes would be black. The environment map phase removes them.
// - The seeds and the boxes' base colours come from a seeded generator
//   (mulberry32), not Math.random, so reference/ref.html can make the same
//   boxes for WebGLRenderer's picture of the reference pose.
// - timer.connect(document) is left out: a sae page has no document, so the
//   timer does not stop when the page is hidden. Pause stops it (the frame
//   loop with it), and Resume carries on from where it stopped
//   (timer.reset()).
// - The modules come from one bundle: TWEEN and RoomEnvironment are
//   three-sae.js's exports, as upstream ships them.
// - The view follows the window as the other pages' do, and the renderer is
//   AeRenderer (no antialias: ae3d's canvas has no multisampling yet).
// - Each frame's JavaScript is timed with performance.now(): the instances'
//   loop, computeBoundingSphere and renderer.render, printed every 60 frames
//   ("instancing js"). That is the baseline the accelerators (sae-accelerators)
//   are measured against.
// - "Reference pose" holds the frame at TIME seconds with the colour sweep
//   half way from cyan to yellow, and prints the pose and the view's size,
//   for spec_instancing.ae and reference/ (the same pose drawn by three.js's
//   WebGLRenderer).
import * as THREE from "./three-sae.js";

const { text, set_text, set_enabled, btn, hstack } = ui;
const { TWEEN, RoomEnvironment } = THREE;

// The environment's stand-in lights, till AeRenderer draws scene.environment.
const STAND_IN = true;

// What the window keeps for sae's chrome and the buttons.
const KEEP_W = 24, KEEP_H = 190;
let W = 640, H = 360;

let camera: any, scene: any, renderer: any, timer: any, mesh: any;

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

// mulberry32: the seeds' and base colours' numbers, the same every load.
let rng = 1;
function random() {
  rng = (rng + 0x6d2b79f5) | 0;
  let t = rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

let paused = false;

let status = 0, pauseBtn = 0, resumeBtn = 0;
hstack(() => {
  pauseBtn = btn("Pause", () => pause());
  resumeBtn = btn("Resume", () => resume());
  btn("Reference pose", () => referencePose());
  status = text("instancing: running");
});

function showRunning(running: boolean) {
  set_enabled(pauseBtn, running);
  set_enabled(resumeBtn, !running);
}
showRunning(true);

init();

function init() {

  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setAnimationLoop(animate);

  camera = new THREE.PerspectiveCamera(60, W / H, 0.1, 100);
  camera.position.set(10, 10, 10);
  camera.lookAt(0, 0, 0);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xadd8e6);
  scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;

  if (STAND_IN) {
    scene.add(new THREE.HemisphereLight(0xffffff, 0x666666, 2.5));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(5, 10, 7.5);
    scene.add(sun);
  }

  timer = new THREE.Timer();

  const loader = new THREE.TextureLoader();
  const texture = loader.load('textures/edge3.jpg');
  texture.colorSpace = THREE.SRGBColorSpace;

  const geometry = new THREE.BoxGeometry();
  const material = new THREE.MeshStandardMaterial({ map: texture });

  mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // will be updated every frame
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

  //

  ui.on_resize(onWindowResize);

  setInterval(startTween, 3000);

}

function startTween() {

  // tween for animating color transition

  new TWEEN.Tween(animation)
    .to({
      t: 1
    }, 2000)
    .easing(TWEEN.Easing.Sinusoidal.In)
    .onComplete(() => {

      animation.t = 0;

      currentColorIndex = nextColorIndex;
      nextColorIndex++;

      if (nextColorIndex >= colors.length) nextColorIndex = 0;

    })
    .start();

}

// The picture, at the renderer's size, in one vg.scene; a new size is a new
// gfx scene (AeRenderer.setSize) shown in the same place.
function viewBody() {
  gfx.view(renderer.handle, () => {});
}
const view = vg.scene(`0 0 ${W} ${H}`, W, H, viewBody);

function showRenderer() {
  vg.resize(view, W, H);
  vg.set_view_box(view, `0 0 ${W} ${H}`);
  vg.into(view, viewBody);
}

let resizeTimer = 0;
function onWindowResize(w: number, h: number) {

  const vw = Math.max(64, Math.min(4096, w - KEEP_W));
  const vh = Math.max(48, Math.min(4096, h - KEEP_H));
  if (resizeTimer) clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    resizeTimer = 0;
    if (vw === W && vh === H) return;
    W = vw; H = vh;
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    renderer.setSize(W, H);
    showRenderer();
    if (paused) render();
    print(`instancing view ${W}x${H}`);
  }, 150);

}

//

// The JavaScript's time a frame, in ms: the instances' loop, the bounding
// sphere and the render (the batch written and handed over), each the last
// 60 frames'.
const spent = { loop: [] as number[], bounds: [] as number[], render: [] as number[], frame: [] as number[] };
function median(a: number[]) {
  const s = a.slice().sort((x, y) => x - y);
  return s[s.length >> 1];
}

function animate() {

  const t0 = performance.now();

  timer.update();

  const time = timer.getElapsed();

  TWEEN.update();

  frame(time, t0);

}

// The example's animate after its clock: the camera, every instance's
// matrix (and colour, while a sweep runs), the bounds, the render.
function frame(time: number, t0: number) {

  // animate camera

  camera.position.x = Math.sin(time / 4) * 10;
  camera.position.z = Math.cos(time / 4) * 10;
  camera.position.y = 8 + Math.cos(time / 2) * 2;

  cameraTarget.x = Math.sin(time / 4) * - 8;
  cameraTarget.z = Math.cos(time / 2) * - 8;

  camera.lookAt(cameraTarget);

  camera.up.x = Math.sin(time / 400);

  // animate instance positions and colors

  for (let i = 0; i < mesh.count; i++) {

    mesh.getMatrixAt(i, dummy.matrix);
    dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);

    dummy.position.y = Math.abs(Math.sin((time + seeds[i]) * 2 + seeds[i]));

    dummy.updateMatrix();

    mesh.setMatrixAt(i, dummy.matrix);

    // colors

    if (animation.t > 0) {

      const currentColor = colors[currentColorIndex];
      const nextColor = colors[nextColorIndex];

      const f = dummy.position.length() / maxDistance;

      if (f <= animation.t) {

        color.set(baseColors[i]).multiply(nextColor);

      } else {

        color.set(baseColors[i]).multiply(currentColor);

      }

      mesh.setColorAt(i, color);

    }

  }

  mesh.instanceMatrix.needsUpdate = true;
  if (animation.t > 0) mesh.instanceColor.needsUpdate = true;

  const t1 = performance.now();

  mesh.computeBoundingSphere();

  const t2 = performance.now();

  render();

  const t3 = performance.now();
  spent.loop.push(t1 - t0); spent.bounds.push(t2 - t1); spent.render.push(t3 - t2); spent.frame.push(t3 - t0);
  if (spent.frame.length === 60) {
    print(`instancing js: ${median(spent.frame).toFixed(1)} ms a frame (median of 60): the instances' loop ${median(spent.loop).toFixed(1)} ms, computeBoundingSphere ${median(spent.bounds).toFixed(1)} ms, render ${median(spent.render).toFixed(1)} ms`);
    spent.loop.length = 0; spent.bounds.length = 0; spent.render.length = 0; spent.frame.length = 0;
  }

}

let frames = 0;
function render() {

  renderer.render(scene, camera);
  frames++;
  if (frames % 60 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`instancing frame ${s.frame}: meshes ${s.meshes}, draws ${s.draws}, sets ${s.sets}, instances ${s.instances}, lights ${renderer.info.lights}, textures ${renderer.info.textures}, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

// `said` printed once the GPU helper has shown the frame just rendered (its
// pictures come a tick or more after each batch).
function whenShown(said: string) {
  const r = renderer, want = r.info.frame;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`instancing not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) print(said);
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

function pause() {

  if (paused) return;
  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  set_text(status, "instancing: paused");
  render();
  whenShown("instancing paused");

}

function resume() {

  if (!paused) return;
  paused = false;
  timer.reset();
  renderer.setAnimationLoop(animate);
  showRunning(true);
  set_text(status, "instancing: running");
  print("instancing resumed");

}

// The pose the spec and reference/ draw: the frame at TIME seconds on the
// example's clock, the colour sweep at SWEEP of the way from the first
// colour (cyan) to the second (yellow).
const TIME = 3.0;
const SWEEP = 0.5;

function referencePose() {

  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  TWEEN.removeAll();
  animation.t = SWEEP;
  currentColorIndex = 0;
  nextColorIndex = 1;
  // The example tilts camera.up after lookAt, so each frame's lookAt takes
  // the frame before's tilt: the pose takes the first frame's, none.
  camera.up.set(0, 1, 0);
  frame(TIME, performance.now());
  const r = renderer, want = r.info.frame;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`instancing not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) {
      print(`instancing pose time ${TIME} sweep ${SWEEP} at ${W}x${H} shown: ${r.info.draws} draws, ${r.info.instances} instances, ${r.info.lights} lights, ${r.info.textures} textures, ${r.info.bytes} bytes`);
      set_text(status, `instancing: the reference pose, time ${TIME}`);
    } else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);

}
