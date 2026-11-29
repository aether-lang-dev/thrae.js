// three.js's examples/webgl_lights_hemisphere.html as a sae page: the
// flamingo (Flamingo.glb: vertex colours, fourteen morph targets, one flap,
// read by three.js's GLTFLoader and played by its AnimationMixer) over a
// ground, under a HemisphereLight and a DirectionalLight that casts a PCF
// shadow, in a linear Fog, inside the example's sky dome (its
// ShaderMaterial), drawn through AeRenderer: sae's GPU helper (sae-gfx, ae3d
// in a process of its own) draws each batch with ae3d's copies of
// three.js's MeshStandardMaterial and MeshLambertMaterial and of this one
// sky shader; gfx.view shows the picture. The example's code is kept as it
// is, line for line where sae has the same thing; where it differs it says
// so. ./three-sae.js is sae-port/hemisphere/build.sh's bundle. MIT.
//
// Differences from the example:
// - The sky's ShaderMaterial keeps the example's GLSL (sae has no DOM, so
//   the two shaders are strings here, not <script> elements), and is marked
//   `userData.aeShader = 'sky'`: ae3d has a copy of these shaders ported by
//   hand, and the mark is how AeRenderer knows to draw it with that copy (a
//   host cannot send shader text to the GPU helper). Any other
//   ShaderMaterial is left out with a warning.
// - The model's bytes come by sae's http.get from the page's own origin
//   (res.bytes()) and go to GLTFLoader.parse, which is what GLTFLoader.load
//   does after its fetch.
// - No Stats panel, and no THREE.Timer (it listens on `document`, which
//   sae has not): the page keeps the clock itself, so Pause stops it.
// - lil-gui's panel is sae's controls for the same settings.
// - The view follows the window as the horse page's does, and the renderer
//   is AeRenderer (no antialias: ae3d's canvas has no multisampling yet).
// - "Pause" and "Resume" (each greyed out while the other applies) stop the
//   flamingo where it is and carry on; "Reference pose" puts its flap at a
//   fixed time and prints the pose and the view's size, for
//   spec_hemisphere.ae and reference/ (the same pose drawn by three.js's
//   WebGLRenderer).
import * as THREE from "./three-sae.js";

const { text, set_text, set_enabled, btn, hstack, slider } = ui;

// What the window keeps for sae's chrome, the buttons and the panel.
const KEEP_W = 24, KEEP_H = 190;
let W = 640, H = 360;

const vertexShader = `

			varying vec3 vWorldPosition;

			void main() {

				vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
				vWorldPosition = worldPosition.xyz;

				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

			}

`;

const fragmentShader = `

			uniform vec3 topColor;
			uniform vec3 bottomColor;
			uniform float offset;
			uniform float exponent;

			varying vec3 vWorldPosition;

			void main() {

				float h = normalize( vWorldPosition + offset ).y;
				gl_FragColor = vec4( mix( bottomColor, topColor, max( pow( max( h , 0.0), exponent ), 0.0 ) ), 1.0 );

			}

`;

let camera: any, scene: any, renderer: any;
const mixers: any[] = [];

let hemiLight: any, hemiLightHelper: any, dirLight: any, dirLightHelper: any;

let paused = false;
let last = Date.now();
let loaded = false;

let status = 0, pauseBtn = 0, resumeBtn = 0;
hstack(() => {
  pauseBtn = btn("Pause", () => pause());
  resumeBtn = btn("Resume", () => resume());
  btn("Reference pose", () => referencePose());
  status = text("hemisphere: loading");
});

function showRunning(running: boolean) {
  set_enabled(pauseBtn, running);
  set_enabled(resumeBtn, !running);
}
showRunning(true);

