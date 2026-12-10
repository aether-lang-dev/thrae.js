// A normal map on the back side: four open bowls (hemispheres of a
// SphereGeometry, its thetaLength a quarter turn), each a Mesh of a
// MeshStandardMaterial whose normalMap is a bump pattern made in code (a
// DataTexture of 128 by 128 tangent-space normals, no image file), under an
// AmbientLight and a DirectionalLight. The top row opens toward the camera,
// so what it shows is the inside, the back faces: the left bowl BackSide, the
// right DoubleSide. The bottom row shows the outside, the front faces: the
// left FrontSide, the right DoubleSide. three.js's WebGLMaterials negates the
// material's normalScale for a BackSide material (and its shader turns the
// normal and the tangent frame round for the back faces of a DoubleSide one,
// faceDirection): the pose is held to WebGLRenderer's picture of the same
// scene (reference/), which is where AeRenderer's missing negate showed.
// ./three-sae.js is sae-port/normalside/build.sh's bundle. MIT.
import * as THREE from "./three-sae.js";

const { text, set_text, btn, hstack } = ui;

// What the window keeps for sae's chrome and the buttons.
const KEEP_W = 24, KEEP_H = 140;
let W = 640, H = 400;

let camera: any, scene: any, renderer: any;

let status = 0;
hstack(() => {
  btn("Reference pose", () => referencePose());
  status = text("normalside: loading");
});

init();

// The bump pattern's normal map: heights sin(2 pi 6 u) sin(2 pi 6 v), the
// normal (-k dh/du, -k dh/dv, 1) made a unit vector and stored as a colour.
function bumps(size: number, k: number) {

  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {

    for (let x = 0; x < size; x++) {

      const u = (x + 0.5) / size, v = (y + 0.5) / size;
      const a = Math.PI * 12;
      const gx = - k * a * Math.cos(a * u) * Math.sin(a * v) / 12;
      const gy = - k * a * Math.sin(a * u) * Math.cos(a * v) / 12;
      const l = Math.sqrt(gx * gx + gy * gy + 1);
      const at = (y * size + x) * 4;
      data[at] = Math.round((gx / l * 0.5 + 0.5) * 255);
      data[at + 1] = Math.round((gy / l * 0.5 + 0.5) * 255);
      data[at + 2] = Math.round((1 / l * 0.5 + 0.5) * 255);
      data[at + 3] = 255;

    }

  }

  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;

}

function init() {

  camera = new THREE.PerspectiveCamera(40, W / H, 1, 2000);
  camera.position.set(0, 0, 620);

  scene = new THREE.Scene();

  scene.add(new THREE.AmbientLight(0xffffff, 0.4));
  const light = new THREE.DirectionalLight(0xffffff, 3);
  light.position.set(- 1, 1, 1.5);
  scene.add(light);

  const normalMap = bumps(128, 0.8);

  const bowl = (side: number, x: number, y: number, opening: number) => {

    const material = new THREE.MeshStandardMaterial({
      color: 0xd0a060, roughness: 0.55, metalness: 0,
      normalMap: normalMap, normalScale: new THREE.Vector2(1, 0.7), side: side
    });
    const geometry = new THREE.SphereGeometry(110, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, 0);
    // The sphere's pole points up; turned a quarter about x, the opening
    // faces the camera (+1: the inside shows) or away from it (-1).
    mesh.rotation.x = - opening * Math.PI / 2;
    scene.add(mesh);

  };

  bowl(THREE.BackSide, - 150, 110, 1);
  bowl(THREE.DoubleSide, 150, 110, 1);
  bowl(THREE.FrontSide, - 150, - 110, - 1);
  bowl(THREE.DoubleSide, 150, - 110, - 1);

  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.setAnimationLoop(animate);

  ui.on_resize(onWindowResize);

}

// The picture, at the renderer's size, in one vg.scene; a new size is a new
// gfx scene (AeRenderer.setSize) shown in the same place.
function viewBody() {
  gfx.view(renderer.handle, () => {});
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
    showRenderer();
    print(`normalside view ${W}x${H}`);
  }, 150);

}

let frames = 0;
function animate() {

  renderer.render(scene, camera);
  frames++;
  if (frames % 60 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`normalside frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, draws ${s.draws}, textures ${renderer.info.textures}, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

// `said` printed once the GPU helper has shown the frame just rendered.
function whenShown(said: () => string) {
  const r = renderer, want = r.info.frame;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`normalside not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) print(said());
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

// The pose the spec and reference/ draw: the scene as it is (it is static).
function referencePose() {

  renderer.render(scene, camera);
  whenShown(() => {
    set_text(status, "normalside: the reference pose");
    return `normalside pose at ${W}x${H} shown: ${renderer.info.draws} draws, ${renderer.info.textures} textures`;
  });

}

animate();
set_text(status, "normalside: running");
