// three.js's examples/webgl_materials_cubemap.html as a sae page: Walt's
// head three times (examples/models/obj/walt/WaltHead.obj, loaded by the
// examples' own OBJLoader), each a MeshLambertMaterial with an envMap, the
// SwedishRoyalCastle cube texture (CubeTextureLoader, six JPEGs): white,
// reflecting it (CubeReflectionMapping, combine MultiplyOperation,
// reflectivity 1: the defaults); yellow, refracting it (a second cube
// texture of the same files, CubeRefractionMapping, refractionRatio 0.95);
// orange, reflecting it mixed in at 0.3 (MixOperation); under an
// AmbientLight and a PointLight at the origin, the reflecting cube as the
// scene's background; the camera on three.js's own OrbitControls (no zoom,
// no pan). Drawn through AeRenderer: the head's mesh is sent once, each
// cube texture once, and every frame three draws, each naming a plain cube
// of its envMap with its mapping, combine, reflectivity and refractionRatio
// (ae3d.batch version 11); sae's GPU helper (sae-gfx, ae3d in a process of
// its own) decodes the faces and mixes each head's light with its cube as
// three.js's envmap_fragment does; gfx.view shows the picture. The
// example's code is kept as it is, line for line where sae has the same
// thing; where it differs it says so. ./three-sae.js is
// sae-port/cubemap/build.sh's bundle. MIT.
//
// Differences from the example:
// - CubeTextureLoader is AeCubeTextureLoader: the six files' bytes by sae's
//   http from the page's own origin (textures/cube/SwedishRoyalCastle, this
//   checkout's examples' copy), decoded by the GPU helper.
// - The model's text comes by sae's http.get from the page's own origin
//   (res.text) and goes to OBJLoader.parse, which is what OBJLoader.load
//   does after its fetch; the callback is the example's.
// - OrbitControls take an AePointerSurface (three-sae.js) for their
//   element: the view's drags become pointer events.
// - "Reference pose" puts the camera back where the example starts it
//   (controls.reset) and the orange head's combine back to MixOperation,
//   and prints the pose and the view's size, for spec_cubemap.ae and
//   reference/ (the same pose drawn by three.js's WebGLRenderer). "Mix",
//   "Add" and "Multiply" set the orange head's combine (the example has
//   Mix only; Add and Multiply show the other two ways envmap_fragment
//   combines, held to their own pictures).
// - No Stats panel; the page times its own JavaScript: the model's parse,
//   once, and renderer.render a frame ("cubemap js").
// - The view follows the window as the other pages' do, and the renderer is
//   AeRenderer (no antialias: ae3d's canvas has no multisampling yet).
import * as THREE from "./three-sae.js";

const { text, set_text, btn, hstack } = ui;

// What the window keeps for sae's chrome and the buttons.
const KEEP_W = 24, KEEP_H = 140;
let W = 640, H = 400;

let camera: any, scene: any, renderer: any, controls: any, surface: any;

let pointLight: any;

let cubeMaterial3: any;

let status = 0;
hstack(() => {
  btn("Reference pose", () => referencePose());
  btn("Mix", () => combine("mix", THREE.MixOperation));
  btn("Add", () => combine("add", THREE.AddOperation));
  btn("Multiply", () => combine("multiply", THREE.MultiplyOperation));
  status = text("cubemap: loading");
});

init();

