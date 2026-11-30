// SPDX-FileCopyrightText: 2026 Aether language developers and contributors
// SPDX-License-Identifier: MIT
// thrae.js src/renderers/sae/AeRenderer.js, unshare, as written (accel orig): for
// review beside aot.ae; accel build checks it is still exactly the function.
function unshare( p, t, c, position, uv, colour, index, n ) {

	for ( let i = 0; i < n; i ++ ) {

		const k = index ? index[ i ] : i;
		p[ i * 3 ] = position[ k * 3 ]; p[ i * 3 + 1 ] = position[ k * 3 + 1 ]; p[ i * 3 + 2 ] = position[ k * 3 + 2 ];
		t[ i * 2 ] = uv[ k * 2 ]; t[ i * 2 + 1 ] = uv[ k * 2 + 1 ];
		if ( c ) {

			c[ i * 3 ] = colour[ k * 3 ]; c[ i * 3 + 1 ] = colour[ k * 3 + 1 ]; c[ i * 3 + 2 ] = colour[ k * 3 + 2 ];

		}

	}

}
