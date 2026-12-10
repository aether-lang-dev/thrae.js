// three.js's examples/webgl_loader_gltf_sheen.html as a sae page: the Khronos
// SheenChair (models/gltf/SheenChair.glb, loaded by three.js's own
// GLTFLoader: KHR_materials_sheen makes its fabric a MeshPhysicalMaterial
// with a sheen colour and roughness, KHR_texture_transform its maps' uv
// matrices), lit by its scene.environment alone, the RoomEnvironment's PMREM
// (PMREMGenerator.fromScene(new RoomEnvironment(), 0.04)), on a grey
// background, ACESFilmicToneMapping, damped OrbitControls round (0, 0.35,
// 0). Drawn through AeRenderer: the chair's meshes and maps are sent once,
// the environment's scene once (the GPU helper makes three.js's PMREM of
// it), and each frame the chair's draws, the fabric's with its sheen words
// (ae3d.batch version 13); sae's GPU helper (sae-gfx, ae3d in a process of
// its own) draws the fabric as three.js's meshphysical.glsl.js does
// (BRDF_Sheen, IBLSheenBRDF and their energy compensation); gfx.view shows
// the picture. The example's code is kept as it is, line for line where sae
// has the same thing; where it differs it says so. ./three-sae.js is
// sae-port/sheen/build.sh's bundle. MIT.
//
// Differences from the example:
// - The model comes by sae's http.get from the page's own origin (its bytes)
//   and goes to GLTFLoader.parse, which is what GLTFLoader.load does after
//   its fetch; the callback is the example's.
// - The chair's images are inside the GLB: GLTFLoader makes each a Blob and
//   an object URL for its TextureLoader. A page has neither: dom.js's Blob
//   is AeBlob, and GLTFLoader's `self` here has AeURL as its URL (a sae page
//   has `self` only in a Worker); AeTextureLoader takes the bytes from
//   there. GLTFLoader's TextureLoader is AeTextureLoader (sae has no
//   createImageBitmap); the GPU helper decodes the PNGs.
// - The chair's ambient occlusion maps read its second uv (glTF's
//   texCoord 1), which ae3d's meshes have not yet: AeRenderer leaves them
//   out with a warning, and reference/ref.html draws three.js's pictures
//   without them too (README).
// - PMREMGenerator is AePMREMGenerator: it keeps the RoomEnvironment scene
//   fromScene was given; AeRenderer sends it once for the GPU helper to make
//   the PMREM of.
// - No lil-gui: buttons instead. "Reference pose" puts the camera back where
//   the example starts it (controls.reset) with the fabric's sheen 1 (the
//   glTF's), "Sheen 0.5" and "Sheen 0" set the slider's sheen and hold the
//   pose too, for spec_sheen.ae and reference/ (the same pictures drawn by
//   three.js's WebGLRenderer).
// - The view follows the window as the other pages' do, and the renderer is
//   AeRenderer (no antialias: ae3d's canvas has none yet); the page times
//   its own JavaScript ("sheen js").
import * as THREE from "./three-sae.js";

const { text, set_text, btn, hstack } = ui;

// GLTFLoader's `self` (above).
(globalThis as any).self = { URL: THREE.AeURL };

// What the window keeps for sae's chrome and the buttons.
const KEEP_W = 24, KEEP_H = 140;
let W = 640, H = 400;

let camera: any, scene: any, renderer: any, controls: any, surface: any;
let fabric: any = null;

let status = 0;
hstack(() => {
  btn("Reference pose", () => referencePose(1));
  btn("Sheen 0.5", () => referencePose(0.5));
  btn("Sheen 0", () => referencePose(0));
  status = text("sheen: loading");
});

init();

