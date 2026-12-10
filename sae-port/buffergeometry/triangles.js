// The buffergeometry example's triangles (examples/webgl_buffergeometry.html),
// as functions of thrae.js's own source, so that the page, profile.js and
// reference/ref.html run the same code: makeGeometry, the example's loop
// making its 160,000 triangles scattered through a cube, each with a flat
// face normal and a colour from its place, line for line, with these
// differences:
//
// - The example's Math.random is a seeded generator here (mulberry32: whole
//   numbers, the same doubles on every engine), so that pictures and hash
//   lines can be compared; it draws in the example's order.
// - Its colours are three numbers a vertex, not four (the example's fourth
//   is a random alpha for a `transparent` material): the batch's vertex
//   colour is red, green and blue (page/index.ts, README).
// - onUpload(disposeArray) is not on the attributes: it frees an array once
//   WebGL has uploaded it, and AeRenderer keeps them (a mesh this big is
//   sent in pieces over several frames).
//
// Portions Copyright 2010-2025 three.js authors. MIT, as three.js is.

import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three';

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

export const SEED = 20261210;

// The example's loop as a builder: step( count ) makes the next `count`
// triangles (the loop's body, line for line), finish() the geometry. A page
// has a time limit for each piece of its JavaScript (5 s) and this loop is
// 3 s on a laptop-class core under QuickJS, so the page makes its triangles
// a few thousand at a time, and the attributes and the bounding sphere
// (finish, computeBoundingSphere: about a second each on the lab's hosts) apart.
// Math.random is `random`.
export function triangleBuilder( random, triangles = 160000 ) {

	const geometry = new BufferGeometry();

	const positions = [];
	const normals = [];
	const colors = [];

	const color = new Color();

	const n = 800, n2 = n / 2;	// triangles spread in the cube
	const d = 12, d2 = d / 2;	// individual triangle size

	const pA = new Vector3();
	const pB = new Vector3();
	const pC = new Vector3();

	const cb = new Vector3();
	const ab = new Vector3();

	let made = 0;

	return {

		triangles,

		get made() {

			return made;

		},

		step( count ) {

			const to = Math.min( triangles, made + count );

			for ( let i = made; i < to; i ++ ) {

				// positions

				const x = random() * n - n2;
				const y = random() * n - n2;
				const z = random() * n - n2;

				const ax = x + random() * d - d2;
				const ay = y + random() * d - d2;
				const az = z + random() * d - d2;

				const bx = x + random() * d - d2;
				const by = y + random() * d - d2;
				const bz = z + random() * d - d2;

				const cx = x + random() * d - d2;
				const cy = y + random() * d - d2;
				const cz = z + random() * d - d2;

				positions.push( ax, ay, az );
				positions.push( bx, by, bz );
				positions.push( cx, cy, cz );

				// flat face normals

				pA.set( ax, ay, az );
				pB.set( bx, by, bz );
				pC.set( cx, cy, cz );

				cb.subVectors( pC, pB );
				ab.subVectors( pA, pB );
				cb.cross( ab );

				cb.normalize();

				const nx = cb.x;
				const ny = cb.y;
				const nz = cb.z;

				normals.push( nx, ny, nz );
				normals.push( nx, ny, nz );
				normals.push( nx, ny, nz );

				// colors

				const vx = ( x / n ) + 0.5;
				const vy = ( y / n ) + 0.5;
				const vz = ( z / n ) + 0.5;

				color.setRGB( vx, vy, vz );

				colors.push( color.r, color.g, color.b );
				colors.push( color.r, color.g, color.b );
				colors.push( color.r, color.g, color.b );

			}

			made = to;
			return made < triangles;

		},

		finish() {

			geometry.setAttribute( 'position', new Float32BufferAttribute( positions, 3 ) );
			geometry.setAttribute( 'normal', new Float32BufferAttribute( normals, 3 ) );
			geometry.setAttribute( 'color', new Float32BufferAttribute( colors, 3 ) );

			// (the example's geometry.computeBoundingSphere() comes next:
			// the caller's, a piece of work of its own)

			return geometry;

		}

	};

}

// The example's geometry, all at once, `random` its Math.random.
export function makeGeometry( random, triangles = 160000 ) {

	const builder = triangleBuilder( random, triangles );
	builder.step( triangles );
	const geometry = builder.finish();
	geometry.computeBoundingSphere();
	return geometry;

}
