// three.js's examples/webgl_marchingcubes.html as a sae page: metaballs.
// Ten blobs moving in a 28-cubed scalar field over a floor, the field
// filled and polygonized each frame in JavaScript by the examples'
// MarchingCubes (examples/jsm/objects/MarchingCubes.js, as upstream ships
// it), the surface drawn with the example's default material, "shiny": a
// red MeshStandardMaterial, metalness 1, roughness 0.1, its envMap the
// SwedishRoyalCastle cube texture (CubeTextureLoader, six JPEGs), under a
// DirectionalLight, an orange PointLight and an AmbientLight, on a near
// black background; the camera on three.js's own OrbitControls. Drawn
// through AeRenderer: each frame the geometry's drawn part (its drawRange,
// the triangles made) goes in the batch, and sae's GPU helper (sae-gfx,
// ae3d in a process of its own) decodes the six faces, makes three.js's
// PMREM of the cube (fromCubemap) and draws the surface lit by it as its
// own environment; gfx.view shows the picture. The example's code is kept
// as it is, line for line where sae has the same thing; where it differs
// it says so. ./three-sae.js is sae-port/marchingcubes/build.sh's bundle.
// MIT.
//
// Differences from the example:
// - updateCubes is a function of thrae.js's (cubes.js, in the bundle), the
//   example's line for line, its free variable current_material passed
//   in, so that profile.js runs the same code. MarchingCubes' own methods
//   (reset, addBall, addPlaneX/Y/Z, update) are what sae-accelerators'
//   three.js pack routes; without the routes they are just the JavaScript.
// - CubeTextureLoader is AeCubeTextureLoader: the six files' bytes by
//   sae's http from the page's own origin (textures/cube/SwedishRoyalCastle,
//   this checkout's examples' copy), decoded by the GPU helper.
// - lil-gui's panel is sae's buttons, toggles and sliders: the materials
//   AeRenderer draws (shiny, chrome and liquid (a MeshLambertMaterial
//   with an envMap, reflecting and refracting: ae3d.batch version 11),
//   matte, flat, plastic, colors; textured needs the uv grid, the toons
//   and hatching are ShaderMaterials, none drawn yet), and
//   the simulation's controls: speed (0.1 to 8), numBlobs (1 to 50),
//   resolution (14 to 100), isolation (10 to 300), floor, wallx, wallz.
// - The clock is the page's (THREE.Timer in the example, which reads the
//   document's visibility): time goes up by the frame's seconds times
//   speed times 0.5, as the example's does, and stops while "Pause"
//   applies. "Reference pose" sets the example's controls back, puts the
//   camera where the example starts it, fills the field at TIME and
//   prints the pose and the view's size, for spec_marchingcubes.ae and
//   reference/ (the same pose drawn by three.js's WebGLRenderer).
// - OrbitControls take an AePointerSurface (three-sae.js) for their
//   element: the view's drags and wheel steps become pointer events.
// - No Stats panel; the page times its own JavaScript (updateCubes and
//   renderer.render, printed every 60 frames: "marchingcubes js"), the
//   baseline the accelerators are measured against.
// - The view follows the window as the other pages' do, and the renderer is
//   AeRenderer (no antialias: ae3d's canvas has no multisampling yet).
import * as THREE from "./three-sae.js";

const { text, set_text, set_enabled, btn, hstack, toggle, set_toggle, slider, set_slider } = ui;

// What the window keeps for sae's chrome, the buttons and the controls.
const KEEP_W = 24, KEEP_H = 250;
let W = 640, H = 320;

let camera: any, scene: any, renderer: any, controls: any, surface: any;

let materials: any, current_material: string;

let light: any, pointLight: any, ambientLight: any;

let effect: any, resolution: number;

let effectController: any;

let time = 0;

let paused = false;
let last = Date.now();

let status = 0, pauseBtn = 0, resumeBtn = 0;
let speedSlider = 0, blobsSlider = 0, resSlider = 0, isoSlider = 0, floorToggle = 0, wallxToggle = 0, wallzToggle = 0;
hstack(() => {
  pauseBtn = btn("Pause", () => pause());
  resumeBtn = btn("Resume", () => resume());
  btn("Reference pose", () => referencePose());
  status = text("marchingcubes: loading");
});

function showRunning(running: boolean) {
  set_enabled(pauseBtn, running);
  set_enabled(resumeBtn, !running);
}
showRunning(true);

init();

