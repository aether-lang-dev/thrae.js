// three.js's examples/webgl_geometries.html as a sae page: the built-in
// geometries in a grid of four by five, each a Mesh of one shared
// MeshPhongMaterial carrying the UV-grid texture (textures/uv_grid_opengl.jpg,
// a JPEG, RepeatWrapping, anisotropy 16, sRGB) on both sides (DoubleSide):
// a sphere, icosahedron, octahedron and tetrahedron, a plane, box, circle
// and ring, a cylinder, lathe, torus and torus knot, a capsule and the
// examples' ParametricGeometry's plane, Klein bottle and Mobius strip, under
// an AmbientLight and a PointLight carried by the camera; the camera going
// round the grid and every mesh turning. Drawn through AeRenderer: each
// geometry's mesh sent once, the image's bytes once, and every frame 19
// draws; sae's GPU helper (sae-gfx, ae3d in a process of its own) decodes
// the JPEG, mipmaps it and draws them, the back faces lit as three.js's
// DoubleSide does; gfx.view shows the picture. The example's code is kept as
// it is, line for line where sae has the same thing; where it differs it
// says so. ./three-sae.js is sae-port/geometries/build.sh's bundle. MIT.
//
// Differences from the example:
// - TextureLoader is AeTextureLoader: the image file's bytes by sae's http
//   from the page's own origin (textures/uv_grid_opengl.jpg, this checkout's
//   examples' copy), decoded by the GPU helper.
// - The clock is the page's: timer, the example's Date.now() * 0.0001, goes
//   up by the frame's seconds times 0.1, and stops while "Pause" applies.
//   "Reference pose" holds it at TIME and prints the pose and the view's size,
//   for spec_geometries.ae and reference/ (the same pose drawn by three.js's
//   WebGLRenderer).
// - No Stats panel; the page times its own JavaScript (the scene's rotation
//   and renderer.render, printed every 60 frames: "geometries js").
// - The view follows the window as the other pages' do, and the renderer is
//   AeRenderer (no antialias: ae3d's canvas has no multisampling yet).
import * as THREE from "./three-sae.js";

const { text, set_text, set_enabled, btn, hstack } = ui;

// What the window keeps for sae's chrome and the buttons.
const KEEP_W = 24, KEEP_H = 140;
let W = 640, H = 400;

let camera: any, scene: any, renderer: any;

// The example's Date.now() * 0.0001, as this page's clock.
let timer = 0;
let paused = false;
let last = Date.now();

let status = 0, pauseBtn = 0, resumeBtn = 0;
hstack(() => {
  pauseBtn = btn("Pause", () => pause());
  resumeBtn = btn("Resume", () => resume());
  btn("Reference pose", () => referencePose());
  status = text("geometries: loading");
});

function showRunning(running: boolean) {
  set_enabled(pauseBtn, running);
  set_enabled(resumeBtn, !running);
}
showRunning(true);

init();