function init() {

  camera = new THREE.PerspectiveCamera(45, W / H, 0.1, 20);
  camera.position.set(- 0.75, 0.7, 1.25);

  scene = new THREE.Scene();

  // model

  http.get('models/gltf/SheenChair.glb', (res: sae.HttpResponse) => {

    if (!res.ok) { print(`sheen: no model: ${res.error || res.status}`); set_text(status, "sheen: no model"); return; }
    const bytes = res.bytes();
    const t0 = performance.now();
    new THREE.GLTFLoader()
      .setPath('models/gltf/')
      .parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), 'models/gltf/', function (gltf: any) {

        const t1 = performance.now();
        scene.add(gltf.scene);

        const object = gltf.scene.getObjectByName('SheenChair_fabric');
        fabric = object;

        let meshes = 0, maps = 0;
        gltf.scene.traverse((o: any) => {
          if (!o.isMesh) return;
          meshes++;
          for (const m of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (o.material[m]) maps++;
        });
        const m = object.material;
        print(`sheen model: ${bytes.length} bytes, ${meshes} meshes, ${maps} maps, parsed by GLTFLoader in ${(t1 - t0).toFixed(1)} ms; the fabric a ${m.type}, sheen ${m.sheen}, sheenColor ${m.sheenColor.r.toFixed(3)}, ${m.sheenColor.g.toFixed(3)}, ${m.sheenColor.b.toFixed(3)}, sheenRoughness ${m.sheenRoughness}`);
        set_text(status, "sheen: running");

      }, (e: any) => print(`sheen: the model would not parse: ${e}`));

  });

  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.setAnimationLoop(animate);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;

  const environment = new THREE.RoomEnvironment();
  const pmremGenerator = new THREE.PMREMGenerator(renderer);

  scene.background = new THREE.Color(0xbbbbbb);
  scene.environment = pmremGenerator.fromScene(environment, 0.04).texture;

  surface = new THREE.AePointerSurface(W, H);
  controls = new THREE.OrbitControls(camera, surface);
  controls.enableDamping = true;
  controls.minDistance = 1;
  controls.maxDistance = 10;
  controls.target.set(0, 0.35, 0);
  controls.update();
  controls.saveState();
  controls.addEventListener('end', () => {
    const p = camera.position;
    print(`sheen camera at ${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)}`);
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
    print(`sheen view ${W}x${H}`);
  }, 150);

}

//

// The JavaScript's time a frame, in ms: controls.update and render (the
// scene's world matrices, the scene walked, the batch written and handed
// over), the last 60 frames'.
const spent: number[] = [];
function median(a: number[]) {
  const s = a.slice().sort((x, y) => x - y);
  return s[s.length >> 1];
}

let frames = 0;
function animate() {

  const t0 = performance.now();
  controls.update(); // required if damping enabled

  renderer.render(scene, camera);
  spent.push(performance.now() - t0);
  if (spent.length === 60) {
    print(`sheen js: ${median(spent).toFixed(2)} ms a frame (median of 60, ${renderer.info.draws} draws, ${renderer.info.bytes} bytes): controls.update and render`);
    spent.length = 0;
  }
  frames++;
  if (frames % 60 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`sheen frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, draws ${s.draws}, textures ${renderer.info.textures}, environments ${s.environments}, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

// `said` printed once the GPU helper has shown the frame just rendered (its
// pictures come a tick or more after each batch).
function whenShown(said: () => string) {
  const rr = renderer, want = rr.info.frame;
  const look = () => {
    const s = gfx.stats(rr.handle);
    if (s.error !== "") { print(`sheen not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) print(said());
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

// The pose the spec and reference/ draw: the camera where the example
// starts it (its damping settled: controls.reset), the fabric's sheen the
// slider's `sheen`.
function referencePose(sheen: number) {

  if (fabric === null) { print("sheen: no model yet"); return; }
  controls.reset();
  fabric.material.sheen = sheen;
  animate();
  whenShown(() => {
    const p = camera.position;
    set_text(status, `sheen: the reference pose, sheen ${sheen}`);
    return `sheen pose at ${W}x${H} shown: camera ${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)}; sheen ${sheen}; ${renderer.info.draws} draws, ${renderer.info.textures} textures, ${renderer.info.environments} environments`;
  });

}
