// three.js's examples/webgl_buffergeometry_drawrange.html as a sae page:
// 500 particles (of 1,000) moving inside an 800-unit box, each joined by a
// line to every other within minDistance, the line fading with the
// distance; points and lines added to what is there (AdditiveBlending),
// the box's outline (a BoxHelper) too, the whole turning slowly; the
// camera on three.js's own OrbitControls. Each frame the example's
// JavaScript loop over every pair of particles writes the lines' positions
// and colours and counts them, and the lines geometry's drawRange is set
// to the connections made; drawn through AeRenderer, which sends the
// particles' and the lines' drawn parts as bare meshes (positions and
// colours alone) when they change, so sae's GPU helper (sae-gfx, ae3d in
// a process of its own) draws the points, the lines and the box, adding
// each; gfx.view shows the picture. The example's code is kept as it is,
// line for line where sae has the same thing; where it differs it says so.
// ./three-sae.js is sae-port/drawrange/build.sh's bundle. MIT.
//
// Differences from the example:
// - The loop is a function, connectParticles (particles.js, in the
//   bundle): the example's loop line for line, its free variables passed
//   in, returning numConnected, so that thrae.js's accelerators
//   (sae-port/accel) can route it whole. Without the routes it is just the
//   loop.
// - The particles' places and velocities come from a seeded generator
//   (mulberry32), not Math.random, in the order the example draws them, so
//   reference/ref.html can make the same particles.
// - lil-gui's panel is sae's toggles and sliders, the example's six
//   controls in its order: showDots, showLines, minDistance (10 to 300),
//   limitConnections, maxConnections (0 to 30, whole) and particleCount
//   (0 to 1,000, whole).
// - OrbitControls take an AePointerSurface (three-sae.js) for their
//   element: the view's drags and wheel steps (vg.on_drag, on_drag_end,
//   on_scroll) become the pointer and wheel events a browser would send.
// - No Stats panel.
// - The view follows the window as the other pages' do, and the renderer is
//   AeRenderer (no antialias: ae3d's canvas has no multisampling yet).
// - The group's turn is the page's clock (Date.now() in the example), so
//   "Pause" and "Resume" (each greyed out while the other applies) stop
//   the particles and the turn where they are and carry on. "Reference
//   pose" makes the particles anew from the seed, sets the controls back to
//   the example's, runs STEPS frames of the loop, turns the group to TIME
//   seconds' turn and prints the pose and the view's size, for
//   spec_drawrange.ae and reference/ (the same pose drawn by three.js's
//   WebGLRenderer).
// - Each frame's JavaScript is timed with performance.now(): the loop and
//   renderer.render, printed every 60 frames ("drawrange js"). That is the
//   baseline the accelerators (sae-accelerators) are measured against.
import * as THREE from "./three-sae.js";

const { text, set_text, set_enabled, btn, hstack, toggle, set_toggle, slider, set_slider } = ui;
const { connectParticles } = THREE;

// What the window keeps for sae's chrome, the buttons and the controls.
const KEEP_W = 24, KEEP_H = 250;
let W = 640, H = 320;

let group: any;
const particlesData: any[] = [];
let camera: any, scene: any, renderer: any, controls: any, surface: any;
let positions: any, colors: any;
let particles: any;
let pointCloud: any;
let particlePositions: any;
let linesMesh: any;

const maxParticleCount = 1000;
let particleCount = 500;
const r = 800;
const rHalf = r / 2;

const effectController = {
  showDots: true,
  showLines: true,
  minDistance: 150,
  limitConnections: false,
  maxConnections: 20,
  particleCount: 500
};