function init() {

  camera = new THREE.PerspectiveCamera(45, W / H, 1, 2000);
  camera.position.y = 500;

  scene = new THREE.Scene();

  let object: any, geometry: any;

  const ambientLight = new THREE.AmbientLight(0xcccccc, 1.5);
  scene.add(ambientLight);

  const pointLight = new THREE.PointLight(0xffffff, 2.5, 0, 0);
  camera.add(pointLight);
  scene.add(camera);

  const map = new THREE.TextureLoader().load('textures/uv_grid_opengl.jpg', (t: any) => {
    print(`geometries texture: ${t.image.aeBytes.length} bytes`);
    set_text(status, "geometries: running");
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 16;
  map.colorSpace = THREE.SRGBColorSpace;

  const material = new THREE.MeshPhongMaterial({ map: map, side: THREE.DoubleSide });

  //

  object = new THREE.Mesh(new THREE.SphereGeometry(75, 20, 10), material);
  object.position.set(- 300, 0, 300);
  scene.add(object);

  object = new THREE.Mesh(new THREE.IcosahedronGeometry(75), material);
  object.position.set(- 100, 0, 300);
  scene.add(object);

  object = new THREE.Mesh(new THREE.OctahedronGeometry(75), material);
  object.position.set(100, 0, 300);
  scene.add(object);

  object = new THREE.Mesh(new THREE.TetrahedronGeometry(75), material);
  object.position.set(300, 0, 300);
  scene.add(object);

  //

  object = new THREE.Mesh(new THREE.PlaneGeometry(100, 100, 4, 4), material);
  object.position.set(- 300, 0, 100);
  scene.add(object);

  object = new THREE.Mesh(new THREE.BoxGeometry(100, 100, 100, 4, 4, 4), material);
  object.position.set(- 100, 0, 100);
  scene.add(object);

  object = new THREE.Mesh(new THREE.CircleGeometry(50, 20, 0, Math.PI * 2), material);
  object.position.set(100, 0, 100);
  scene.add(object);

  object = new THREE.Mesh(new THREE.RingGeometry(10, 50, 20, 5, 0, Math.PI * 2), material);
  object.position.set(300, 0, 100);
  scene.add(object);

  //

  object = new THREE.Mesh(new THREE.CylinderGeometry(25, 75, 100, 40, 5), material);
  object.position.set(- 300, 0, - 100);
  scene.add(object);

  const points = [];

  for (let i = 0; i < 50; i++) {

    points.push(new THREE.Vector2(Math.sin(i * 0.2) * Math.sin(i * 0.1) * 15 + 50, (i - 5) * 2));

  }

  object = new THREE.Mesh(new THREE.LatheGeometry(points, 20), material);
  object.position.set(- 100, 0, - 100);
  scene.add(object);

  object = new THREE.Mesh(new THREE.TorusGeometry(50, 20, 20, 20), material);
  object.position.set(100, 0, - 100);
  scene.add(object);

  object = new THREE.Mesh(new THREE.TorusKnotGeometry(50, 10, 50, 20), material);
  object.position.set(300, 0, - 100);
  scene.add(object);

  //

  object = new THREE.Mesh(new THREE.CapsuleGeometry(20, 50), material);
  object.position.set(- 300, 0, - 300);
  scene.add(object);

  geometry = new THREE.ParametricGeometry(THREE.plane, 10, 10);
  geometry.scale(100, 100, 100);
  geometry.center();
  object = new THREE.Mesh(geometry, material);
  object.position.set(- 100, 0, - 300);
  scene.add(object);

  geometry = new THREE.ParametricGeometry(THREE.klein, 20, 20);
  object = new THREE.Mesh(geometry, material);
  object.position.set(100, 0, - 300);
  object.scale.multiplyScalar(5);
  scene.add(object);

  geometry = new THREE.ParametricGeometry(THREE.mobius, 20, 20);
  object = new THREE.Mesh(geometry, material);
  object.position.set(300, 0, - 300);
  object.scale.multiplyScalar(30);
  scene.add(object);

  //

  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.setAnimationLoop(animate);

  //

  ui.on_resize(onWindowResize);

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
    print(`geometries view ${W}x${H}`);
  }, 150);

}

//

// The JavaScript's time a frame, in ms: the example's render() (the camera
// moved, the meshes turned, renderer.render: the batch written and handed
// over), the last 60 frames'.
const spent: number[] = [];
function median(a: number[]) {
  const s = a.slice().sort((x, y) => x - y);
  return s[s.length >> 1];
}

function animate() {

  const now = Date.now();
  timer += (now - last) * 0.0001;
  last = now;

  const t0 = performance.now();
  render();
  spent.push(performance.now() - t0);
  if (spent.length === 60) {
    print(`geometries js: ${median(spent).toFixed(2)} ms a frame (median of 60, ${renderer.info.draws} draws, ${renderer.info.bytes} bytes): render`);
    spent.length = 0;
  }

}

let frames = 0;
function render() {

  camera.position.x = Math.cos(timer) * 800;
  camera.position.z = Math.sin(timer) * 800;

  camera.lookAt(scene.position);

  scene.traverse(function (object: any) {

    if (object.isMesh === true) {

      object.rotation.x = timer * 5;
      object.rotation.y = timer * 2.5;

    }

  });

  renderer.render(scene, camera);
  frames++;
  if (frames % 60 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`geometries frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, draws ${s.draws}, textures ${renderer.info.textures}, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

// `said` printed once the GPU helper has shown the frame just rendered (its
// pictures come a tick or more after each batch).
function whenShown(said: () => string) {
  const r = renderer, want = r.info.frame;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`geometries not drawn: ${s.error}`); return; }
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
  set_text(status, "geometries: paused");
  render();
  whenShown(() => "geometries paused");

}

function resume() {

  if (!paused) return;
  paused = false;
  last = Date.now();
  renderer.setAnimationLoop(animate);
  showRunning(true);
  set_text(status, "geometries: running");
  print("geometries resumed");

}

// The pose the spec and reference/ draw: the clock held at TIME (the
// example's Date.now() * 0.0001 after TIME * 10,000 ms), the camera and the
// meshes where the example's render() puts them then.
const TIME = 0.6;

function referencePose() {

  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  timer = TIME;
  render();
  whenShown(() => {
    set_text(status, `geometries: the reference pose, timer ${TIME}`);
    return `geometries pose timer ${TIME} at ${W}x${H} shown: ${renderer.info.draws} draws, ${renderer.info.textures} textures`;
  });

}
