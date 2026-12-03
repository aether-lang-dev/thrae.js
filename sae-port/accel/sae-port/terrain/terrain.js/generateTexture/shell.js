// SPDX-FileCopyrightText: 2026 Aether language developers and contributors
// SPDX-FileCopyrightText: 2010-2025 three.js authors
// SPDX-License-Identifier: MIT
	// sae-accelerators shell (sae-port/accel): the function as written,
	// its two pixel loops each offered to a kernel first (aot.ae): the
	// shading, every pixel of the heightmap's canvas in one call; and the
	// noise, every pixel of the canvas four times the size, the seed the
	// generator leaves stored back. When a kernel declines, its loop as
	// written.
	// Portions Copyright 2010-2025 three.js authors (MIT).

	let context, image, imageData, shade;

	const vector3 = new Vector3( 0, 0, 0 );

	const sun = new Vector3( 1, 1, 1 );
	sun.normalize();

	const canvas = createCanvas();
	canvas.width = width;
	canvas.height = height;

	context = canvas.getContext( '2d' );
	context.fillStyle = '#000';
	context.fillRect( 0, 0, width, height );

	image = context.getImageData( 0, 0, canvas.width, canvas.height );
	imageData = image.data;

	if ( ! __ae_kernel( __AE_KERNEL_shade, __AE_REFS, imageData, data, width, sun, vector3 ) ) {

		for ( let i = 0, j = 0, l = imageData.length; i < l; i += 4, j ++ ) {

			vector3.x = data[ j - 2 ] - data[ j + 2 ];
			vector3.y = 2;
			vector3.z = data[ j - width * 2 ] - data[ j + width * 2 ];
			vector3.normalize();

			shade = vector3.dot( sun );

			imageData[ i ] = ( 96 + shade * 128 ) * ( 0.5 + data[ j ] * 0.007 );
			imageData[ i + 1 ] = ( 32 + shade * 96 ) * ( 0.5 + data[ j ] * 0.007 );
			imageData[ i + 2 ] = ( shade * 96 ) * ( 0.5 + data[ j ] * 0.007 );

		}

	}

	context.putImageData( image, 0, 0 );

	// Scaled 4x

	const canvasScaled = createCanvas();
	canvasScaled.width = width * 4;
	canvasScaled.height = height * 4;

	context = canvasScaled.getContext( '2d' );
	context.scale( 4, 4 );
	context.drawImage( canvas, 0, 0 );

	image = context.getImageData( 0, 0, canvasScaled.width, canvasScaled.height );
	imageData = image.data;

	if ( __ae_kernel( __AE_KERNEL_noise, __AE_REFS, imageData, random ) ) {

		random.seed = __AE_REFS[ 10 ][ 0 ];

	} else {

		for ( let i = 0, l = imageData.length; i < l; i += 4 ) {

			const v = ~ ~ ( Math.random() * 5 );

			imageData[ i ] += v;
			imageData[ i + 1 ] += v;
			imageData[ i + 2 ] += v;

		}

	}

	context.putImageData( image, 0, 0 );

	return canvasScaled;

