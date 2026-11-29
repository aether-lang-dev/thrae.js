// What the horse page imports: three.js's core (src/Three.Core.js: the scene
// graph, cameras, lights, materials, geometry, animation and loaders, no
// renderer), the AeRenderer, and the GLTFLoader from three.js's examples,
// all three.js's own files unmodified. build.sh bundles it into one ES
// module, `three` (what GLTFLoader imports) resolved to the core.
// MIT, as three.js is.
export * from '../../src/Three.Core.js';
export * from '../../src/renderers/sae/AeRenderer.js';
export { GLTFLoader } from '../../examples/jsm/loaders/GLTFLoader.js';
