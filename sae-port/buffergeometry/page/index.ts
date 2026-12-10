"memory 256";
// three.js's examples/webgl_buffergeometry.html as a sae page: 160,000
// triangles in one BufferGeometry (positions, flat face normals and a colour
// a vertex: 480,000 vertices) scattered through a cube, one mesh in a
// MeshPhongMaterial (specular, shininess 250, DoubleSide, vertexColors) under
// an AmbientLight and two DirectionalLights, in a Fog, rotating. It is a size
// test. The example's loop is triangleBuilder (./three-sae.js, thrae.js's
// sae-port/buffergeometry/triangles.js), its Math.random a seeded generator.
// Drawn through AeRenderer: the geometry is 21 MB of vertices, over the 16 MB
// a batch may be, so AeRenderer sends it in pieces, one a frame, and draws
// the pieces sent so far (renderer.info.pending counts the rest). The
// example's code is kept as it is, line for line where sae has the same
// thing; where it differs it says so. ./three-sae.js is
// sae-port/buffergeometry/build.sh's bundle. MIT.
//
// Differences from the example:
// - The colours are red, green and blue a vertex; the example's fourth
//   number (a random alpha, with `transparent: true` on the material) is not
//   in the batch, whose vertex colour has three (README).
// - The geometry is made by triangleBuilder, Math.random seeded, 10,000
//   triangles an entry, one timer turn after another, then its attributes,
//   then computeBoundingSphere, each an entry: the loop is 3 to 4 s under
//   QuickJS on the lab's hosts and a page's entry may run 5 s.
// - The page asks for 256 MB of memory (the "memory" line above): the
//   example's arrays of 1.4 million numbers each need about 140 MB of a
//   QuickJS heap, a web page has 32 (README).
// - The clock is the page's: time, the example's Date.now() * 0.001, goes up
//   by the frame's seconds, and "Reference pose" holds it at TIME for
//   spec_buffergeometry.ae and reference/ (the same pose drawn by
//   three.js's WebGLRenderer); "Run" lets it go again.
// - No Stats panel; the page times its own JavaScript.
// - The view follows the window as the other pages' do, and the renderer is
//   AeRenderer (no antialias: ae3d's canvas has none yet).
import * as THREE from "./three-sae.js";

const { text, set_text, btn, hstack } = ui;

// What the window keeps for sae's chrome and the buttons.
const KEEP_W = 24, KEEP_H = 140;
let W = 640, H = 400;

// How many triangles: the example's.
const TRIANGLES = 160000;
const SLICE = 10000;

let camera: any, scene: any, renderer: any;

let mesh: any;

// The example's Date.now() * 0.001, as this page's clock.
let time = 0;
let held = false;
let last = Date.now();

let status = 0;
hstack(() => {
  btn("Reference pose", () => referencePose());
  btn("Run", () => run());
  status = text("buffergeometry: making the triangles");
});

init();