// mulberry32: the particles' numbers, the same every load.
let rng = 1;
function random() {
  rng = (rng + 0x6d2b79f5) | 0;
  let t = rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

let paused = false;
let elapsed = 0, last = Date.now();

let status = 0, pauseBtn = 0, resumeBtn = 0;
let dotsToggle = 0, linesToggle = 0, limitToggle = 0, minSlider = 0, maxSlider = 0, countSlider = 0;
hstack(() => {
  pauseBtn = btn("Pause", () => pause());
  resumeBtn = btn("Resume", () => resume());
  btn("Reference pose", () => referencePose());
  status = text("drawrange: running");
});

function showRunning(running: boolean) {
  set_enabled(pauseBtn, running);
  set_enabled(resumeBtn, !running);
}
showRunning(true);

init();

function initGUI() {

  hstack(() => {
    dotsToggle = toggle("showDots", (on: number) => {
      effectController.showDots = on === 1;
      if (pointCloud) pointCloud.visible = effectController.showDots;
      changed(`showDots ${effectController.showDots}`);
    });
    linesToggle = toggle("showLines", (on: number) => {
      effectController.showLines = on === 1;
      if (linesMesh) linesMesh.visible = effectController.showLines;
      changed(`showLines ${effectController.showLines}`);
    });
    limitToggle = toggle("limitConnections", (on: number) => {
      effectController.limitConnections = on === 1;
      changed(`limitConnections ${effectController.limitConnections}`);
    });
  });
  hstack(() => {
    text("minDistance");
    minSlider = slider(10, 300, effectController.minDistance, (v: number) => {
      effectController.minDistance = v;
      changed(`minDistance ${v}`);
    });
    text("maxConnections");
    maxSlider = slider(0, 30, effectController.maxConnections, (v: number) => {
      effectController.maxConnections = Math.round(v);
      changed(`maxConnections ${effectController.maxConnections}`);
    });
    text("particleCount");
    countSlider = slider(0, maxParticleCount, effectController.particleCount, (v: number) => {
      effectController.particleCount = Math.round(v);
      particleCount = effectController.particleCount;
      if (particles) particles.setDrawRange(0, particleCount);
      changed(`particleCount ${particleCount}`);
    });
  });

}

// A control moved: said, and drawn when the frames are paused (said again
// once the picture is shown).
function changed(what: string) {
  print(`drawrange ${what}`);
  if (paused && renderer) {
    render();
    whenShown(`drawrange ${what} shown`);
  }
}

// The example's particles: each one's place in the box and its velocity,
// drawn from the generator in the example's order.
function makeParticles() {

  rng = 1;
  particlesData.length = 0;
  for (let i = 0; i < maxParticleCount; i++) {

    const x = random() * r - r / 2;
    const y = random() * r - r / 2;
    const z = random() * r - r / 2;

    particlePositions[i * 3] = x;
    particlePositions[i * 3 + 1] = y;
    particlePositions[i * 3 + 2] = z;

    // add it to the geometry
    particlesData.push({
      velocity: new THREE.Vector3(- 1 + random() * 2, - 1 + random() * 2, - 1 + random() * 2),
      numConnections: 0
    });

  }

}

function init() {

  initGUI();

  camera = new THREE.PerspectiveCamera(45, W / H, 1, 4000);
  camera.position.z = 1750;

  surface = new THREE.AePointerSurface(W, H);
  controls = new THREE.OrbitControls(camera, surface);
  controls.minDistance = 1000;
  controls.maxDistance = 3000;
  controls.saveState();
  controls.addEventListener('change', () => { if (paused) render(); });
  controls.addEventListener('end', () => {
    const p = camera.position;
    print(`drawrange camera at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}`);
  });

  scene = new THREE.Scene();


  group = new THREE.Group();
  scene.add(group);

  const helper = new THREE.BoxHelper(new THREE.Mesh(new THREE.BoxGeometry(r, r, r)));
  helper.material.color.setHex(0x474747);
  helper.material.blending = THREE.AdditiveBlending;
  helper.material.transparent = true;
  group.add(helper);

  const segments = maxParticleCount * maxParticleCount;

  positions = new Float32Array(segments * 3);
  colors = new Float32Array(segments * 3);

  const pMaterial = new THREE.PointsMaterial({
    color: 0xFFFFFF,
    size: 3,
    blending: THREE.AdditiveBlending,
    transparent: true,
    sizeAttenuation: false
  });

  particles = new THREE.BufferGeometry();
  particlePositions = new Float32Array(maxParticleCount * 3);

  makeParticles();

  particles.setDrawRange(0, particleCount);
  particles.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3).setUsage(THREE.DynamicDrawUsage));

  // create the particle system
  pointCloud = new THREE.Points(particles, pMaterial);
  group.add(pointCloud);

  const geometry = new THREE.BufferGeometry();

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage));

  geometry.computeBoundingSphere();

  geometry.setDrawRange(0, 0);

  const material = new THREE.LineBasicMaterial({
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    transparent: true
  });

  linesMesh = new THREE.LineSegments(geometry, material);
  group.add(linesMesh);

  //

  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.setAnimationLoop(animate);

  // The panel as the example's starts: dots and lines shown.
  set_toggle(dotsToggle, 1);
  set_toggle(linesToggle, 1);

  //

  ui.on_resize(onWindowResize);

}

