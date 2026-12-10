// three.js's examples/webgl_geometry_text.html as a sae page: procedural 3D
// text. The words "three.js" (or what is typed) as TextGeometry, extruded and
// bevelled from the optimer bold typeface, a front and a side
// MeshPhongMaterial (a material array: the geometry's two groups), shown
// twice, the second copy mirrored under a translucent plane, in a linear
// Fog, under a DirectionalLight and a PointLight; dragging spins the
// group, typing makes new text. Drawn through AeRenderer: each mesh of a
// material array is a draw a group; sae's GPU helper (sae-gfx, ae3d in a
// process of its own) draws the batch; gfx.view shows the picture. The
// example's code is kept as it is, line for line where sae has the same
// thing; where it differs it says so. ./three-sae.js is
// sae-port/text/build.sh's bundle. MIT.
//
// The JavaScript that costs is three.js's own library code, once for each
// letter typed: Font.generateShapes and TextGeometry (ExtrudeGeometry and
// its triangulation). The page times the first text, and each key's
// ("text start-up", "text typed").
//
// Differences from the example:
// - The example's init, keyboard and pointer handlers, and the text itself
//   (createText, refreshText) are functions of thrae.js's (text.js, in the
//   bundle), the example's line for line, so that profile.js and
//   reference/ref.html run the same code; the point light's hue is a number
//   (HUE) where the example's is Math.random(), so that pictures can be
//   compared.
// - The typeface JSON comes by sae's http.get from the page's own origin
//   and goes to FontLoader.parse, which is what FontLoader.load does after
//   its fetch; only optimer bold is here (the example's "change font" and
//   "change weight" are not: the other nine typefaces are in
//   examples/fonts, and each would be one more file beside this one).
// - Keys: sae's vg.on_key while the view has the keyboard focus (a press
//   is a key, its name GDK's: "a", "BackSpace", "space"); ui.key_text turns
//   a name into the text it types, which is the example's keypress's
//   character, and BackSpace is its keydown's keyCode 8.
// - Drags: the view's drags through AePointerSurface are the example's
//   pointerdown, pointermove and pointerup.
// - No GUI panel (lil-gui): "change color", "change bevel" are buttons.
//   renderer.clear() is not called (AeRenderer clears each batch).
// - "Pause" and "Resume" stop and restart the frames; "Reference pose" puts
//   the group where POSE_ROTATION has it and prints the view's size, for
//   spec_text.ae and reference/ (the same pose drawn by three.js's
//   WebGLRenderer); the view follows the window; no antialiasing (ae3d's
//   canvas has none yet).
import * as THREE from "./three-sae.js";

const begun = Date.now();

const { text, set_text, set_enabled, btn, hstack } = ui;

const KEEP_W = 24, KEEP_H = 140;
let W = 640, H = 360;

// The point light's hue (the example's Math.random()), and the group's
// rotation at the reference pose.
const HUE = 0.55;
const POSE_ROTATION = 0.5;

let state: any, renderer: any, surface: any;

let paused = false;
let status = 0, pauseBtn = 0, resumeBtn = 0;
hstack(() => {
  pauseBtn = btn("Pause", () => pause());
  resumeBtn = btn("Resume", () => resume());
  btn("Reference pose", () => referencePose());
  btn("change color", () => { state.pointLight.color.setHSL(Math.random(), 1, 0.5); });
  btn("change bevel", () => { state.bevelEnabled = !state.bevelEnabled; refresh("bevel"); });
  status = text("text: loading the font");
});

function showRunning(running: boolean) {
  set_enabled(pauseBtn, running);
  set_enabled(resumeBtn, !running);
}
showRunning(true);

init();

function init() {

  state = THREE.makeText(W, H, HUE);

  renderer = new THREE.AeRenderer({ width: W, height: H });
  renderer.setAnimationLoop(animate);

  surface = new THREE.AePointerSurface(W, H);
  THREE.attachPointer(state, surface, surface.ownerDocument);

  loadFont();

  ui.on_resize(onWindowResize);

}

// The example's loadFont, for the one typeface: the file by http.get, then
// FontLoader.parse (the example's loader.load does both).
function loadFont() {

  const loader = new THREE.FontLoader();
  http.get("fonts/optimer_bold.typeface.json", (res: sae.HttpResponse) => {
    if (!res.ok) { print(`text: no font: ${res.error || res.status}`); set_text(status, "text: no font"); return; }
    const t = performance.now();
    state.font = loader.parse(JSON.parse(res.text));
    print(`text font parsed in ${(performance.now() - t).toFixed(1)} ms (${res.text.length} bytes)`);
    refresh("font");
  });

}

