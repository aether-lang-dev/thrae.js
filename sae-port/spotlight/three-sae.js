// What the spotlight page imports: three.js's core (src/Three.Core.js: the
// scene graph, cameras, lights, materials, geometry and textures, no
// renderer), the AeRenderer, AeTextureLoader as TextureLoader (sae has no
// <img>: it fetches the file and AeRenderer sends its bytes), the
// examples' PLYLoader, and the light helpers' classes (in the core), all
// three.js's own files. build.sh bundles it into one ES module.
// MIT, as three.js is.
export * from '../../src/Three.Core.js';
export * from '../../src/renderers/sae/AeRenderer.js';
export { AeTextureLoader as TextureLoader } from '../../src/renderers/sae/AeTextureLoader.js';
export { PLYLoader } from '../../examples/jsm/loaders/PLYLoader.js';
