// Times three.js's UltraHDRLoader on a JavaScript engine (Node, or sae's
// QuickJS as tools/saejs runs it), decoding royal_esplanade_2k.hdr.jpg as
// the loader does in a browser: its parse (the JPEG segment scan, the MPF
// and XMP metadata; the XMP through a small DOMParser stand-in), then its
// _applyGainmapToSDR loop, which works out each texel's light from the
// two images' pixels. A browser decodes those two JPEGs natively
// (createImageBitmap, a canvas's getImageData); here stand-ins hand the
// loader hdr_pixels.py's (Pillow's libjpeg-turbo). Prints each step's ms
// and the light's checksum. build.sh bundles it after dist/hdr-pixels.js.
// MIT, as three.js is.
import { UltraHDRLoader } from '../../examples/jsm/loaders/UltraHDRLoader.js';

const say = globalThis.print || console.log;

function unbase64( s ) {

	const map = new Uint8Array( 128 );
	const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
	for ( let i = 0; i < 64; i ++ ) map[ abc.charCodeAt( i ) ] = i;
	let n = ( s.length / 4 ) * 3;
	if ( s.endsWith( '==' ) ) n -= 2; else if ( s.endsWith( '=' ) ) n -= 1;
	const out = new Uint8Array( n );
	for ( let i = 0, j = 0; i < s.length; i += 4 ) {

		const v = ( map[ s.charCodeAt( i ) ] << 18 ) | ( map[ s.charCodeAt( i + 1 ) ] << 12 ) | ( map[ s.charCodeAt( i + 2 ) ] << 6 ) | map[ s.charCodeAt( i + 3 ) ];
		if ( j < n ) out[ j ++ ] = v >> 16;
		if ( j < n ) out[ j ++ ] = ( v >> 8 ) & 255;
		if ( j < n ) out[ j ++ ] = v & 255;

	}

	return out;

}

let t = Date.now();
const file = unbase64( globalThis.HDR_FILE );
const sdr = unbase64( globalThis.HDR_SDR );
const gain = unbase64( globalThis.HDR_GAIN );
const [ W, H ] = globalThis.HDR_SIZE;
say( `hdr-time: the pixels unpacked in ${Date.now() - t} ms (not counted)` );

// The browser's parts, standing in: a DOMParser enough for the loader's
// XMP (an element's attributes by name), Blob, createImageBitmap (an image
// of the stand-in pixels: the primary's for the file's first JPEG) and a
// canvas whose getImageData gives the last image drawn's pixels.
class Element {

	constructor( text ) { this.text = text; }
	getAttribute( name ) { const m = new RegExp( name + '\\s*=\\s*"([^"]*)"' ).exec( this.text ); return m ? m[ 1 ] : null; }

}
globalThis.DOMParser = class {

	parseFromString( text ) {

		return { getElementsByTagName: ( tag ) => text.indexOf( '<' + tag ) >= 0 || ( tag === 'rdf:Description' && text.indexOf( tag ) >= 0 ) ? [ new Element( text ) ] : [] };

	}

};
globalThis.Blob = class { constructor( parts ) { this.parts = parts; } };
// tools/saejs has no TextDecoder (a sae page has one): the XMP's bytes as
// characters.
if ( globalThis.TextDecoder === undefined ) globalThis.TextDecoder = class { decode( b ) { let t = ''; for ( let i = 0; i < b.length; i ++ ) t += String.fromCharCode( b[ i ] ); return t; } };
globalThis.createImageBitmap = ( blob ) => Promise.resolve( { width: W, height: H, px: blob.parts[ 0 ].byteOffset === 0 ? sdr : gain } );
globalThis.document = { createElement: () => ( {
	width: 0, height: 0,
	getContext() { return { drawImage( image ) { this.image = image; }, getImageData() { return { data: this.image.px }; } }; }
} ) };

const loader = new UltraHDRLoader();
const apply = loader._applyGainmapToSDR;
let parsed = 0;
loader._applyGainmapToSDR = function ( ...args ) {

	parsed = Date.now() - t;
	t = Date.now();
	return apply.apply( this, args );

};
t = Date.now();
loader.parse( file.buffer, ( texData ) => {

	const ms = Date.now() - t;
	let sum = 0;
	for ( let i = 0; i < texData.data.length; i += 997 ) sum = ( sum + texData.data[ i ] ) % 1000000007;
	say( `hdr-time: parse ${parsed} ms; the light worked out (_applyGainmapToSDR, ${W}x${H}, half floats) ${ms} ms; checksum ${sum}` );

} );
