// What the clearcoat page imports: three.js's core (src/Three.Core.js: the
// scene graph, cameras, lights, materials, BufferGeometry; no renderer),
// the AeRenderer, the AePointerSurface its OrbitControls take as their
// element (sae has no DOM pointer events), AeTextureLoader as TextureLoader
// (the image files' bytes, decoded by the GPU helper),
// AeHDRCubeTextureLoader as HDRCubeTextureLoader (the examples' loader, its
// files by sae's http, parsed by its own HDRLoader), the examples'
// OrbitControls and FlakesTexture as upstream ships them, and AeCanvas (the
// 2D canvas FlakesTexture draws on: dom.js's document makes one). build.sh
// bundles it into one ES module. MIT, as three.js is.
export * from '../../src/Three.Core.js';
export * from '../../src/renderers/sae/AeRenderer.js';
export { AePointerSurface } from '../../src/renderers/sae/AePointerSurface.js';
export { AeTextureLoader as TextureLoader } from '../../src/renderers/sae/AeTextureLoader.js';
export { AeHDRCubeTextureLoader as HDRCubeTextureLoader } from '../../src/renderers/sae/AeHDRCubeTextureLoader.js';
export { AeCanvas } from '../../src/renderers/sae/AeCanvas.js';
export { OrbitControls } from '../../examples/jsm/controls/OrbitControls.js';
export { FlakesTexture } from '../../examples/jsm/textures/FlakesTexture.js';
