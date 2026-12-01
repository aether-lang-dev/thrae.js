// The dynamic instancing example's per-frame loop
// (examples/webgl_instancing_dynamic.html, its animate()), as a function of
// thrae.js's own source, so that sae-port/accel can route it: the loop is
// the example's, line for line, its free variables passed in. The page
// (page/index.ts) calls it where the example has the loop. In Node or a
// browser it is just the loop; on sae, with the routes linked, a kernel
// does all 10,000 instances at once (sae-port/accel/sae-port/instancing/
// instances.js/moveInstances).
// Portions Copyright 2010-2025 three.js authors. MIT, as three.js is.

// Not used by the loop itself: the route takes its references to three's
// methods (the originals it checks the loop would call) from these, when
// this module has loaded.
// eslint-disable-next-line no-unused-vars
import { Color, ColorManagement, Euler, InstancedMesh, Matrix4, Object3D, Quaternion, SRGBColorSpace, Vector3 } from '../../src/Three.Core.js';

export function moveInstances( mesh, dummy, time, seeds, baseColors, color, colors, currentColorIndex, nextColorIndex, animation, maxDistance ) {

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
