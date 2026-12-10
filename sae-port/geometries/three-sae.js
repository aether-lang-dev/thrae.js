// What the geometries page imports: three.js's core (src/Three.Core.js: the
// scene graph, cameras, lights, materials, BufferGeometry and every
// geometry; no renderer), the AeRenderer, AeTextureLoader as TextureLoader
// (the image file's bytes, decoded by the GPU helper), and the examples'
// ParametricGeometry and ParametricFunctions (plane, klein, mobius) as
// upstream ships them. build.sh bundles it into one ES module.
// MIT, as three.js is.
export * from '../../src/Three.Core.js';
export * from '../../src/renderers/sae/AeRenderer.js';
export { AeTextureLoader as TextureLoader } from '../../src/renderers/sae/AeTextureLoader.js';
export { ParametricGeometry } from '../../examples/jsm/geometries/ParametricGeometry.js';
export { plane, klein, mobius } from '../../examples/jsm/geometries/ParametricFunctions.js';