function init() {

  camera = new THREE.PerspectiveCamera(50, W / H, 0.1, 100);
  camera.position.z = 13;

  //cubemap
  const path = 'textures/cube/SwedishRoyalCastle/';
  const format = '.jpg';
  const urls = [
    path + 'px' + format, path + 'nx' + format,
    path + 'py' + format, path + 'ny' + format,
    path + 'pz' + format, path + 'nz' + format
  ];

  let cubes = 0;
  const loaded = (t: any) => {
    print(`cubemap cube texture: six faces, ${t.images[0].width}x${t.images[0].height}`);
    if (++cubes === 2) print("cubemap cube textures: both");
  };
  const reflectionCube = new THREE.CubeTextureLoader().load(urls, loaded);
  const refractionCube = new THREE.CubeTextureLoader().load(urls, loaded);
  refractionCube.mapping = THREE.CubeRefractionMapping;

  scene = new THREE.Scene();
  scene.background = reflectionCube;

  //lights
  const ambient = new THREE.AmbientLight(0xffffff, 3);
  scene.add(ambient);

  pointLight = new THREE.PointLight(0xffffff, 200);
  scene.add(pointLight);

  //materials
  cubeMaterial3 = new THREE.MeshLambertMaterial({ color: 0xffaa00, envMap: reflectionCube, combine: THREE.MixOperation, reflectivity: 0.3 });
  const cubeMaterial2 = new THREE.MeshLambertMaterial({ color: 0xfff700, envMap: refractionCube, refractionRatio: 0.95 });
  const cubeMaterial1 = new THREE.MeshLambertMaterial({ color: 0xffffff, envMap: reflectionCube });

  //models
  http.get("models/obj/walt/WaltHead.obj", (res: sae.HttpResponse) => {

    if (!res.ok) { print(`cubemap model: ${res.error || res.status}`); return; }
    const t0 = performance.now();
    const object = new THREE.OBJLoader().parse(res.text);
    const t1 = performance.now();

    const head = object.children[0];
    head.scale.setScalar(0.1);
    head.position.y = - 3;
    head.material = cubeMaterial1;

    const head2 = head.clone();
    head2.position.x = - 6;
    head2.material = cubeMaterial2;

    const head3 = head.clone();
    head3.position.x = 6;
    head3.material = cubeMaterial3;

    scene.add(head, head2, head3);

    print(`cubemap model: ${res.text.length} bytes, ${head.geometry.attributes.position.count} vertices, parsed by OBJLoader in ${(t1 - t0).toFixed(1)} ms`);
    set_text(status, "cubemap: running");

  });

  //renderer
  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.setAnimationLoop(animate);

  //controls
  surface = new THREE.AePointerSurface(W, H);
  controls = new THREE.OrbitControls(camera, surface);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.minPolarAngle = Math.PI / 4;
  controls.maxPolarAngle = Math.PI / 1.5;
  controls.saveState();
  controls.addEventListener('end', () => {
    const p = camera.position;
    print(`cubemap camera at ${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)}`);
  });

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
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    renderer.setSize(W, H);
    surface.setSize(W, H);
    showRenderer();
    print(`cubemap view ${W}x${H}`);
  }, 150);

}

//

// The JavaScript's time a frame, in ms: renderer.render (the scene's world
// matrices, the scene walked, the batch written and handed over), the last
// 60 frames'.
const spent: number[] = [];
function median(a: number[]) {
  const s = a.slice().sort((x, y) => x - y);
  return s[s.length >> 1];
}

function animate() {

  const t0 = performance.now();
  render();
  spent.push(performance.now() - t0);
  if (spent.length === 60) {
    print(`cubemap js: ${median(spent).toFixed(2)} ms a frame (median of 60, ${renderer.info.draws} draws, ${renderer.info.bytes} bytes): render`);
    spent.length = 0;
  }

}

let frames = 0;
function render() {

  renderer.render(scene, camera);
  frames++;
  if (frames % 60 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`cubemap frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, draws ${s.draws}, textures ${renderer.info.textures}, environments ${s.environments}, background ${renderer.info.background ? "an environment" : "none"}, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

// `said` printed once the GPU helper has shown the frame just rendered (its
// pictures come a tick or more after each batch).
function whenShown(said: () => string) {
  const r = renderer, want = r.info.frame;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`cubemap not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) print(said());
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

const COMBINES = ["multiply", "mix", "add"];

// The orange head's combine: the example's MixOperation, or the other two.
function combine(name: string, op: number) {
  cubeMaterial3.combine = op;
  cubeMaterial3.needsUpdate = true;   // as WebGLRenderer needs it (a define); AeRenderer reads combine each frame
  render();
  whenShown(() => `cubemap combine ${name} shown`);
}

// The pose the spec and reference/ draw: the camera where the example
// starts it, the example's materials.
function referencePose() {

  controls.reset();
  cubeMaterial3.combine = THREE.MixOperation;
  cubeMaterial3.needsUpdate = true;
  render();
  whenShown(() => {
    const p = camera.position;
    set_text(status, "cubemap: the reference pose");
    return `cubemap pose at ${W}x${H} shown: camera ${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)}; ${renderer.info.draws} draws, ${renderer.info.textures} textures, ${renderer.info.environments} environments, background ${renderer.info.background ? "an environment" : "none"}, orange ${COMBINES[cubeMaterial3.combine]}`;
  });

}
