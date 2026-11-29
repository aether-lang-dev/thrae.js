// three.js's examples/webgl_lights_spotlight.html as a sae page: Lucy
// (Lucy100k.ply, read by three.js's PLYLoader) on a floor, lit by a
// HemisphereLight and a SpotLight that goes round, its map (disturb.jpg)
// projected and its shadow cast through a PCF shadow map, tone mapped by
// NeutralToneMapping, drawn through AeRenderer: sae's GPU helper (sae-gfx,
// ae3d in a process of its own) draws each batch with ae3d's copy of
// three.js's MeshLambertMaterial; gfx.view shows the picture. The example's
// code is kept as it is, line for line where sae has the same thing; where
// it differs it says so. ./three-sae.js is sae-port/spotlight/build.sh's
// bundle. MIT.
//
// Differences from the example:
// - THREE.TextureLoader is AeTextureLoader (three-sae.js): sae has no <img>,
//   so it fetches each file from the page's own origin and AeRenderer sends
//   its bytes for the helper to decode.
// - Lucy is parsed in a worker (ply-worker.js, sae's Worker: a runtime of its
//   own on a thread of its own): PLYLoader parses the bytes sae's http.get
//   brings (res.bytes()), which is what PLYLoader.load does after its fetch,
//   and the worker scales her and computes her normals and bounding sphere,
//   then sends the arrays back (transferred). Parsing her 100,000 triangles
//   on the page's thread would run past a page entry's 5 s limit, and
//   freeze the window while it ran. The page makes the geometry of the
//   arrays and goes on as the example does.
// - No OrbitControls (sae has no DOM pointer events for it): the camera is
//   where the example's controls put it, looking at their target.
// - lil-gui's panel is sae's controls for the same settings, with the
//   example's defaults.
// - The view follows the window as the horse page's does, and the renderer
//   is AeRenderer (no antialias: ae3d's canvas has no multisampling yet).
// - "Pause" and "Resume" (each greyed out while the other applies) stop the
//   light where it is and carry on; "Reference pose" puts it at a fixed time
//   and prints the pose and the view's size, for spec_spotlight.ae and
//   reference/ (the same pose drawn by three.js's WebGLRenderer).
import * as THREE from "./three-sae.js";

const { text, set_text, set_enabled, btn, hstack, grid, slider, toggle, picker, picker_add, textfield } = ui;

// What the window keeps for sae's chrome, the buttons and the panel.
const KEEP_W = 24, KEEP_H = 250;
let W = 640, H = 300;

let renderer: any, scene: any, camera: any;

let spotLight: any;

let paused = false;
let elapsed = 0, last = Date.now();
let loaded = 0;

let status = 0, pauseBtn = 0, resumeBtn = 0;
hstack(() => {
  pauseBtn = btn("Pause", () => pause());
  resumeBtn = btn("Resume", () => resume());
  btn("Reference pose", () => referencePose());
  status = text("spotlight: loading");
});

function showRunning(running: boolean) {
  set_enabled(pauseBtn, running);
  set_enabled(resumeBtn, !running);
}
showRunning(true);

