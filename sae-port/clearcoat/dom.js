// `document` for the examples' code that names it, on sae, where a page has
// none: build.sh injects it (esbuild --inject) in place of the global.
// FlakesTexture asks it for a canvas (document.createElement( 'canvas' )),
// and gets an AeCanvas, the 2D canvas's stand-in. Nothing else of a
// browser's document is here. MIT, as three.js is.
import { AeCanvas } from '../../src/renderers/sae/AeCanvas.js';

const document = {

	isAeDocument: true,

	createElement( tag ) {

		if ( tag !== 'canvas' ) throw new Error( 'document.createElement: ' + tag + ' is not in the stand-in (sae-port/clearcoat/dom.js)' );
		return new AeCanvas();

	}

};

export { document };
