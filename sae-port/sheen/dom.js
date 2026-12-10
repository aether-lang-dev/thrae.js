// `Blob` for the examples' code that names it, on sae, where a page has
// none: build.sh injects it (esbuild --inject) in place of the global.
// GLTFLoader makes a GLB's image a Blob; AeBlob keeps its bytes for
// AeURL.createObjectURL (src/renderers/sae/AeBlob.js). MIT, as three.js is.
export { AeBlob as Blob } from '../../src/renderers/sae/AeBlob.js';
