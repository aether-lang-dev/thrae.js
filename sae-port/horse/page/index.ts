// three.js's examples/webgl_morphtargets_horse.html as a sae page: the
// horse (Horse.glb: vertex colours, fifteen morph targets, one animation)
// loaded by three.js's own GLTFLoader, played by its AnimationMixer, lit by
// its two DirectionalLights, and drawn through AeRenderer: sae's GPU helper
// (sae-gfx, ae3d in a process of its own) draws each batch with ae3d's copy
// of three.js's MeshStandardMaterial, and gfx.view shows the picture. The
// example's code is kept as it is, line for line where sae has the same
// thing; where it differs it says so. ./three-sae.js is
// sae-port/horse/build.sh's bundle. MIT.
//
// Differences from the example:
// - The model's bytes come by sae's http.get from the page's own origin
//   (res.bytes(); a page's own origin needs no seek) and go to
//   GLTFLoader.parse, which is what GLTFLoader.load does after its fetch.
// - No Stats panel; the view follows the window as the cube page's does.
// - "Pause" and "Resume" stop the animation where it is and carry on from
//   there. "Reference pose" stops it at a fixed camera and clip time and
//   prints the pose and the view's size, for spec_horse.ae and reference/
//   (the same pose drawn by three.js's WebGLRenderer); "Resume" carries on
//   from that pose.
import * as THREE from "./three-sae.js";

const { text, set_text, set_enabled, btn, hstack } = ui;

// What the window keeps for sae's chrome and the row above the view.
const KEEP_W = 24, KEEP_H = 140;
let W = 640, H = 400;

let camera: any, scene: any, renderer: any;
let mesh: any, mixer: any;

const radius = 600;
let theta = 0;
let prevTime = Date.now();
let paused = false;

let status = 0, pauseBtn = 0, resumeBtn = 0;
hstack(() => {
  pauseBtn = btn("Pause", () => pause());
  resumeBtn = btn("Resume", () => resume());
  btn("Reference pose", () => referencePose());
  status = text("horse: loading");
});

// Pause while it runs, Resume while it is stopped: the other one greyed out.
function showRunning(running: boolean) {
  set_enabled(pauseBtn, running);
  set_enabled(resumeBtn, !running);
}
showRunning(true);

init();

function init() {

  camera = new THREE.PerspectiveCamera(50, W / H, 1, 10000);
  camera.position.y = 300;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf0f0f0);

  //

  const light1 = new THREE.DirectionalLight(0xefefff, 5);
  light1.position.set(1, 1, 1).normalize();
  scene.add(light1);

  const light2 = new THREE.DirectionalLight(0xffefef, 5);
  light2.position.set(- 1, - 1, - 1).normalize();
  scene.add(light2);

  const loader = new THREE.GLTFLoader();
  http.get("models/Horse.glb", (res: sae.HttpResponse) => {
    if (!res.ok) { print(`horse: no model: ${res.error || res.status}`); set_text(status, "horse: no model"); return; }
    const bytes = res.bytes();
    loader.parse(bytes.buffer, "", function (gltf: any) {

      mesh = gltf.scene.children[0];
      mesh.scale.set(1.5, 1.5, 1.5);
      scene.add(mesh);

      mixer = new THREE.AnimationMixer(mesh);

      mixer.clipAction(gltf.animations[0]).setDuration(1).play();

      print(`horse loaded: ${bytes.length} bytes, ${mesh.geometry.attributes.position.count} vertices, ${Object.keys(mesh.geometry.morphAttributes).length ? mesh.geometry.morphAttributes.position.length : 0} morph targets, ${mesh.material.type}${mesh.material.vertexColors ? ", vertex colours" : ""}${mesh.material.flatShading ? ", flat" : ""}`);
      set_text(status, "horse: running");

    }, (e: any) => { print(`horse: the model would not parse: ${e && e.message ? e.message : e}`); });
  });

  //

  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.setAnimationLoop(animate);

  //

  ui.on_resize(onWindowResize);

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
    print(`horse view ${W}x${H}`);
  }, 150);

}

//

function animate() {

  render();

}

let frames = 0;
function render() {

  if (!paused) {

    theta += 0.1;

    camera.position.x = radius * Math.sin(THREE.MathUtils.degToRad(theta));
    camera.position.z = radius * Math.cos(THREE.MathUtils.degToRad(theta));

    camera.lookAt(0, 150, 0);

    if (mixer) {

      const time = Date.now();

      mixer.update((time - prevTime) * 0.001);

      prevTime = time;

    }

  }

  renderer.render(scene, camera);
  frames++;
  if (mixer && frames % 120 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`horse frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, triangles ${s.triangles}, draws ${s.draws}, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

// The pose the spec and reference/ draw: the camera at THETA degrees round,
// the clip at CLIP seconds (of its one-second play).
const THETA = 37, CLIP = 0.37;

// Stopped where it is: the loop off, the last frame left on the view.
function pause() {

  if (paused) return;
  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  set_text(status, `horse: paused at ${Math.round(theta) % 360} degrees`);
  print("horse paused");

}

// Carried on from the frame it stopped at (paused or the reference pose):
// the clip's clock restarts from now, so the time stopped is not played.
function resume() {

  if (!paused) return;
  paused = false;
  prevTime = Date.now();
  renderer.setAnimationLoop(animate);
  showRunning(true);
  set_text(status, "horse: running");
  print("horse resumed");

}

function referencePose() {

  if (!mixer) { print("horse: no model yet to pose"); return; }
  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  theta = THETA;
  camera.position.x = radius * Math.sin(THREE.MathUtils.degToRad(THETA));
  camera.position.z = radius * Math.cos(THREE.MathUtils.degToRad(THETA));
  camera.lookAt(0, 150, 0);
  mixer.setTime(CLIP);
  render();
  const r = renderer, want = r.info.frame;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`horse not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) {
      print(`horse pose theta ${THETA} clip ${CLIP} at ${W}x${H} shown: ${r.info.draws} draw, ${r.info.lights} lights, ${s.triangles} triangles, ${r.info.bytes} bytes`);
      set_text(status, `horse: the reference pose, ${THETA} degrees, ${CLIP} s`);
    } else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);

}
