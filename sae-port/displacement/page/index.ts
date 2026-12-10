// three.js's examples/webgl_materials_displacementmap.html as a sae page:
// the ninja head (examples/models/obj/ninja/ninjaHead_Low.obj, loaded by the
// examples' own OBJLoader, centred, 25 times its size) in one
// MeshStandardMaterial (metalness 1, roughness 0.4, both sides) with a
// normal map (its scale (1, -1)), an ambient occlusion map, a displacement
// map (scale 2.436143, bias -0.428408: the original model's) and an envMap,
// the SwedishRoyalCastle cube texture; seen by an OrthographicCamera on
// three.js's own OrbitControls (no zoom, damped), under an AmbientLight of
// intensity 0 and three PointLights: red, circling the head; pink, on the
// camera; blue, still. Drawn through AeRenderer: the head's mesh is sent
// once, its three maps and the cube texture once, and every frame one draw
// naming its displacement map with its scale and bias (ae3d.batch version
// 12) and its envMap's PMREM (version 9); sae's GPU helper (sae-gfx, ae3d
// in a process of its own) moves each vertex along its normal by the map
// as three.js's displacementmap_vertex does and lights it as three.js's
// physical model does; gfx.view shows the picture. The example's code is
// kept as it is, line for line where sae has the same thing; where it
// differs it says so. ./three-sae.js is sae-port/displacement/build.sh's
// bundle. MIT.
//
// Differences from the example:
// - TextureLoader and CubeTextureLoader are AeTextureLoader and
//   AeCubeTextureLoader: the files' bytes by sae's http from the page's own
//   origin (models/obj/ninja and textures/cube/SwedishRoyalCastle, this
//   checkout's examples' copies), decoded by the GPU helper.
// - The model's text comes by sae's http.get from the page's own origin
//   (res.text) and goes to OBJLoader.parse, which is what OBJLoader.load
//   does after its fetch; the callback is the example's.
// - OrbitControls take an AePointerSurface (three-sae.js) for their
//   element: the view's drags become pointer events.
// - No lil-gui: buttons instead. "Reference pose" puts the camera back where
//   the example starts it (controls.reset), the example's settings back, and
//   holds the red light where the example's first frame has it (r = 0);
//   "Displacement 1" and "Displacement 3" set displacementScale (the
//   slider's 0 to 3) and hold it too, for spec_displacement.ae and
//   reference/ (the same pictures drawn by three.js's WebGLRenderer); "Run"
//   lets the red light go round again.
// - No Stats panel; the page times its own JavaScript: the model's parse,
//   once, and renderer.render a frame ("displacement js").
// - The view follows the window as the other pages' do, and the renderer is
//   AeRenderer (no antialias: ae3d's canvas has none yet).
import * as THREE from "./three-sae.js";

const { text, set_text, btn, hstack } = ui;

// What the window keeps for sae's chrome and the buttons.
const KEEP_W = 24, KEEP_H = 140;
let W = 640, H = 400;

let camera: any, scene: any, renderer: any, controls: any, surface: any;

const settings = {
  metalness: 1.0,
  roughness: 0.4,
  ambientIntensity: 0,
  aoMapIntensity: 1.0,
  envMapIntensity: 1.0,
  displacementScale: 2.436143, // from original model
  normalScale: 1.0
};

let mesh: any, material: any;

let pointLight: any, ambientLight: any;

const height = 500; // of camera frustum

let r = 0.0;
let held = false;   // the red light held at r (the reference poses)

let status = 0;
hstack(() => {
  btn("Reference pose", () => referencePose(settings.displacementScale));
  btn("Displacement 1", () => referencePose(1));
  btn("Displacement 3", () => referencePose(3));
  btn("Run", () => { held = false; set_text(status, "displacement: running"); });
  status = text("displacement: loading");
});

init();

