// AeUltraHDRLoader: three.js's UltraHDRLoader for sae, where a page has no
// createImageBitmap, canvas or DOMParser. It keeps the loader's own parse
// (examples/jsm/loaders/UltraHDRLoader.js, its JPEG segment scan, its MPF
// and ISO 21496-1 readers, its metadata defaults) and changes two steps:
//
// - the XMP metadata is read from its attributes (hdrgm:GainMapMax="..."),
//   not through a DOMParser: the same names and defaults;
// - the two JPEGs are not decoded here. A browser decodes them natively
//   (createImageBitmap) before the loader's loop works out each texel's
//   light; on sae the GPU helper decodes images (ae3d.picture), so the
//   texture keeps the file's bytes (image.aeBytes), where its primary image
//   and gain map are in it and the metadata (image.aeGainMap), and
//   AeRenderer sends them for ae3d to decode and work out as the loader's
//   loop does (ae3d.batch version 7, a texture's flag 16).
//
// The texture is the loader's DataTexture (HalfFloatType unless
// setDataType says FloatType, linear sRGB, clamped, LinearFilter), its
// image.width and height the primary JPEG's, read from its frame header.
// Its image.data is null: the light is the GPU helper's. load(url, onLoad,
// onProgress, onError) fetches the file with sae's http, as AeTextureLoader
// does.
//
// MIT, as three.js is. Part of the sae-port branch (PORT.md).

import { UltraHDRLoader } from '../../../examples/jsm/loaders/UltraHDRLoader.js';
import { DataTexture } from '../../textures/DataTexture.js';
import {
	ClampToEdgeWrapping, HalfFloatType, LinearFilter, LinearMipMapLinearFilter, LinearSRGBColorSpace, RGBAFormat, UVMapping
} from '../../constants.js';

const XMP_NAMES = [ 'Version', 'BaseRenditionIsHDR', 'GainMapMin', 'GainMapMax', 'Gamma', 'OffsetSDR', 'OffsetHDR', 'HDRCapacityMin', 'HDRCapacityMax' ];

class AeUltraHDRLoader extends UltraHDRLoader {

	load( url, onLoad, onProgress, onError ) {

		const texture = new DataTexture(
			null, 0, 0, RGBAFormat, this.type, UVMapping, ClampToEdgeWrapping, ClampToEdgeWrapping,
			LinearFilter, LinearMipMapLinearFilter, 1, LinearSRGBColorSpace
		);
		texture.generateMipmaps = true;
		texture.flipY = true;

		const scope = this;
		let path = this.path === undefined ? url : this.path + url;
		path = this.manager.resolveURL( path );
		this.manager.itemStart( path );
		const fail = ( e ) => {

			if ( onError ) onError( e ); else print( e.message || String( e ) );
			scope.manager.itemError( path );
			scope.manager.itemEnd( path );

		};

		globalThis.http.get( path, ( res ) => {

			if ( ! res.ok ) return fail( new Error( 'AeUltraHDRLoader: ' + path + ': ' + ( res.error || res.status ) ) );
			const bytes = res.bytes();
			try {

				this.parse( bytes.buffer, ( texData ) => {

					texture.image = { data: null, width: texData.width, height: texData.height, aeBytes: bytes, aeGainMap: texData.aeGainMap };
					texture.needsUpdate = true;
					if ( onLoad ) onLoad( texture, texData );
					scope.manager.itemEnd( path );

				} );

			} catch ( e ) {

				fail( e );

			}

		} );

		return texture;

	}

	// The loader's XMP step without a DOMParser: a gain map's descriptor
	// (an rdf:Description with hdrgm: attributes), not the container's
	// (Container:Directory), read with the loader's defaults.
	_parseXMPMetadata( xmp, metadata ) {

		if ( xmp.indexOf( 'Container:Directory' ) >= 0 ) return;
		const at = {};
		for ( const name of XMP_NAMES ) {

			const m = new RegExp( 'hdrgm:' + name + '\\s*=\\s*"([^"]*)"' ).exec( xmp );
			at[ name ] = m ? m[ 1 ] : null;

		}

		metadata.version = at.Version;
		metadata.baseRenditionIsHDR = at.BaseRenditionIsHDR === 'True';
		metadata.gainMapMin = parseFloat( at.GainMapMin || 0.0 );
		metadata.gainMapMax = parseFloat( at.GainMapMax || 1.0 );
		metadata.gamma = parseFloat( at.Gamma || 1.0 );
		metadata.offsetSDR = parseFloat( at.OffsetSDR / ( 1 / 64 ) );
		metadata.offsetHDR = parseFloat( at.OffsetHDR / ( 1 / 64 ) );
		metadata.hdrCapacityMin = parseFloat( at.HDRCapacityMin || 0.0 );
		metadata.hdrCapacityMax = parseFloat( at.HDRCapacityMax || 1.0 );

	}

	// The loader's decode step left to the GPU helper: where the two images
	// are in the file and the metadata, kept for AeRenderer; the size the
	// primary JPEG's frame header says.
	_applyGainmapToSDR( metadata, sdrBuffer, gainmapBuffer, onSuccess, onError ) {

		const size = jpegSize( sdrBuffer );
		if ( size === null ) return onError( 'AeUltraHDRLoader: the primary image has no JPEG frame header' );
		this._aeGainMap = {
			primary: sdrBuffer.byteOffset, primaryBytes: sdrBuffer.byteLength,
			gainMap: gainmapBuffer.byteOffset, gainMapBytes: gainmapBuffer.byteLength,
			gainMapMin: metadata.gainMapMin, gainMapMax: metadata.gainMapMax, gamma: metadata.gamma,
			offsetSDR: metadata.offsetSDR, offsetHDR: metadata.offsetHDR,
			hdrCapacityMin: metadata.hdrCapacityMin, hdrCapacityMax: metadata.hdrCapacityMax
		};
		onSuccess( null, size.width, size.height );

	}

	// The loader's parse, its time (ms) kept as aeParseMs.
	parse( buffer, onLoad ) {

		this._aeGainMap = null;
		const t0 = Date.now();
		super.parse( buffer, ( texData ) => {

			texData.aeGainMap = this._aeGainMap;
			texData.aeParseMs = Date.now() - t0;
			onLoad( texData );

		} );

	}

}

// A JPEG's width and height from its first frame header (SOF0 to SOF15 but
// DHT, JPG and DAC), or null.
function jpegSize( bytes ) {

	let at = 2;
	while ( at + 9 < bytes.length ) {

		if ( bytes[ at ] !== 0xff ) return null;
		const marker = bytes[ at + 1 ];
		const length = ( bytes[ at + 2 ] << 8 ) | bytes[ at + 3 ];
		if ( marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc ) {

			return { height: ( bytes[ at + 5 ] << 8 ) | bytes[ at + 6 ], width: ( bytes[ at + 7 ] << 8 ) | bytes[ at + 8 ] };

		}

		at += 2 + length;

	}

	return null;

}

export { AeUltraHDRLoader };
