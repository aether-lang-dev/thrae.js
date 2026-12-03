// The terrain example's start-up (examples/webgl_geometry_terrain.html),
// as functions of thrae.js's own source, so that the page, profile.js,
// reference/ref.html and sae-port/accel's tests run the same code:
// generateHeight and generateTexture, the example's functions line for line,
// with two differences, each for the routes (sae-port/accel):
//
// - The example's seeded Math.random. generateHeight replaces Math.random
//   with a generator of its own, `Math.sin( seed ++ ) * 10000`'s fraction
//   from seed Math.PI / 4, and everything after it (the PlaneGeometry's
//   uuid, generateTexture's per-pixel noise, the texture's and the mesh's
//   uuids) draws from it, as it does here: seededRandom is that generator,
//   its seed on an object (`random.seed`) where the example keeps it in a
//   closure, so that a kernel can read it and the shell store it back.
// - The canvas. A page has no `document`, so generateTexture takes the
//   function that makes a canvas (`createCanvas`, the page's
//   AeCanvas: src/renderers/sae/AeCanvas.js) where the example calls
//   `document.createElement( 'canvas' )`.
//
// Its loops (the octaves of ImprovedNoise, the shading, the per-pixel
// noise) are what sae-port/accel routes; without the routes they are just
// the JavaScript.
// Portions Copyright 2010-2025 three.js authors. MIT, as three.js is.

import { Vector3 } from 'three';
import { ImprovedNoise } from '../../examples/jsm/math/ImprovedNoise.js';

// The example's Math.random, seeded: its seed here, where a kernel reads it.
export const random = { seed: Math.PI / 4 };

export function seededRandom() {

	const x = Math.sin( random.seed ++ ) * 10000;
	return x - Math.floor( x );

}

export function generateHeight( width, height ) {

	random.seed = Math.PI / 4;
	Math.random = seededRandom;

	const size = width * height, data = new Uint8Array( size );
	const perlin = new ImprovedNoise(), z = Math.random() * 100;

	let quality = 1;

	for ( let j = 0; j < 4; j ++ ) {

		for ( let i = 0; i < size; i ++ ) {

			const x = i % width, y = ~ ~ ( i / width );
			data[ i ] += Math.abs( perlin.noise( x / quality, y / quality, z ) * quality * 1.75 );

		}

		quality *= 5;

	}

	return data;

}

export function generateTexture( data, width, height, createCanvas ) {

	let context, image, imageData, shade;

	const vector3 = new Vector3( 0, 0, 0 );

	const sun = new Vector3( 1, 1, 1 );
	sun.normalize();

	const canvas = createCanvas();
	canvas.width = width;
	canvas.height = height;

	context = canvas.getContext( '2d' );
	context.fillStyle = '#000';
	context.fillRect( 0, 0, width, height );

	image = context.getImageData( 0, 0, canvas.width, canvas.height );
	imageData = image.data;

	for ( let i = 0, j = 0, l = imageData.length; i < l; i += 4, j ++ ) {

		vector3.x = data[ j - 2 ] - data[ j + 2 ];
		vector3.y = 2;
		vector3.z = data[ j - width * 2 ] - data[ j + width * 2 ];
		vector3.normalize();

		shade = vector3.dot( sun );

		imageData[ i ] = ( 96 + shade * 128 ) * ( 0.5 + data[ j ] * 0.007 );
		imageData[ i + 1 ] = ( 32 + shade * 96 ) * ( 0.5 + data[ j ] * 0.007 );
		imageData[ i + 2 ] = ( shade * 96 ) * ( 0.5 + data[ j ] * 0.007 );

	}

	context.putImageData( image, 0, 0 );

	// Scaled 4x

	const canvasScaled = createCanvas();
	canvasScaled.width = width * 4;
	canvasScaled.height = height * 4;

	context = canvasScaled.getContext( '2d' );
	context.scale( 4, 4 );
	context.drawImage( canvas, 0, 0 );

	image = context.getImageData( 0, 0, canvasScaled.width, canvasScaled.height );
	imageData = image.data;

	for ( let i = 0, l = imageData.length; i < l; i += 4 ) {

		const v = ~ ~ ( Math.random() * 5 );

		imageData[ i ] += v;
		imageData[ i + 1 ] += v;
		imageData[ i + 2 ] += v;

	}

	context.putImageData( image, 0, 0 );

	return canvasScaled;

}