// refreshText with its time and what it made.
function refresh(why: string) {

  const t = performance.now();
  THREE.refreshText(state);
  const ms = performance.now() - t;
  const g = state.textGeo;
  if (!g) { print(`text typed "${state.text}" (${why}): nothing to show`); return; }
  const first = state.firstText !== true;
  state.firstText = true;
  print(`text ${first ? "start-up" : "typed"} "${state.text}" (${why}): TextGeometry ${ms.toFixed(1)} ms, ${g.attributes.position.count} vertices, groups ${g.groups.map((x: any) => x.start + "+" + x.count).join(" ")}`);
  set_text(status, `text: "${state.text}"`);
  if (paused) render();

}

// The picture, at the renderer's size, in one vg.scene; its drags are the
// example's pointer events.
function viewBody() {
  gfx.view(renderer.handle, () => {
    vg.on_drag((x: number, y: number) => surface.drag(x, y));
    vg.on_drag_end((x: number, y: number) => surface.dragEnd(x, y));
  });
}
const view = vg.scene(`0 0 ${W} ${H}`, W, H, viewBody);
vg.on_key(view, (key: string) => onKey(key));
ui.set_focusable(view, true);
ui.focus(view);

// sae's key as the example's: the first key of any kind clears the text
// (onDocumentKeyDown), BackSpace takes a letter, anything that types
// something adds it (onDocumentKeyPress).
function onKey(key: string) {

  THREE.onKeyDown(state, key === "BackSpace" ? 8 : 0);
  if (key === "BackSpace") { reported("backspace"); return; }
  const ch = ui.key_text(key);
  if (ch === "") return;
  THREE.onKeyPress(state, ch);
  reported(ch);

}

function reported(what: string) {
  const g = state.textGeo;
  print(`text key ${what}: "${state.text}", ${g ? g.attributes.position.count : 0} vertices`);
  set_text(status, `text: "${state.text}"`);
  if (paused) render();
}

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
    state.width = W; state.height = H;
    state.windowHalfX = W / 2;
    state.camera.aspect = W / H;
    state.camera.updateProjectionMatrix();
    renderer.setSize(W, H);
    surface.setSize(W, H);
    showRenderer();
    if (paused) render();
    print(`text view ${W}x${H}`);
  }, 150);

}

//

let frames = 0;

function animate() {

  render();

}

const spentFrames: number[] = [];

function render() {

  const t = performance.now();
  THREE.animateText(state);
  renderer.render(state.scene, state.camera);
  spentFrames.push(performance.now() - t);
  if (spentFrames.length === 60) {
    const sorted = spentFrames.slice().sort((a, b) => a - b);
    print(`text js: ${sorted[30].toFixed(2)} ms a frame (the median of 60: animateText and renderer.render, ${renderer.info.draws} draws)`);
    spentFrames.length = 0;
  }
  frames++;
  if (frames === 1) {
    print(`text first batch (${renderer.info.bytes} bytes, ${renderer.info.draws} draws) handed over ${Date.now() - begun} ms after the page began`);
    whenShown(1, () => print(`text first picture ${Date.now() - begun} ms after the page began`));
  }
  if (frames % 120 === 0) {
    const s = gfx.stats(renderer.handle);
    print(`text frame ${s.frame}: meshes ${s.meshes}, vertices ${s.vertices}, triangles ${s.triangles}, draws ${s.draws}, ${s.bytes} bytes, pictures ${s.pictures}, drawn in ${s.draw_ms} ms, rotation ${state.group.rotation.y.toFixed(3)}${s.error ? "; " + s.error : ""}`);
  }

}

// `then` once the GPU helper has shown frame `want`.
function whenShown(want: number, then: () => void) {
  const r = renderer;
  const look = () => {
    const s = gfx.stats(r.handle);
    if (s.error !== "") { print(`text not drawn: ${s.error}`); return; }
    if (s.picture_frame >= want) then();
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

function pause() {

  if (paused) return;
  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  const want = renderer.info.frame;
  whenShown(want, () => print("text paused"));

}

function resume() {

  if (!paused) return;
  paused = false;
  renderer.setAnimationLoop(animate);
  showRunning(true);
  print("text resumed");

}

// The pose the spec and reference/ draw: the group turned to POSE_ROTATION
// (the example's eased rotation arrived), the frame made once.
function referencePose() {

  paused = true;
  renderer.setAnimationLoop(null);
  showRunning(false);
  state.targetRotation = POSE_ROTATION;
  state.group.rotation.y = POSE_ROTATION;
  render();
  const want = renderer.info.frame;
  whenShown(want, () => {
    print(`text pose "${state.text}" at ${W}x${H} shown: ${renderer.info.draws} draws, ${renderer.info.bytes} bytes`);
    set_text(status, "text: the reference pose");
  });

}
