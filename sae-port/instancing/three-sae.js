// What the dynamic instancing page imports: three.js's core
// (src/Three.Core.js: the scene graph, cameras, lights, materials, geometry,
// textures and its Timer, no renderer), the AeRenderer, AeTextureLoader as
// TextureLoader (sae has no <img>: it fetches the file and AeRenderer sends
// its bytes), AePMREMGenerator as PMREMGenerator (it keeps
// PMREMGenerator's shape and draws nothing itself: AeRenderer sends the
// scene it was made from and ae3d makes its PMREM in the GPU helper), and
// the example's addons as upstream ships them: RoomEnvironment and TWEEN
// (examples/jsm/libs/tween.module.js); and the example's loop as a function
// (instances.js), which sae-port/accel routes. build.sh bundles it into
// one ES module.
// MIT, as three.js is.
export * from '../../src/Three.Core.js';
export * from '../../src/renderers/sae/AeRenderer.js';
export { AeTextureLoader as TextureLoader } from '../../src/renderers/sae/AeTextureLoader.js';
export { AePMREMGenerator as PMREMGenerator } from '../../src/renderers/sae/AePMREMGenerator.js';
export { RoomEnvironment } from '../../examples/jsm/environments/RoomEnvironment.js';
export { default as TWEEN } from '../../examples/jsm/libs/tween.module.js';
export { moveInstances } from './instances.js';
