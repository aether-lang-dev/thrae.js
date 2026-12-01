// SPDX-FileCopyrightText: 2026 Aether language developers and contributors
// SPDX-FileCopyrightText: 2010-2025 three.js authors
// SPDX-License-Identifier: MIT
	// sae-accelerators shell (sae-port/accel): the whole loop offered to a
	// kernel first (aot.ae). It does every instance, the matrices and
	// colours in place, and leaves in refs[40] what the loop leaves in the
	// dummy and the colour, the last instance's: the shell stores those, as
	// the loop's last stores would. The checks (meta.txt) have made every
	// one an own writable data property, so the stores run nothing. When
	// the kernel declines, the loop as written.
	// Portions Copyright 2010-2025 three.js authors (MIT).

	if ( __ae_kernel( __AE_KERNEL_move, __AE_REFS, mesh, dummy, time, seeds, baseColors, color, colors, currentColorIndex, nextColorIndex, animation, maxDistance ) ) {

		const o = __AE_REFS[ 40 ];

		if ( o[ 0 ] > 0 ) {

			dummy.position.x = o[ 2 ];
			dummy.position.y = o[ 3 ];
			dummy.position.z = o[ 4 ];

			dummy.quaternion._x = o[ 5 ];
			dummy.quaternion._y = o[ 6 ];
			dummy.quaternion._z = o[ 7 ];
			dummy.quaternion._w = o[ 8 ];

			dummy.rotation._x = o[ 9 ];
			dummy.rotation._y = o[ 10 ];
			dummy.rotation._z = o[ 11 ];

			dummy.scale.x = o[ 12 ];
			dummy.scale.y = o[ 13 ];
			dummy.scale.z = o[ 14 ];

			dummy.matrixWorldNeedsUpdate = true;

			if ( o[ 1 ] > 0 ) {

				color.r = o[ 15 ];
				color.g = o[ 16 ];
				color.b = o[ 17 ];

			}

		}

		return;

	}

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
