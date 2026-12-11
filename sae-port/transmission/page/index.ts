// three.js's examples/webgl_materials_physical_transmission.html as a sae
// page: a glass sphere (SphereGeometry 20, 64 by 32) in a
// MeshPhysicalMaterial with transmission 1 (white, metalness 0, roughness
// 0, ior 1.5, thickness 0: the GUI's 0.01 reaches it only when moved,
// specularIntensity 1, double sided and transparent, an alpha map of
// stripes from the example's 2-pixel canvas),
// over royal_esplanade_2k.hdr.jpg (an Ultra HDR image, UltraHDRLoader's),
// which is the background and the material's own envMap;
// ACESFilmicToneMapping; OrbitControls. Drawn through AeRenderer: the
// sphere's mesh, the stripes' pixels and the image are sent once, and each
// frame one draw, its transmission words in its physical words (ae3d.batch
// version 13); sae's GPU helper (sae-gfx, ae3d in a process of its own)
// makes the image's PMREM (the envMap, as WebGLCubeUVMaps makes it) and the
// background's plain cube, draws three.js's transmission target (the
// background, then the sphere's back faces through it) and the sphere
// through that, as meshphysical.glsl.js's transmission does; gfx.view shows
// the picture. The example's code is kept as it is, line for line where sae
// has the same thing; where it differs it says so. ./three-sae.js is
// sae-port/transmission/build.sh's bundle. MIT.
//
// Differences from the example:
// - UltraHDRLoader is AeUltraHDRLoader (the file by sae's http, the loader's
//   own parse; the two JPEGs decoded and the light worked out by the GPU
//   helper).
// - generateTexture's canvas is an AeCanvas (dom.js's document), the 2D
//   canvas's stand-in: two white pixels over two transparent ones, the same
//   bytes a browser's canvas holds.
// - OrbitControls take an AePointerSurface (three-sae.js) for their
//   element: the view's drags become pointer events.
// - No lil-gui panel; buttons: "Reference pose" (the camera back where the
//   example starts it, the example's parameters), "Thick" (thickness 5, the
//   GUI's most, and ior 2), "Rough" (roughness 0.4), "Tinted" (colour
//   0xff9966, transmission 0.6, opacity 0.7, specularColor 0x66ccff), for
//   spec_transmission.ae and reference/ (the same pictures drawn by
//   three.js's WebGLRenderer). transmissionResolutionScale stays 1
//   (AeRenderer warns at any other).
// - It renders every frame (the example renders when the controls change),
//   so that its JavaScript is timed a frame ("transmission js").
// - The view follows the window as the other pages' do, and the renderer is
//   AeRenderer (no antialias: ae3d's canvas has none yet; three.js's
//   transmission target is multisampled whatever the renderer's antialias,
//   ae3d's is not: README).
import * as THREE from "./three-sae.js";

const { text, set_text, btn, hstack } = ui;
const document = THREE.document;

// What the window keeps for sae's chrome and the buttons.
const KEEP_W = 24, KEEP_H = 140;
let W = 640, H = 400;

let surface: any;

const params = {
  color: 0xffffff,
  transmission: 1,
  opacity: 1,
  metalness: 0,
  roughness: 0,
  ior: 1.5,
  thickness: 0.01,
  specularIntensity: 1,
  specularColor: 0xffffff,
  envMapIntensity: 1,
  lightIntensity: 1,
  exposure: 1,
  transmissionResolutionScale: 1
};

let camera: any, scene: any, renderer: any;

let mesh: any, controls: any, material: any;

let status = 0;
hstack(() => {
  btn("Reference pose", () => referencePose("pose"));
  btn("Thick", () => referencePose("thick"));
  btn("Rough", () => referencePose("rough"));
  btn("Tinted", () => referencePose("tinted"));
  status = text("transmission: loading");
});

const hdrEquirect = new THREE.UltraHDRLoader()
  .setPath('textures/equirectangular/')
  .load('royal_esplanade_2k.hdr.jpg', function (texture: any, texData: any) {

    hdrEquirect.mapping = THREE.EquirectangularReflectionMapping;

    print(`transmission hdr: ${texture.image.width}x${texture.image.height}, parsed in ${texData.aeParseMs} ms`);
    init();
    render();

  });