function init() {

  // CAMERA

  camera = new THREE.PerspectiveCamera(45, W / H, 1, 10000);
  camera.position.set(- 500, 500, 1500);

  // SCENE

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050505);

  // LIGHTS

  light = new THREE.DirectionalLight(0xffffff, 3);
  light.position.set(0.5, 0.5, 1);
  scene.add(light);

  pointLight = new THREE.PointLight(0xff7c00, 3, 0, 0);
  pointLight.position.set(0, 0, 100);
  scene.add(pointLight);

  ambientLight = new THREE.AmbientLight(0x323232, 3);
  scene.add(ambientLight);

  // MATERIALS

  materials = generateMaterials();
  current_material = 'shiny';

  // MARCHING CUBES

  resolution = 28;

  effect = new THREE.MarchingCubes(resolution, materials[current_material], true, true, 100000);
  effect.position.set(0, 0, 0);
  effect.scale.set(700, 700, 700);

  effect.enableUvs = false;
  effect.enableColors = false;

  scene.add(effect);

  // RENDERER

  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.setAnimationLoop(animate);

  // CONTROLS

  surface = new THREE.AePointerSurface(W, H);
  controls = new THREE.OrbitControls(camera, surface);
  controls.minDistance = 500;
  controls.maxDistance = 5000;
  controls.saveState();
  controls.addEventListener('change', () => { if (paused) render(); });
  controls.addEventListener('end', () => {
    const p = camera.position;
    print(`marchingcubes camera at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}`);
  });

  // GUI

  setupGui();

  // EVENTS

  ui.on_resize(onWindowResize);

}

function generateMaterials() {

  // environment map

  const path = 'textures/cube/SwedishRoyalCastle/';
  const format = '.jpg';
  const urls = [
    path + 'px' + format, path + 'nx' + format,
    path + 'py' + format, path + 'ny' + format,
    path + 'pz' + format, path + 'nz' + format
  ];

  const cubeTextureLoader = new THREE.CubeTextureLoader();

  const reflectionCube = cubeTextureLoader.load(urls, (t: any) => {
    print(`marchingcubes cube texture: six faces, ${t.images[0].width}x${t.images[0].height}`);
    set_text(status, "marchingcubes: running");
  });
  const refractionCube = cubeTextureLoader.load(urls);
  refractionCube.mapping = THREE.CubeRefractionMapping;

  // The example's materials that AeRenderer draws (above).

  const materials: any = {
    'shiny': new THREE.MeshStandardMaterial({ color: 0x9c0000, envMap: reflectionCube, roughness: 0.1, metalness: 1.0 }),
    'chrome': new THREE.MeshLambertMaterial({ color: 0xffffff, envMap: reflectionCube }),
    'liquid': new THREE.MeshLambertMaterial({ color: 0xffffff, envMap: refractionCube, refractionRatio: 0.85 }),
    'matte': new THREE.MeshPhongMaterial({ specular: 0x494949, shininess: 1 }),
    'flat': new THREE.MeshLambertMaterial({ /*TODO flatShading: true */ }),
    'colors': new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0xffffff, shininess: 2, vertexColors: true }),
    'plastic': new THREE.MeshPhongMaterial({ specular: 0xc1c1c1, shininess: 250 })
  };

  return materials;

}

//

function setupGui() {

  const createHandler = function (id: string) {

    return function () {

      current_material = id;

      effect.material = materials[id];
      effect.enableUvs = (current_material === 'textured') ? true : false;
      effect.enableColors = (current_material === 'colors' || current_material === 'multiColors') ? true : false;
      changed(`material ${id}`);

    };

  };

  effectController = {

    material: 'shiny',

    speed: 1.0,
    numBlobs: 10,
    resolution: 28,
    isolation: 80,

    floor: true,
    wallx: false,
    wallz: false,

    dummy: function () {}

  };

  // material (type)

  hstack(() => {
    text("Materials");
    for (const m in materials) {
      effectController[m] = createHandler(m);
      btn(m, effectController[m]);
    }
  });

  // simulation

  hstack(() => {
    text("speed");
    speedSlider = slider(10, 800, 100, (v: number) => { effectController.speed = Math.round(v / 5) * 0.05; changed(`speed ${effectController.speed.toFixed(2)}`); });
    text("numBlobs");
    blobsSlider = slider(1, 50, 10, (v: number) => { effectController.numBlobs = Math.round(v); changed(`numBlobs ${effectController.numBlobs}`); });
    text("resolution");
    resSlider = slider(14, 100, 28, (v: number) => { effectController.resolution = Math.round(v); changed(`resolution ${effectController.resolution}`); });
    text("isolation");
    isoSlider = slider(10, 300, 80, (v: number) => { effectController.isolation = Math.round(v); changed(`isolation ${effectController.isolation}`); });
  });
  hstack(() => {
    floorToggle = toggle("floor", (on: number) => { effectController.floor = on === 1; changed(`floor ${effectController.floor}`); });
    wallxToggle = toggle("wallx", (on: number) => { effectController.wallx = on === 1; changed(`wallx ${effectController.wallx}`); });
    wallzToggle = toggle("wallz", (on: number) => { effectController.wallz = on === 1; changed(`wallz ${effectController.wallz}`); });
  });
  set_toggle(floorToggle, 1);

}

