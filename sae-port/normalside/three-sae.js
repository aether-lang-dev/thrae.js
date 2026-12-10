// What the normal-map side page imports: three.js's core
// (src/Three.Core.js: the scene graph, cameras, lights, materials,
// BufferGeometry, DataTexture; no renderer) and the AeRenderer.
// build.sh bundles it into one ES module. MIT, as three.js is.
export * from '../../src/Three.Core.js';
export * from '../../src/renderers/sae/AeRenderer.js';
