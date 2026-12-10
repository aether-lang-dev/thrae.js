// AeTextureLoader: three.js's TextureLoader for sae, where there is no
// <img>. It fetches the image file with sae's http (a page's own origin
// needs no seek) and keeps its bytes as the texture's image (aeBytes), which
// AeRenderer sends and the GPU helper decodes (ae3d.picture: PNG, JPEG, GIF,
// TGA, BMP). load(url, onLoad, onProgress, onError) returns the texture at
// once and fills it when the bytes come, as TextureLoader does.
//
// MIT, as three.js is. Part of the sae-port branch (PORT.md).

import { Loader } from '../../loaders/Loader.js';
import { Texture } from '../../textures/Texture.js';
import { blobBytes } from './AeBlob.js';

class AeTextureLoader extends Loader {

	constructor( manager ) {

		super( manager );

	}

	load( url, onLoad, onProgress, onError ) {

		const texture = new Texture();
		const scope = this;
		let path = this.path === undefined ? url : this.path + url;
		path = this.manager.resolveURL( path );
		this.manager.itemStart( path );
		// An object URL of AeURL's (a GLB's image, GLTFLoader's): its bytes
		// from AeBlob's store, not fetched.
		const held = blobBytes( path );
		if ( held !== undefined ) {

			Promise.resolve().then( () => {

				texture.image = { aeBytes: held, width: 0, height: 0 };
				texture.needsUpdate = true;
				if ( onLoad !== undefined ) onLoad( texture );
				scope.manager.itemEnd( path );

			} );
			return texture;

		}

		globalThis.http.get( path, ( res ) => {

			if ( ! res.ok ) {

				const e = new Error( 'AeTextureLoader: ' + path + ': ' + ( res.error || res.status ) );
				if ( onError ) onError( e ); else print( e.message );
				scope.manager.itemError( path );
				scope.manager.itemEnd( path );
				return;

			}

			texture.image = { aeBytes: res.bytes(), width: 0, height: 0 };
			texture.needsUpdate = true;
			if ( onLoad !== undefined ) onLoad( texture );
			scope.manager.itemEnd( path );

		} );

		return texture;

	}

}

export { AeTextureLoader };
