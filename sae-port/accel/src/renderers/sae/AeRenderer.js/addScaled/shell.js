// SPDX-FileCopyrightText: 2026 Aether language developers and contributors
// SPDX-License-Identifier: MIT
	// sae-accelerators shell (sae-port/accel): the loop, offered to a kernel first.
	if ( __ae_kernel( __AE_KERNEL_add_scaled, out, from, w, n ) ) return;
	for ( let i = 0; i < n; i ++ ) out[ i ] += from[ i ] * w;
