// AeHDRCubeTextureLoader: the examples' HDRCubeTextureLoader on sae. A page
// has no fetch or XMLHttpRequest (FileLoader's), so the six Radiance .hdr
// files come by sae's http.get from the page's own origin, one after another
// (sae holds a page to eight requests in flight), and each goes to the
// loader's own HDRLoader.parse, which is what its FileLoader callback does;
// the CubeTexture of DataTextures is made as HDRCubeTextureLoader.load makes
// it (half floats by default, linear, LinearFilter, no mipmaps). AeRenderer
// sends it as a cube of pixels (ae3d.batch version 13).
//
// MIT, as three.js is. Part of the sae-port branch (PORT.md).

import { CubeTexture, DataTexture, FloatType, HalfFloatType, LinearFilter, LinearSRGBColorSpace } from 'three';
import { HDRCubeTextureLoader } from '../../../examples/jsm/loaders/HDRCubeTextureLoader.js';

class AeHDRCubeTextureLoader extends HDRCubeTextureLoader {

	load( urls, onLoad, onProgress, onError ) {

		const texture = new CubeTexture();
		texture.type = this.type;
		if ( texture.type === FloatType || texture.type === HalfFloatType ) {

			texture.colorSpace = LinearSRGBColorSpace;
			texture.minFilter = LinearFilter;
			texture.magFilter = LinearFilter;
			texture.generateMipmaps = false;

		}

		const scope = this;
		let loaded = 0;

		function loadFace( i ) {

			let path = scope.path === undefined ? urls[ i ] : scope.path + urls[ i ];
			path = scope.manager.resolveURL( path );
			scope.manager.itemStart( path );
			globalThis.http.get( path, ( res ) => {

				if ( ! res.ok ) {

					const e = new Error( 'AeHDRCubeTextureLoader: ' + path + ': ' + ( res.error || res.status ) );
					if ( onError ) onError( e ); else print( e.message );
					scope.manager.itemError( path );
					scope.manager.itemEnd( path );
					return;

				}

				const bytes = res.bytes();
				const buffer = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer : bytes.slice().buffer;
				loaded ++;
				// The parse's time, kept with the texture (userData.aeParseMs,
				// the six faces'): the page prints it.
				const t0 = performance.now();
				const texData = scope.hdrLoader.parse( buffer );
				texture.userData.aeParseMs = ( texture.userData.aeParseMs || 0 ) + performance.now() - t0;
				if ( texData && texData.data !== undefined ) {

					const dataTexture = new DataTexture( texData.data, texData.width, texData.height );
					dataTexture.type = texture.type;
					dataTexture.colorSpace = texture.colorSpace;
					dataTexture.format = texture.format;
					dataTexture.minFilter = texture.minFilter;
					dataTexture.magFilter = texture.magFilter;
					dataTexture.generateMipmaps = texture.generateMipmaps;
					texture.images[ i ] = dataTexture;

				}

				if ( loaded === 6 ) {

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

export { AeHDRCubeTextureLoader };