// The picture, at the renderer's size, in one vg.scene, its drags and wheel
// steps the controls'; a new size is a new gfx scene (AeRenderer.setSize)
// shown in the same place.
function viewBody() {
  gfx.view(renderer.handle, () => {
    vg.on_drag((x: number, y: number) => surface.drag(x, y));
    vg.on_drag_end((x: number, y: number) => surface.dragEnd(x, y));
    vg.on_scroll((dx: number, dy: number) => surface.scroll(dx, dy));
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
    surface.setSize(W, H);
    showRenderer();
    if (paused) render();
    print(`drawrange view ${W}x${H}`);
  }, 150);

}

//

// The JavaScript's time a frame, in ms: the loop and the render (the batch
// written and handed over), each the last 60 frames'.
const spent = { loop: [] as number[], render: [] as number[], frame: [] as number[] };
function median(a: number[]) {
  const s = a.slice().sort((x, y) => x - y);
  return s[s.length >> 1];
}

let numConnected = 0;

// The example's animate, its loop as connectParticles.
function step() {

  numConnected = connectParticles(particlesData, particlePositions, positions, colors, particleCount, effectController, rHalf);

  linesMesh.geometry.setDrawRange(0, numConnected * 2);
  linesMesh.geometry.attributes.position.needsUpdate = true;
  linesMesh.geometry.attributes.color.needsUpdate = true;

  pointCloud.geometry.attributes.position.needsUpdate = true;

}

function animate() {

  const now = Date.now();
  elapsed += now - last;
  last = now;

  const t0 = performance.now();
  step();
  const t1 = performance.now();
  render();
  const t2 = performance.now();

  spent.loop.push(t1 - t0); spent.render.push(t2 - t1); spent.frame.push(t2 - t0);
  if (spent.frame.length === 60) {
    print(`drawrange js: ${median(spent.frame).toFixed(2)} ms a frame (median of 60, ${particleCount} particles, ${numConnected} connections): the loop ${median(spent.loop).toFixed(2)} ms, render ${median(spent.render).toFixed(2)} ms`);
    spent.loop.length = 0; spent.render.length = 0; spent.frame.length = 0;
  }

}

let frames = 0;
function render() {

  const time = elapsed * 0.001;

  group.rotation.y = time * 0.1;
  renderer.render(scene, camera);
  frames++;
  if (frames % 60 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`drawrange frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, draws ${s.draws}, ${numConnected} connections, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

// `said` printed once the GPU helper has shown the frame just rendered (its
// pictures come a tick or more after each batch).
function whenShown(said: string) {
  const r = renderer, want = r.info.frame;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`drawrange not drawn: ${s.error}`); return; }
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
  set_text(status, "drawrange: paused");
  render();
  whenShown("drawrange paused");

}

function resume() {

  if (!paused) return;
  paused = false;
  last = Date.now();
  renderer.setAnimationLoop(animate);
  showRunning(true);
  set_text(status, "drawrange: running");
  print("drawrange resumed");

}

// The pose the spec and reference/ draw: the example's controls as it
// starts them, the particles made anew and moved STEPS frames by the
// loop, the group turned to TIME seconds' turn, the camera where the
// example starts it.
const STEPS = 120;
const TIME = 4.0;

function referencePose() {

  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  controls.reset();
  effectController.showDots = true;
  effectController.showLines = true;
  effectController.minDistance = 150;
  effectController.limitConnections = false;
  effectController.maxConnections = 20;
  effectController.particleCount = 500;
  particleCount = 500;
  pointCloud.visible = true;
  linesMesh.visible = true;
  particles.setDrawRange(0, particleCount);
  set_toggle(dotsToggle, 1);
  set_toggle(linesToggle, 1);
  set_toggle(limitToggle, 0);
  set_slider(minSlider, 150);
  set_slider(maxSlider, 20);
  set_slider(countSlider, 500);
  makeParticles();
  for (let k = 0; k < STEPS; k++) step();
  elapsed = TIME * 1000;
  render();
  const rr = renderer, want = rr.info.frame;
  const look = () => {
    const s = gfx.stats(rr.handle);
    if (s.error !== "") { print(`drawrange not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) {
      print(`drawrange pose steps ${STEPS} time ${TIME} at ${W}x${H} shown: ${rr.info.draws} draws, ${particleCount} particles, ${numConnected} connections, ${rr.info.bytes} bytes`);
      set_text(status, `drawrange: the reference pose, ${STEPS} steps, time ${TIME}`);
    } else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);

}
