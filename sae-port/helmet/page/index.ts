// three.js's examples/webgl_loader_gltf.html as a sae page: the Damaged
// Helmet (GLTFLoader: MeshStandardMaterial with its colour map, normal map,
// metalness and roughness map, ambient occlusion map and emissive map) lit
// by and set against royal_esplanade_2k.hdr.jpg, an Ultra HDR image
// (UltraHDRLoader) as scene.environment and scene.background,
// ACESFilmicToneMapping, the camera on OrbitControls with damping; drawn
// through AeRenderer: sae's GPU helper (sae-gfx, ae3d in a process of its
// own) decodes the Ultra HDR image, makes three.js's PMREM of it and the
// background's cube, and draws the helmet and the background; gfx.view
// shows the picture, and a drag over it turns the camera and the wheel
// dollies it. The example's code is kept as it is, line for line where sae
// has the same thing; where it differs it says so.
// ./three-sae.js is sae-port/helmet/build.sh's bundle. MIT.
//
// Differences from the example:
// - The model is this checkout's examples/models/gltf/DamagedHelmet (its
//   glTF, its .bin and its five JPEGs), not the Khronos sample index's
//   from the network; the model-picker GUI and the fetch of that index
//   are gone. The page loads the helmet when the HDR image has come, as
//   the example loads its first model then.
// - Its two files come by sae's http.get from the page's own origin and go
//   to GLTFLoader.parse as one GLB (the glTF's JSON with its buffer as the
//   binary chunk): GLTFLoader.load fetches with fetch(), which sae pages
//   have not. Its images come through GLTFLoader's TextureLoader, which is
//   AeTextureLoader here (sae has no createImageBitmap); the GPU helper
//   decodes them.
// - UltraHDRLoader is AeUltraHDRLoader: three.js's loader's parse on the
//   page's engine, the two JPEGs decoded and the light worked out by the
//   GPU helper as the loader works it out (the loader's own loop wants
//   createImageBitmap and a canvas, which sae has not; README, "The Ultra
//   HDR image on QuickJS").
// - GLTFLoader reads `self.URL` as it loads an image (for one inside a
//   GLB's buffer, which this model has not); a sae page has `self` only in
//   a Worker, so the page sets it to globalThis.
// - No renderer.compileAsync: AeRenderer compiles nothing on the page.
// - The backgroundBlurriness slider (the example's lil-gui panel's second
//   control) is sae's slider, 0 to 100 hundredths.
// - The view follows the window as the other pages' do, and the renderer
//   is AeRenderer (no antialias: ae3d's canvas has no multisampling yet).
// - OrbitControls take an AePointerSurface (three-sae.js) for their
//   element; its state is saved once fitCameraToSelection has placed the
//   camera, so "Reference pose" puts it back there (and the blurriness to
//   0) and prints the pose and the view's size, for spec_helmet.ae and
//   reference/ (the same pose drawn by three.js's WebGLRenderer).
// - No THREE.Timer: the example only reads it for an AnimationMixer, which
//   the helmet has no animations for.
import * as THREE from "./three-sae.js";

const { text, set_text, btn, hstack, slider, set_slider } = ui;

// GLTFLoader's `self` (above).
if ((globalThis as any).self === undefined) (globalThis as any).self = globalThis;

// What the window keeps for sae's chrome and the buttons.
const KEEP_W = 24, KEEP_H = 190;
let W = 640, H = 360;

let camera: any, scene: any, renderer: any, controls: any, surface: any;
let currentModel: any = null;
let modelFrame = 0, modelAt = 0, firstShown = false;
let blurSlider = 0;

let status = 0;
hstack(() => {
  btn("Reference pose", () => referencePose());
  text("backgroundBlurriness");
  blurSlider = slider(0, 100, 0, (v: number) => setBlurriness(v / 100));
  status = text("helmet: loading");
});

init();

function init() {

  camera = new THREE.PerspectiveCamera(45, W / H, 0.25, 20);
  camera.position.set(- 1.8, 0.6, 2.7);

  scene = new THREE.Scene();

  new THREE.UltraHDRLoader()
    .setPath('textures/equirectangular/')
    .load('royal_esplanade_2k.hdr.jpg', function (texture: any, texData: any) {

      texture.mapping = THREE.EquirectangularReflectionMapping;

      scene.background = texture;
      scene.environment = texture;

      print(`helmet hdr: ${texture.image.width}x${texture.image.height}, parsed in ${texData.aeParseMs} ms`);
      set_text(status, "helmet: the HDR image, loading the model");

      render();

      // model

      loadModel();

    });

  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.setAnimationLoop(render);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  surface = new THREE.AePointerSurface(W, H);
  controls = new THREE.OrbitControls(camera, surface);
  controls.enableDamping = true;
  controls.minDistance = 2;
  controls.maxDistance = 10;
  controls.target.set(0, 0, - 0.2);
  controls.update();
  controls.addEventListener('end', () => {
    const p = camera.position;
    print(`helmet camera at ${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)}`);
  });

  ui.on_resize(onWindowResize);

}

