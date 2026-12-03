// SPDX-FileCopyrightText: 2026 Aether language developers and contributors
// SPDX-FileCopyrightText: 2010-2025 three.js authors
// SPDX-License-Identifier: MIT
	// sae-accelerators shell (sae-port/accel): the function as written up
	// to its loops, then the four octaves offered to a kernel first
	// (aot.ae), which adds every one to the heights in one call. When the
	// kernel declines, the loops as written.
	// Portions Copyright 2010-2025 three.js authors (MIT).

	random.seed = Math.PI / 4;
	Math.random = seededRandom;

	const size = width * height, data = new Uint8Array( size );
	const perlin = new ImprovedNoise(), z = Math.random() * 100;

	if ( __ae_kernel( __AE_KERNEL_heights, __AE_REFS, data, perlin, width, size, z ) ) {

		return data;

	}

	let quality = 1;

	for ( let j = 0; j < 4; j ++ ) {

		for ( let i = 0; i < size; i ++ ) {

			const x = i % width, y = ~ ~ ( i / width );
			data[ i ] += Math.abs( perlin.noise( x / quality, y / quality, z ) * quality * 1.75 );

		}

		quality *= 5;

	}

	return data;
