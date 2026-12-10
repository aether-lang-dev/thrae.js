# three.js on sae (branch `sae-port`)

This branch runs three.js inside [sae](https://github.com/aether-lang-dev/sae-it-aint-so),
the fat-UI page browser of the Aether family, with
[ae3d](https://github.com/aether-lang-dev/ae3d) doing the drawing. It is a
fork of [mrdoob/three.js](https://github.com/mrdoob/three.js), kept by the
Aether family (Paul Hammant, Nic Maman, with Claude and Codex).

- `dev` mirrors upstream and is never committed to.
- `sae-port` is the work. It was branched from upstream `dev` at
  `6c4e631a1fb1afb4b1857b7adbf5fd99d39e150f` (2026-11-26).
- Upstream changes are merged in when they make sense; nothing is sent back.

three.js is MIT, `Copyright © 2010-2026 three.js authors` (`LICENSE`). Its
licence and every copyright line stay as they are. New files on this branch
are MIT too.

## The split

three.js's JavaScript stays JavaScript and runs as it is on sae's engine
(QuickJS-ng, through Aether's `contrib.quickjs`). Only the per-frame work
moves to native code, and that is ae3d's, not a port of three.js to Aether.

| Stays three.js's JavaScript (upstream files) | Done natively (ae3d, through sae) |
|---|---|
| `src/math` (`Vector3`, `Matrix4`, `Quaternion`, `Euler`, `Color`) | world-matrix propagation, if the spike shows it is the hot loop |
| `Object3D` and its subclasses: hierarchy, transforms, `userData`, events | culling, sorting, drawing |
| geometry generators, `BufferGeometry` / `BufferAttribute` | meshes on the GPU, textures, render targets |
| loaders' parsing (`GLTFLoader`, `OBJLoader`, ...) | lights, shadows, PBR |
| material classes, as parameter holders | shaders: ae3d's own, and TSL node trees lowered through ae3d's `quote` grammar |

`WebGLRenderer` and `WebGPURenderer` are replaced by an `AeRenderer`.
`renderer.render(scene, camera)` walks the scene once and sends ae3d one
batch a frame through sae's `gfx` host functions: the transforms that
changed (a typed array), geometry that is new or flagged `needsUpdate`, and
material parameters. That is one crossing a frame, not one per property
write.

Why this shape:
- A page is untrusted code, so there is no WebGL-shaped surface, and no raw
  GLSL reaching a driver (sae `docs/gpu-pages.md`).
- QuickJS is an interpreter, so the per-frame work must not be in JS.
- Code written for three.js keeps working.
- Shaders: TSL builds a tree, which ae3d checks against its `quote`
  grammar before lowering it. `ShaderMaterial`'s GLSL strings are refused
  at first.

## First steps (the spike)

1. Run `src/math`, `src/core` and `src/geometries` unmodified on sae's
   engine. Time a scene-graph update (`updateMatrixWorld`) for 1,000 to
   5,000 objects against Node. That decides whether world matrices stay in
   JS.
2. Get the README's spinning cube (`BoxGeometry` + `MeshNormalMaterial`)
   running through a first `AeRenderer` on ae3d, one batch a frame.
3. Lit materials and glTF, shown with an example upstream maintains
   (2026-11-29, `sae-port/horse/`): `webgl_morphtargets_horse`, loaded by
   three.js's own `GLTFLoader`, `MeshStandardMaterial` without maps under
   ambient and directional lights (ae3d's copy of three.js's physical
   model, aether-lang-dev/ae3d#1109), morph targets and flat shading done
   by `AeRenderer` on the CPU. Its held pose matches `WebGLRenderer`'s
   picture of it to a median of 0/255.

4. Textures (2026-11-29, `sae-port/crate/`): `webgl_geometry_cube`, the
   textured crate. `AeTextureLoader` (three-sae.js's `TextureLoader`)
   fetches the image file; `AeRenderer` sends its bytes in the batch and
   sae's GPU helper decodes it (ae3d.picture, which gained GIF), uploads it
   as three.js does (mipmapped, sRGB decoded by the sampler) and draws
   `MeshBasicMaterial` (and `MeshStandardMaterial`) with its map and uv
   matrix (aether-lang-dev/ae3d#1110, ae3d.batch version 3). Its reference
   pose matches `WebGLRenderer`'s picture to a median of 1/255.

5. Lambert, spot and hemisphere lights, shadows, tone mapping, fog and
   lines (2026-11-29, `sae-port/spotlight/`): `webgl_lights_spotlight`,
   Lucy (`PLYLoader`) under a `HemisphereLight` and a `SpotLight` with a
   projected map and a PCF shadow, `NeutralToneMapping`, its light helpers
   as lines (aether-lang-dev/ae3d#1110, ae3d.batch version 3 grown to a
   48-word header and 44-word lights). Its reference pose matches
   `WebGLRenderer`'s picture to a median of 0/255 (99.88% within 6/255). Lucy is parsed in a
   sae `Worker` (`ply-worker.js`, a runtime of its own on a thread of its
   own: sae's docs/design/workers.md), her arrays transferred back, so no
   entry of the page's runs past sae's 5 s limit and the window does not
   freeze while she loads.

6. The hemisphere light example (2026-11-29, `sae-port/hemisphere/`):
   `webgl_lights_hemisphere`, the flamingo (`GLTFLoader`, morph targets,
   `MeshStandardMaterial`) over a Lambert ground under a `HemisphereLight`
   and a `DirectionalLight` with a PCF shadow, in a `Fog`, inside the
   example's sky dome. The sky's `ShaderMaterial` is drawn by ae3d's copy
   of its GLSL, ported by hand (material 5, aether-lang-dev/ae3d#1111), for a `ShaderMaterial` the
   page marks `userData.aeShader = 'sky'`; ae3d's standard material gained
   three.js's indirect specular (ambient and hemisphere radiance);
   `AeRenderer` makes a shadow camera's projection when it first makes its
   shadow, as `WebGLShadowMap` does. Its reference pose matches
   `WebGLRenderer`'s picture to a median of 0/255 (99.96% within 6/255;
   the flamingo and its shadow 98.15%).

7. Point lights, their cube shadows, Phong, alpha maps and OrbitControls
   (2026-11-30, `sae-port/pointlight/`): `webgl_shadowmap_pointlight`, two
   `PointLight`s each in a striped `MeshPhongMaterial` cage cut by an
   alpha map at `alphaTest` 0.5, inside a Phong box, each casting its
   cube's PCF shadow (ae3d.batch version 4: the cube's six faces in one
   map, read as three.js's `getPointShadow` reads its cube texture). The
   camera is three.js's `OrbitControls` on an `AePointerSurface`, which
   turns the view's drags and wheel steps into pointer events. Its
   reference pose is held to `WebGLRenderer`'s picture of it (README).

8. Instancing (2026-12-01, `sae-port/instancing/`):
   `webgl_instancing_dynamic`, 10,000 boxes of one `InstancedMesh`
   (`MeshStandardMaterial` with a map), their matrices rewritten every
   frame and their colours swept by the example's TWEEN, the camera on a
   `THREE.Timer`. `AeRenderer` sends an `InstancedMesh` as an instance set
   (ae3d.batch version 5): its `instanceMatrix` and `instanceColor` arrays
   copied whole into the batch when their versions move, and ae3d draws it
   in one instanced draw. The page's JavaScript is the cost: the example's
   loop over 10,000 instances on QuickJS is the baseline the accelerators
   (`sae-accelerators`) are measured against (README). Its
   `scene.environment` was drawn from step 9; till then two stand-in
   lights lit the boxes.

9. Environment maps (2026-12-01, `sae-port/instancing/`): the dynamic
   instancing example's `scene.environment`,
   `PMREMGenerator.fromScene(new RoomEnvironment(), 0.04)`, its only light.
   `AePMREMGenerator` keeps the scene it was made from; `AeRenderer` sends
   that scene once (its lights and draws, the blur, near and far), and
   ae3d makes three.js's PMREM of it in the GPU helper as three.js's
   PMREMGenerator does: the scene drawn into a cube, blurred, mipmapped,
   then filtered by GGX and integrated level by level, each pass a quoted
   shader of ae3d's (ae3d.batch version 6, aether-lang-dev/ae3d#1219). The standard, Lambert and Phong
   materials take its irradiance, and the standard its radiance, through
   `scene.environmentIntensity` and `environmentRotation`, as three.js's
   lights_fragment_maps does. The stand-in lights are gone; the reference
   pose is held to `WebGLRenderer`'s picture with the environment (README).

10. The glTF loader example (2026-12-02, `sae-port/helmet/`):
    `webgl_loader_gltf`, the Damaged Helmet (this checkout's copy, loaded by
    three.js's own `GLTFLoader`) lit by and set against
    `royal_esplanade_2k.hdr.jpg`, an Ultra HDR image, as `scene.environment`
    and `scene.background`, `ACESFilmicToneMapping`, `OrbitControls` with
    damping. `AeRenderer` sends the standard material's whole map set as a
    glTF has it: its colour map, a tangent-space normal map (its frame made
    from the screen derivatives, three.js's `getTangentFrame`, the mesh
    having no tangents), the metalness and roughness maps, an ambient
    occlusion map and an emissive map, each with its own uv matrix, its
    images flipped as `flipY` false asks and held at their edges as their
    wrapping asks (ae3d.batch version 7, aether-lang-dev/ae3d#1220). `AeUltraHDRLoader` is three.js's
    `UltraHDRLoader` with its parse kept and its decoding left to the GPU
    helper (a page has no `createImageBitmap` or canvas), which decodes the
    two JPEGs and works out the light as the loader does. ae3d makes the
    image's PMREM as `PMREMGenerator.fromEquirectangular` makes it, and the
    plain cube `WebGLCubeRenderTarget.fromEquirectangularTexture` makes for
    a sharp background, and draws the background first as three.js's
    `backgroundCube` material does, from the PMREM at the
    `backgroundBlurriness` slider's roughness. Its reference pose is held
    to `WebGLRenderer`'s picture of it (README: the helmet's normal-mapped
    metal is where two rasterisers part).

11. Points, drawRange and additive blending (2026-12-02, `sae-port/drawrange/`):
    `webgl_buffergeometry_drawrange`, 500 of 1,000 particles in a box, each
    joined by a fading line to every other within minDistance, an O(n²)
    JavaScript loop each frame writing the lines' positions and colours, the
    lines geometry's drawRange the connections made; points, lines and the
    box's outline added to what is there. `AeRenderer` draws `Points` with
    `PointsMaterial` (ae3d.batch version 8, aether-lang-dev/ae3d#1226: each point a square of its size
    in pixels, attenuated or not, as a GL point is drawn), sends a
    geometry's drawRange as the part drawn (a line's or a point's mesh bare,
    its positions and colours alone, again whenever the range or its
    attributes move), blends a transparent material over what is there and
    adds an AdditiveBlending one (ae3d draws a batch with an adding draw on a
    float layer, then copies it), and draws the transparent draws after the
    opaque ones in three.js's order. The page's loop is a function of
    thrae.js's (`particles.js`, `connectParticles`), routed whole by
    `sae-port/accel` (its particles' velocities and counts gathered by
    sae-accelerators' new `objarr:w`). Its reference pose is held to
    `WebGLRenderer`'s picture of it (README).

12. Marching cubes, cube textures and a material's own envMap (2026-12-03,
    `sae-port/marchingcubes/`): `webgl_marchingcubes`, ten metaballs over a
    floor in a 28-cubed field, filled and polygonized each frame by the
    examples' `MarchingCubes` in JavaScript (as upstream ships it), the
    geometry's drawRange the triangles made, drawn with the example's
    shiny `MeshStandardMaterial` (metalness 1, roughness 0.1) whose own
    `envMap` is the SwedishRoyalCastle cube texture. `AeCubeTextureLoader`
    (three-sae.js's `CubeTextureLoader`) keeps the six files' bytes;
    `AeRenderer` sends them as one cube texture, and a draw names its
    material's envMap as an environment of its own, with its
    envMapIntensity and envMapRotation, in the scene's environment's place
    (ae3d.batch version 9, aether-lang-dev/ae3d#1227, merged: the
    cube's PMREM made as `PMREMGenerator.fromCubemap` makes it, flipEnvMap
    -1; a cube texture can be scene.environment and scene.background too).
    ae3d's vertex shaders now make each normal a unit normal before it is
    interpolated, as three.js's normal_vertex does: MarchingCubes' normals
    are the field's gradients, of all lengths, and its blobs' sharp
    reflections moved by a pixel without it. MarchingCubes' methods are
    closures its constructor makes; sae-accelerators' marker takes them
    (`MarchingCubes.this.update`, hashed with the constructor around it),
    and six routes (written in `sae-port/accel`, in sae-accelerators'
    three.js pack since 2026-12-03: MarchingCubes is an addon three ships)
    take all six, `update`'s kernel polygonizing every cell in one call. Its reference pose is held to `WebGLRenderer`'s
    picture of it (README: on the same llvmpipe, every pixel within 1/255).
    Since version 11 the example's chrome and liquid are on the page too (a
    `MeshLambertMaterial` reflecting the cube, and refracting a second one
    at `refractionRatio` 0.85, each its own envMap as envmap_fragment reads
    it), held to `WebGLRenderer`'s pictures of them (README: 100.00% within
    6/255 on the same llvmpipe).

13. Start-up work, FogExp2 and a canvas a page draws itself (2026-12-03,
    `sae-port/terrain/`): `webgl_geometry_terrain`, a 7500-square
    `PlaneGeometry` of 256 by 256 vertices raised to a heightmap of four
    octaves of the examples' `ImprovedNoise`, its `MeshBasicMaterial`'s map
    that heightmap shaded pixel by pixel on a 2D canvas and drawn four times
    the size (1024 by 1024, a `CanvasTexture`), in a `FogExp2` the colour of
    the background, the camera on the examples' `FirstPersonControls`. This
    time the JavaScript that matters runs once, at start-up (262,144 calls
    of `ImprovedNoise.noise`, 65,536 pixels shaded, a million drawn and
    lifted by the example's seeded noise), not each frame. A page has no
    canvas, so `AeCanvas` (`src/renderers/sae/AeCanvas.js`) does in
    JavaScript what the example asks of one (fillRect, getImageData,
    putImageData, scale, drawImage magnified between pixels; its bytes those
    of Chromium's canvas but for a level, here and there, which a browser's
    own differ by between its GPU and software canvases), and `AeRenderer`
    sends a texture of its pixels, or of a `DataTexture`'s, as they are
    (ae3d.batch version 10, aether-lang-dev/ae3d#1229, with three.js's
    `FogExp2`). The example's generation is a function of thrae.js's
    (`terrain.js`), its seeded `Math.random` the example's, so that
    `sae-port/accel` routes its loops: the heightmap's octaves, the shading,
    the noise and `AeCanvas`'s magnification, each a kernel. Its reference
    pose is held to `WebGLRenderer`'s picture of it (README).

14. Picking, 2,000 draws and frustum culling (2026-12-03,
    `sae-port/interactive/`): `webgl_interactive_cubes`, 2,000 cubes, each
    its own `Mesh` of one `BoxGeometry` with a `MeshLambertMaterial` of its
    own colour, the camera going slowly round them, and every frame a
    `Raycaster` from the pointer through all 2,000 (three.js's
    `intersectObjects`: `Mesh.raycast` on each, a bounding sphere, then the
    triangles of the few the ray comes near) and the nearest lit with
    emissive red. This time the JavaScript that costs is three.js's own
    library code, not the page's: the raycast and the renderer's
    `scene.updateMatrixWorld` over 2,000 objects; so its routes are in the
    public collection (sae-accelerators' three.js pack: `Mesh.raycast`,
    `Mesh._computeIntersections`, `Matrix4.invert`), where any three.js app
    that raycasts takes them. The pointer is sae's `vg.on_move` over the
    view, the example's `onPointerMove`. `AeRenderer` now culls as
    `WebGLRenderer` does: a plain mesh outside the camera's frustum
    (`Frustum.intersectsObject`) is not sent (about 540 of the 2,000 are
    drawn), a mesh casting a shadow, an instance set and a morphed, skinned
    or flat-shaded mesh always are. The batch's format needed nothing new
    (version 10). The cubes' places and colours come from a seeded
    generator (`picking.js`), so that its reference pose, and the cube
    three.js's own `Raycaster` picks there, are held to `WebGLRenderer`'s
    (README).

15. A Lambert's or Phong's own envMap (2026-12-10, `sae-port/cubemap/`):
    `webgl_materials_cubemap`, Walt's head (`WaltHead.obj`, 48,480
    vertices, parsed by the examples' own `OBJLoader`, which stays
    JavaScript) three times, each a `MeshLambertMaterial` whose `envMap` is
    the SwedishRoyalCastle cube texture: reflecting it and multiplied
    (`MultiplyOperation`, reflectivity 1), refracting it
    (`CubeRefractionMapping`, `refractionRatio` 0.95), reflecting it mixed
    in at 0.3 (`MixOperation`), the cube the scene's background, the camera
    on `OrbitControls`. three.js reads such an envMap as it is, not as a
    PMREM (`usePMREM` is false for these two materials with an envMap), in
    envmap_fragment: the view's direction to the pixel reflected about its
    normal or refracted through it, read from the cube at the level the
    pixel's footprint asks, then combined with the outgoing light. So
    `AeRenderer` sends a plain cube of the texture (the one a background
    has) as the draw's own environment, with the material's mapping,
    `combine`, `reflectivity` and `refractionRatio`, and ae3d's Lambert and
    Phong do what envmap_fragment does (ae3d.batch version 11,
    aether-lang-dev/ae3d#1397: draws grow to 101 words).
    `AeCubeTextureLoader` now asks for a cube's faces one after another
    (sae holds a page to eight requests in flight; the example loads two
    cube textures at once). Its reference pose, and the orange head's
    combine as Add and Multiply, are held to `WebGLRenderer`'s pictures
    (README).

16. Material arrays, translucent planes and typed text (2026-12-10,
    `sae-port/text/`): `webgl_geometry_text`, "three.js" as `TextGeometry`
    (three.js's own `FontLoader` and `TextGeometry`, the optimer bold
    typeface from `examples/fonts`), extruded and bevelled, in a material
    array of two `MeshPhongMaterial`s chosen by the geometry's groups (front
    flat, side smooth), mirrored under a translucent `MeshBasicMaterial`
    plane, in a linear `Fog`, under a directional and a point light, its
    text changing as keys are typed (sae's `vg.on_key`, `ui.key_text`) and
    spun by a drag. The batch's format needed nothing new (version 10):
    `AeRenderer` draws a mesh with a material array a group at a time as
    `WebGLRenderer.projectObject` does, each group its own derived mesh (the
    drawRange mechanism, intersected with the group), 18 groups twice and the
    plane being 37 draws. A normal-blended draw (opacity below 1) leaves
    ae3d's picture with an alpha below 1 where it lands, which a page's view
    showed through: sae-gfx now makes the picture opaque when the batch's
    clear alpha is 1 (a three.js canvas without `alpha: true` is opaque).
    The page's JavaScript is three.js's library code once a letter typed
    (`ExtrudeGeometry`'s construction, 91 to 114 ms for the word on QuickJS,
    about 5 on Node; README). Its reference poses ("three.js" and the typed
    "sae") are held to `WebGLRenderer`'s pictures of them (README: every pixel
    within 1/255 on the same llvmpipe).

17. Displacement and occlusion maps, an OrthographicCamera, three point
    lights (2026-12-10, `sae-port/displacement/`):
    `webgl_materials_displacementmap`, the ninja head (`ninjaHead_Low.obj`,
    26,652 vertices, the examples' own `OBJLoader`) in one
    `MeshStandardMaterial` (metalness 1, roughness 0.4, both sides) with a
    tangent-space normal map at `normalScale` (1, -1), an ambient occlusion
    map, a displacement map (scale 2.436143, bias -0.428408) and the
    SwedishRoyalCastle cube texture as its `envMap`, seen by an
    `OrthographicCamera` on damped `OrbitControls`, under three
    `PointLight`s of decay 0 (one circling, one on the camera). In current
    three.js an `aoMap` reads the uv of its texture's `channel`, 0 by
    default (`getChannel` in WebGLPrograms): the mesh's one uv, which ae3d
    already read it from. What was missing went into ae3d.batch version 12
    (aether-lang-dev/ae3d#1411, merged): a draw's displacement map, its uv matrix,
    `displacementScale` and `displacementBias`, ae3d moving each vertex
    along its unit normal by the map's red at level 0 as
    `displacementmap_vertex` does (in its shadow's pass too); the view
    direction of an orthographic projection, (0, 0, 1), as three.js's
    `isOrthographic` makes it (taken from the projection's last row, no
    word); three point lights; and a texture's anisotropy (step 18). The
    pose and the same at `displacementScale` 1 and 3 match `WebGLRenderer`'s
    pictures on the same llvmpipe to 100.00% of every pixel within 1/255
    (the head 99.97% to 99.98%, its worst 6 to 9/255) (README).

18. Geometries, DoubleSide and a map's anisotropy (2026-12-10,
    `sae-port/geometries/`): `webgl_geometries`, 19 `Mesh`es of the built-in
    geometries (sphere to capsule, and the examples' `ParametricGeometry`'s
    plane, Klein bottle and Mobius strip) sharing one `MeshPhongMaterial`
    with the UV-grid JPEG as its map (`RepeatWrapping`, sRGB) on both sides
    (`DoubleSide`), a `PointLight` carried by the camera, the camera going
    round and every mesh turning. The batch's format needed nothing new
    (version 11): `DoubleSide`, wrapping, sRGB and the JPEG were all there,
    and sae's pose matches `WebGLRenderer`'s on the same llvmpipe to every
    pixel within 1/255 when the map's `anisotropy` is 1. The example sets 16,
    which ae3d.batch has no word for: a batch's textures are made without the
    anisotropic filtering ae3d's own loader sets, so the grid's lines at a
    slant are blurrier than three.js's (README, "What it took": 59.4% of the
    geometries' pixels within 6/255 of the 16 picture); it wants a texture
    flag in the batch's next version. Version 12 (step 17) has it: a
    texture's flags carry its anisotropy, `AeRenderer` sends
    `texture.anisotropy` and the GPU helper filters across it, and the pose
    with the example's 16 matches `WebGLRenderer`'s on the same llvmpipe
    (100.00% of every pixel within 1/255, the geometries 99.99%).

19. MeshPhysicalMaterial's clearcoat, a cube of half floats, a canvas's
    circles (2026-12-10, `sae-port/clearcoat/`):
    `webgl_materials_physical_clearcoat`, four spheres in
    `MeshPhysicalMaterial`s with a clearcoat (the car paint's flakes, the
    fibers' carbon, the golf ball's and the red metal's scratched
    `clearcoatNormalMap`), in the pisaHDR cube (`HDRCubeTextureLoader`'s
    six Radiance files, parsed by its own `HDRLoader` on QuickJS into half
    floats, `AeHDRCubeTextureLoader` fetching them by sae's http), a
    `PointLight` going round, ACES at 1.25. ae3d.batch version 13
    (aether-lang-dev/ae3d#1418, merged) is the physical material's whole format,
    planned once for steps 19 to 21: draws grow to 166 words, 56 of them the
    physical material's: four slots (a texture and its uv matrix each, the
    maps of one texture and matrix sharing one: a glTF's), the clearcoat, the
    sheen, the specular (ior, intensity, colour) and the transmission (its
    words refused unless 0 until step 21). ae3d draws it with a pixel
    shader of its own (`physical_pixel`: the standard's sixteen samplers
    less a spot light's projected map, plus the four slots) as three.js's
    `meshphysical.glsl.js` does, and takes a cube of pixels (of bytes or
    half floats, a `CubeTexture` of `DataTexture`s) and a cube read without
    mipmaps. `FlakesTexture` draws on an `AeCanvas`, which gained whole
    circles (`arc`, `fill`), anti-aliased by distance as a GPU canvas is
    (Chromium's flakes within 1/255 at 90% of their pixels), its
    `Math.random` seeded on both sides. Its three poses match
    `WebGLRenderer`'s pictures on the same llvmpipe to 100.00% of every
    pixel within 6/255 (the spheres 99.91% to 99.96% within 1/255) (README).

20. MeshPhysicalMaterial's sheen, a GLB's own images (2026-12-10,
    `sae-port/sheen/`): `webgl_loader_gltf_sheen`, the Khronos SheenChair
    (three.js's own `GLTFLoader`: `KHR_materials_sheen` makes its fabric a
    `MeshPhysicalMaterial` with a sheen colour and roughness,
    `KHR_texture_transform` its maps' uv matrices), lit by the
    RoomEnvironment's PMREM alone. Version 13's sheen words, drawn as
    `lights_physical_pars_fragment` draws them (`BRDF_Sheen`,
    `IBLSheenBRDF`, their energy compensation); no ae3d change past step
    19's. The chair's images are inside its GLB, which `GLTFLoader` makes
    Blobs and object URLs: `AeBlob` and `AeURL` (src/renderers/sae/AeBlob.js)
    keep their bytes for `AeTextureLoader`. Its occlusion maps read the
    second uv (`texCoord` 1), which ae3d's meshes have not: left out, and
    three.js's reference pictures drawn without them. Its poses at sheen 1,
    0.5 and 0 match `WebGLRenderer`'s on the same llvmpipe to every pixel
    within 1/255 (README).

21. MeshPhysicalMaterial's transmission: designed, not built (2026-12-10).
    The example to hold it to is `webgl_materials_physical_transmission`
    (a glass sphere, `transmission` 1, `thickness`, `ior`, `roughness`,
    over the royal_esplanade Ultra HDR background the helmet page already
    draws; `webgl_loader_gltf_transmission`'s dish needs Draco and
    iridescence, so not it). Its words are in version 13 already
    (`transmission`, its map's slot, `thickness`, its map's slot,
    `attenuationDistance` (0 for three.js's Infinity), `attenuationColor`):
    building it lifts the refusal and needs no new batch version. What
    three.js does, and what each part takes here:
    - **The pre-pass** (`WebGLRenderer.renderTransmissionPass`): when the
      frame has a draw with transmission over 0, a render target of the
      drawing buffer's size (times `transmissionResolutionScale`, 1 by
      default; AeRenderer warns at any other), half floats, mipmapped
      (`LinearMipmapLinearFilter`), always 4x multisampled (#26177), in the
      linear working space, is cleared to the clear colour (white at half
      alpha when the clear alpha is under 1), the background drawn into it,
      then every opaque draw with tone mapping off (fog and the lights as in
      the frame); its mipmaps made; then each double-sided transmissive
      draw's back faces drawn into it too, and its mipmaps made again. In
      ae3d.batch: a float canvas of the batch's size with its mip chain
      (`gl.renderer_canvas_new_float(r, w, h, levels)`, as an environment's
      cube is made), drawn before the frame's canvas as the shadow maps are,
      with the frame's draw context but `toned` 0 and `encode` 0 (linear,
      as an environment's capture is); the opaque draws are the batch's
      draws that neither blend nor transmit, in the batch's order. No
      `ae3d.gl` change is needed. Not the same: no multisampling (ae3d's
      canvases have none), so the edges of what the glass shows are a
      single sample's, not four averaged; where the glass shows only the
      background (the example) that does not show.
    - **The physical pixel shader** (`transmission_fragment`,
      `getIBLVolumeRefraction`): the transmission (times its map's red) and
      the thickness (times its map's green); the view's direction refracted
      through the normal at 1/ior, scaled by the thickness and the model
      matrix's columns' lengths (a uniform from the draw's world matrix),
      its exit point projected through the lens to the target's uv; the
      target read with `textureBicubic` (four bilinear taps a level, two
      levels) at log2(its width) times `applyIorToRoughness(roughness, ior)`;
      Beer's law for the attenuation colour and distance; times
      (1 - EnvironmentBRDF) and the diffuse contribution; `totalDiffuse`
      mixed to it by the transmission, and the alpha by
      `transmissionAlpha`. All in the eye's space (the view's turn undone
      where three.js uses world space); the target bound in slot 4, so a
      transmissive draw has three slots for its maps (the batch refuses a
      fourth texture there), and its size a uniform.
    - **The order**: three.js draws opaque, then transmissive (front to
      back, as opaque), then transparent. AeRenderer puts a draw with
      transmission over 0 after the opaque ones and before the
      transparent ones, and ae3d draws the batch in its order, as now.
    - **Dispersion** (`USE_DISPERSION`: three refraction rays, one a
      channel) is one more float; version 13 has no word for it, so a
      dispersion over 0 stays warned (or takes a word in the next version).
    - **Cost**: every opaque draw twice a frame (once into the target, once
      onto the canvas) and the target's mip chain, on any frame with a
      transmissive draw, as in three.js; eight texture reads a transmissive
      pixel.
    - **Held to**: test_batch pixels (a quad behind a glass quad of
      thickness 0, ior 1, roughness 0: the quad's colour times (1 - F) and
      the diffuse colour, worked out on the CPU; a thickness that moves
      where the quad is read; Beer's law at the distance), then the page
      against `WebGLRenderer` on the same llvmpipe at a few `thickness`,
      `ior` and `roughness` settings.

22. A big mesh, and a normal map on the back side (2026-12-10,
    `sae-port/buffergeometry/`, `sae-port/normalside/`):
    `webgl_buffergeometry`, 160,000 triangles in one `BufferGeometry`
    (480,000 vertices: a position, a flat face normal and a colour each) as
    one `MeshPhongMaterial` mesh (specular, shininess 250, `DoubleSide`,
    `vertexColors`) under an ambient and two directional lights, in a `Fog`,
    turning. The batch's format needed nothing new (version 12 then): the
    mesh is 21 MB, over the 16 MB a batch may be (sae's `GFX_BATCH_MAX`), so
    `AeRenderer` sends a mesh of over 65,520 vertices (not indexed, morphed,
    flat-shaded or instanced) in pieces, each a derived mesh of a range of its
    vertices drawn in its place, at most 6 MB of them a batch and only once a
    picture of the last batch that carried pieces is back (`info.pending`
    counts those not sent). The page asks sae for 256 MB of heap (the
    example's arrays of 1.4 million numbers need about 140 MB; a page has 32)
    and makes the triangles 10,000 an entry (a page's entry may run 5 s; the
    loop is 3 s or more on QuickJS). The example's per-vertex alpha (four
    numbers a colour, a `transparent` material) is not drawn: ae3d's mesh has
    no colour alpha (README, "Stopped for want of a batch change"). The pose
    is held to `WebGLRenderer`'s on the same llvmpipe (99.99% of every pixel
    within 1/255). And `AeRenderer` now sends a `BackSide` material's
    `normalScale` negated, as `WebGLMaterials` does; `normalside` holds it
    (four normal-mapped bowls, `BackSide`, `DoubleSide` inside and outside,
    `FrontSide`, against `WebGLRenderer`: 77.83% of the bowls within 6/255
    before, 100.00% after; `DoubleSide`'s back faces were right already).

Still to come: skinning (`SkinnedMesh`: which side blends the bones is a
decision, and ae3d's motion code is Nic's); MeshBasicMaterial's envMap
(per vertex, `vReflect`) and an equirectangular envMap on a Lambert or
Phong; a geometry's own tangents (`USE_TANGENT`) and a
second uv channel (an `aoMap` or `lightMap` on `uv1`); light maps, bump
maps; `MeshPhysicalMaterial`'s transmission (step 21, its words in
version 13), iridescence, anisotropy, dispersion and diffuse roughness, and
a spot light's projected map on a physical draw; the glTF compression
decoders (Draco, meshopt, KTX2); a general answer for `ShaderMaterial` (the
sky's mark is one shader's copy); a mesh's colours with an alpha (step 22);
displacement on `MeshNormalMaterial` (warned, not drawn). A mesh's vertex
colours still ride in ae3d's vertex's uv, so a mesh with both colours and
a map draws the map alone: ae3d's GL meshes have no colour attribute of
their own (position, uv, normal and occlusion), and giving them one is a
change to `gl/module.ae`, shared with Vulkan and Nic's work, so version 13
leaves it.

Reference lanes (2026-12-10): a page is held to three.js's `WebGLRenderer` on
the same llvmpipe sae's GPU helper draws on. cachyos (Mesa 26.3) has had that
since the first pages; `ae-x64` (Ubuntu 22.04, Mesa 23.2.1, LLVM 15) has its own
set since 2026-12-10, made by a Chrome for Testing that draws on the host's
Mesa (`RASTER=llvmpipe-mesa23`, files `*-llvmpipe-mesa23*.png`, spec switch
`SAE_<PAGE>_RASTER=llvmpipe-mesa23`): geometries, displacement, helmet,
cubemap, text, interactive, terrain, drawrange, marchingcubes, clearcoat and
sheen, each every pixel within 6/255 on both lanes (geometries,
displacement and sheen within 1/255).
Recipe and proof of the renderer: `sae-port/REFERENCES.md`.
