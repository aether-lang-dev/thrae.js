// three.js's examples/webgl_geometry_terrain.html as a sae page: terrain and
// fog. A 7500 by 7500 PlaneGeometry of 256 by 256 vertices, raised to a
// heightmap made of four octaves of ImprovedNoise, drawn with a
// MeshBasicMaterial whose map is that heightmap shaded pixel by pixel on a
// 2D canvas and drawn four times the size (1024 by 1024), in a FogExp2 the
// colour of the background; the camera on FirstPersonControls. Drawn
// through AeRenderer: the first batch carries the mesh and the texture's
// pixels, and sae's GPU helper (sae-gfx, ae3d in a process of its own) keeps
// them and draws each frame's view; gfx.view shows the picture. The
// example's code is kept as it is, line for line where sae has the same
// thing; where it differs it says so. ./three-sae.js is
// sae-port/terrain/build.sh's bundle. MIT.
//
// The heavy JavaScript is at start-up, not per frame: the heightmap
// (generateHeight, 262,144 calls of ImprovedNoise.noise) and the texture
// (generateTexture: 65,536 pixels shaded, the canvas drawn four times the
// size, a million pixels' noise). The page times each step and the time to
// its first picture ("terrain start-up", "terrain first picture").
//
// Differences from the example:
// - generateHeight and generateTexture are functions of thrae.js's
//   (terrain.js, in the bundle), the example's line for line, so that
//   profile.js, reference/ref.html and sae-port/accel's tests run the same
//   code: the example's seeded Math.random keeps its seed on an object
//   (terrain.js's `random`), and generateTexture takes the function that
//   makes a canvas.
// - The canvas is AeCanvas (src/renderers/sae/AeCanvas.js): sae has no 2D
//   canvas, so the stand-in does in JavaScript what the example asks of
//   one (fillRect, getImageData, putImageData, scale, drawImage magnified
//   between pixels), and the CanvasTexture of it is sent as its pixels
//   (ae3d.batch version 10). README: how exact it is against a browser's.
// - FirstPersonControls take an AePointerSurface for their element: a drag
//   on the view is the left button held (forward, looking toward the drag),
//   or the right one (backward) while the "backward" toggle is on; and
//   sae's keys while the view has the keyboard focus (vg.on_key, presses
//   only) are each a keydown, then a keyup a quarter of a second after the
//   last press, on the `window` build.sh injects (dom.js): W, A, S, D, the
//   arrows, R and F as the example's.
// - THREE.Timer is not connected to a document (there is none); no Stats
//   panel; the page times its own JavaScript.
// - "Pause" and "Resume" stop and restart the frames; "Reference pose" puts
//   the camera where the example starts it (new controls, at rest) and
//   prints the pose and the view's size, for spec_terrain.ae and
//   reference/ (the same pose drawn by three.js's WebGLRenderer).
// - The view follows the window as the other pages' do, and the renderer is
//   AeRenderer (no antialias: ae3d's canvas has no multisampling yet).
import * as THREE from "./three-sae.js";

// The page's start, by the wall clock (a frame's callbacks see the frame's
// time in performance.now()).
const begun = Date.now();

const { text, set_text, set_enabled, btn, hstack, toggle } = ui;

// What the window keeps for sae's chrome and the buttons.
const KEEP_W = 24, KEEP_H = 140;
let W = 640, H = 360;

let camera: any, controls: any, scene: any, renderer: any, surface: any;
let mesh: any, texture: any;

const worldWidth = 256, worldDepth = 256;
const timer = new THREE.Timer();

let paused = false;
let status = 0, pauseBtn = 0, resumeBtn = 0;
hstack(() => {
  pauseBtn = btn("Pause", () => pause());
  resumeBtn = btn("Resume", () => resume());
  btn("Reference pose", () => referencePose());
  toggle("backward (the right button)", (on: number) => { surface.button = on === 1 ? 2 : 0; });
  status = text("terrain: generating");
});

function showRunning(running: boolean) {
  set_enabled(pauseBtn, running);
  set_enabled(resumeBtn, !running);
}
showRunning(true);

const spent: any = {};

init();

function init() {

  camera = new THREE.PerspectiveCamera(60, W / H, 1, 10000);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xefd1b5);
  scene.fog = new THREE.FogExp2(0xefd1b5, 0.0025);

  let t = performance.now();
  const data = THREE.generateHeight(worldWidth, worldDepth);
  spent.height = performance.now() - t;

  camera.position.set(100, 800, - 800);
  camera.lookAt(- 100, 810, - 800);

  t = performance.now();
  const geometry = new THREE.PlaneGeometry(7500, 7500, worldWidth - 1, worldDepth - 1);
  geometry.rotateX(- Math.PI / 2);

  const vertices = geometry.attributes.position.array;

  for (let i = 0, j = 0, l = vertices.length; i < l; i ++, j += 3) {

    vertices[j + 1] = data[i] * 10;

  }

  spent.geometry = performance.now() - t;

  t = performance.now();
  texture = new THREE.CanvasTexture(THREE.generateTexture(data, worldWidth, worldDepth, () => new THREE.AeCanvas()));
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  spent.texture = performance.now() - t;

  mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture }));
  scene.add(mesh);

  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.setAnimationLoop(animate);

  surface = new THREE.AePointerSurface(W, H);
  controls = makeControls();

  ui.on_resize(onWindowResize);

}

