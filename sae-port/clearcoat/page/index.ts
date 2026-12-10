// three.js's examples/webgl_materials_physical_clearcoat.html as a sae page:
// four spheres (SphereGeometry 0.8, 64 by 32) in MeshPhysicalMaterials with a
// clearcoat (clearcoat 1, and its roughness, normal map and normal scale as
// the example sets them): the car paint (blue metal, FlakesTexture's normal
// map), the fibers (the carbon map and normal map, repeated 10 times), the
// golf ball (its normal map, and a scratched clearcoat normal map) and the
// red metal (a water normal map under the scratched clearcoat); lit by the
// pisaHDR cube (six Radiance .hdr files, HDRCubeTextureLoader's half-float
// CubeTexture) as scene.environment and scene.background, and a PointLight of
// 30 carried by a small white sphere going round them; ACESFilmicToneMapping
// at 1.25; OrbitControls. Drawn through AeRenderer: the spheres' mesh is sent
// once, their maps and the cube once, and each frame five draws, the physical
// ones with their clearcoat words and maps in slots (ae3d.batch version 13);
// sae's GPU helper (sae-gfx, ae3d in a process of its own) makes the cube's
// PMREM (fromCubemap) and draws the background from it as a plain cube, and
// lights the spheres as three.js's meshphysical.glsl.js does; gfx.view shows
// the picture. The example's code is kept as it is, line for line where sae
// has the same thing; where it differs it says so. ./three-sae.js is
// sae-port/clearcoat/build.sh's bundle. MIT.
//
// Differences from the example:
// - TextureLoader is AeTextureLoader (the files' bytes by sae's http from the
//   page's own origin, decoded by the GPU helper); HDRCubeTextureLoader is
//   AeHDRCubeTextureLoader (its six files by sae's http, parsed by the
//   loader's own HDRLoader, the CubeTexture made as the loader makes it).
// - FlakesTexture draws on an AeCanvas (dom.js's document.createElement),
//   the 2D canvas's stand-in, its circles' edges anti-aliased by AeCanvas
//   (a browser's canvas rasterises them its own way). Its Math.random is a
//   seeded one (flakes(), below; reference/ref.html seeds the same), so that
//   its 4000 flakes are the same each time and in three.js's picture.
// - OrbitControls take an AePointerSurface (three-sae.js) for their
//   element: the view's drags become pointer events.
// - No Stats panel; buttons: "Reference pose" (the camera back where the
//   example starts it, the spheres unturned, the light held where the
//   example's timer 0 has it), "Light 2" (the same, the light at timer 0.25),
//   "Rough coat" (the reference pose, each clearcoatRoughness 0.6), for
//   spec_clearcoat.ae and reference/ (the same pictures drawn by three.js's
//   WebGLRenderer); "Run" lets the light and the spheres go again. The
//   page times its own JavaScript ("clearcoat js").
// - The view follows the window as the other pages' do, and the renderer is
//   AeRenderer (no antialias: ae3d's canvas has none yet).
import * as THREE from "./three-sae.js";

const { text, set_text, btn, hstack } = ui;

// What the window keeps for sae's chrome and the buttons.
const KEEP_W = 24, KEEP_H = 140;
let W = 640, H = 400;

let surface: any, controls: any;

let camera: any, scene: any, renderer: any;

let particleLight: any;
let group: any;

let held = -1;   // the timer the light is held at (the reference poses), -1 none

// FlakesTexture's Math.random, seeded (mulberry32), as reference/ref.html's.
function flakes() {
  let a = 0x5eed1234;
  const seeded = () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const random = Math.random;
  Math.random = seeded;
  const t0 = performance.now();
  const canvas = new THREE.FlakesTexture();
  const ms = performance.now() - t0;
  Math.random = random;
  print(`clearcoat flakes: FlakesTexture's ${canvas.width}x${canvas.height} canvas drawn in ${ms.toFixed(1)} ms`);
  return canvas;
}

let status = 0;
hstack(() => {
  btn("Reference pose", () => referencePose(0, 0));
  btn("Light 2", () => referencePose(0.25, 0));
  btn("Rough coat", () => referencePose(0, 0.6));
  btn("Run", () => { held = -1; set_text(status, "clearcoat: running"); });
  status = text("clearcoat: loading");
});

