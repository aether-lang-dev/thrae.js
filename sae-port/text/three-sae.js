// What the text page imports: three.js's core (src/Three.Core.js: the scene
// graph, cameras, lights, materials, geometry, Fog; no renderer), the
// AeRenderer, the AePointerSurface the example's pointer handlers take as
// their container, the examples' FontLoader (its Font, which makes the
// shapes of a string) and TextGeometry as upstream ships them, and the
// example's init and handlers as functions (text.js). build.sh bundles it
// into one ES module, `three` (what the examples import) resolved to the
// core. MIT, as three.js is.
export * from '../../src/Three.Core.js';
export * from '../../src/renderers/sae/AeRenderer.js';
export { AePointerSurface } from '../../src/renderers/sae/AePointerSurface.js';
export { FontLoader, Font } from '../../examples/jsm/loaders/FontLoader.js';
export { TextGeometry } from '../../examples/jsm/geometries/TextGeometry.js';
export { makeText, createText, refreshText, onKeyDown, onKeyPress, attachPointer, animateText } from './text.js';
