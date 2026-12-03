// The marching cubes example's updateCubes (examples/webgl_marchingcubes.html),
// as a function of thrae.js's own source, so that the page and profile.js
// run the same code (sae-accelerators' MarchingCubes test carries the
// same function): the example's function line for
// line, its one free variable (current_material) passed in. It fills the
// field with the example's metaballs at `time`, adds the floor and walls
// asked for, and polygonizes it: object.reset(), object.addBall(...) a
// ball, object.addPlaneY/Z/X(2, 12), object.update(). Those are
// MarchingCubes' own (examples/jsm/objects/MarchingCubes.js), which
// sae-accelerators' three.js pack routes; this function is just the calls.
// Portions Copyright 2010-2025 three.js authors. MIT, as three.js is.

import { Color } from 'three';

// this controls content of marching cubes voxel field

export function updateCubes( object, time, numblobs, floor, wallx, wallz, current_material ) {

	object.reset();

	// fill the field with some metaballs

	const rainbow = [
		new Color( 0xff0000 ),
		new Color( 0xffbb00 ),
		new Color( 0xffff00 ),
		new Color( 0x00ff00 ),
		new Color( 0x0000ff ),
		new Color( 0x9400bd ),
		new Color( 0xc800eb )
	];
	const subtract = 12;
	const strength = 1.2 / ( ( Math.sqrt( numblobs ) - 1 ) / 4 + 1 );

	for ( let i = 0; i < numblobs; i ++ ) {

		const ballx = Math.sin( i + 1.26 * time * ( 1.03 + 0.5 * Math.cos( 0.21 * i ) ) ) * 0.27 + 0.5;
		const bally = Math.abs( Math.cos( i + 1.12 * time * Math.cos( 1.22 + 0.1424 * i ) ) ) * 0.77; // dip into the floor
		const ballz = Math.cos( i + 1.32 * time * 0.1 * Math.sin( ( 0.92 + 0.53 * i ) ) ) * 0.27 + 0.5;

		if ( current_material === 'multiColors' ) {

			object.addBall( ballx, bally, ballz, strength, subtract, rainbow[ i % 7 ] );

		} else {

			object.addBall( ballx, bally, ballz, strength, subtract );

		}

	}

	if ( floor ) object.addPlaneY( 2, 12 );
	if ( wallz ) object.addPlaneZ( 2, 12 );
	if ( wallx ) object.addPlaneX( 2, 12 );

	object.update();

}
