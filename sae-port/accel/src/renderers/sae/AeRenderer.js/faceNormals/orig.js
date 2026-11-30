// SPDX-FileCopyrightText: 2026 Aether language developers and contributors
// SPDX-License-Identifier: MIT
// thrae.js src/renderers/sae/AeRenderer.js, faceNormals, as written (accel orig): for
// review beside aot.ae; accel build checks it is still exactly the function.
function faceNormals( f, p, n ) {

	for ( let i = 0; i + 2 < n; i += 3 ) {

		const ax = p[ i * 3 ], ay = p[ i * 3 + 1 ], az = p[ i * 3 + 2 ];
		const ux = p[ i * 3 + 3 ] - ax, uy = p[ i * 3 + 4 ] - ay, uz = p[ i * 3 + 5 ] - az;
		const vx = p[ i * 3 + 6 ] - ax, vy = p[ i * 3 + 7 ] - ay, vz = p[ i * 3 + 8 ] - az;
		let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
		const len = Math.hypot( nx, ny, nz ) || 1;
		nx /= len; ny /= len; nz /= len;
		for ( let j = 0; j < 3; j ++ ) {

			f[ ( i + j ) * 3 ] = nx; f[ ( i + j ) * 3 + 1 ] = ny; f[ ( i + j ) * 3 + 2 ] = nz;

		}

	}

}