// The glTF and its buffer as one GLB: its JSON (the buffer's uri gone, so
// GLTFLoader reads the binary chunk) and the buffer, each padded to four
// bytes.
function glb(json: string, bin: Uint8Array) {

  const doc = JSON.parse(json);
  delete doc.buffers[0].uri;
  const text = new TextEncoder().encode(JSON.stringify(doc));
  const jl = (text.length + 3) & ~3, bl = (bin.length + 3) & ~3;
  const out = new Uint8Array(12 + 8 + jl + 8 + bl);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, out.length, true);
  view.setUint32(12, jl, true); view.setUint32(16, 0x4e4f534a, true);
  out.fill(0x20, 20, 20 + jl); out.set(text, 20);
  view.setUint32(20 + jl, bl, true); view.setUint32(24 + jl, 0x004e4942, true);
  out.set(bin, 28 + jl);
  return out.buffer;

}

function loadModel() {

  const path = 'models/gltf/DamagedHelmet/glTF/';
  http.get(path + 'DamagedHelmet.gltf', (res: sae.HttpResponse) => {

    if (!res.ok) { print(`helmet: no model: ${res.error || res.status}`); set_text(status, "helmet: no model"); return; }
    const json = res.text;
    http.get(path + 'DamagedHelmet.bin', (bres: sae.HttpResponse) => {

      if (!bres.ok) { print(`helmet: no buffer: ${bres.error || bres.status}`); set_text(status, "helmet: no model"); return; }
      const loader = new THREE.GLTFLoader();
      loader.parse(glb(json, bres.bytes()), path, function (gltf: any) {

        currentModel = gltf.scene;

        scene.add(currentModel);

        fitCameraToSelection(camera, controls, currentModel);
        controls.saveState();
        modelFrame = renderer.info.frame + 1;
        modelAt = Date.now();

        let maps = 0;
        currentModel.traverse((o: any) => {
          if (o.isMesh) for (const m of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (o.material[m]) maps++;
        });
        print(`helmet model: ${maps} maps`);
        set_text(status, "helmet: running");

      }, (e: any) => print(`helmet: the model would not parse: ${e}`));

    });

  });

}

function fitCameraToSelection(camera: any, controls: any, selection: any, fitOffset = 1.3) {

  const box = new THREE.Box3();
  box.setFromObject(selection);

  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  const maxSize = Math.max(size.x, size.y, size.z);
  const fitHeightDistance = maxSize / (2 * Math.tan(Math.PI * camera.fov / 360));
  const distance = fitOffset * fitHeightDistance;

  const direction = controls.target.clone().sub(camera.position).normalize().multiplyScalar(distance);

  controls.maxDistance = distance * 10;
  controls.minDistance = distance / 10;
  controls.target.copy(center);

  camera.near = distance / 100;
  camera.far = distance * 100;
  camera.updateProjectionMatrix();

  camera.position.copy(controls.target).sub(direction);

  controls.update();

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
    // A new size is a new gfx scene: its images decoded and its
    // environments made again before its first picture.
    if (modelFrame > 0) { modelFrame = renderer.info.frame + 1; modelAt = Date.now(); firstShown = false; }
    showRenderer();
    print(`helmet view ${W}x${H}`);
  }, 150);

}

let frames = 0;
function render() {

  controls.update();

  renderer.render(scene, camera);
  frames++;
  // The first picture with the helmet in it, at each size: the GPU helper
  // has decoded the images and made the environments.
  if (!firstShown && modelFrame > 0) {
    const s = gfx.stats(renderer.handle);
    if (s.picture_frame >= modelFrame) {
      firstShown = true;
      print(`helmet first picture at ${W}x${H}: ${Date.now() - modelAt} ms after the model or the new size, drawn in ${s.draw_ms} ms`);
    }
  }
  if (frames % 60 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`helmet frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, triangles ${s.triangles}, draws ${s.draws}, environments ${s.environments}, background ${renderer.info.background ? "an environment" : "none"}, textures ${renderer.info.textures}, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

// `said` printed once the GPU helper has shown the frame just rendered (its
// pictures come a tick or more after each batch).
function whenShown(said: () => string) {
  const r = renderer, want = r.info.frame;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`helmet not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) print(said());
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

function setBlurriness(b: number) {

  scene.backgroundBlurriness = b;
  render();
  whenShown(() => `helmet blurriness ${b} shown`);

}

// The pose the spec and reference/ draw: the camera where
// fitCameraToSelection put it, the background unblurred.
function referencePose() {

  if (currentModel === null) { print("helmet: no model yet"); return; }
  controls.reset();
  scene.backgroundBlurriness = 0;
  set_slider(blurSlider, 0);
  render();
  const p = camera.position;
  whenShown(() => {
    set_text(status, "helmet: the reference pose");
    return `helmet pose at ${W}x${H} shown: camera ${p.x.toFixed(4)}, ${p.y.toFixed(4)}, ${p.z.toFixed(4)}; ${renderer.info.draws} draws, ${renderer.info.textures} textures, ${renderer.info.environments} environments, background ${renderer.info.background ? "an environment" : "none"}`;
  });

}
