// SPDX-FileCopyrightText: 2026 Aether language developers and contributors
// SPDX-FileCopyrightText: 2010-2025 three.js authors
// SPDX-License-Identifier: MIT
	// sae-accelerators shell (sae-port/accel): the whole loop offered to a
	// kernel first (aot.ae). It moves every particle, joins every pair
	// within minDistance into the lines' positions and colours, keeps each
	// particle's velocity and connection count in its own objects (the
	// dispatcher stores back the ones the loop changed), and leaves the
	// connections it made in refs[2], which the shell returns. When the
	// kernel declines, the loop as written.
	// Portions Copyright 2010-2025 three.js authors (MIT).

	if ( __ae_kernel( __AE_KERNEL_connect, __AE_REFS, particlesData, particlePositions, positions, colors, particleCount, effectController, rHalf ) ) {

		return __AE_REFS[ 2 ][ 0 ];

	}

	let vertexpos = 0;
	let colorpos = 0;
	let numConnected = 0;

	for ( let i = 0; i < particleCount; i ++ )
		particlesData[ i ].numConnections = 0;

	for ( let i = 0; i < particleCount; i ++ ) {

		// get the particle
		const particleData = particlesData[ i ];

		particlePositions[ i * 3 ] += particleData.velocity.x;
		particlePositions[ i * 3 + 1 ] += particleData.velocity.y;
		particlePositions[ i * 3 + 2 ] += particleData.velocity.z;

		if ( particlePositions[ i * 3 + 1 ] < - rHalf || particlePositions[ i * 3 + 1 ] > rHalf )
			particleData.velocity.y = - particleData.velocity.y;

		if ( particlePositions[ i * 3 ] < - rHalf || particlePositions[ i * 3 ] > rHalf )
			particleData.velocity.x = - particleData.velocity.x;

		if ( particlePositions[ i * 3 + 2 ] < - rHalf || particlePositions[ i * 3 + 2 ] > rHalf )
			particleData.velocity.z = - particleData.velocity.z;

		if ( effectController.limitConnections && particleData.numConnections >= effectController.maxConnections )
			continue;

		// Check collision
		for ( let j = i + 1; j < particleCount; j ++ ) {

			const particleDataB = particlesData[ j ];
			if ( effectController.limitConnections && particleDataB.numConnections >= effectController.maxConnections )
				continue;

			const dx = particlePositions[ i * 3 ] - particlePositions[ j * 3 ];
			const dy = particlePositions[ i * 3 + 1 ] - particlePositions[ j * 3 + 1 ];
			const dz = particlePositions[ i * 3 + 2 ] - particlePositions[ j * 3 + 2 ];
			const dist = Math.sqrt( dx * dx + dy * dy + dz * dz );

			if ( dist < effectController.minDistance ) {

				particleData.numConnections ++;
				particleDataB.numConnections ++;

				const alpha = 1.0 - dist / effectController.minDistance;

				positions[ vertexpos ++ ] = particlePositions[ i * 3 ];
				positions[ vertexpos ++ ] = particlePositions[ i * 3 + 1 ];
				positions[ vertexpos ++ ] = particlePositions[ i * 3 + 2 ];

				positions[ vertexpos ++ ] = particlePositions[ j * 3 ];
				positions[ vertexpos ++ ] = particlePositions[ j * 3 + 1 ];
				positions[ vertexpos ++ ] = particlePositions[ j * 3 + 2 ];

				colors[ colorpos ++ ] = alpha;
				colors[ colorpos ++ ] = alpha;
				colors[ colorpos ++ ] = alpha;

				colors[ colorpos ++ ] = alpha;
				colors[ colorpos ++ ] = alpha;
				colors[ colorpos ++ ] = alpha;

				numConnected ++;

			}

		}

	}

	return numConnected;