// `said` printed once the GPU helper has shown the frame just rendered (its
// pictures come a tick or more after each batch).
function whenShown(said: string) {
  const r = renderer, want = r.info.frame;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`hemisphere not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) print(said);
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

init();

function init() {

  camera = new THREE.PerspectiveCamera(30, W / H, 1, 5000);
  camera.position.set(0, 0, 250);

  scene = new THREE.Scene();
  scene.background = new THREE.Color().setHSL(0.6, 0, 1);
  scene.fog = new THREE.Fog(scene.background, 1, 5000);

  // LIGHTS

  hemiLight = new THREE.HemisphereLight(0xffffff, 0xffffff, 2);
  hemiLight.color.setHSL(0.6, 1, 0.6);
  hemiLight.groundColor.setHSL(0.095, 1, 0.75);
  hemiLight.position.set(0, 50, 0);
  scene.add(hemiLight);

  hemiLightHelper = new THREE.HemisphereLightHelper(hemiLight, 10);
  scene.add(hemiLightHelper);

  //

  dirLight = new THREE.DirectionalLight(0xffffff, 3);
  dirLight.color.setHSL(0.1, 1, 0.95);
  dirLight.position.set(- 1, 1.75, 1);
  dirLight.position.multiplyScalar(30);
  scene.add(dirLight);

  dirLight.castShadow = true;

  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;

  const d = 50;

  dirLight.shadow.camera.left = - d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = - d;

  dirLight.shadow.camera.far = 3500;
  dirLight.shadow.bias = - 0.0001;

  dirLightHelper = new THREE.DirectionalLightHelper(dirLight, 10);
  scene.add(dirLightHelper);

  // GROUND

  const groundGeo = new THREE.PlaneGeometry(10000, 10000);
  const groundMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  groundMat.color.setHSL(0.095, 1, 0.75);

  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = - 33;
  ground.rotation.x = - Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // SKYDOME

  const uniforms = {
    'topColor': { value: new THREE.Color(0x0077ff) },
    'bottomColor': { value: new THREE.Color(0xffffff) },
    'offset': { value: 33 },
    'exponent': { value: 0.6 }
  };
  uniforms['topColor'].value.copy(hemiLight.color);

  scene.fog.color.copy(uniforms['bottomColor'].value);

  const skyGeo = new THREE.SphereGeometry(4000, 32, 15);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: uniforms,
    vertexShader: vertexShader,
    fragmentShader: fragmentShader,
    side: THREE.BackSide
  });
  skyMat.userData.aeShader = 'sky'; // ae3d's copy of these two shaders

  const sky = new THREE.Mesh(skyGeo, skyMat);
  scene.add(sky);

  // MODEL

  const loader = new THREE.GLTFLoader();

  http.get('models/gltf/Flamingo.glb', (res: sae.HttpResponse) => {

    if (!res.ok) { print(`hemisphere: no model: ${res.error || res.status}`); set_text(status, "hemisphere: no model"); return; }
    const bytes = res.bytes();
    loader.parse(bytes.buffer, '', function (gltf: any) {

      const mesh = gltf.scene.children[0];

      const s = 0.35;
      mesh.scale.set(s, s, s);
      mesh.position.y = 15;
      mesh.rotation.y = - 1;

      mesh.castShadow = true;
      mesh.receiveShadow = true;

      scene.add(mesh);

      const mixer = new THREE.AnimationMixer(mesh);
      mixer.clipAction(gltf.animations[0]).setDuration(1).play();
      mixers.push(mixer);

      loaded = true;
      print(`hemisphere flamingo: ${bytes.length} bytes, ${mesh.geometry.attributes.position.count} vertices, ${mesh.geometry.morphAttributes.position.length} morph targets, ${mesh.material.type}${mesh.material.vertexColors ? ", vertex colours" : ""}${mesh.material.flatShading ? ", flat" : ""}`);
      set_text(status, "hemisphere: running");

    }, (e: any) => { print(`hemisphere: the model would not parse: ${e && e.message ? e.message : e}`); });

  });

  // RENDERER

  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.setAnimationLoop(animate);
  renderer.shadowMap.enabled = true;

  // GUI: sae's controls for lil-gui's.

  const params = {
    toggleHemisphereLight: function () {

      hemiLight.visible = ! hemiLight.visible;
      hemiLightHelper.visible = ! hemiLightHelper.visible;
      render();
      whenShown(`hemisphere light ${hemiLight.visible ? "on" : "off"}`);

    },
    toggleDirectionalLight: function () {

      dirLight.visible = ! dirLight.visible;
      dirLightHelper.visible = ! dirLightHelper.visible;
      render();
      whenShown(`directional light ${dirLight.visible ? "on" : "off"}`);

    },
    shadowIntensity: 1
  };

  hstack(() => {
    btn("toggle hemisphere light", () => params.toggleHemisphereLight());
    btn("toggle directional light", () => params.toggleDirectionalLight());
    text("shadow intensity");
    slider(0, 1, params.shadowIntensity, (value: number) => {

      dirLight.shadow.intensity = value;
      if (paused) render();

    });
  });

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
    print(`hemisphere view ${W}x${H}`);
  }, 150);

}

//

function animate() {

  const now = Date.now();
  const delta = (now - last) * 0.001;
  last = now;

  for (let i = 0; i < mixers.length; i++) {

    mixers[i].update(delta);

  }

  render();

}

let frames = 0;
function render() {

  renderer.render(scene, camera);
  frames++;
  if (loaded && frames % 120 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`hemisphere frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, triangles ${s.triangles}, draws ${s.draws}, lights ${renderer.info.lights}, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms${s.error ? "; " + s.error : ""}`);
  }

}

function pause() {

  if (paused) return;
  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  set_text(status, "hemisphere: paused");
  render();
  whenShown("hemisphere paused");

}

function resume() {

  if (!paused) return;
  paused = false;
  last = Date.now();
  renderer.setAnimationLoop(animate);
  showRunning(true);
  set_text(status, "hemisphere: running");
  print("hemisphere resumed");

}

// The pose the spec and reference/ draw: the flap CLIP seconds into its
// one-second clip.
const CLIP = 0.3;

function referencePose() {

  if (!loaded) { print("hemisphere: no model yet to pose"); return; }
  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  mixers[0].setTime(CLIP);
  render();
  const s = gfx.stats(renderer.handle);
  set_text(status, `hemisphere: the reference pose, ${CLIP} s`);
  whenShown(`hemisphere pose clip ${CLIP} at ${W}x${H} shown: ${renderer.info.draws} draws, ${renderer.info.lights} lights, ${s.triangles} triangles, ${renderer.info.bytes} bytes`);

}
