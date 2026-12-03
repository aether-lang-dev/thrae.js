// SPDX-FileCopyrightText: 2026 Aether language developers and contributors
// SPDX-License-Identifier: MIT
	// sae-accelerators shell (sae-port/accel): every destination pixel
	// offered to a kernel first (aot.ae), in one call, when the source is
	// opaque (the stand-in's canvases in the terrain example are). When the
	// kernel declines, the loops as written.

	if ( __ae_kernel( __AE_KERNEL_scaled, __AE_REFS, src, sw, sh, dst, dw, x0, y0, x1, y1, ox, oy, sx, sy, smooth ) ) {

		return;

	}


	for ( let y = y0; y < y1; y ++ ) {

		const v = ( y + 0.5 - oy ) * sy;
		let r0, r1, fy;
		if ( smooth ) {

			const fv = v - 0.5;
			const iy = Math.floor( fv );
			fy = fv - iy;
			r0 = Math.min( sh - 1, Math.max( 0, iy ) ) * sw;
			r1 = Math.min( sh - 1, Math.max( 0, iy + 1 ) ) * sw;

		} else {

			r0 = r1 = Math.min( sh - 1, Math.max( 0, Math.floor( v ) ) ) * sw;
			fy = 0;

		}

		for ( let x = x0; x < x1; x ++ ) {

			const u = ( x + 0.5 - ox ) * sx;
			let c0, c1, fx;
			if ( smooth ) {

				const fu = u - 0.5;
				const ix = Math.floor( fu );
				fx = fu - ix;
				c0 = Math.min( sw - 1, Math.max( 0, ix ) );
				c1 = Math.min( sw - 1, Math.max( 0, ix + 1 ) );

			} else {

				c0 = c1 = Math.min( sw - 1, Math.max( 0, Math.floor( u ) ) );
				fx = 0;

			}

			const p00 = ( r0 + c0 ) * 4, p10 = ( r0 + c1 ) * 4, p01 = ( r1 + c0 ) * 4, p11 = ( r1 + c1 ) * 4;
			const w00 = ( 1 - fx ) * ( 1 - fy ), w10 = fx * ( 1 - fy ), w01 = ( 1 - fx ) * fy, w11 = fx * fy;
			const o = ( y * dw + x ) * 4;
			const a = src[ p00 + 3 ] * w00 + src[ p10 + 3 ] * w10 + src[ p01 + 3 ] * w01 + src[ p11 + 3 ] * w11;
			const r = src[ p00 ] * w00 + src[ p10 ] * w10 + src[ p01 ] * w01 + src[ p11 ] * w11;
			const g = src[ p00 + 1 ] * w00 + src[ p10 + 1 ] * w10 + src[ p01 + 1 ] * w01 + src[ p11 + 1 ] * w11;
			const b = src[ p00 + 2 ] * w00 + src[ p10 + 2 ] * w10 + src[ p01 + 2 ] * w01 + src[ p11 + 2 ] * w11;
			if ( a >= 254.5 || dst[ o + 3 ] === 0 ) {

				dst[ o ] = Math.floor( r + 0.5 ); dst[ o + 1 ] = Math.floor( g + 0.5 ); dst[ o + 2 ] = Math.floor( b + 0.5 ); dst[ o + 3 ] = Math.floor( a + 0.5 );

			} else {

				over( dst, o, r, g, b, a );

			}

		}

	}