function init() {

  camera = new THREE.PerspectiveCamera(27, W / H, 1, 3500);
  camera.position.z = 2750;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050505);
  scene.fog = new THREE.Fog(0x050505, 2000, 3500);

  //

  scene.add(new THREE.AmbientLight(0xcccccc));

  const light1 = new THREE.DirectionalLight(0xffffff, 1.5);
  light1.position.set(1, 1, 1);
  scene.add(light1);

  const light2 = new THREE.DirectionalLight(0xffffff, 4.5);
  light2.position.set(0, - 1, 0);
  scene.add(light2);

  //

  const material = new THREE.MeshPhongMaterial({
    color: 0xd5d5d5, specular: 0xffffff, shininess: 250,
    side: THREE.DoubleSide, vertexColors: true
  });

  renderer = new THREE.AeRenderer({ width: W, height: H });

  // The example's loop, SLICE triangles an entry (a page's code may run 5 s
  // an entry, and this loop is 3 s or more on QuickJS), then the geometry.
  const builder = THREE.triangleBuilder(THREE.seededRandom(THREE.SEED), TRIANGLES);
  const t0 = performance.now();
  let spentMs = 0;
  const slice = () => {
    const t = performance.now();
    const more = builder.step(SLICE);
    spentMs += performance.now() - t;
    if (more) {
      set_text(status, `buffergeometry: making the triangles, ${builder.made} of ${TRIANGLES}`);
      setTimeout(slice, 0);
      return;
    }
    const t1 = performance.now();
    const geometry = builder.finish();
    spentMs += performance.now() - t1;
    // The example's geometry.computeBoundingSphere(), an entry of its own.
    setTimeout(() => {
      const t2 = performance.now();
      geometry.computeBoundingSphere();
      spentMs += performance.now() - t2;
      print(`buffergeometry made: ${TRIANGLES} triangles, ${geometry.attributes.position.count} vertices in ${spentMs.toFixed(0)} ms (${(performance.now() - t0).toFixed(0)} ms elapsed, ${Math.ceil(TRIANGLES / SLICE)} slices of ${SLICE})`);
      mesh = new THREE.Mesh(geometry, material);
      scene.add(mesh);
      last = Date.now();
      renderer.setAnimationLoop(animate);
    }, 0);
  };
  setTimeout(slice, 0);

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
    print(`buffergeometry view ${W}x${H}`);
  }, 150);

}

//

// The JavaScript's time a frame, in ms: the example's animate (the mesh
// turned, renderer.render: the scene walked, the batch written and handed
// over), the last 60 frames' median.
const spent: number[] = [];
function median(a: number[]) {
  const s = a.slice().sort((x, y) => x - y);
  return s[s.length >> 1];
}

let frames = 0;
let first = 0;
function animate() {

  const now = Date.now();
  if (!held) time += (now - last) * 0.001;
  last = now;

  const t0 = performance.now();
  render();
  const dt = performance.now() - t0;
  frames++;
  if (frames === 1) print(`buffergeometry first render: ${dt.toFixed(1)} ms, ${renderer.info.bytes} bytes`);
  if (renderer.info.pending === 0) {
    if (first === 0) {
      first = frames;
      set_text(status, "buffergeometry: running");
      print(`buffergeometry all sent: ${frames} frames`);
    }
    spent.push(dt);
    if (spent.length === 60) {
      print(`buffergeometry js: ${median(spent).toFixed(2)} ms a frame (median of 60, ${renderer.info.draws} draws, ${renderer.info.bytes} bytes): render`);
      spent.length = 0;
    }
  }

}

function render() {

  mesh.rotation.x = time * 0.25;
  mesh.rotation.y = time * 0.5;

  renderer.render(scene, camera);
  if (frames % 60 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`buffergeometry frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, draws ${s.draws}, pending ${renderer.info.pending}, ${s.bytes} bytes, pictures ${s.pictures}, dropped ${s.dropped}, refused ${s.refused}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

// `said` printed once the GPU helper has shown the frame just rendered (its
// pictures come a tick or more after each batch).
function whenShown(said: () => string) {
  const r = renderer;
  let want = 0;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`buffergeometry not drawn: ${s.error}`); return; }
    // The frames after it draw the same pose; the picture wanted is of the
    // first frame with every piece sent.
    if (r.info.pending === 0 && want === 0) want = r.info.frame;
    if (want > 0 && s.picture_frame >= want) print(said());
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

// The pose the spec and reference/ draw: the clock held at TIME, the mesh
// turned as the example's animate turns it then, every piece sent.
const TIME = 2.0;

function referencePose() {

  if (mesh === undefined) { print("buffergeometry: the triangles are not made yet"); return; }
  held = true;
  time = TIME;
  render();
  whenShown(() => {
    set_text(status, `buffergeometry: the reference pose, time ${TIME}`);
    return `buffergeometry pose time ${TIME} at ${W}x${H} shown: ${renderer.info.draws} draws, ${renderer.info.meshes} meshes`;
  });

}

function run() {

  held = false;
  last = Date.now();
  set_text(status, "buffergeometry: running");

}
