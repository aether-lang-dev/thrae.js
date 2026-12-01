// three.js's examples/webgl_shadowmap_pointlight.html as a sae page: two
// PointLights going round inside a box (MeshPhongMaterial, its back side),
// each in a striped cage (a Phong sphere, both sides, cut by an alpha map
// at alphaTest 0.5) casting its cube's PCF shadow, the stripes' shadows
// thrown on the walls and on the other cage; drawn through AeRenderer: sae's
// GPU helper (sae-gfx, ae3d in a process of its own) draws each light's
// cube shadow map, then the frame; gfx.view shows the picture, and a drag
// over it turns the camera and the wheel dollies it, through three.js's
// own OrbitControls. The example's code is kept as it is, line for line
// where sae has the same thing; where it differs it says so.
// ./three-sae.js is sae-port/pointlight/build.sh's bundle. MIT.
//
// Differences from the example:
// - The cages' alpha map is a DataTexture of the same 2 by 2 texels, not a
//   CanvasTexture: sae has no canvas to draw it on. Its rows go bottom
//   first (a DataTexture's flipY is false), so the white row, which the
//   canvas has at the bottom, is its first; its filters are the
//   CanvasTexture's (magnified to the nearest texel, mipmapped).
// - OrbitControls take an AePointerSurface (three-sae.js) for their
//   element: the view's drags and wheel steps (vg.on_drag, on_drag_end,
//   on_scroll) become the pointer and wheel events a browser would send.
//   Its state is saved once its target is set, so "Reference pose" puts the
//   camera back where the example starts it.
// - No Stats panel.
// - The view follows the window as the other pages' do, and the renderer
//   is AeRenderer (no antialias: ae3d's canvas has no multisampling yet).
// - The clock is the page's (performance.now() in the example), so "Pause"
//   and "Resume" (each greyed out while the other applies) stop the lights
//   where they are and carry on; "Reference pose" puts them at a fixed time
//   and the camera where it starts, and prints the pose and the view's size,
//   for spec_pointlight.ae and reference/ (the same pose drawn by three.js's
//   WebGLRenderer).
import * as THREE from "./three-sae.js";

const { text, set_text, set_enabled, btn, hstack } = ui;

// What the window keeps for sae's chrome and the buttons.
const KEEP_W = 24, KEEP_H = 190;
let W = 640, H = 360;

let camera: any, scene: any, renderer: any, controls: any, surface: any;
let pointLight: any, pointLight2: any;

let paused = false;
let elapsed = 0, last = Date.now();

let status = 0, pauseBtn = 0, resumeBtn = 0;
hstack(() => {
  pauseBtn = btn("Pause", () => pause());
  resumeBtn = btn("Resume", () => resume());
  btn("Reference pose", () => referencePose());
  status = text("pointlight: running");
});

function showRunning(running: boolean) {
  set_enabled(pauseBtn, running);
  set_enabled(resumeBtn, !running);
}
showRunning(true);

init();

