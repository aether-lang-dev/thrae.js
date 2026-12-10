// AeCubeTextureLoader: three.js's CubeTextureLoader for sae, where there is
// no <img>. It fetches the six image files (px, nx, py, ny, pz, nz) with
// sae's http and keeps each one's bytes as the cube texture's image
// (aeBytes, with the width and height its header gives), which AeRenderer
// sends as one cube texture and the GPU helper decodes (ae3d.picture).
// load(urls, onLoad, onProgress, onError) returns the texture at once and
// fills it when all six have come, as CubeTextureLoader does; its colours
// are sRGB, as CubeTextureLoader sets them. The faces are asked for one
// after another: sae holds a page to eight requests in flight, and two cube
// textures loaded at once (webgl_materials_cubemap's) would ask for twelve.
//
// MIT, as three.js is. Part of the sae-port branch (PORT.md).

import { Loader } from '../../loaders/Loader.js';
import { CubeTexture } from '../../textures/CubeTexture.js';
import { SRGBColorSpace } from '../../constants.js';

// An image file's width and height from its header: PNG's IHDR, a JPEG's
// first frame header (SOF0 to SOF15 but DHT, JPG and DAC), GIF's screen,
// BMP's; 0 by 0 when it is none of them.
function imageSize( b ) {

	if ( b.length > 24 && b[ 0 ] === 0x89 && b[ 1 ] === 0x50 && b[ 2 ] === 0x4e && b[ 3 ] === 0x47 ) {

		return [ ( ( b[ 16 ] << 24 ) | ( b[ 17 ] << 16 ) | ( b[ 18 ] << 8 ) | b[ 19 ] ) >>> 0, ( ( b[ 20 ] << 24 ) | ( b[ 21 ] << 16 ) | ( b[ 22 ] << 8 ) | b[ 23 ] ) >>> 0 ];

	}

	if ( b.length > 4 && b[ 0 ] === 0xff && b[ 1 ] === 0xd8 ) {

		let i = 2;
		while ( i + 9 < b.length ) {

			if ( b[ i ] !== 0xff ) { i ++; continue; }
			const m = b[ i + 1 ];
			if ( m === 0xff ) { i ++; continue; }
			if ( m === 0xd8 || m === 0x01 || ( m >= 0xd0 && m <= 0xd7 ) ) { i += 2; continue; }
			const len = ( b[ i + 2 ] << 8 ) | b[ i + 3 ];
			if ( m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc ) {

				return [ ( b[ i + 7 ] << 8 ) | b[ i + 8 ], ( b[ i + 5 ] << 8 ) | b[ i + 6 ] ];

			}

			i += 2 + len;

		}

		return [ 0, 0 ];

	}

	if ( b.length > 10 && b[ 0 ] === 0x47 && b[ 1 ] === 0x49 && b[ 2 ] === 0x46 ) return [ b[ 6 ] | ( b[ 7 ] << 8 ), b[ 8 ] | ( b[ 9 ] << 8 ) ];
	if ( b.length > 26 && b[ 0 ] === 0x42 && b[ 1 ] === 0x4d ) {

		const h = b[ 22 ] | ( b[ 23 ] << 8 ) | ( b[ 24 ] << 16 ) | ( b[ 25 ] << 24 );
		return [ ( b[ 18 ] | ( b[ 19 ] << 8 ) | ( b[ 20 ] << 16 ) | ( b[ 21 ] << 24 ) ) >>> 0, Math.abs( h ) ];

	}

	return [ 0, 0 ];

}

class AeCubeTextureLoader extends Loader {

	constructor( manager ) {

		super( manager );

	}

	load( urls, onLoad, onProgress, onError ) {

		const texture = new CubeTexture();
		texture.colorSpace = SRGBColorSpace;
		const scope = this;
		let loaded = 0, failed = false;

		function loadFace( i ) {

			let path = scope.path === undefined ? urls[ i ] : scope.path + urls[ i ];
			path = scope.manager.resolveURL( path );
			scope.manager.itemStart( path );
			globalThis.http.get( path, ( res ) => {

				if ( ! res.ok ) {

					failed = true;
					const e = new Error( 'AeCubeTextureLoader: ' + path + ': ' + ( res.error || res.status ) );
					if ( onError ) onError( e ); else print( e.message );
					scope.manager.itemError( path );
					scope.manager.itemEnd( path );
					return;

				}

				const bytes = res.bytes();
				const [ width, height ] = imageSize( bytes );
				texture.images[ i ] = { aeBytes: bytes, width, height };
				loaded ++;
				if ( loaded === 6 && ! failed ) {

					texture.needsUpdate = true;
					if ( onLoad ) onLoad( texture );

				}

				scope.manager.itemEnd( path );
				if ( i + 1 < urls.length ) loadFace( i + 1 );

			} );

		}

		if ( urls.length > 0 ) loadFace( 0 );

		return texture;

	}

}

export { AeCubeTextureLoader, imageSize };
