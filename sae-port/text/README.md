# three.js's procedural text example on sae

`examples/webgl_geometry_text.html`, as a sae page (`page/index.ts`): the words
"three.js" as `TextGeometry` (three.js's `FontLoader` and `TextGeometry` from
`examples/jsm`, the optimer bold typeface from `examples/fonts`), extruded
20 deep and bevelled, two `MeshPhongMaterial`s as a material array (the front
flat shaded, the side smooth) chosen by the geometry's groups, shown twice
(the second copy mirrored under a translucent `MeshBasicMaterial` plane), in a
linear `Fog`, under a `DirectionalLight` and a `PointLight`. A drag spins the
text; keys type new text (the first clears it, BackSpace takes a letter).
three.js's JS runs unmodified on sae's engine; `AeRenderer` sends each mesh of
a material array as one draw a group; sae's GPU helper (sae-gfx: ae3d in a
process of its own) draws them; `gfx.view` shows the picture.

Nothing in ae3d or its batch format changed (version 10). Two things were
missing outside it, both fixed on this side:

- **Material arrays** (`src/renderers/sae/AeRenderer.js`). A mesh whose
  `material` is an array is drawn a group at a time, as
  `WebGLRenderer.projectObject` draws it: each of the geometry's `groups`
  with `material[group.materialIndex]` (nothing for a geometry with no
  groups, or a group whose material is missing or not `visible`), the
  group's part of the index (or of the vertices, for a geometry like
  `ExtrudeGeometry`'s, which is not indexed) intersected with the geometry's
  `drawRange` as `renderBufferDirect` does. Each group is a mesh of its own in the
  batch (the existing drawRange mechanism: a derived mesh, flat shading and
  all), keyed by the geometry and the group when nothing morphs, so the text
  of "three.js" is 18 groups, 36 draws with its mirrored copy, 37 with the
  plane, and 19 meshes of about 1,700 vertices: the two copies share a
  geometry, so they share each group's derived mesh and differ only in their
  draws' materials and matrices (a morphed mesh's is still its object's own).
  The batch's first frame was 2,004,724 bytes (37 meshes, 62,140 vertices)
  and is 1,010,260 (19 meshes, 31,072 vertices); every later one, 15,628.
- **A picture whose draws blend** (`sae/gfx/main.ae`, sae-gfx). Where a blended
  draw lands, ae3d's picture comes back with an alpha below 1 (0x80 under the
  translucent plane at opacity 0.5; its colour is right, the plane's 0.5 white
  over black), and a page's view, which shows the picture's alpha, then showed
  the plane at 0.5 x 0.5 over black: a quarter of three.js's brightness
  instead of a half (measured: opacity 0.25, 0.5, 0.75 and 1 gave 0.06, 0.25,
  0.56 and 1.0 of the plane's colour, with the fog off too). A three.js canvas
  that is not `alpha: true` is opaque. sae-gfx now reads the batch's clear
  alpha (header word 39) and, when it is exactly 1, writes alpha 255 into
  every pixel of the picture before it sends it; a clear alpha below 1 (a page
  asking for a transparent view) is left as ae3d draws it. This is a
  workaround on sae's side for what ae3d's blend state leaves in the alpha
  channel; no ae3d file was touched (the cause is in ae3d's blending, which
  another agent's batch bump may well be near: for Paul or Nic). The earlier
  pages had no normal-blended draw with an opacity below 1 (the drawrange
  example's blended draws are additive, on a float layer), so this is the
  first page to meet it.

Already in AeRenderer and used as they stand: linear `Fog` (since ae3d.batch
version 3), the transparent plane drawn after the opaque draws in three.js's
order, a `PointLight` with `decay` 0 and `distance` 0, `scene.background`
colour.

## Screenshots

![the text page in sae's window](screenshots/sae-window.png)

*The page in sae's window, the reference pose, on cachyos (CachyOS, Mesa 26.3
llvmpipe, Xvfb), 2026-12-10.*

| sae (ae3d, through the GPU helper) | three.js's WebGLRenderer (llvmpipe) |
|---|---|
| ![sae's view](screenshots/sae-view.png) | ![three.js's picture](reference/three-776x460-three.js-llvmpipe.png) |

*The same pose, the view's exact pixels: left from sae on cachyos; right three.js's own WebGLRenderer in a headless Chromium on the same Mesa llvmpipe (`reference/make_ref.sh`, RASTER=llvmpipe).*

Differences from the example, each said in `page/index.ts`: the example's
`init` (without its renderer and events), `createText`, `refreshText`, its two
keyboard handlers and its pointer handlers are functions of thrae.js's
(`text.js`), the example's line for line, so that `profile.js` and
`reference/ref.html` run the same code, the point light's hue a number
(`HUE`, 0.55: the example's is `Math.random()`) so that pictures can be
compared; the typeface JSON comes by sae's `http.get` from the page's own
origin into `FontLoader.parse` (what `FontLoader.load` does after its fetch),
and only optimer bold is shipped (`page/fonts/`, with its licence): the
example's "change font" and "change weight" are not on the page (the other nine
typefaces are in `examples/fonts`, one file each); no lil-gui panel, so
"change color" and "change bevel" are buttons; sae's `vg.on_key` is the
keyboard (see below) and the view's drags go through `AePointerSurface` as the
example's pointer events; `renderer.clear()` is not called (AeRenderer clears each
batch); no antialiasing; "Pause", "Resume" and "Reference pose" buttons.

**Keys: yes, sae pages take them.** `vg.on_key(view, fn)` gives the page each key
press while the view has the keyboard focus (the page asks for it:
`ui.set_focusable` and `ui.focus`), its name GDK's ("a", "BackSpace", "comma");
`ui.key_text(name)` turns a name into what it types, which is the example's
`keypress` character. So the text really changes as keys are typed, in a
window as well as in the spec (`b.vg_key("s")`).

`build.sh` bundles `three-sae.js` (the core, `AeRenderer`, `AePointerSurface`,
`FontLoader`, `TextGeometry`, `text.js`) with esbuild (0.25) into
`dist/three-sae.js` and copies it to `page/`; and `dist/profile.js`, the same
as a classic script with the typeface as a string and `profile.js` after it.
The committed `page/three-sae.js` is the plain bundle (no accelerator routes:
none was written for this page).

## Held to three.js's picture

The reference pose: the group turned to 0.5 radians (the example's eased
rotation arrived), the point light's hue 0.55, 776 by 460, the words
"three.js", and then the words "sae" typed through sae's key events (the
first key clears the text, `s`, `a`, `e`, an `x` that BackSpace takes
back). Every pixel held to three.js's own `WebGLRenderer`'s picture of it
(`reference/check.py`: at least 97% within 6/255, the median at most 2/255),
and what is drawn on its own (the pixels where either picture is further than
3/255 from the black background, 251,000 of 357,000):

| sae on cachyos (Mesa 26.3 llvmpipe) | every pixel within 1/255 | within 6/255 | worst | what is drawn within 6/255 |
|---|--:|--:|--:|--:|
| "three.js", against three.js on the same llvmpipe | 100.00% | 100.00% | 50/255 | 100.00% |
| "three.js", against three.js on SwiftShader | 99.93% | 99.95% | 192/255 | 99.93% |
| "sae", against three.js on the same llvmpipe | 100.00% | 100.00% | 1/255 | 100.00% |
| "sae", against three.js on SwiftShader | 99.96% | 99.97% | 153/255 | 99.96% |

(2026-12-10; all four held by `spec_text.ae`.) The pixels past 6/255 against
SwiftShader are the rasterisers' (an edge pixel of a glyph's side wall); on
the same llvmpipe the median and the 99th percentile are 0/255.

