// AePMREMGenerator: three.js's PMREMGenerator as a page on sae calls it,
// standing in until AeRenderer draws environment maps.
//
// three.js's PMREMGenerator draws a scene (or a texture) into a cube render
// target through WebGLRenderer and blurs it into a prefiltered, mipmapped
// radiance map: a WebGL job, which sae has no surface for. This keeps its
// shape so an example's code runs as it is written: fromScene,
// fromEquirectangular and fromCubemap each return a render target whose
// texture stands for the map (its `aeSource` says what it was made from,
// and its `aeSigma` the blur), and draw nothing. AeRenderer warns once that
// scene.environment is not drawn yet and lights the scene without it.
//
// The hook for drawing it: a texture marked `isAePMREM`, with its source
// scene or texture, which AeRenderer can hand to ae3d to filter (the
// environment map phase of sae-port/instancing, PORT.md).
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
