// The spotlight page's worker (page/index.ts): Lucy's PLY parsed by
// three.js's PLYLoader, scaled, her normals and bounding sphere computed, off
// the page's thread: a sae worker is a runtime of its own on a thread of its
// own (sae's docs/design/workers.md), so none of the page's entries runs
// long. It sends the geometry's arrays back, transferred. build.sh bundles it
// (esbuild --format=iife: a worker is a classic script) into
// page/ply-worker.js. MIT, as three.js is.
import { PLYLoader } from '../../examples/jsm/loaders/PLYLoader.js';

self.onmessage = function ( ev ) {

	const t0 = performance.now();
	const geometry = new PLYLoader().parse( ev.data.buffer );

	geometry.scale( 0.0024, 0.0024, 0.0024 );
	geometry.computeVertexNormals();
	geometry.computeBoundingSphere();

	const attributes = {}, transfer = new Set();
	for ( const name in geometry.attributes ) {

		const a = geometry.attributes[ name ];
		attributes[ name ] = { array: a.array, itemSize: a.itemSize, normalized: a.normalized };
		transfer.add( a.array.buffer );

	}

	const index = geometry.index ? geometry.index.array : null;
	if ( index ) transfer.add( index.buffer );
	const s = geometry.boundingSphere;
	self.postMessage( { attributes, index, sphere: [ s.center.x, s.center.y, s.center.z, s.radius ], ms: performance.now() - t0 }, [ ...transfer ] );

};
