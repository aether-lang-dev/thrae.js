// AePMREMGenerator: three.js's PMREMGenerator as a page on sae calls it.
//
// three.js's PMREMGenerator draws a scene (or a texture) into a cube render
// target through WebGLRenderer and blurs it into a prefiltered, mipmapped
// radiance map: a WebGL job, which sae has no surface for. This keeps its
// shape so an example's code runs as it is written: fromScene,
// fromEquirectangular and fromCubemap each return a render target whose
// texture stands for the map (its `aeSource` says what it was made from,
// and its `aeSigma` the blur), and draw nothing here.
//
// A texture from fromScene, set as scene.environment, is made by ae3d:
// AeRenderer sends its source scene's lights and draws once, with its
// sigma, near, far and options (size, position), and ae3d draws the scene
// into a cube and filters it into the PMREM as three.js's PMREMGenerator
// does (ae3d.batch version 6). One from fromEquirectangular is made of its
// texture (ae3d.batch version 7): AeRenderer sends the texture and ae3d
// draws it into a cube as three.js's PMREMGenerator does, then filters it
// the same way. fromCubemap is not made yet: AeRenderer says so once and
// lights the scene without it.
//
// MIT, as three.js is. Part of the sae-port branch (PORT.md).

import { Texture } from '../../textures/Texture.js';
import { CubeReflectionMapping } from '../../constants.js';

class AePMREMGenerator {

	constructor( renderer ) {

		this._renderer = renderer;

	}

	fromScene( scene, sigma = 0, near = 0.1, far = 100, options = {} ) {

		return this._target( { scene, near, far, options }, sigma );

	}

	fromEquirectangular( equirectangular, renderTarget = null ) {

		return renderTarget || this._target( { equirectangular }, 0 );

	}

	fromCubemap( cubemap, renderTarget = null ) {

		return renderTarget || this._target( { cubemap }, 0 );

	}

	compileCubemapShader() {}

	compileEquirectangularShader() {}

	dispose() {}

	_target( source, sigma ) {

		const texture = new Texture();
		texture.mapping = CubeReflectionMapping;
		texture.name = 'PMREM';
		texture.isAePMREM = true;
		texture.aeSource = source;
		texture.aeSigma = sigma;
		return { isRenderTarget: true, texture, width: 0, height: 0, dispose() { texture.dispose(); } };

	}

}

export { AePMREMGenerator };