function init() {

  //

  scene = new THREE.Scene();

  const aspect = W / H;
  camera = new THREE.OrthographicCamera(- height * aspect, height * aspect, height, - height, 1, 10000);
  camera.position.z = 1500;
  scene.add(camera);

  //renderer
  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.setAnimationLoop(animate);

  surface = new THREE.AePointerSurface(W, H);
  controls = new THREE.OrbitControls(camera, surface);
  controls.enableZoom = false;
  controls.enableDamping = true;
  controls.addEventListener('end', () => {
    const p = camera.position;
    print(`displacement camera at ${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)}`);
  });

  // lights

  ambientLight = new THREE.AmbientLight(0xffffff, settings.ambientIntensity);
  scene.add(ambientLight);

  pointLight = new THREE.PointLight(0xff0000, 1.5, 0, 0);
  pointLight.position.z = 2500;
  scene.add(pointLight);

  const pointLight2 = new THREE.PointLight(0xff6666, 3, 0, 0);
  camera.add(pointLight2);

  const pointLight3 = new THREE.PointLight(0x0000ff, 1.5, 0, 0);
  pointLight3.position.x = - 1000;
  pointLight3.position.z = 1000;
  scene.add(pointLight3);

  // env map

  const path = 'textures/cube/SwedishRoyalCastle/';
  const format = '.jpg';
  const urls = [
    path + 'px' + format, path + 'nx' + format,
    path + 'py' + format, path + 'ny' + format,
    path + 'pz' + format, path + 'nz' + format
  ];

  const reflectionCube = new THREE.CubeTextureLoader().load(urls, (t: any) => {
    print(`displacement cube texture: six faces, ${t.images[0].width}x${t.images[0].height}`);
  });

  // textures

  let maps = 0;
  const loaded = () => { if (++maps === 3) print("displacement maps: all three"); };
  const textureLoader = new THREE.TextureLoader();
  const normalMap = textureLoader.load('models/obj/ninja/normal.png', loaded);
  const aoMap = textureLoader.load('models/obj/ninja/ao.jpg', loaded);
  const displacementMap = textureLoader.load('models/obj/ninja/displacement.jpg', loaded);

  // material

  material = new THREE.MeshStandardMaterial({

    color: 0xc1c1c1,
    roughness: settings.roughness,
    metalness: settings.metalness,

    normalMap: normalMap,
    normalScale: new THREE.Vector2(1, - 1), // why does the normal map require negation in this case?

    aoMap: aoMap,
    aoMapIntensity: 1,

    displacementMap: displacementMap,
    displacementScale: settings.displacementScale,
    displacementBias: - 0.428408, // from original model

    envMap: reflectionCube,
    envMapIntensity: settings.envMapIntensity,

    side: THREE.DoubleSide

  });

  //

  http.get("models/obj/ninja/ninjaHead_Low.obj", (res: sae.HttpResponse) => {

    if (!res.ok) { print(`displacement model: ${res.error || res.status}`); return; }
    const t0 = performance.now();
    const group = new THREE.OBJLoader().parse(res.text);
    const t1 = performance.now();

    const geometry = group.children[0].geometry;
    geometry.center();

    mesh = new THREE.Mesh(geometry, material);
    mesh.scale.multiplyScalar(25);
    scene.add(mesh);

    print(`displacement model: ${res.text.length} bytes, ${geometry.attributes.position.count} vertices, parsed by OBJLoader in ${(t1 - t0).toFixed(1)} ms`);
    set_text(status, "displacement: running");

  });

  controls.saveState();

  ui.on_resize(onWindowResize);

}

// The picture, at the renderer's size, in one vg.scene, its drags the
// controls'; a new size is a new gfx scene (AeRenderer.setSize) shown in
// the same place.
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
    const aspect = W / H;

    camera.left = - height * aspect;
    camera.right = height * aspect;
    camera.top = height;
    camera.bottom = - height;

    camera.updateProjectionMatrix();

    renderer.setSize(W, H);
    surface.setSize(W, H);
    showRenderer();
    print(`displacement view ${W}x${H}`);
  }, 150);

}

//

// The JavaScript's time a frame, in ms: controls.update and render (the
// light moved, the scene's world matrices, the scene walked, the batch
// written and handed over), the last 60 frames'.
const spent: number[] = [];
function median(a: number[]) {
  const s = a.slice().sort((x, y) => x - y);
  return s[s.length >> 1];
}

function animate() {

  const t0 = performance.now();
  controls.update();

  render();
  spent.push(performance.now() - t0);
  if (spent.length === 60) {
    print(`displacement js: ${median(spent).toFixed(2)} ms a frame (median of 60, ${renderer.info.draws} draws, ${renderer.info.bytes} bytes): controls.update and render`);
    spent.length = 0;
  }

}

let frames = 0;
function render() {

  pointLight.position.x = 2500 * Math.cos(r);
  pointLight.position.z = 2500 * Math.sin(r);

  if (!held) r += 0.01;

  renderer.render(scene, camera);
  frames++;
  if (frames % 60 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`displacement frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, draws ${s.draws}, textures ${renderer.info.textures}, environments ${s.environments}, background ${renderer.info.background ? "an environment" : "none"}, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

// `said` printed once the GPU helper has shown the frame just rendered (its
// pictures come a tick or more after each batch).
function whenShown(said: () => string) {
  const rr = renderer, want = rr.info.frame;
  const look = () => {
    const s = gfx.stats(rr.handle);
    if (s.error !== "") { print(`displacement not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) print(said());
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

// The pose the spec and reference/ draw: the camera where the example
// starts it, the example's settings but for the displacement's scale, the
// red light held where the example's first frame has it.
function referencePose(scale: number) {

  if (mesh === undefined) { print("displacement: no model yet"); return; }
  controls.reset();
  material.metalness = settings.metalness;
  material.roughness = settings.roughness;
  material.aoMapIntensity = settings.aoMapIntensity;
  ambientLight.intensity = settings.ambientIntensity;
  material.envMapIntensity = settings.envMapIntensity;
  material.normalScale.set(1, - 1).multiplyScalar(settings.normalScale);
  material.displacementScale = scale;
  r = 0;
  held = true;
  render();
  whenShown(() => {
    const p = camera.position;
    set_text(status, `displacement: the reference pose, displacementScale ${scale}`);
    return `displacement pose at ${W}x${H} shown: camera ${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)}; ${renderer.info.draws} draws, ${renderer.info.textures} textures, ${renderer.info.environments} environments, background ${renderer.info.background ? "an environment" : "none"}, displacementScale ${scale}`;
  });

}
