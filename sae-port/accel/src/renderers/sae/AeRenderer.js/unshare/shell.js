// SPDX-FileCopyrightText: 2026 Aether language developers and contributors
// SPDX-License-Identifier: MIT
	// sae-accelerators shell (sae-port/accel): the loop, offered to a kernel
	// first. A missing colour or index goes to the kernel as an empty array,
	// with a flag; the loop below is the original.
	if ( __ae_kernel( __AE_KERNEL_unshare, p, t, c || __AE_REFS[ 0 ], position, uv, colour || __AE_REFS[ 0 ],
		index || __AE_REFS[ 1 ], n, c ? 1 : 0, index ? 1 : 0 ) ) return;
	for ( let i = 0; i < n; i ++ ) {

		const k = index ? index[ i ] : i;
		p[ i * 3 ] = position[ k * 3 ]; p[ i * 3 + 1 ] = position[ k * 3 + 1 ]; p[ i * 3 + 2 ] = position[ k * 3 + 2 ];
		t[ i * 2 ] = uv[ k * 2 ]; t[ i * 2 + 1 ] = uv[ k * 2 + 1 ];
		if ( c ) {

			c[ i * 3 ] = colour[ k * 3 ]; c[ i * 3 + 1 ] = colour[ k * 3 + 1 ]; c[ i * 3 + 2 ] = colour[ k * 3 + 2 ];

		}

	}
