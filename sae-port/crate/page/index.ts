// three.js's examples/webgl_geometry_cube.html as a sae page: a BoxGeometry
// with a MeshBasicMaterial whose map is textures/crate.gif, turning, drawn
// through AeRenderer: sae's GPU helper (sae-gfx, ae3d in a process of its
// own) decodes the GIF, and draws each batch with ae3d's copy of three.js's
// MeshBasicMaterial; gfx.view shows the picture. The example's code is kept
// as it is, line for line where sae has the same thing; where it differs it
// says so. ./three-sae.js is sae-port/crate/build.sh's bundle. MIT.
//
// Differences from the example:
// - THREE.TextureLoader is AeTextureLoader (three-sae.js): sae has no <img>,
//   so it fetches the file from the page's own origin and AeRenderer sends
//   its bytes for the helper to decode.
// - The view follows the window as the horse page's does, and the
//   renderer is AeRenderer (no antialias: ae3d's canvas has no
//   multisampling yet).
// - "Pause" and "Resume" (each greyed out while the other applies) stop
//   the cube where it is and carry on; "Reference pose" stops it at a fixed
//   turn and prints the pose and the view's size, for spec_crate.ae and
//   reference/ (the same pose drawn by three.js's WebGLRenderer).
import * as THREE from "./three-sae.js";

const { text, set_text, set_enabled, btn, hstack } = ui;

// What the window keeps for sae's chrome and the row above the view.
const KEEP_W = 24, KEEP_H = 140;
let W = 640, H = 400;

let camera: any, scene: any, renderer: any;
let mesh: any;
let paused = false;

let status = 0, pauseBtn = 0, resumeBtn = 0;
hstack(() => {
  pauseBtn = btn("Pause", () => pause());
  resumeBtn = btn("Resume", () => resume());
  btn("Reference pose", () => referencePose());
  status = text("crate: loading");
});

function showRunning(running: boolean) {
  set_enabled(pauseBtn, running);
  set_enabled(resumeBtn, !running);
}
showRunning(true);

init();

function init() {

  camera = new THREE.PerspectiveCamera(70, W / H, 0.1, 100);
  camera.position.z = 2;

  scene = new THREE.Scene();

  const texture = new THREE.TextureLoader().load('textures/crate.gif', () => {
    print(`crate texture loaded: ${texture.image.aeBytes.length} bytes`);
    set_text(status, "crate: running");
  });
  texture.colorSpace = THREE.SRGBColorSpace;

  const geometry = new THREE.BoxGeometry();
  const material = new THREE.MeshBasicMaterial({ map: texture });

  mesh = new THREE.Mesh(geometry, material);
  scene.add(mesh);

  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.setAnimationLoop(animate);

  //

  ui.on_resize(onWindowResize);

}

// The picture, at the renderer's size, in one vg.scene; a new size is a new
// gfx scene (AeRenderer.setSize) shown in the same place.
const view = vg.scene(`0 0 ${W} ${H}`, W, H, () => { gfx.view(renderer.handle); });

function showRenderer() {
  vg.resize(view, W, H);
  vg.set_view_box(view, `0 0 ${W} ${H}`);
  vg.into(view, () => { gfx.view(renderer.handle); });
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
    print(`crate view ${W}x${H}`);
  }, 150);

}

let frames = 0;
function animate() {

  mesh.rotation.x += 0.005;
  mesh.rotation.y += 0.01;

  render();

}

function render() {

  renderer.render(scene, camera);
  frames++;
  if (frames % 120 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`crate frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, triangles ${s.triangles}, draws ${s.draws}, textures ${renderer.info.textures}, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

function pause() {

  if (paused) return;
  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  set_text(status, "crate: paused");
  print("crate paused");

}

function resume() {

  if (!paused) return;
  paused = false;
  renderer.setAnimationLoop(animate);
  showRunning(true);
  set_text(status, "crate: running");
  print("crate resumed");

}

// The pose the spec and reference/ draw: the cube turned RX about x and RY
// about y (radians, three.js's XYZ order).
const RX = 0.6, RY = 0.9;

function referencePose() {

  if (!renderer.info.textures) { print("crate: no texture yet to pose"); return; }
  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  mesh.rotation.x = RX;
  mesh.rotation.y = RY;
  render();
  const r = renderer, want = r.info.frame;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`crate not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) {
      print(`crate pose rx ${RX} ry ${RY} at ${W}x${H} shown: ${r.info.draws} draw, ${r.info.textures} texture, ${s.triangles} triangles, ${r.info.bytes} bytes`);
      set_text(status, `crate: the reference pose, ${RX}, ${RY}`);
    } else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);

}
