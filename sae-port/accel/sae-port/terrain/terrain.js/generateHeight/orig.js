// SPDX-FileCopyrightText: 2010-2025 three.js authors
// SPDX-License-Identifier: MIT
// thrae.js sae-port/terrain/terrain.js, generateHeight, as written (accel orig): for review
// beside aot.ae; accel build checks it is still exactly the function the
// package has. The function is three.js examples/webgl_geometry_terrain.html's.
function generateHeight( width, height ) {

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
