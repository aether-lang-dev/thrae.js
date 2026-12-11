# ShaderMaterial and render targets on sae: a design

Status: a design for Paul (and Nic, for the ae3d parts) to decide on. Nothing here
is built. Written 2026-12-11 against three.js `sae-port` (PORT.md steps 1 to 22),
ae3d main `d8c3ef5c` (ae3d.batch version 13) and sae main.

The question: how should thrae.js draw a general `ShaderMaterial` /
`RawShaderMaterial` (a page's own GLSL vertex and fragment shaders and their
uniforms), and the render targets (`WebGLRenderTarget`,
`renderer.setRenderTarget`) that such pages depend on? The first page is
`webgl_shaders_ocean` (the examples' `Water` and `Sky`). The second is
`webgl_postprocessing_unreal_bloom` (`EffectComposer`).

## 1. Summary

**Recommended: D, "one program record, two front ends".** First build the
plumbing that every option needs: render targets, passes, a program draw,
uniforms and per-draw state. That is most of the work. Feed it three.js's own
final GLSL (option A), turned off unless the person starting sae asks for it,
with a lexical gate in the GPU helper. That reaches the ocean and bloom pages
and their pixel parity quickly, and it gives an oracle. Then make the safe
front end the default: the page's GLSL is translated in JavaScript to a typed
`quote` tree, which ae3d checks and writes out as GLSL itself (option B, the
ANGLE model). The program record in the batch is tagged by language from the
start, so B slots in without a new format for targets, passes or uniforms.

Why this shape:
- **The shader language is the smaller half.** The Water page needs a mirror
  pass with its own (oblique) camera into a target. It needs a noise target
  drawn once and read through mipmaps every frame. It needs a PMREM of a scene
  whose only object is a ShaderMaterial, a half-float output buffer and
  thirteen bloom passes with ping-pong and additive blending. A, B and C all
  need that plumbing, built once.
- **A is exact.** The driver runs the very GLSL `WebGLRenderer` runs, so pixel
  parity with three.js depends only on target formats and multisampling, which
  the transmission step has already measured. The probe below shows that
  three.js's final GLSL for every program on both pages compiles and links on
  Mesa as desktop GLSL 4.10 core with only the version line changed.
- **A alone breaks a stated rule.** PORT.md and sae's `docs/gpu-pages.md` both
  say no raw GLSL reaches a driver. The GPU helper is not OS-sandboxed today
  (it runs only with `--uncontained-gfx`). So A should stay a flagged path, and
  B, where the driver sees only GLSL that ae3d wrote from a checked tree,
  should become the default.
- **A is B's oracle.** The same page drawn through A and through B must give
  the same pixels. That catches translator bugs that a three.js reference
  picture would only show as "a few pixels off".

Option C (TSL only) does not move the webgl examples this port is built on.
It needs a WebGPURenderer stand-in first. Section 6 covers it.

## 2. What the two pages actually need

Read from `examples/webgl_shaders_ocean.html`, `jsm/objects/Water.js`,
`jsm/objects/Sky.js`, `jsm/postprocessing/UnrealBloomPass.js`,
`EffectComposer.js`, `OutputPass.js`, and `src/renderers/webgl/WebGLOutput.js`.

**webgl_shaders_ocean** (current upstream):
- `Water`: a `ShaderMaterial` with `lights: true` (the lights, fog and
  shadow-map chunks; the page has no lights, so they compile to nothing). It
  samples `normalSampler` (a repeating JPEG) four times and `mirrorSampler` (a
  target), and uses `time`, `size`, `distortionScale`, `sunDirection`,
  `sunColor`, `waterColor`, `eye`, `textureMatrix`, `alpha`. It also reads the
  built-ins `modelMatrix`, `modelViewMatrix`, `projectionMatrix`, `viewMatrix`,
  `cameraPosition` and `toneMappingExposure`. The geometry is a
  `PlaneGeometry` (position, normal, uv).
- Water's `onBeforeRender` renders the whole scene into a 512 by 512
  `HalfFloatType` target with depth. It uses a mirror camera whose projection
  has been given an oblique near plane, with Water itself hidden, through
  `renderer.setRenderTarget`, `getRenderTarget`, `xr.enabled`,
  `shadowMap.autoUpdate` and `state.buffers.depth.setMask`.
- `Sky`: a `ShaderMaterial` on a unit `BoxGeometry` scaled by 10,000,
  `BackSide`, `depthWrite: false`. It now has clouds: the first time it is
  drawn, `material.onBeforeRender` renders `SkyNoiseShader` once into a
  `RedFormat` `HalfFloatType` target (repeat wrap, `generateMipmaps`,
  `LinearMipmapLinearFilter`). Every frame the sky reads that target through
  `textureLod`. The same callback sets `pixelAngle` from
  `renderer.getCurrentViewport` and `cameraDirection` from the camera.
- `pmremGenerator.fromScene(sceneEnv)`, where `sceneEnv` holds only the sky:
  a PMREM of a ShaderMaterial, which lights the page's
  `MeshStandardMaterial` box through `scene.environment`.
- `new WebGLRenderer({ outputBufferType: HalfFloatType })` and
  `renderer.setEffects([ bloomPass ])`. The scene is drawn into a half-float
  output target without tone mapping. The `UnrealBloomPass` runs on it.
  `WebGLOutput`'s own `RawShaderMaterial` then applies ACES tone mapping and
  sRGB to the screen.

**webgl_postprocessing_unreal_bloom**: `EffectComposer` with `RenderPass`,
`UnrealBloomPass` and `OutputPass` (a `RawShaderMaterial` in GLSL ES 1.00:
`varying`, `texture2D`, `gl_FragColor`). The bloom chain is:
- a high-pass into `renderTargetBright`;
- five mips, each blurred horizontally then vertically into its own half-float
  target (separable Gaussian, a `for` loop over `KERNEL_PAIRS` and uniform
  `float` arrays);
- a composite of five textures with `float[5]` and `vec3[5]` uniforms;
- a `CopyShader` additively blended (`premultipliedAlpha`, `depthTest: false`)
  back over the composer's read buffer.

The model is `PrimaryIonDrive.glb` (GLTFLoader, an `AnimationMixer` of node
transforms in JavaScript). The canvas has `antialias: true`.

**Vertex attributes**: every draw on both pages uses only position, normal and
uv. Those are already in ae3d's meshes (locations 0, 2, 1). **Neither page
needs a custom attribute.**

**Draw state beyond today's batch**: `depthWrite: false` (the sky),
`depthTest: false` (every full-screen pass), `BackSide` (the sky), and
additive premultiplied blending over a float target (the bloom's last pass).

## 3. The probe (what was run, and what it settled)

1. **Three.js's final GLSL for both pages, captured under Node.** I ran
   three.js's own `WebGLRenderer` (from `src`, unmodified) against a stub WebGL2
   context that records `shaderSource` instead of compiling. I rendered the
   ocean scene (Water, Sky, the standard box) and each bloom material
   (high-pass, blur 0 and 4, composite, the additive copy, OutputPass). That
   produced 12 programs, 24 stages and 406 KB of GLSL. Water's fragment shader
   is 40 KB. Programs for the built-in `MeshStandardMaterial` are up to 100 KB.
   The ocean's sky is three programs: `SkyNoiseShader`, and `SkyShader` with
   and without tone mapping (one for its target, one for the screen).
2. **Compiled as desktop GLSL.** I replaced the first line with
   `#version 410 core` (the Mac core profile's version) and, separately, with
   `#version 330 core`.
   - glslangValidator (desktop) accepted all 24 stages both ways.
   - On cachyos, a small EGL-surfaceless program (in
     `~/aether-lab/agents/thrae-shadermat/`) compiled and linked all 12 programs
     in a 4.1 core and a 3.3 core context. That held on Mesa 26.3 iris and on
     llvmpipe (LLVM 23).
   - Compiling and linking took about 5 to 10 ms a program on llvmpipe, over
     the 32 ms the context took. The JIT llvmpipe does at the first draw was
     not measured.
3. **glslang in ES mode rejects three.js.** glslangValidator with the original
   `#version 300 es` rejected 8 of the 24 stages: three.js's `common` chunk
   defines `average()`, which glslang's ES front end treats as a redeclared
   built-in. Browsers use ANGLE, not glslang, so they never see this. It
   matters only if glslang becomes the helper's ES validator (variant D1): that
   would need the name renamed first.
4. **Raw GLSL ES 1.00 shaders.** `OutputShader` is a RawShaderMaterial with no
   `#version`, so it is GLSL ES 1.00 (`varying`, `texture2D`, `gl_FragColor`).
   Mesa accepted those words in a 4.1 core context, but they are deprecated
   there. Apple's core-profile compiler is not assumed to accept them (not
   tried: nothing runs on the Mac). The bridge in 4.1 handles them for both
   drivers.

## 4. The common plumbing (needed by A, B and C alike)

### 4.1 On the three.js side (`src/renderers/sae/`)

`AeRenderer.render(scene, camera)` stops meaning "send a batch". It now
means "add a pass to the frame". A frame is every pass up to and including
the one drawn to the canvas (render target `null`). The batch goes when that
pass is added, as it does now.

New `WebGLRenderer` surface, enough for Water, Sky, `WebGLOutput` and
`EffectComposer`:
- `setRenderTarget(target, face, level)`, `getRenderTarget`,
  `getActiveCubeFace`, `getActiveMipmapLevel`;
- `clear` / `clearColor` / `clearDepth`, `autoClear`, `getClearColor`,
  `getClearAlpha`;
- `getSize`, `getDrawingBufferSize`, `getPixelRatio`, `getCurrentViewport`,
  `setViewport`;
- stubs for `state.buffers.depth.setMask`, `xr.enabled` and
  `shadowMap.autoUpdate`;
- `setEffects` and `outputBufferType`, by reusing `WebGLOutput` unmodified.

Objects' and materials' `onBeforeRender` are called as `renderObject` calls
them. The recursive `render` from inside one is what makes the mirror pass.

**Program assembly is three.js's own code, unmodified.** `AePrograms` holds a
`WebGLPrograms` and `WebGLProgram` on a recording context, the trick the probe
used. Their `shaderSource` calls are the output. Everything else is answered
from fixed capabilities: 16 texture units, WebGL2, highp. This gives:
- the cache key and program reuse;
- `#include` resolution and `#pragma unroll_loop`;
- the defines a material's parameters make (lights counts, fog, tone mapping
  per target, colour space per target);
- the GLSL3 prefix.

It runs once per program, on QuickJS. AeRenderer keeps the program's id and
hash and sends the source once.

**Uniform values are sent by name, and their types come from the driver.**
For each program draw, AeRenderer collects:
- the material's `uniforms`;
- the object and camera built-ins three.js sets in `setProgram`;
- the lights (three.js's `WebGLLights`, pure JavaScript, flattened to
  `directionalLights[0].direction`-style names) when `lights: true`;
- fog when `fog: true`;
- `WebGLMaterials.refreshMaterialUniforms` for a built-in material's uniforms.

These are numbers, vectors, colours, matrices and arrays of them. A sampler's
value is a texture id or a render target id. The program's name table goes
once, with the program. Each draw sends its values in that table's order.

The helper looks each name up in the linked program's active uniforms
(`glGetActiveUniform`). It converts the page's floats to the active type, as
WebGL's `uniform*` setters do (int, bool, float, vec, mat, arrays). It
ignores a name that is not active and refuses a value whose shape does not
match. There is no `getActiveUniform` round trip from the page, so there is
no preprocessor in JavaScript.

**Built-ins of a pass the helper makes itself.** These are `viewMatrix`,
`projectionMatrix`, `modelViewMatrix`, `normalMatrix`, `cameraPosition` and
`isOrthographic`. The helper fills them by name from the pass's view and
projection and the draw's world matrix, which is already in its draw words.
So a program draw can also be drawn in a pass the page did not lay out
itself, such as a cube face of an environment.

**fromScene for a scene with a program draw.** `AePMREMGenerator.fromScene`
draws the six faces itself, as passes into a cube target. It uses three.js's
`PMREMGenerator._sceneToCubeUV` cameras, so `onBeforeRender` (the sky's
`pixelAngle`, `cameraDirection`) runs per face exactly as in three.js. It then
asks ae3d for a PMREM of that cube: a new environment source, "a target's
cube". Scenes with no program draw keep today's path.

### 4.2 ae3d.batch version 14 (one ae3d PR)

A sketch, in the batch's own style. Words, little-endian.

- **Programs** (new section, kept until freed, as meshes and textures are):
  - `u id`, `u language` (1: GLSL as three.js makes it, ES 3.00 or, without a
    `#version`, ES 1.00; 2: a quote tree, kept for option B);
  - `u hash`;
  - `u vertex bytes`, `u fragment bytes`;
  - `u names N`, then N uniform names (NUL-separated, padded to words);
  - the two sources.

  Then the freed program ids. Each program is compiled once, when it is
  taken. A program that fails to compile is refused with the driver's log
  (cut to 1 KB), and the draws that name it are refused with it.
- **Targets** (new section, kept until freed):
  - `u id`, `u width`, `u height`;
  - `u flags`: 1 a depth buffer; 2 mipmaps made after each pass into it; 4
    cube, six faces; 8 and 16 clamp S and T, else repeat; 32 nearest, else
    linear; 64 bytes, else floats.

  Then the freed ids. Every float target is RGBA32F, whatever three.js asked
  for (`HalfFloatType`, `RedFormat`). That is the transmission target's
  precedent: llvmpipe rounds half floats toward zero (`ae3d.offscreen`'s own
  comment). A target is cleared when it is made, so it never shows
  uninitialised memory.
- **Passes** (new section, run in order before the canvas's own pass):
  - `u target`, `u face`, `u level`;
  - `f view[16]`, `f projection[16]`;
  - `u clear` (1 colour, 2 depth), `f clear colour[4]`;
  - `i viewport[4]`;
  - `u flags` (1: drawn as three.js draws into a target: linear, not tone
    mapped, not sRGB encoded; the transmission target's mode, generalised);
  - `u draws D`, then D draws.

  The header's view, projection and clear stay the canvas's pass. A draw may
  sample any target an earlier pass or frame wrote. A draw that samples its
  own pass's target is refused: that is a feedback loop, and WebGL refuses it
  too.
- **Draws**: material 8, "program". Draws stay 166 words. As the sky's
  material 5 already does, the words after `world[16]` are read differently
  for material 8:
  - `u program`;
  - `u state`: depth test, depth write, colour write, side (front, back,
    both), and blending (none, normal, additive, subtractive, multiply, or
    custom with its factors and equations packed), with `premultipliedAlpha`;
  - `u uniform words offset`, `u count`, pointing into a new **uniform
    values** section. Values are typed f32 words in the program's name order.
    A sampler is `u kind` (texture or target), `u id`.

  The helper gives the samplers units in order (16 at most, the Mac's limit,
  which three.js assumes too). An active sampler the page sent nothing for is
  bound to a 1 by 1 black texture.
- **Environments**: source kind "target cube" (a cube target's id), filtered
  as a scene's cube is filtered today.

New ae3d module **`ae3d.batchprograms`** (GL only, like the batch itself). It
holds:
- the program table: compile with `glBindAttribLocation` to position 0, uv 1,
  normal 2;
- each program's active-uniform table and the setting of values;
- the built-ins filled per pass;
- the sampler units;
- the gate for language 1 (section 7);
- the bridge from ES to desktop GLSL (4.4).

Targets are `gl.renderer_canvas_new_float` canvases (with levels, rendered by
`renderer_canvas_render` in pass order, as transmission's are). Wrap and
filter are set through `ae3d.glapi` on the canvas's texture, as the batch
already does for its textures. The canvas's own pass stays
`renderer_draw_canvases`.

### 4.3 What `gl/module.ae` needs (a separate cost line)

`gl/module.ae` cannot be left untouched for this, whichever option is
chosen. The reason is the canvas's draw list:
- `renderer_canvas_draw` queues only quote pairs.
- `draw_canvas` draws them in order with depth test and write always on, and
  blending either off or `SRC_ALPHA, ONE_MINUS_SRC_ALPHA, ONE, ZERO`.
- A program draw must sit in that same ordered list. The water and the box
  share a depth buffer, and the sky's `depthWrite: false` matters only in
  three.js's order.
- Draws cannot be put in from outside the list: `renderer_canvas_render` and
  `draw_canvases` both clear first, and the canvas's depth is a renderbuffer
  inside `ae3d.offscreen`.

The changes, all additive, none touching an existing path:

| Change | For | Rough size |
|---|---|---|
| **G1. Per-draw state**: depth test, depth write, colour write, blend factors and equation per draw (`GLCanvasDraw` fields, applied in `draw_canvas`, put back after), set by a new `renderer_canvas_draw_state(r, handle, …)` on the last queued draw | A, B and C (the sky's depth write, the full-screen passes' depth test, the bloom's additive blend) | 80 to 120 lines |
| **G2. A program from GLSL text**: `renderer_program_glsl(r, vs, fs, label) -> int`, `compile_program` with the attribute locations bound before link, kept in the renderer's program list | A only | 60 to 80 lines |
| **G3. A canvas draw of such a program**: `renderer_canvas_draw_program(r, handle, program, mesh, cull, cull_front, values, textures, count)`, a `GLCanvasDraw` that sets uniforms from a location and value table instead of `quoted_uniforms_of` | A only | 120 to 180 lines |
| G4 (later). Meshes with named extra attributes at free locations (8, 9, 11 to 15) | 19 of the custom-shader pages (none of the first two) | 150 to 250 lines |

**Vulkan.** The batch is already drawn only by OpenGL ("Vulkan wants the
pairs' SPIR-V made at build time", `batch/module.ae`). G1 to G3 are GL only
and leave `vkcanvas` alone. If Nic wants parity for G1, Vulkan's canvas
pipelines take the state in their cache key, about 200 more lines, and could
come later.

**Is there an A variant with no `gl/module.ae` change?** No. G1 is needed by
every option for these two pages, so the only "no change" variant is B on
today's draw state. That would draw the sky with depth written (its far
corners at 8,660 against a 5,000 water edge: right in the middle of the view,
wrong at the horizon), and fake the bloom's additive blend as an extra
ping-pong pass. It would work, but it would not be three.js's picture.

### 4.4 Bridging GLSL ES to the Mac's desktop GLSL

The helper always writes the first lines itself. The page's text never
carries `#version`.
- **ES 3.00 programs**: `#version 410 core` in place of `#version 300 es`,
  everything else as three.js wrote it. The probe shows that is enough on
  Mesa. Precision statements are accepted and ignored by desktop GLSL. ES's
  stricter typing means ES-valid source is desktop-valid. The reverse is not
  checked: a page could compile on sae and not in a browser, which is a
  portability matter, not a safety one.
- **ES 1.00 programs** (RawShaderMaterial without `glslVersion`): the same
  version line, plus the compatibility defines three.js itself prepends for
  WebGL2: `varying` as `in`/`out`, `attribute` as `in`, `texture2D` as
  `texture`, and `gl_FragColor` as a declared `pc_fragColor` out. So nothing
  depends on a core profile still accepting the removed words.
- Locations: three.js's prefix declares `in vec3 position; in vec3 normal; in
  vec2 uv;`. `glBindAttribLocation` puts them on ae3d's mesh locations.
- Mac limits: 16 texture image units per stage. three.js is told 16, and a
  program needing more is refused when it is taken.

## 5. The options compared

### A. GLSL passthrough

The final GLSL from 4.1 is sent as program language 1. The helper gates it
(section 7), bridges it (4.4) and compiles it with the driver.

- three.js: the plumbing of 4.1 and nothing else. The source is already the
  same as `WebGLRenderer`'s.
- ae3d: batch v14, `ae3d.batchprograms` with the gate, and G1 to G3.
- sae: `gfx.submit` mirrors the new sections' checks and limits. Programs are
  allowed only when sae starts with a flag (proposed: `--gfx-glsl`, on top of
  `--uncontained-gfx`). Optionally, one helper per page that uses programs
  (section 7).
- **Vulkan**: refuses. ae3d compiles no GLSL at run time
  (`ae3d.quotegen` runs `glslangValidator` at a program's build;
  `ae3d.vkspirv` is words generated ahead of time). Runtime GLSL on Vulkan
  would mean linking libglslang (it has a C API) into the helper. **Metal**:
  would need GLSL to SPIR-V to MSL (glslang plus SPIRV-Cross). Neither exists
  today, and sae-gfx is OpenGL only, so this costs nothing now. It does
  matter later, because macOS OpenGL is deprecated.
- Fidelity: the best possible. The same text runs on the same llvmpipe as
  Chromium's ANGLE does.
- Security: the weakest (section 7).

### B. Translate to ae3d `quote` trees

The page's GLSL (after three.js's assembly) is parsed and type-checked in
JavaScript, then lowered to a serialized typed tree of std.quote's node kinds
(`BLOCK`, `LET`, `IF`, `FOR`, `CALL`, `FIELD`, `INDEX`, `MAKE`,
`HELPER_CALL`, …). Every node carries its type and every call is named in
ae3d's shader vocabulary. The helper:
1. rebuilds a `quote.Tree` through std.quote's C constructors
   (`aether_quote_tree`, `aether_quote_node`, `aether_quote_add`,
   `aether_quote_capture`, `aether_quote_helper`), which exist for the
   compiler and are callable from Aether through `extern`;
2. checks the tree: kinds, types, operators and call names against a
   whitelist, literal syntax, identifier syntax, depth and size, and inserted
   iteration caps on loops;
3. hands it to `gpu.emit_glsl(…, gpu.GL)` / `emit_vertex_glsl` and draws it
   through the existing `renderer_canvas_draw`. Uniforms become captures
   whose cells the helper owns and writes per draw.

No G2 or G3 is needed: only G1. On Metal, `gpu.emit_msl` gives MSL, which
Metal compiles at run time. On Vulkan, a runtime GLSL compiler is still
needed (`emit_glsl(VULKAN)`), as for A, unless ae3d one day writes SPIR-V from
trees natively.

How much GLSL the translator needs for these pages:
- the preprocessor (`#define`, `#if`/`#ifdef`/`#elif`, macros with arguments
  like `saturate(a)`);
- `const` globals;
- functions with `in`, `out` and `inout` parameters (Water's `sunLight` has
  two `inout vec3`; quote's helpers return structs where GLSL has `out`, so
  the translator rewrites them);
- `for` loops with int counters;
- uniform arrays of float and vec3;
- swizzles of any shape, including writes (`gl_FragColor.rgb = …`);
- `mat3` (ACES, `linearToOutputTexel`, `normalMatrix`);
- `bvec` and `lessThanEqual` (`sRGBTransferEOTF`);
- `texture`/`textureLod` on 2D samplers;
- `inversesqrt`, `reflect`, `mix`, `smoothstep`, `pow`, `exp`, `atan`.

There are no derivatives on these two pages, but the vocabulary has them.

Quote's vocabulary today, `ae3d.shaderlib` plus the call table in
`ae3d.gpu`, falls short on: a `mat3` type (only `mul_m3`-style calls on a
mat4), `bvec` and the relational vector functions, cube samplers (2D, 3D,
array and MS only), local arrays, and GLSL's overloads. Each name is
per-type, which the translator can map. Every addition is a GLSL template,
an MSL one and a CPU evaluator, in `gpu/module.ae` and `shaderlib`, not in
`gl/module.ae`.

- three.js: the plumbing of 4.1, plus a GLSL ES front end and lowering in
  JavaScript. It can be tested under Node against all of `ShaderChunk` and
  every example's shaders, so its coverage is a number.
- ae3d: batch program language 2, the tree rebuild and check (about 1,000
  lines), and the vocabulary growth.
- Fidelity: the same maths, written out again by ae3d. A is the oracle.
- Security: the strong one (section 7).

### C. TSL / node materials only

GLSL `ShaderMaterial` stays unsupported. TSL node trees (`WaterMesh`,
`SkyMesh`, `BloomNode`) are lowered to quote, as PORT.md first intended. TSL
nodes are typed already, so the lowering needs no parser: a `NodeBuilder`
subclass that writes quote trees instead of WGSL or GLSL. But TSL lives in the
**webgpu** examples, which construct `WebGPURenderer`, call `renderAsync` and
use `PostProcessing` / `RenderPipeline`. AeRenderer replaces `WebGLRenderer`.
So C first needs a second stand-in: best done as an `AeBackend` for three.js's
common `Renderer`, whose Backend interface (pipelines, bindings, draws, render
targets) would write batches.

That is a large piece of work that unlocks **no** webgl example. Its
reference pictures would come from `WebGPURenderer` with `forceWebGL: true`
on the same llvmpipe. Under A, TSL would also come almost free for render
materials: three.js's `GLSLNodeBuilder` already writes GLSL ES 3.00, which
goes down A's path.

### D. Recommended: A's plumbing and passthrough first, B as the default

As section 1 says. The program record is language-tagged from v14. Language
1 is gated and flagged, language 2 is the default once its coverage holds the
pages that language 1 draws. G2 and G3 stay for the flagged path and for the
A-against-B check.

### Considered and set aside

- **D1: glslang (C API) in the helper** as an ES 3.00 validator. With
  SPIRV-Cross it could also re-emit the GLSL (an ANGLE model built from
  others' code) and give SPIR-V for a future Vulkan helper. It would be a
  real, fuzzed front end without our own parser. Against it: two C++
  dependencies in sae-gfx, a mismatch with the family's Aether-first habit,
  and glslang's ES mode rejecting three.js's `average()` (3.3). It is still
  worth keeping in mind if Vulkan sae-gfx comes before B.
- **E: replay WebGL calls.** `WebGLRenderer` would run unmodified on a
  recording context and the helper would replay a validated command stream,
  as Chrome's GPU process does. It would give the whole catalogue at once.
  But it is exactly the WebGL-shaped surface `gpu-pages.md` rejects. Its
  validator would be enormous. And `WebGLRenderer`'s per-draw state work on
  QuickJS is the cost the batch design exists to avoid.

## 6. What each option unlocks (rough counts, upstream `examples/`)

These counts come from following each page's imports through `examples/jsm`
(a Python walk over `import` lines, described at the end of section 11):

| Of the 297 `webgl_*.html` pages | Pages |
|---|---|
| use a `ShaderMaterial` or `RawShaderMaterial`, in the page or a module it imports | 100 |
| … of which also use render targets (`WebGLRenderTarget`, `setRenderTarget`, cube, 3D, array targets) | 56 |
| … of which set a custom vertex attribute in the page (needs G4) | 19 |
| … of which use a `DepthTexture` / MRT / 3D targets (each a later batch feature) | 4 / 1 / 1 |
| use `EffectComposer` | 31 |
| use render targets but no custom shader | 5 |
| use `onBeforeCompile` (patching a built-in's GLSL; under A, drawable as a program) | 11 |
| use none of the above (the population AeRenderer's built-in materials address) | 187 |
| use a built-in material ae3d lacks (toon, matcap, depth, shadow, line dashed, sprite), drawable under A as three.js's own program | 15 |

Of the 244 `webgpu_*.html` pages, 177 import `three/tsl` directly, nearly all
use node materials, and 23 use compute (beyond WebGL2's reach).

So:
- **A** (plus 4.1) addresses the 100 custom-GLSL pages, and the 56 with
  targets come with the plumbing. Each still needs its other features (custom
  attributes, depth textures, skinning and so on).
- **B** addresses the same 100 in the end, but page by page as the
  translator's coverage grows. Its first slice is the ocean's and bloom's
  shaders and `CopyShader`, `LuminosityHighPassShader` and `OutputShader`,
  which are shared by most `EffectComposer` pages.
- **C** addresses 0 webgl pages and up to about 150 webgpu pages, once a
  WebGPURenderer stand-in exists.

## 7. Security

Today, a batch is a parameter list. The helper's attack surface is ae3d's
batch parser and the image decoders, both inside the GPU helper. A shader is
code for the GPU, and its text is input to the driver's compiler (Mesa's GLSL
front end and LLVM on llvmpipe, a vendor's compiler on a real GPU).

**What the helper's isolation already gives**:
- A driver crash or hang ends the helper, not the browser. The page is told
  (`gfx.stats(scene).error`), and the next `gfx.scene` starts a new helper.
- A picture not back within 3 s kills the helper.
- The helper locks down its own Aether calls once its context exists.

**What it does not give**:
- Any OS sandbox. Aether's preload sandbox refuses the executable memory a GL
  driver needs, so the helper runs only with `--uncontained-gfx`, and the
  driver's C code is not held by the lockdown. A compiler bug reachable from
  shader text is therefore code running with the user's rights.
- Isolation between pages. One helper draws every page's scenes, so a page
  that hangs the GPU takes the other pages' 3D down with it.

**Under A, the gate in `ae3d.batchprograms`**, run before the driver sees a
byte. It is a lexer, not a parser:
- ASCII only, no line continuations;
- at most 256 KB a stage and a token and nesting cap;
- only these directives: `#define`, `#undef`, `#if`, `#ifdef`, `#ifndef`,
  `#elif`, `#else`, `#endif`. No `#version` (the helper writes it), and no
  `#extension`, `#line` or `#pragma` (three.js's own pragmas are resolved in
  JavaScript);
- identifiers starting `gl_` only from a whitelist (`gl_Position`,
  `gl_FragCoord`, `gl_FrontFacing`, `gl_PointCoord`, `gl_PointSize`,
  `gl_FragDepth`, `gl_VertexID`, `gl_InstanceID`); prefixes `webgl_`,
  `_webgl_` and `ae_` reserved; identifiers at most 1,024 characters (WebGL's
  limits);
- GLSL ES 3.00's keywords only, so no `buffer`, `shared`, image types,
  `atomic_uint`, `subroutine`, `double`/`dvec`, or `layout(binding`.

Around the gate:
- **Limits**: programs per page, compiles per second, and the compile time
  counted against the page.
- **Reading others' data**: samplers are bound only to the page's own
  textures and targets, with unbound ones bound to black. New targets are
  cleared. There is no API to name another page's resources.
- **Out-of-range reads**: indexing a uniform array out of range is undefined
  in GL without robustness. Asking for a robust context (`GLFW_CONTEXT_ROBUSTNESS`
  / `ARB_robustness`, where the driver offers it: Mesa does, CGL does not) is a
  small change in `ae3d.offscreen` or sae-gfx, worth making.
- **Hangs**: the gate cannot bound loops. The 3 s watchdog stays the answer
  (WebGL has the same residual risk, with the GPU's own watchdog behind it).
  To keep a hostile page's hang its own, proposed: **one helper per page that
  uses programs** (`services/gfx` starts another; `GFX_SCENES_MAX` stays).

Even so, the gate is a speed bump: the driver still parses the page's text.
Hence the flag, off by default.

**Under B**: the driver sees only GLSL that ae3d wrote from a tree the helper
checked node by node. The page's text never reaches the driver's parser.
Identifiers are ae3d's, literals are rewritten from parsed values, and loops
can be given iteration caps. It is the ANGLE model, built on ae3d's own
emitter, and it is the answer that matches PORT.md's "no raw GLSL reaching a
driver". What remains is what any WebGL has: GPU time within a draw (the
watchdog, and caps on loop counts), and driver bugs reachable from valid,
simple GLSL. **Per-page helpers and a robust context are worth having under B
too.**

**Under C**: the same position as B (TSL becomes a checked tree).

## 8. Verification, held to the existing bar

- **References**: three.js's `WebGLRenderer` in headless Chromium on the same
  llvmpipe (`reference/make_ref.sh`; cachyos Mesa 26.3, and ae-x64 Mesa 23.2.1
  with `RASTER=llvmpipe-mesa23`).
  - For the ocean: a fixed `time` for Water and Sky, OrbitControls' start
    pose, and the stats and GUI left out, as on the earlier pages. Held to
    within 1/255 and 6/255 tallies on both lanes.
  - For bloom: the canvas's `antialias: true` gives multisampled edges that
    ae3d's canvases lack. They are measured on the pictures, as transmission's
    edge was, or with a second reference at `antialias: false`.
- **Intermediate targets**: a spec-only `readRenderTargetPixels` (a new
  helper message reading one target back). Then the mirror target, the sky's
  noise and each bloom mip can be held to three.js's own reads of them, which
  places an error before it reaches the final picture.
- **ae3d unit tests** (`tests/test_batch.ae` style, on a Linux lane):
  - a program draw's pixels;
  - a target written in one pass and read in the next;
  - mipmaps made;
  - per-draw state (depth write off, additive blend over a float target);
  - the refusals: feedback loop, a type mismatch, too many samplers, each gate
    rule, a program that fails to compile and the draws naming it;
  - negative controls, so that a test is shown to fail first.
- **sae specs** (`spec_gfx_service`): malformed program and target sections
  refused with the helper still drawing; a page whose shader loops forever
  killed and told; under per-page helpers, a second page's scene still
  drawing.
- **B against A**: each page drawn through both, every pixel within 1/255,
  plus the translator's coverage run under Node over `ShaderChunk` and every
  example's shaders.
- **Regression**: `webgl_lights_hemisphere`'s sky drawn by its own GLSL
  instead of the `aeShader = 'sky'` mark, held to its existing reference. That
  retires ae3d's hand copy (material 5) once A or B is the path.

## 9. Size

For comparison, the transmission step (PORT.md 21) was one long Opus
session.

| Piece | three.js `sae-port` | ae3d | sae | Sessions |
|---|---|---|---|---|
| Plumbing and A, to the ocean page (v14 format; G1 to G3; `ae3d.batchprograms` with the gate and bridge; AeRenderer targets, passes and program draws; WebGLOutput and setEffects; the PMREM of a target cube; references and parity on both lanes) | ~2,000 lines | ~3,500 (batch ~1,700, batchprograms ~900, gl/module ~350, tests ~800) | ~600 (mirrored checks and limits, the flag, the helper per page, specs, docs) | 4 |
| The bloom page (`EffectComposer` falls out of the API; the GLB and AnimationMixer page; the MSAA edges) | ~400 | ~200 | ~100 | 1 |
| B: the translator and tree path made the default (JS GLSL front end and lowering ~4,000 to 5,000; tree rebuild and check ~1,000; vocabulary: mat3, bvec, cube samplers, local arrays, out-params, swizzles, across GLSL, MSL and CPU, ~2,000) | ~4,500 | ~3,000 | ~200 | 5 |
| C instead, to a first webgpu page (an `AeBackend` for three.js's `Renderer`, TSL to quote, the same plumbing) | ~5,000 | ~3,500 | ~600 | 6 to 8 |
| Later, per feature: G4 custom attributes, depth textures, MRT, 3D or array targets | | | | ~0.5 to 1 each |

These are estimates from reading the code, not measurements. The plumbing
estimate is the most reliable. The translator's is the least, because GLSL's
long tail (the preprocessor, swizzle writes, `out` parameters) is where such
estimates go wrong.

ae3d is PR-only. Build v14 (programs language 1, targets, passes, draw state,
the environment from a target cube) as one PR. Language 2 (trees), with its
vocabulary growth, is the next batch version and the next PR.

## 10. Build order

1. **ae3d v14 and G1 to G3** with unit tests, on a Linux lane. Do the sky's
   noise target first: one program, one target, drawn once and read through
   mipmaps. It is the smallest whole slice of targets and programs.
2. **webgl_shaders_ocean without bloom**: Water (its mirror pass with the
   oblique camera, through `onBeforeRender`), Sky, the box lit by the PMREM of
   the sky drawn as six passes, with `setEffects` left out. Held to a
   reference made the same way.
3. **The ocean with `setEffects([bloomPass])`**: WebGLOutput, the bloom chain,
   the additive blend. The page as upstream has it.
4. **webgl_postprocessing_unreal_bloom**: `EffectComposer`, `OutputPass`
   (ES 1.00), the GLB.
5. **sae's part**: the flag, the mirrored checks, the per-page helper and the
   security specs. This could run beside steps 2 to 4.
6. **B**, with A as its oracle on these pages. Then make it the default.
7. Retire the sky mark (material 5) behind the hemisphere page's reference.

## 11. Open decisions, and what could not be determined

**For Paul**:
1. **May page GLSL reach a driver at all, even behind a flag?** If not, skip
   A's passthrough (G2, G3 and the gate) and build B directly: about two
   sessions more before the first page, with no oracle.
2. If A is allowed, **the flag's name and default**, and whether it implies
   `--uncontained-gfx`.
3. **One helper per page** that uses programs, or keep one shared helper.
4. **Floats for every float target** (the transmission precedent), or real
   RGBA16F/R16F targets, at the cost of llvmpipe's rounding difference.
5. **Where B's translator runs.** In JavaScript, as proposed: testable under
   Node, run once a program on QuickJS, with the helper still checking the
   tree. Or in Aether in the helper: nothing trusted from the page, but a
   GLSL front end written in Aether.
6. **glslang or SPIRV-Cross as dependencies** of sae-gfx (D1), now or when a
   Vulkan or Metal helper comes.

**For Nic**:
1. **G1** (per-draw depth, colour write and blend state in `gl/module.ae`'s
   canvas draws), which every option needs, and whether Vulkan parity for it
   is wanted now or when the batch reaches Vulkan.
2. **G2 and G3** (a program from GLSL text, and its canvas draw), needed by A
   only.
3. For B, **growing quote's vocabulary** (a `mat3` type, `bvec` and the
   relational functions, cube samplers, local arrays) in `ae3d.gpu` and
   `ae3d.shaderlib`, and whether building trees at run time through
   std.quote's C constructors is a use he is content to support.

**Not determined**:
- Whether **Apple's GLSL 4.10 compiler** takes three.js's ES 3.00 text with
  the bridge of 4.4. That was not tried: nothing was run on the Mac. Mesa iris
  and llvmpipe, and glslang's desktop mode, take all of it.
- llvmpipe's **draw-time JIT** for these programs, and the ocean's **GPU time
  per frame** (a mirror pass, the main pass, about 13 bloom passes and the
  output pass). Transmission's 76 to 79 ms for three passes suggests a few
  hundred ms on llvmpipe at the usual size.
- The QuickJS cost of `WebGLPrograms.getParameters` and program assembly. It
  runs once a program, and Water's is the largest at 40 KB, so I expect tens
  of milliseconds.
- Whether any of ae3d's batch materials assume a projection without an
  oblique near plane (fog, shadows, the transmission refraction). Read
  `ae3d.batchmaterials` for that before step 2. The box in the mirror pass is
  the case that would show it.
- Nic's position on G1 to G3.

**Probe method, for anyone repeating it.** The scripts are not committed;
they were in a scratch directory.
- A Node ESM resolve hook maps `three` to `src/Three.js` and `three/addons/*`
  to `examples/jsm/*`.
- A `Proxy` WebGL2 context:
  - capability `getParameter`s answered: 16 units, `WebGL 2.0`;
  - `shaderSource` recorded, and the attached shaders written out at
    `linkProgram`;
  - every other call a no-op.
- `new WebGLRenderer({ canvas, context })` renders the ocean scene, then a
  full-screen quad with each bloom material and `OutputPass`'s.
- On cachyos, a 40-line C program over EGL surfaceless (`-lEGL -lGL`):
  - makes a core context of the given version;
  - compiles and links each vertex and fragment pair;
  - prints the driver's log on failure.

  `LIBGL_ALWAYS_SOFTWARE=1` selects llvmpipe.
- The example counts walk each `webgl_*.html`'s imports through
  `examples/jsm` and look for the class names in the page and everything it
  imports.
