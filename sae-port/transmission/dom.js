// `document` for the example's generateTexture, on sae, where a page has
// none: document.createElement( 'canvas' ) makes an AeCanvas, the 2D
// canvas's stand-in (its fillStyle 'white' and fillRect are in it).
// three-sae.js exports it and page/index.ts takes it as `document`, so that
// the example's function stays as it is. Nothing else of a browser's
// document is here. MIT, as three.js is.
import { AeCanvas } from '../../src/renderers/sae/AeCanvas.js';

const document = {

	isAeDocument: true,

	createElement( tag ) {

		if ( tag !== 'canvas' ) throw new Error( 'document.createElement: ' + tag + ' is not in the stand-in (sae-port/transmission/dom.js)' );
		return new AeCanvas();

	}

};

export { document };