init();

function init() {

  camera = new THREE.PerspectiveCamera(27, W / H, 0.25, 50);
  camera.position.z = 10;

  scene = new THREE.Scene();

  group = new THREE.Group();
  scene.add(group);

  let maps = 0;
  const loaded = () => { if (++maps === 5) print("clearcoat maps: all five"); };

  new THREE.HDRCubeTextureLoader()
    .setPath('textures/cube/pisaHDR/')
    .load(['px.hdr', 'nx.hdr', 'py.hdr', 'ny.hdr', 'pz.hdr', 'nz.hdr'],
      function (texture: any) {

        const img = texture.images[0].image;
        print(`clearcoat cube texture: six faces, ${img.width}x${img.height}, half floats`);

        const geometry = new THREE.SphereGeometry(.8, 64, 32);

        const textureLoader = new THREE.TextureLoader();

        const diffuse = textureLoader.load('textures/carbon/Carbon.png', loaded);
        diffuse.colorSpace = THREE.SRGBColorSpace;
        diffuse.wrapS = THREE.RepeatWrapping;
        diffuse.wrapT = THREE.RepeatWrapping;
        diffuse.repeat.x = 10;
        diffuse.repeat.y = 10;

        const normalMap = textureLoader.load('textures/carbon/Carbon_Normal.png', loaded);
        normalMap.wrapS = THREE.RepeatWrapping;
        normalMap.wrapT = THREE.RepeatWrapping;
        normalMap.repeat.x = 10;
        normalMap.repeat.y = 10;

        const normalMap2 = textureLoader.load('textures/water/Water_1_M_Normal.jpg', loaded);

        const normalMap3 = new THREE.CanvasTexture(flakes());
        normalMap3.wrapS = THREE.RepeatWrapping;
        normalMap3.wrapT = THREE.RepeatWrapping;
        normalMap3.repeat.x = 10;
        normalMap3.repeat.y = 6;
        normalMap3.anisotropy = 16;

        const normalMap4 = textureLoader.load('textures/golfball.jpg', loaded);

        const clearcoatNormalMap = textureLoader.load('textures/pbr/Scratched_gold/Scratched_gold_01_1K_Normal.png', loaded);

        // car paint

        let material = new THREE.MeshPhysicalMaterial({
          clearcoat: 1.0,
          clearcoatRoughness: 0.1,
          metalness: 0.9,
          roughness: 0.5,
          color: 0x0000ff,
          normalMap: normalMap3,
          normalScale: new THREE.Vector2(0.15, 0.15)
        });

        let mesh = new THREE.Mesh(geometry, material);
        mesh.position.x = - 1;
        mesh.position.y = 1;
        group.add(mesh);

        // fibers

        material = new THREE.MeshPhysicalMaterial({
          roughness: 0.5,
          clearcoat: 1.0,
          clearcoatRoughness: 0.1,
          map: diffuse,
          normalMap: normalMap
        });
        mesh = new THREE.Mesh(geometry, material);
        mesh.position.x = 1;
        mesh.position.y = 1;
        group.add(mesh);

        // golf

        material = new THREE.MeshPhysicalMaterial({
          metalness: 0.0,
          roughness: 0.1,
          clearcoat: 1.0,
          normalMap: normalMap4,
          clearcoatNormalMap: clearcoatNormalMap,

          // y scale is negated to compensate for normal map handedness.
          clearcoatNormalScale: new THREE.Vector2(2.0, - 2.0)
        });
        mesh = new THREE.Mesh(geometry, material);
        mesh.position.x = - 1;
        mesh.position.y = - 1;
        group.add(mesh);

        // clearcoat + normalmap

        material = new THREE.MeshPhysicalMaterial({
          clearcoat: 1.0,
          metalness: 1.0,
          color: 0xff0000,
          normalMap: normalMap2,
          normalScale: new THREE.Vector2(0.15, 0.15),
          clearcoatNormalMap: clearcoatNormalMap,

          // y scale is negated to compensate for normal map handedness.
          clearcoatNormalScale: new THREE.Vector2(2.0, - 2.0)
        });
        mesh = new THREE.Mesh(geometry, material);
        mesh.position.x = 1;
        mesh.position.y = - 1;
        group.add(mesh);

        //

        scene.background = texture;
        scene.environment = texture;

        print(`clearcoat spheres: four, ${geometry.attributes.position.count} vertices each, the cube's six faces parsed by HDRLoader in ${texture.userData.aeParseMs.toFixed(1)} ms`);
        set_text(status, "clearcoat: running");

      }

    );

  // LIGHTS

  particleLight = new THREE.Mesh(
    new THREE.SphereGeometry(.05, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  scene.add(particleLight);

  particleLight.add(new THREE.PointLight(0xffffff, 30));

  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.setAnimationLoop(animate);

  //

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;

  // EVENTS

  surface = new THREE.AePointerSurface(W, H);
  controls = new THREE.OrbitControls(camera, surface);
  controls.minDistance = 3;
  controls.maxDistance = 30;
  controls.addEventListener('end', () => {
    const p = camera.position;
    print(`clearcoat camera at ${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)}`);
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

    camera.aspect = W / H;
    camera.updateProjectionMatrix();

    renderer.setSize(W, H);
    surface.setSize(W, H);
    showRenderer();
    print(`clearcoat view ${W}x${H}`);
  }, 150);

}

//

// The JavaScript's time a frame, in ms: render (the light moved, the
// spheres turned, the scene's world matrices, the scene walked, the batch
// written and handed over), the last 60 frames'.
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
    print(`clearcoat js: ${median(spent).toFixed(2)} ms a frame (median of 60, ${renderer.info.draws} draws, ${renderer.info.bytes} bytes): render`);
    spent.length = 0;
  }

}