## Its JavaScript's time

The cost is three.js's library code, once for each letter typed
(`Font.generateShapes`, then `ExtrudeGeometry`'s extrusion and
triangulation, `computeVertexNormals`), not each frame: a frame is the
scene walked and 37 draws written.

In the page on QuickJS (`spec_text.ae`: "text start-up", "text typed", "text
js"; cachyos, an N100, Xvfb, the helper on llvmpipe sharing its four cores):
`TextGeometry` for "three.js" (31,068 vertices, 18 groups) 259 to 262 ms; "sae"
typed again (bevel toggled, 3,336 vertices) 30 ms; the first picture 633 to
662 ms after the page began (the font fetched and parsed, the text made, the
first batch handed over and drawn); the frame's JavaScript (`text js:`, the
median of 60 frames: `animateText` and `renderer.render`, 37 draws) 1.30 ms.
The helper draws the batch (62,140 vertices, 20,714 triangles) in about 28
ms on llvmpipe.

`profile.js` (no window; `dist/profile.js` run by `saejs`, sae's engine, and
by Node; the median of 10 runs after 2 warm-ups; ms):

| | font parse | `createText` "three.js" (31,068 vertices) | "three.js" typed a letter at a time (8 keys, total) | the last key | `renderer.render` (37 draws, steady) |
|---|--:|--:|--:|--:|--:|
| Mac (M6), QuickJS (`saejs`) | 0.3 | 91 | 420 to 510 | 85 to 105 | 0.3 to 0.5 |
| cachyos (N100), QuickJS | 0.44 | 114 | 546 | 114 | 0.67 |
| Mac (M6), Node (V8 JIT) | 1.1 | 5.3 | 20 | 3.4 | 0.18 |
| cachyos (N100), Node | 3.8 to 4.0 | 5.9 to 7.1 | 22 to 27 | 5 to 6.4 | 0.33 to 0.39 |

