// three.js's examples/webgl_interactive_cubes.html as a sae page: 2,000
// cubes, each a Mesh of one BoxGeometry with a MeshLambertMaterial of its
// own colour, scattered and turned at random, under a DirectionalLight, on
// a light grey background; the camera goes slowly round the origin, and
// every frame a Raycaster from the pointer goes through all 2,000 of them
// (three.js's Raycaster.intersectObjects: Mesh.raycast on each, a bounding
// sphere first, then the twelve triangles of the few the ray comes near)
// and the nearest is lit with emissive red. Drawn through AeRenderer: each
// frame the batch carries the 2,000 draws (the one box mesh, sent once),
// and sae's GPU helper (sae-gfx, ae3d in a process of its own) draws them;
// gfx.view shows the picture. The example's code is kept as it is, line
// for line where sae has the same thing; where it differs it says so.
// ./three-sae.js is sae-port/interactive/build.sh's bundle. MIT.
//
// The JavaScript that costs each frame is three.js's own library code, not
// the page's: Raycaster.intersectObjects over 2,000 meshes, and the
// renderer's scene.updateMatrixWorld over them all; then AeRenderer
// writing 2,000 draws into the batch. The page times each ("interactive
// js").
//
// Differences from the example:
// - The cubes and the example's render() up to renderer.render are
//   functions of thrae.js's (picking.js, in the bundle: addCubes and pick),
//   the example's line for line, so that profile.js, reference/ref.html and
//   the routes' tests run the same code; Math.random is a seeded generator
//   (mulberry32, seed SEED), so that pictures and hash lines can be
//   compared.
// - The pointer: sae has no document mousemove; vg.on_move on the view
//   gives the pointer's place over it (viewBox units, the view's pixels
//   here), which becomes the example's normalised pointer as its
//   onPointerMove makes it from clientX and clientY. The example starts with
//   the pointer at the centre, as here.
// - "Pause" and "Resume" stop and restart the frames; "Reference pose"
//   turns the camera to THETA, puts the pointer at POINTER (over cube
//   PICKED), picks and draws, and prints the pose, the cube picked and the
//   view's size, for spec_interactive.ae and reference/ (the same pose
//   drawn by three.js's WebGLRenderer).
// - No Stats panel; the page times its own JavaScript.
// - The view follows the window as the other pages' do, and the renderer is
//   AeRenderer (no antialias: ae3d's canvas has no multisampling yet).
import * as THREE from "./three-sae.js";

const { text, set_text, set_enabled, btn, hstack } = ui;

// What the window keeps for sae's chrome and the buttons.
const KEEP_W = 24, KEEP_H = 140;
let W = 640, H = 360;

let camera: any, scene: any, raycaster: any, renderer: any;

// The example's free variables, on picking.js's state object.
let state: any;

const pointer = new THREE.Vector2();

let paused = false;
let status = 0, pauseBtn = 0, resumeBtn = 0;
hstack(() => {
  pauseBtn = btn("Pause", () => pause());
  resumeBtn = btn("Resume", () => resume());
  btn("Reference pose", () => referencePose());
  status = text("interactive: starting");
});

function showRunning(running: boolean) {
  set_enabled(pauseBtn, running);
  set_enabled(resumeBtn, !running);
}
showRunning(true);

init();

function init() {

  camera = new THREE.PerspectiveCamera(70, W / H, 0.1, 100);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf0f0f0);

  const light = new THREE.DirectionalLight(0xffffff, 3);
  light.position.set(1, 1, 1).normalize();
  scene.add(light);

  THREE.addCubes(scene, THREE.seededRandom(THREE.SEED));

  raycaster = new THREE.Raycaster();

  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.setAnimationLoop(animate);

  state = { camera, scene, raycaster, pointer, theta: 0, INTERSECTED: null };

  ui.on_resize(onWindowResize);

  set_text(status, "interactive: running");

}

