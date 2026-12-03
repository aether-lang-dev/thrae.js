// The interactive cubes example (examples/webgl_interactive_cubes.html), as
// functions of thrae.js's own source, so that the page, profile.js,
// reference/ref.html and the routes' tests run the same code: addCubes, the
// example's loop making its 2,000 cubes, and pick, its render() up to
// renderer.render (the camera turned, the ray cast from the pointer through
// every cube, the nearest lit with emissive red), line for line, with two
// differences:
//
// - The example's Math.random is a seeded generator here (mulberry32: whole
//   numbers, the same doubles on every engine), so that pictures and hash
//   lines can be compared; it draws in the example's order (a colour, a
//   position, a rotation, a scale, a cube after another).
// - The example's free variables (camera, scene, raycaster, pointer, theta,
//   INTERSECTED) are on a state object the page keeps.
//
// The JavaScript that costs each frame is three.js's own, not this:
// raycaster.intersectObjects (Mesh.raycast on each of the 2,000 cubes, a
// bounding sphere and, where the ray comes near, twelve triangles), and the
// renderer's scene.updateMatrixWorld over them all. Those are library
// functions; sae-accelerators' three.js pack routes them.
// Portions Copyright 2010-2025 three.js authors. MIT, as three.js is.

import { BoxGeometry, MathUtils, Mesh, MeshLambertMaterial } from 'three';

// mulberry32: a 32-bit state, each draw a whole number over 2^32.
export function seededRandom( seed ) {

	let a = seed >>> 0;
	return function () {

		a = ( a + 0x6D2B79F5 ) | 0;
		let t = Math.imul( a ^ ( a >>> 15 ), 1 | a );
		t = ( t + Math.imul( t ^ ( t >>> 7 ), 61 | t ) ) ^ t;
		return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;

	};

}

export const SEED = 20261203;

// The example's cubes, `random` its Math.random.
export function addCubes( scene, random, count = 2000 ) {

	const geometry = new BoxGeometry();

	for ( let i = 0; i < count; i ++ ) {

		const object = new Mesh( geometry, new MeshLambertMaterial( { color: random() * 0xffffff } ) );

		object.position.x = random() * 40 - 20;
		object.position.y = random() * 40 - 20;
		object.position.z = random() * 40 - 20;

		object.rotation.x = random() * 2 * Math.PI;
		object.rotation.y = random() * 2 * Math.PI;
		object.rotation.z = random() * 2 * Math.PI;

		object.scale.x = random() + 0.5;
		object.scale.y = random() + 0.5;
		object.scale.z = random() + 0.5;

		scene.add( object );

	}

	return geometry;

}

export const radius = 5;

// The example's render() before renderer.render: theta up by `step` (the
// example's 0.1 a frame), the camera round the origin, the ray from the
// pointer, the nearest cube lit. Returns the intersections.
export function pick( state, step = 0.1 ) {

	const { camera, scene, raycaster, pointer } = state;

	state.theta += step;

	camera.position.x = radius * Math.sin( MathUtils.degToRad( state.theta ) );
	camera.position.y = radius * Math.sin( MathUtils.degToRad( state.theta ) );
	camera.position.z = radius * Math.cos( MathUtils.degToRad( state.theta ) );
	camera.lookAt( scene.position );

	camera.updateMatrixWorld();

	// find intersections

	raycaster.setFromCamera( pointer, camera );

	const intersects = raycaster.intersectObjects( scene.children, false );

	if ( intersects.length > 0 ) {

		if ( state.INTERSECTED != intersects[ 0 ].object ) {

			if ( state.INTERSECTED ) state.INTERSECTED.material.emissive.setHex( state.INTERSECTED.currentHex );

			state.INTERSECTED = intersects[ 0 ].object;
			state.INTERSECTED.currentHex = state.INTERSECTED.material.emissive.getHex();
			state.INTERSECTED.material.emissive.setHex( 0xff0000 );

		}

	} else {

		if ( state.INTERSECTED ) state.INTERSECTED.material.emissive.setHex( state.INTERSECTED.currentHex );

		state.INTERSECTED = null;

	}

	return intersects;

}
