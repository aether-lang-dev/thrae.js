// SPDX-FileCopyrightText: 2010-2025 three.js authors
// SPDX-License-Identifier: MIT
// thrae.js sae-port/instancing/instances.js, moveInstances, as written (accel orig): for review
// beside aot.ae; accel build checks it is still exactly the function the
// package has. The loop is three.js examples/webgl_instancing_dynamic.html's.
function moveInstances( mesh, dummy, time, seeds, baseColors, color, colors, currentColorIndex, nextColorIndex, animation, maxDistance ) {

	for ( let i = 0; i < mesh.count; i ++ ) {

		mesh.getMatrixAt( i, dummy.matrix );
		dummy.matrix.decompose( dummy.position, dummy.quaternion, dummy.scale );

		dummy.position.y = Math.abs( Math.sin( ( time + seeds[ i ] ) * 2 + seeds[ i ] ) );

		dummy.updateMatrix();

		mesh.setMatrixAt( i, dummy.matrix );

		// colors

		if ( animation.t > 0 ) {

			const currentColor = colors[ currentColorIndex ];
			const nextColor = colors[ nextColorIndex ];

			const f = dummy.position.length() / maxDistance;

			if ( f <= animation.t ) {

				color.set( baseColors[ i ] ).multiply( nextColor );

			} else {

				color.set( baseColors[ i ] ).multiply( currentColor );

			}

			mesh.setColorAt( i, color );

		}

	}

}
