// What the terrain page imports: three.js's core (src/Three.Core.js: the
// scene graph, cameras, materials, BufferGeometry, FogExp2; no renderer),
// the AeRenderer, the AePointerSurface its FirstPersonControls take as
// their element (sae has no DOM pointer events), AeCanvas (the 2D canvas's
// stand-in the texture is drawn on), the examples' FirstPersonControls and
// ImprovedNoise as upstream ships them, and the example's generateHeight
// and generateTexture as functions (terrain.js). build.sh bundles it into
// one ES module, with dom.js's window and document injected.
// MIT, as three.js is.
export * from '../../src/Three.Core.js';
export * from '../../src/renderers/sae/AeRenderer.js';
export { AePointerSurface } from '../../src/renderers/sae/AePointerSurface.js';
export { AeCanvas } from '../../src/renderers/sae/AeCanvas.js';
export { FirstPersonControls } from '../../examples/jsm/controls/FirstPersonControls.js';
export { ImprovedNoise } from '../../examples/jsm/math/ImprovedNoise.js';
export { generateHeight, generateTexture, seededRandom, random } from './terrain.js';
export { window as aeWindow } from './dom.js';
