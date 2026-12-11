// What the transmission page imports: three.js's core (src/Three.Core.js:
// the scene graph, cameras, materials, BufferGeometry; no renderer), the
// AeRenderer, the AePointerSurface its OrbitControls take as their element
// (sae has no DOM pointer events), AeUltraHDRLoader as UltraHDRLoader (the
// loader's own parse; the two JPEGs decoded and the light worked out by the
// GPU helper), AeCanvas (the 2D canvas the example's generateTexture draws
// its stripes on) and `document`, dom.js's, which makes one, and the
// examples' OrbitControls as upstream ships them. build.sh bundles it into
// one ES module. MIT, as three.js is.
export * from '../../src/Three.Core.js';
export * from '../../src/renderers/sae/AeRenderer.js';
export { AePointerSurface } from '../../src/renderers/sae/AePointerSurface.js';
export { AeUltraHDRLoader as UltraHDRLoader } from '../../src/renderers/sae/AeUltraHDRLoader.js';
export { AeCanvas } from '../../src/renderers/sae/AeCanvas.js';
export { document } from './dom.js';
export { OrbitControls } from '../../examples/jsm/controls/OrbitControls.js';
