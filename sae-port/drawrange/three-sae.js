// What the drawrange page imports: three.js's core (src/Three.Core.js: the
// scene graph, cameras, materials, BufferGeometry, Points, LineSegments,
// BoxHelper; no renderer), the AeRenderer, the AePointerSurface its
// OrbitControls take as their element (sae has no DOM pointer events), the
// examples' OrbitControls as upstream ships them, and the example's loop as
// a function (particles.js), which sae-port/accel routes. build.sh bundles
// it into one ES module.
// MIT, as three.js is.
export * from '../../src/Three.Core.js';
export * from '../../src/renderers/sae/AeRenderer.js';
export { AePointerSurface } from '../../src/renderers/sae/AePointerSurface.js';
export { OrbitControls } from '../../examples/jsm/controls/OrbitControls.js';
export { connectParticles } from './particles.js';