let frames = 0;
function render() {

  const timer = held >= 0 ? held : Date.now() * 0.00025;

  particleLight.position.x = Math.sin(timer * 7) * 3;
  particleLight.position.y = Math.cos(timer * 5) * 4;
  particleLight.position.z = Math.cos(timer * 3) * 3;

  if (held < 0) {
    for (let i = 0; i < group.children.length; i++) {

      const child = group.children[i];
      child.rotation.y += 0.005;

    }
  }

  renderer.render(scene, camera);
  frames++;
  if (frames % 60 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`clearcoat frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, draws ${s.draws}, textures ${renderer.info.textures}, environments ${s.environments}, background ${renderer.info.background ? "an environment" : "none"}, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

// `said` printed once the GPU helper has shown the frame just rendered (its
// pictures come a tick or more after each batch).
function whenShown(said: () => string) {
  const rr = renderer, want = rr.info.frame;
  const look = () => {
    const s = gfx.stats(rr.handle);
    if (s.error !== "") { print(`clearcoat not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) print(said());
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

// The clearcoat roughness each sphere has in the example (car paint 0.1,
// fibers 0.1, golf and red metal the default 0).
const ROUGHNESS = [0.1, 0.1, 0, 0];

// The pose the spec and reference/ draw: the camera where the example
// starts it, the spheres unturned, the light held at the example's `timer`,
// each clearcoatRoughness the example's or `rough`.
function referencePose(timer: number, rough: number) {

  if (group.children.length < 4) { print("clearcoat: no spheres yet"); return; }
  controls.reset();
  for (let i = 0; i < group.children.length; i++) {
    const child = group.children[i];
    child.rotation.y = 0;
    child.material.clearcoatRoughness = rough > 0 ? rough : ROUGHNESS[i];
  }
  held = timer;
  render();
  whenShown(() => {
    const p = camera.position;
    set_text(status, `clearcoat: the reference pose, timer ${timer}${rough > 0 ? ", clearcoatRoughness " + rough : ""}`);
    return `clearcoat pose at ${W}x${H} shown: camera ${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)}; timer ${timer}, clearcoatRoughness ${rough > 0 ? rough : "the example's"}; ${renderer.info.draws} draws, ${renderer.info.textures} textures, ${renderer.info.environments} environments, background ${renderer.info.background ? "an environment" : "none"}`;
  });

}