function init() {

  camera = new THREE.PerspectiveCamera(45, W / H, 1, 1000);
  camera.position.set(0, 10, 40);

  scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0x111122, 3));

  // lights

  function createLight(color: number) {

    const intensity = 200;

    const light = new THREE.PointLight(color, intensity, 20);
    light.castShadow = true;
    light.shadow.bias = - 0.005; // reduces self-shadowing on double-sided objects
    light.shadow.mapSize.setScalar(128);
    light.shadow.radius = 10;

    let geometry = new THREE.SphereGeometry(0.3, 12, 6);
    let material = new THREE.MeshBasicMaterial({ color: color });
    material.color.multiplyScalar(intensity);
    let sphere = new THREE.Mesh(geometry, material);
    light.add(sphere);

    const texture = generateTexture();
    texture.magFilter = THREE.NearestFilter;
    texture.wrapT = THREE.RepeatWrapping;
    texture.wrapS = THREE.RepeatWrapping;
    texture.repeat.set(1, 4.5);

    geometry = new THREE.SphereGeometry(2, 32, 8);
    material = new THREE.MeshPhongMaterial({
      side: THREE.DoubleSide,
      alphaMap: texture,
      alphaTest: 0.5
    });

    sphere = new THREE.Mesh(geometry, material);
    sphere.castShadow = true;
    sphere.receiveShadow = true;
    light.add(sphere);

    return light;

  }

  pointLight = createLight(0x0088ff);
  scene.add(pointLight);

  pointLight2 = createLight(0xff8888);
  scene.add(pointLight2);
  //

  const geometry = new THREE.BoxGeometry(30, 30, 30);

  const material = new THREE.MeshPhongMaterial({
    color: 0xa0adaf,
    shininess: 10,
    specular: 0x111111,
    side: THREE.BackSide
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = 10;
  mesh.receiveShadow = true;
  scene.add(mesh);

  //

  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.setAnimationLoop(animate);
  renderer.shadowMap.enabled = true;
  // renderer.shadowMap.type = THREE.BasicShadowMap;

  surface = new THREE.AePointerSurface(W, H);
  controls = new THREE.OrbitControls(camera, surface);
  controls.target.set(0, 10, 0);
  controls.update();
  controls.saveState();
  controls.addEventListener('change', () => { if (paused) render(); });
  controls.addEventListener('end', () => {
    const p = camera.position;
    print(`pointlight camera at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}`);
  });

  //

  ui.on_resize(onWindowResize);

}

// The example's canvas, 2 by 2: its top row clear, its bottom row white
// (the alpha map reads green: 0, then 1), as a DataTexture, its first row
// the bottom.
function generateTexture() {

  const data = new Uint8Array([
    255, 255, 255, 255, 255, 255, 255, 255,
    0, 0, 0, 0, 0, 0, 0, 0
  ]);
  const texture = new THREE.DataTexture(data, 2, 2);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;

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
    print(`pointlight view ${W}x${H}`);
  }, 150);

}

// The example's animate, at `time` seconds on its clock.
function place(time: number) {

  pointLight.position.x = Math.sin(time * 0.6) * 9;
  pointLight.position.y = Math.sin(time * 0.7) * 9 + 6;
  pointLight.position.z = Math.sin(time * 0.8) * 9;

  pointLight.rotation.x = time;
  pointLight.rotation.z = time;

  time += 10000;

  pointLight2.position.x = Math.sin(time * 0.6) * 9;
  pointLight2.position.y = Math.sin(time * 0.7) * 9 + 6;
  pointLight2.position.z = Math.sin(time * 0.8) * 9;

  pointLight2.rotation.x = time;
  pointLight2.rotation.z = time;

}

function animate() {

  const now = Date.now();
  elapsed += now - last;
  last = now;
  place(elapsed * 0.001);

  render();

}

let frames = 0;
function render() {

  renderer.render(scene, camera);
  frames++;
  if (frames % 120 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`pointlight frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, triangles ${s.triangles}, draws ${s.draws}, lights ${renderer.info.lights}, textures ${renderer.info.textures}, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

// `said` printed once the GPU helper has shown the frame just rendered (its
// pictures come a tick or more after each batch).
function whenShown(said: string) {
  const r = renderer, want = r.info.frame;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`pointlight not drawn: ${s.error}`); return; }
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
  set_text(status, "pointlight: paused");
  render();
  whenShown("pointlight paused");

}

function resume() {

  if (!paused) return;
  paused = false;
  last = Date.now();
  renderer.setAnimationLoop(animate);
  showRunning(true);
  set_text(status, "pointlight: running");
  print("pointlight resumed");

}

// The pose the spec and reference/ draw: the lights at TIME seconds on the
// example's clock, the camera where the example starts it.
const TIME = 2.0;

function referencePose() {

  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  controls.reset();
  elapsed = TIME * 1000;
  place(TIME);
  render();
  const r = renderer, want = r.info.frame;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`pointlight not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) {
      print(`pointlight pose time ${TIME} at ${W}x${H} shown: ${r.info.draws} draws, ${r.info.lights} lights, ${r.info.textures} textures, ${s.triangles} triangles, ${r.info.bytes} bytes`);
      set_text(status, `pointlight: the reference pose, time ${TIME}`);
    } else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);

}