// A control moved: said, and drawn when the frames are paused (said again
// once the picture is shown).
function changed(what: string) {
  print(`marchingcubes ${what}`);
  if (paused && renderer) {
    step(0);
    render();
    whenShown(`marchingcubes ${what} shown`);
  }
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
    print(`marchingcubes view ${W}x${H}`);
  }, 150);

}

//

// The JavaScript's time a frame, in ms: updateCubes and the render (the
// batch written and handed over), each the last 60 frames'.
const spent = { cubes: [] as number[], render: [] as number[], frame: [] as number[] };
function median(a: number[]) {
  const s = a.slice().sort((x, y) => x - y);
  return s[s.length >> 1];
}

function animate() {

  const now = Date.now();
  const delta = (now - last) / 1000;
  last = now;

  const t0 = performance.now();
  step(delta);
  const t1 = performance.now();
  render();
  const t2 = performance.now();

  spent.cubes.push(t1 - t0); spent.render.push(t2 - t1); spent.frame.push(t2 - t0);
  if (spent.frame.length === 60) {
    print(`marchingcubes js: ${median(spent.frame).toFixed(2)} ms a frame (median of 60, resolution ${resolution}, ${effect.geometry.drawRange.count / 3} triangles): updateCubes ${median(spent.cubes).toFixed(2)} ms, render ${median(spent.render).toFixed(2)} ms`);
    spent.cubes.length = 0; spent.render.length = 0; spent.frame.length = 0;
  }

}

// The example's render() up to renderer.render: the clock, the controls'
// resolution and isolation, the field filled and polygonized.
function step(delta: number) {

  time += delta * effectController.speed * 0.5;

  // marching cubes

  if (effectController.resolution !== resolution) {

    resolution = effectController.resolution;
    effect.init(Math.floor(resolution));

  }

  if (effectController.isolation !== effect.isolation) {

    effect.isolation = effectController.isolation;

  }

  THREE.updateCubes(effect, time, effectController.numBlobs, effectController.floor, effectController.wallx, effectController.wallz, current_material);

}

let frames = 0;
function render() {

  renderer.render(scene, camera);
  frames++;
  if (frames % 60 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`marchingcubes frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, draws ${s.draws}, ${effect.geometry.drawRange.count / 3} triangles, ${s.bytes} bytes, environments ${s.environments}, pictures ${s.pictures}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

// `said` printed once the GPU helper has shown the frame just rendered (its
// pictures come a tick or more after each batch).
function whenShown(said: string) {
  const r = renderer, want = r.info.frame;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`marchingcubes not drawn: ${s.error}`); return; }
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
  set_text(status, "marchingcubes: paused");
  render();
  whenShown("marchingcubes paused");

}

function resume() {

  if (!paused) return;
  paused = false;
  last = Date.now();
  renderer.setAnimationLoop(animate);
  showRunning(true);
  set_text(status, "marchingcubes: running");
  print("marchingcubes resumed");

}

// The pose the spec and reference/ draw: the example's controls as it
// starts them, the shiny material, the camera where the example starts it,
// the field filled at TIME (the example's time after TIME * 2 seconds at
// speed 1).
const TIME = 3.0;

function referencePose() {

  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  controls.reset();
  effectController.speed = 1.0;
  effectController.numBlobs = 10;
  effectController.resolution = 28;
  effectController.isolation = 80;
  effectController.floor = true;
  effectController.wallx = false;
  effectController.wallz = false;
  set_slider(speedSlider, 100);
  set_slider(blobsSlider, 10);
  set_slider(resSlider, 28);
  set_slider(isoSlider, 80);
  set_toggle(floorToggle, 1);
  set_toggle(wallxToggle, 0);
  set_toggle(wallzToggle, 0);
  effectController.shiny();
  time = TIME;
  step(0);
  render();
  const rr = renderer, want = rr.info.frame;
  const look = () => {
    const s = gfx.stats(rr.handle);
    if (s.error !== "") { print(`marchingcubes not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) {
      print(`marchingcubes pose time ${TIME} at ${W}x${H} shown: ${rr.info.draws} draws, resolution ${resolution}, ${effect.geometry.drawRange.count / 3} triangles, ${rr.info.bytes} bytes, environments ${rr.info.environments}`);
      set_text(status, `marchingcubes: the reference pose, time ${TIME}`);
    } else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);

}
