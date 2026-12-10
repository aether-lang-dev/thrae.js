// AeBlob and AeURL: a Blob and URL.createObjectURL for a page's loaders, on
// sae, where a page has neither. GLTFLoader makes an image held in a GLB's
// buffer a Blob, then an object URL, and hands that to its TextureLoader;
// here the Blob keeps the bytes, AeURL.createObjectURL gives them a
// 'blob:ae/N' name, and AeTextureLoader reads a texture of such a name from
// here (blobBytes) instead of fetching it. AeURL.revokeObjectURL forgets
// them (the texture keeps its own reference). Pages inject AeBlob as the
// global `Blob` (esbuild --inject) and give GLTFLoader a `self` whose URL
// is AeURL. MIT, as three.js is. Part of the sae-port branch (PORT.md).

const store = new Map();
let next = 0;

class AeBlob {

	constructor( parts = [], options = {} ) {

		const views = parts.map( ( p ) => p instanceof ArrayBuffer ? new Uint8Array( p ) :
			ArrayBuffer.isView( p ) ? new Uint8Array( p.buffer, p.byteOffset, p.byteLength ) : new TextEncoder().encode( String( p ) ) );
		let size = 0;
		for ( const v of views ) size += v.length;
		const bytes = new Uint8Array( size );
		let at = 0;
		for ( const v of views ) {

			bytes.set( v, at );
			at += v.length;

		}

		this._bytes = bytes;
		this.size = size;
		this.type = options.type || '';

	}

}

const AeURL = {

	createObjectURL( blob ) {

		const url = 'blob:ae/' + ( ++ next );
		store.set( url, blob._bytes );
		return url;

	},

	revokeObjectURL( url ) {

		store.delete( url );

	}

};

// The bytes of an object URL AeURL made, or undefined.
function blobBytes( url ) {

	return store.get( url );

}

export { AeBlob, AeURL, blobBytes };