function init() {

  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.shadowMap.enabled = true;

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = params.exposure;


  scene = new THREE.Scene();

  camera = new THREE.PerspectiveCamera(40, W / H, 1, 2000);
  camera.position.set(0, 0, 120);

  //

  scene.background = hdrEquirect;

  //

  const geometry = new THREE.SphereGeometry(20, 64, 32);

  const texture = new THREE.CanvasTexture(generateTexture());
  texture.magFilter = THREE.NearestFilter;
  texture.wrapT = THREE.RepeatWrapping;
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.set(1, 3.5);

  material = new THREE.MeshPhysicalMaterial({
    color: params.color,
    metalness: params.metalness,
    roughness: params.roughness,
    ior: params.ior,
    alphaMap: texture,
    envMap: hdrEquirect,
    envMapIntensity: params.envMapIntensity,
    transmission: params.transmission, // use material.transmission for glass materials
    specularIntensity: params.specularIntensity,
    specularColor: params.specularColor,
    opacity: params.opacity,
    side: THREE.DoubleSide,
    transparent: true
  });

  mesh = new THREE.Mesh(geometry, material);
  scene.add(mesh);

  //

  surface = new THREE.AePointerSurface(W, H);
  controls = new THREE.OrbitControls(camera, surface);
  controls.addEventListener('change', render); // use if there is no animation loop
  controls.minDistance = 10;
  controls.maxDistance = 150;
  controls.addEventListener('end', () => {
    const p = camera.position;
    print(`transmission camera at ${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)}`);
  });
  controls.saveState();

  ui.on_resize(onWindowResize);
  showRenderer();
  renderer.setAnimationLoop(animate);

  print(`transmission sphere: ${geometry.attributes.position.count} vertices, transmission ${material.transmission}, the stripes ${texture.image.width}x${texture.image.height}`);
  set_text(status, "transmission: running");

}

// The picture, at the renderer's size, in one vg.scene, its drags the
// controls'; a new size is a new gfx scene (AeRenderer.setSize) shown in
// the same place.
function viewBody() {
  if (!renderer) return;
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
    render();
    print(`transmission view ${W}x${H}`);
  }, 150);

}

//

function generateTexture() {

  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 2;

  const context = canvas.getContext('2d');
  context.fillStyle = 'white';
  context.fillRect(0, 1, 2, 1);

  return canvas;

}

// The JavaScript's time a frame, in ms: render (the scene's world matrices,
// the scene walked, the batch written and handed over), the last 60
// frames'.
const spent: number[] = [];
function median(a: number[]) {
  const s = a.slice().sort((x, y) => x - y);
  return s[s.length >> 1];
}

let frames = 0;
function animate() {

  const t0 = performance.now();
  render();
  spent.push(performance.now() - t0);
  if (spent.length === 60) {
    print(`transmission js: ${median(spent).toFixed(2)} ms a frame (median of 60, ${renderer.info.draws} draws, ${renderer.info.bytes} bytes): render`);
    spent.length = 0;
  }
  frames++;
  if (frames % 60 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`transmission frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, draws ${s.draws}, textures ${renderer.info.textures}, environments ${s.environments}, background ${renderer.info.background ? "an environment" : "none"}, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

function render() {

  if (!renderer) return;
  renderer.render(scene, camera);

}

// `said` printed once the GPU helper has shown the frame just rendered (its
// pictures come a tick or more after each batch).
function whenShown(said: () => string) {
  const rr = renderer, want = rr.info.frame;
  const look = () => {
    const s = gfx.stats(rr.handle);
    if (s.error !== "") { print(`transmission not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) print(said());
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

// The poses the spec and reference/ draw: the camera where the example
// starts it, the example's parameters, and as `which` says (reference/ref.html
// sets the same).
const POSES: any = {
  pose: {},
  thick: { thickness: 5, ior: 2 },
  rough: { roughness: 0.4 },
  tinted: { color: 0xff9966, transmission: 0.6, opacity: 0.7, specularColor: 0x66ccff }
};

function referencePose(which: string) {

  if (!mesh) { print("transmission: no sphere yet"); return; }
  controls.reset();
  // The example's material starts at thickness 0 (MeshPhysicalMaterial's
  // own: params.thickness, 0.01, reaches it only when its GUI moves it).
  const p = Object.assign({}, params, { thickness: 0 }, POSES[which]);
  material.color.set(p.color);
  material.transmission = p.transmission;
  material.opacity = p.opacity;
  material.metalness = p.metalness;
  material.roughness = p.roughness;
  material.ior = p.ior;
  material.thickness = p.thickness;
  material.specularIntensity = p.specularIntensity;
  material.specularColor.set(p.specularColor);
  material.envMapIntensity = p.envMapIntensity;
  render();
  whenShown(() => {
    const c = camera.position;
    set_text(status, `transmission: the reference pose, ${which}`);
    return `transmission pose ${which} at ${W}x${H} shown: camera ${c.x.toFixed(3)}, ${c.y.toFixed(3)}, ${c.z.toFixed(3)}; transmission ${p.transmission}, thickness ${p.thickness}, ior ${p.ior}, roughness ${p.roughness}; ${renderer.info.draws} draws, ${renderer.info.textures} textures, ${renderer.info.environments} environments, background ${renderer.info.background ? "an environment" : "none"}`;
  });

}