// The picture, at the renderer's size, in one vg.scene; the pointer moving
// over it is the example's onPointerMove.
function viewBody() {
  gfx.view(renderer.handle, () => {
    vg.on_move((x: number, y: number) => onPointerMove(x, y));
  });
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
    print(`interactive view ${W}x${H}`);
  }, 150);

}

// The example's onPointerMove, the view's own place for the window's: x
// and y the pointer over the view, in its pixels.
function onPointerMove(x: number, y: number) {

  pointer.x = (x / W) * 2 - 1;
  pointer.y = - (y / H) * 2 + 1;
  if (paused) {
    pick(0);
    render();
  }

}

//

// The JavaScript's time a frame, in ms: the picking (pick: the camera, the
// ray, intersectObjects, the highlight) and the render (scene.updateMatrixWorld
// and the batch written and handed over), each the last 60 frames'.
const spent = { pick: [] as number[], render: [] as number[], frame: [] as number[] };
function median(a: number[]) {
  const s = a.slice().sort((x, y) => x - y);
  return s[s.length >> 1];
}

function animate() {

  const t0 = performance.now();
  pick(0.1);
  const t1 = performance.now();
  render();
  const t2 = performance.now();

  spent.pick.push(t1 - t0); spent.render.push(t2 - t1); spent.frame.push(t2 - t0);
  if (spent.frame.length === 60) {
    print(`interactive js: ${median(spent.frame).toFixed(2)} ms a frame (median of 60, ${scene.children.length - 1} cubes): picking ${median(spent.pick).toFixed(2)} ms, render ${median(spent.render).toFixed(2)} ms`);
    spent.pick.length = 0; spent.render.length = 0; spent.frame.length = 0;
  }

}

// The example's render() up to renderer.render (picking.js's pick), and
// the cube lit said when it changes.
let lastPicked = -2;
function pick(step: number) {

  THREE.pick(state, step);
  const picked = cubeIndex(state.INTERSECTED);
  if (picked !== lastPicked) {
    lastPicked = picked;
    print(`interactive picked ${picked}`);
  }

}

// A cube's place among the 2,000 (as addCubes made them), -1 for none.
function cubeIndex(object: any) {
  return object ? scene.children.indexOf(object) - 1 : -1;
}

let frames = 0;
function render() {

  renderer.render(scene, camera);
  frames++;
  if (frames % 60 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`interactive frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, draws ${s.draws}, culled ${renderer.info.culled}, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

// `said` printed once the GPU helper has shown the frame just rendered (its
// pictures come a tick or more after each batch).
function whenShown(said: () => string) {
  const r = renderer, want = r.info.frame;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`interactive not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) print(said());
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

function pause() {

  if (paused) return;
  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  set_text(status, "interactive: paused");
  render();
  whenShown(() => "interactive paused");

}

function resume() {

  if (!paused) return;
  paused = false;
  renderer.setAnimationLoop(animate);
  showRunning(true);
  set_text(status, "interactive: running");
  print("interactive resumed");

}

// The pose the spec and reference/ draw: the camera at THETA degrees round
// the origin, the pointer at POINTER (the example's normalised pointer: a
// cube there, PICKED, the nearest the ray meets), picked and drawn.
const THETA = 50;
const POINTER = [0.3, -0.2];
const PICKED = 1995;

function referencePose() {

  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  pointer.set(POINTER[0], POINTER[1]);
  state.theta = THETA;
  scene.updateMatrixWorld();
  pick(0);
  render();
  whenShown(() => {
    const picked = cubeIndex(state.INTERSECTED);
    set_text(status, `interactive: the reference pose, theta ${THETA}, cube ${picked} picked`);
    return `interactive pose theta ${THETA} at ${W}x${H} shown: ${renderer.info.draws} draws, ${renderer.info.bytes} bytes, cube ${picked} picked (expected ${PICKED}), pointer ${POINTER[0]}, ${POINTER[1]}`;
  });

}