// `said` printed once the GPU helper has shown the frame just rendered (its
// pictures come a tick or more after each batch).
function whenShown(said: string) {
  const r = renderer, want = r.info.frame;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`spotlight not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) print(said);
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

init();

function init() {

  // Renderer

  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.setAnimationLoop(animate);

  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  scene = new THREE.Scene();

  camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 100);
  camera.position.set(7, 4, 1);

  // Controls: where the example's OrbitControls put the camera.

  camera.lookAt(0, 1, 0);

  // Textures

  const loader = new THREE.TextureLoader().setPath('textures/');
  const filenames = ['disturb.jpg', 'colors.png', 'uv_grid_opengl.jpg'];

  const textures: any = { none: null };

  for (let i = 0; i < filenames.length; i++) {

    const filename = filenames[i];

    const texture = loader.load(filename, () => { loaded++; print(`spotlight texture ${filename}: ${texture.image.aeBytes.length} bytes`); });
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;

    textures[filename] = texture;

  }

  // Lights

  const ambient = new THREE.HemisphereLight(0xffffff, 0x8d8d8d, 0.25);
  scene.add(ambient);

  spotLight = new THREE.SpotLight(0xffffff, 100);
  spotLight.name = 'spotLight';
  spotLight.map = textures['disturb.jpg'];
  spotLight.position.set(2.5, 5, 2.5);
  spotLight.angle = Math.PI / 6;
  spotLight.penumbra = 1;
  spotLight.decay = 2;
  spotLight.distance = 0;

  spotLight.castShadow = true;
  spotLight.shadow.mapSize.width = 1024;
  spotLight.shadow.mapSize.height = 1024;
  spotLight.shadow.camera.near = 2;
  spotLight.shadow.camera.far = 10;
  spotLight.shadow.focus = 1;
  spotLight.shadow.bias = - .003;
  spotLight.shadow.intensity = 1;
  scene.add(spotLight);

  spotLight.lightHelper = new THREE.SpotLightHelper(spotLight);
  spotLight.lightHelper.visible = false;
  scene.add(spotLight.lightHelper);

  spotLight.shadowCameraHelper = new THREE.CameraHelper(spotLight.shadow.camera); // colored lines
  spotLight.shadowCameraHelper.visible = false;
  scene.add(spotLight.shadowCameraHelper);

  //

  const geometry = new THREE.PlaneGeometry(10, 10);
  const material = new THREE.MeshLambertMaterial({ color: 0xbcbcbc });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, - 1, 0);
  mesh.rotation.x = - Math.PI / 2;
  mesh.receiveShadow = true;
  scene.add(mesh);

  // Model

  const ply = new Worker('ply-worker.js', { name: 'ply' });
  ply.onerror = (ev: any) => print(`spotlight: the worker failed: ${ev.message}`);
  http.get('models/ply/binary/Lucy100k.ply', (res: sae.HttpResponse) => {

    if (!res.ok) { print(`spotlight: no model: ${res.error || res.status}`); return; }
    const bytes = res.bytes();
    const size = bytes.length;
    ply.onmessage = (ev: any) => { lucy(size, ev.data); ply.terminate(); };
    ply.postMessage({ buffer: bytes.buffer }, [bytes.buffer]);

  });

  // Lucy's geometry, from the worker's arrays (scaled, with normals and a
  // bounding sphere already), and the example's code for her from there.
  function lucy(size: number, d: any) {

    const geometry = new THREE.BufferGeometry();
    for (const name in d.attributes) {
      const a = d.attributes[name];
      geometry.setAttribute(name, new THREE.BufferAttribute(a.array, a.itemSize, a.normalized));
    }
    if (d.index) geometry.setIndex(new THREE.BufferAttribute(d.index, 1));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(d.sphere[0], d.sphere[1], d.sphere[2]), d.sphere[3]);

    const material = new THREE.MeshLambertMaterial();

    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.y = - Math.PI / 2;
    mesh.position.y = 0.8;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    loaded++;
    print(`spotlight model: ${size} bytes, ${geometry.attributes.position.count} vertices, ${geometry.index ? geometry.index.count / 3 : geometry.attributes.position.count / 3} triangles, parsed in a worker in ${Math.round(d.ms)} ms`);

  }

  //

  ui.on_resize(onWindowResize);

  // GUI: sae's controls for lil-gui's.

  const params = {
    map: textures['disturb.jpg'],
    color: spotLight.color.getHex(),
    intensity: spotLight.intensity,
    distance: spotLight.distance,
    angle: spotLight.angle,
    penumbra: spotLight.penumbra,
    decay: spotLight.decay,
    focus: spotLight.shadow.focus,
    shadowIntensity: spotLight.shadow.intensity,
    helpers: false
  };

  grid(6, 4, () => {

    text("map");
    const maps = ['none', ...filenames];
    const pick = picker((i: number) => { spotLight.map = textures[maps[i]]; });
    for (const m of maps) picker_add(pick, m);
    text("color");
    textfield(params.color.toString(16).padStart(6, '0'), () => {
      ui.onsubmit((s: string) => { const v = parseInt(s, 16); if (!isNaN(v)) spotLight.color.setHex(v); });
    });
    text("intensity");
    slider(0, 500, params.intensity, (val: number) => { spotLight.intensity = val; });
    text("distance");
    slider(0, 20, params.distance, (val: number) => { spotLight.distance = val; });
    text("angle");
    slider(0, Math.PI / 3, params.angle, (val: number) => { spotLight.angle = val; });
    text("penumbra");
    slider(0, 1, params.penumbra, (val: number) => { spotLight.penumbra = val; });
    text("decay");
    slider(1, 2, params.decay, (val: number) => { spotLight.decay = val; });
    text("focus");
    slider(0, 1, params.focus, (val: number) => { spotLight.shadow.focus = val; });
    text("shadowIntensity");
    slider(0, 1, params.shadowIntensity, (val: number) => { spotLight.shadow.intensity = val; });
    toggle("helpers", (on: number) => {
      spotLight.lightHelper.visible = on === 1;
      spotLight.shadowCameraHelper.visible = on === 1;
      render();
      whenShown(`spotlight helpers ${on === 1 ? "on" : "off"}`);
    });

  });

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
    print(`spotlight view ${W}x${H}`);
  }, 150);

}

// The example's clock (performance.now() / 3000), kept by the page so a
// pause stops it.
function place(time: number) {

  spotLight.position.x = Math.cos(time) * 2.5;
  spotLight.position.z = Math.sin(time) * 2.5;

  spotLight.lightHelper.update();

}

function animate() {

  const now = Date.now();
  elapsed += now - last;
  last = now;
  place(elapsed / 3000);

  render();

}

let frames = 0;
function render() {

  renderer.render(scene, camera);
  frames++;
  if (frames % 120 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`spotlight frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, triangles ${s.triangles}, draws ${s.draws}, lights ${renderer.info.lights}, textures ${renderer.info.textures}, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

function pause() {

  if (paused) return;
  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  set_text(status, "spotlight: paused");
  render();
  whenShown("spotlight paused");

}

function resume() {

  if (!paused) return;
  paused = false;
  last = Date.now();
  renderer.setAnimationLoop(animate);
  showRunning(true);
  set_text(status, "spotlight: running");
  print("spotlight resumed");

}

// The pose the spec and reference/ draw: the light at TIME on the
// example's clock (its x cos(TIME) * 2.5, its z sin(TIME) * 2.5).
const TIME = 1.0;

function referencePose() {

  if (loaded < 4) { print("spotlight: not loaded yet to pose"); return; }
  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  elapsed = TIME * 3000;
  place(TIME);
  render();
  const r = renderer, want = r.info.frame;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`spotlight not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) {
      print(`spotlight pose time ${TIME} at ${W}x${H} shown: ${r.info.draws} draws, ${r.info.lights} lights, ${r.info.textures} textures, ${s.triangles} triangles, ${r.info.bytes} bytes`);
      set_text(status, `spotlight: the reference pose, time ${TIME}`);
    } else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);

}
