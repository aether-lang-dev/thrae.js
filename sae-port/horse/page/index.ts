"seeks outgoing-http";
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
// - The model's bytes come by sae's http.get (res.bytes(): the page seeks
//   outgoing-http, its own origin's) and go to
//   GLTFLoader.parse, which is what GLTFLoader.load does after its fetch.
// - sae has no TextDecoder or AbortController yet (GLTFLoader reads a
//   .glb's JSON with the one; three.js's FileLoader makes the other, to
//   cancel its fetches, which here it never makes): the page gives it a
//   UTF-8 decoder and a controller that only says whether it was aborted.
// - No Stats panel; the view follows the window as the cube page's does.
// - "Hold pose": the animation stops at a fixed camera and clip time, and
//   the page prints the pose and the view's size, for spec_horse.ae and
//   reference/ (the same pose drawn by three.js's WebGLRenderer).
import * as THREE from "./three-sae.js";

const { text, set_text, btn, hstack } = ui;

if (typeof (globalThis as any).TextDecoder === "undefined") {
  (globalThis as any).TextDecoder = class {
    decode(input?: ArrayBufferView | ArrayBuffer): string {
      if (input === undefined) return "";
      const b = input instanceof ArrayBuffer ? new Uint8Array(input) : new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
      let s = "";
      for (let i = 0; i < b.length;) {
        const c = b[i++];
        let cp = c;
        if (c >= 0xf0) { cp = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63); }
        else if (c >= 0xe0) { cp = ((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63); }
        else if (c >= 0xc0) { cp = ((c & 31) << 6) | (b[i++] & 63); }
        s += String.fromCodePoint(cp);
      }
      return s;
    }
  };
}
if (typeof (globalThis as any).AbortController === "undefined") {
  (globalThis as any).AbortController = class {
    signal = { aborted: false, addEventListener() {}, removeEventListener() {} };
    abort() { this.signal.aborted = true; }
  };
}

// What the window keeps for sae's chrome and the row above the view.
const KEEP_W = 24, KEEP_H = 140;
let W = 640, H = 400;

let camera: any, scene: any, renderer: any;
let mesh: any, mixer: any;

const radius = 600;
let theta = 0;
let prevTime = Date.now();
let holding = false;

let status = 0;
hstack(() => {
  btn("Hold pose", () => holdPose());
  status = text("horse: loading");
});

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
    if (holding) render();
    print(`horse view ${W}x${H}`);
  }, 150);

}

//

function animate() {

  render();

}

let frames = 0;
function render() {

  if (!holding) {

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

function holdPose() {

  if (!mixer) { print("horse: no model yet to hold"); return; }
  holding = true;
  renderer.setAnimationLoop(null);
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
      set_text(status, `horse: held at ${THETA} degrees, ${CLIP} s`);
    } else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);

}
