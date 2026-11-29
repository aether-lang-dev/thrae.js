// What the crate page imports: three.js's core (src/Three.Core.js: the scene
// graph, cameras, materials, geometry and textures, no renderer), the
// AeRenderer, and AeTextureLoader as TextureLoader (sae has no <img>: it
// fetches the file and AeRenderer sends its bytes), all three.js's own files.
// build.sh bundles it into one ES module.
// MIT, as three.js is.
export * from '../../src/Three.Core.js';
export * from '../../src/renderers/sae/AeRenderer.js';
export { AeTextureLoader as TextureLoader } from '../../src/renderers/sae/AeTextureLoader.js';