// The example's controls, on the pointer surface.
function makeControls() {

  const c = new THREE.FirstPersonControls(camera, surface);
  c.movementSpeed = 150;
  c.lookSpeed = 0.2;
  return c;

}

// The picture, at the renderer's size, in one vg.scene, its drags the
// controls'; a new size is a new gfx scene (AeRenderer.setSize) shown in the
// same place.
function viewBody() {
  gfx.view(renderer.handle, () => {
    vg.on_drag((x: number, y: number) => surface.drag(x, y));
    vg.on_drag_end((x: number, y: number) => { surface.dragEnd(x, y); saidWhere("drag"); });
  });
}
const view = vg.scene(`0 0 ${W} ${H}`, W, H, viewBody);
vg.on_key(view, (key: string) => onKey(key));

// Where the camera is, a second after a drag or a key has ended (the
// controls ease to a stop).
function saidWhere(what: string) {
  setTimeout(() => {
    const p = camera.position;
    print(`terrain camera at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)} after the ${what}`);
  }, 1000);
}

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
    surface.setSize(W, H);
    showRenderer();
    if (paused) render();
    print(`terrain view ${W}x${H}`);
  }, 150);

}

// sae's keys as FirstPersonControls' codes: a press is a keydown, and a
// keyup once the key has not come again for a quarter of a second (sae
// tells presses only; a held key repeats).
const CODES: any = { w: "KeyW", a: "KeyA", s: "KeyS", d: "KeyD", r: "KeyR", f: "KeyF", Up: "ArrowUp", Down: "ArrowDown", Left: "ArrowLeft", Right: "ArrowRight" };
const held: any = {};
function onKey(key: string) {
  const code = CODES[key] || CODES[key.toLowerCase()];
  if (!code) return;
  if (held[code]) clearTimeout(held[code]);
  else THREE.aeWindow.dispatchEvent({ type: "keydown", code });
  held[code] = setTimeout(() => {
    held[code] = 0;
    THREE.aeWindow.dispatchEvent({ type: "keyup", code });
    saidWhere(`key ${key}`);
  }, 250);
}

//

let frames = 0, firstShown = false;

function animate() {

  timer.update();

  render();

}

function render() {

  controls.update(timer.getDelta());
  renderer.render(scene, camera);
  frames++;
  if (frames === 1) {
    spent.first = Date.now() - begun;
    print(`terrain start-up: heightmap ${spent.height.toFixed(0)} ms, geometry ${spent.geometry.toFixed(0)} ms, texture ${spent.texture.toFixed(0)} ms; the first batch (${renderer.info.bytes} bytes) handed over ${spent.first.toFixed(0)} ms after the page began`);
    whenShown(1, () => {
      firstShown = true;
      print(`terrain first picture ${Date.now() - begun} ms after the page began`);
      set_text(status, "terrain: running");
    });
  }
  if (frames % 120 === 0) {
    const s = gfx.stats(renderer.handle);
    const p = camera.position;
    print(`terrain frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, triangles ${s.triangles}, draws ${s.draws}, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms, camera at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}${s.error ? "; " + s.error : ""}`);
  }

}

// `then` once the GPU helper has shown frame `want` (its pictures come a
// tick or more after each batch).
function whenShown(want: number, then: () => void) {
  const r = renderer;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`terrain not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) then();
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

function pause() {

  if (paused) return;
  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  set_text(status, "terrain: paused");
  const want = renderer.info.frame;
  whenShown(want, () => print("terrain paused"));

}

function resume() {

  if (!paused) return;
  paused = false;
  timer.reset();
  renderer.setAnimationLoop(animate);
  showRunning(true);
  set_text(status, "terrain: running");
  print("terrain resumed");

}

// The pose the spec and reference/ draw: the camera where the example puts
// it, with new controls at rest (as the example's are at its first frame),
// one update of no time, then the frame.
function referencePose() {

  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  controls.dispose();
  camera.position.set(100, 800, - 800);
  camera.lookAt(- 100, 810, - 800);
  controls = makeControls();
  controls.update(0);
  renderer.render(scene, camera);
  const want = renderer.info.frame;
  whenShown(want, () => {
    const p = camera.position;
    print(`terrain pose at ${W}x${H} shown: camera at ${p.x}, ${p.y}, ${p.z}, ${renderer.info.draws} draws, ${renderer.info.bytes} bytes`);
    set_text(status, "terrain: the reference pose");
  });

}