QuickJS is about 20 times Node here on `createText` (91 ms against 5.3 on the
Mac, 114 against about 6 on cachyos), and a letter typed late in a word costs
as much as the whole word did in Node: typing "three.js" key by key is half a
second of JavaScript on cachyos, each key a visible hitch (the page does not
freeze: a key's `createText` is one callback, the longest 114 ms, well inside
sae's 5 s limit). The first render after a letter (the new group meshes made:
flat shading unshares each triangle's vertices) is about 1 ms (QuickJS),
the steady frame under 1 ms.

Where `createText`'s time goes (one run, ms, Mac QuickJS, "three.js"):
`Font.generateShapes` 2 to 6, `ShapeUtils.triangulateShape` (Earcut, 9
calls) 3 to 5, `ExtrudeGeometry` as a whole 58 to 81: the triangulation is
not the cost, the extrusion's own loops are. Node's CPU profile (200 us sampling over 150 runs
of `createText`) names the functions of `ExtrudeGeometry`'s constructor that
take the time, by self time: `addVertex` 16% and `addUV` 14% (each pushes
three or two numbers onto a JS array, per vertex of every face of every
glyph: 31,068 vertices), `f4` (a quad of the side walls, calling both),
`generateSideWallUV` 3%; then `Float32BufferAttribute` construction (the
arrays copied into typed arrays) 4%, `BufferAttribute.getX`/`setXYZ` 6%
(`computeVertexNormals` and `normalizeNormals`, 4%), and the garbage
collector 5%. The accelerator routes the earlier pages have (sae-accelerators)
could take `ExtrudeGeometry`'s arrays-building loops and
`computeVertexNormals`; none is built here (as asked: the hot functions are
named, not routed).

## Verified (2026-12-10)

`spec_text.ae`, on cachyos (CachyOS, Mesa 26.3.1 llvmpipe under Xvfb,
`SAE_TEXT_RASTER=llvmpipe`), an 800x600 window (a 776x460 view under the
buttons), sae and sae-gfx built with Aether 0.974.0, ae3d at main
(`1479fc17`, ae3d.batch version 10):

- the font parsed and the first text made; the first picture shown;
- one mesh a group: 36 meshes and 37 draws, no error from the helper;
- the page's JavaScript timed ("text js");
- a drag across the view turning the text (the picture changes);
- Pause and Resume (each greyed out while the other applies);
- "Reference pose" of "three.js": 37 draws, every pixel held to three.js's
  pictures, above;
- keys through sae's events (`vg.on_key`): `s` clears the text and types
  itself, `a`, `e`, `x`, then BackSpace; "sae"'s reference pose held
  likewise (13 draws); "change bevel" makes the text again, bevelless.

```sh
ESBUILD=/path/to/esbuild sae-port/text/build.sh
cd ~/scm/sae && SAE_TEXT_RASTER=llvmpipe SAE_TEXT_DIR=~/scm/three.js/sae-port/text SAE_TEST_FLAGS=--uncontained-gfx tests/run_spec.sh ~/scm/three.js/sae-port/text/spec_text.ae ~/scm/three.js/sae-port/text/page
SAEJS=~/scm/sae/target/saejs; $SAEJS sae-port/text/dist/profile.js   # or: node sae-port/text/dist/profile.js
```

To watch it:

```sh
cd ~/scm/sae && target/pageserver ../three.js/sae-port/text/page 8090 &
~/scm/sae/target/build/bin/sae http://127.0.0.1:8090/ --uncontained-gfx
```

References for another view size or other words:
`reference/make_ref.sh W H [WORDS]` (python3 and chromium; it serves this
checkout on 127.0.0.1 while it runs), and with `RASTER=llvmpipe` under
`xvfb-run` the llvmpipe one.

## What is left

- Blended draws leave ae3d's picture alpha below 1; sae-gfx hides it for an
  opaque clear (above). The cause is in ae3d (not touched here).
- The other nine typefaces, and "change font" / "change weight".
- Accelerator routes for `ExtrudeGeometry`'s construction.

The earlier pages hold with AeRenderer's material arrays and sae-gfx's opaque
pictures (each page's bundle built again; the same builds, cachyos, 2026-12-10;
every page's spec passing): cube, crate (99.99%), horse (99.69%), spotlight
(99.88%), hemisphere (99.96%), pointlight (99.96%), instancing (99.73%),
helmet (98.97%), drawrange (99.64%), marchingcubes (99.98%), terrain (100.00%) and
interactive (99.90%), their numbers as they were; sae's `spec_nav` (51),
`spec_aevg` (11), `spec_gfx_service` (3), `spec_gfx_queue` (14) and
`tests/check_gate.sh`.

## ae-x64's own llvmpipe (2026-12-10)

ae-x64's Mesa 23.2.1 llvmpipe (LLVM 15) is not cachyos's Mesa 26.3, so the
page also has pictures of three.js drawn on ae-x64's own llvmpipe
(`reference/three-*-llvmpipe-mesa23*.png`, from `make_ref.sh` with
`RASTER=llvmpipe-mesa23` and a Chrome for Testing that draws on the host's
Mesa; `../REFERENCES.md` has the recipe and the proof). With
`SAE_TEXT_RASTER=llvmpipe-mesa23` the spec holds sae's picture to them (with
`SAE_TEXT_RASTER=llvmpipe` to the Mesa 26.3 ones, cachyos, unchanged).

Both word sets every pixel 100.00% within 1/255 and 6/255 (worst 50/255 for
`three.js`, 1/255 for `sae`); against SwiftShader 99.95% / 99.97% within 6/255
as before.
