// The drawrange example's per-frame loop (examples/webgl_buffergeometry_drawrange.html,
// its animate() up to the setDrawRange), as a function of thrae.js's own
// source, so that sae-port/accel can route it: the loop is the example's,
// line for line, its free variables passed in, and it returns the
// connections it made (the example's numConnected). The page
// (page/index.ts) calls it where the example has the loop. In Node or a
// browser it is just the loop; on sae, with the routes linked, a kernel
// does every particle and every pair at once (sae-port/accel/sae-port/
// drawrange/particles.js/connectParticles).
// Portions Copyright 2010-2025 three.js authors. MIT, as three.js is.

export function connectParticles( particlesData, particlePositions, positions, colors, particleCount, effectController, rHalf ) {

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

}
