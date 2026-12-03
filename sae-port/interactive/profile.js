// The interactive cubes example's frame on an engine without a page: Node,
// or sae's engine (sae's target/saejs), after the IIFE bundle of
// three-sae.js (THREE). It makes the example's scene as the page does (the
// background, the light, 2,000 cubes from the seeded generator), runs
// CUBES_FRAMES of its render with the pointer held at the reference pose's
// (picking.js's pick: the camera turned 0.1 degree a frame, the ray cast
// through every cube, the nearest lit), then scene.updateMatrixWorld and
// renderer.render with a stand-in gfx that keeps nothing, and prints a hash
// line first (each frame's intersections: their objects, distances,
// points, faces and normals; the picked cube; every cube's world matrix
// and the camera's; and the batch's bytes: it must be the same with the
// routes or without), then, as JSON, the median ms a frame (after the
// first WARM) of the picking, the world matrices, the batch and the three.
// The world matrices are timed apart from the batch: the scene's
// matrixWorldAutoUpdate is off and scene.updateMatrixWorld() is called
// here, before renderer.render, as the renderer itself would call it.
// MIT.
/* global THREE, print */
const out = typeof print === 'function' ? print : console.log;
const now = typeof __nowNs === 'function' ? () => __nowNs() / 1e6 : typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
const FRAMES = typeof CUBES_FRAMES !== 'undefined' ? CUBES_FRAMES : 200;
const COUNT = typeof CUBES_COUNT !== 'undefined' ? CUBES_COUNT : 2000;
// The reference pose's pointer (page/index.ts's POINTER) and the theta the
// run starts from (frame 1's is START + 0.1).
const PX = typeof CUBES_PX !== 'undefined' ? CUBES_PX : 0.3;
const PY = typeof CUBES_PY !== 'undefined' ? CUBES_PY : - 0.2;
const START = typeof CUBES_START !== 'undefined' ? CUBES_START : 40;
const WARM = 20;
const W = 776, H = 470;

const gfx = { scene: () => 1, submit: () => {}, free: () => {} };

const camera = new THREE.PerspectiveCamera( 70, W / H, 0.1, 100 );
const scene = new THREE.Scene();
scene.background = new THREE.Color( 0xf0f0f0 );
const light = new THREE.DirectionalLight( 0xffffff, 3 );
light.position.set( 1, 1, 1 ).normalize();
scene.add( light );
THREE.addCubes( scene, THREE.seededRandom( THREE.SEED ), COUNT );
const raycaster = new THREE.Raycaster();
const renderer = new THREE.AeRenderer( { width: W, height: H, gfx } );
scene.matrixWorldAutoUpdate = false;
const state = { camera, scene, raycaster, pointer: new THREE.Vector2( PX, PY ), theta: START, INTERSECTED: null };

// FNV-1a over 32-bit words, folded frame after frame.
let hash = 0x811c9dc5;
function fold( words, n ) {

	let h = hash;
	for ( let i = 0; i < n; i ++ ) {

		h ^= words[ i ];
		h = Math.imul( h, 0x01000193 );

	}

	hash = h >>> 0;

}

const nums = new Float64Array( 32 );
const numWords = new Uint32Array( nums.buffer );
function foldNums( list ) {

	for ( let i = 0; i < list.length; i ++ ) nums[ i ] = list[ i ];
	fold( numWords, list.length * 2 );

}

const first = scene.children[ 1 ].id;
const picking = [], matrices = [], rend = [], frame = [];
let picked = - 1, hits = 0, framesPicked = 0;
for ( let k = 0; k < FRAMES; k ++ ) {

	const t0 = now();
	const intersects = THREE.pick( state );
	const t1 = now();
	scene.updateMatrixWorld();
	const t2 = now();
	const batch = renderer.render( scene, camera );
	const t3 = now();
	if ( k >= WARM ) {

		picking.push( t1 - t0 ); matrices.push( t2 - t1 ); rend.push( t3 - t2 ); frame.push( t3 - t0 );

	}

	hits = intersects.length;
	foldNums( [ hits ] );
	for ( const i of intersects ) {

		const n = i.normal, f = i.face;
		foldNums( [ i.object.id - first, i.distance, i.point.x, i.point.y, i.point.z, i.faceIndex, f.a, f.b, f.c, f.normal.x, f.normal.y, f.normal.z,
			n.x, n.y, n.z, i.uv.x, i.uv.y, i.barycoord.x, i.barycoord.y, i.barycoord.z ] );

	}

	picked = state.INTERSECTED ? state.INTERSECTED.id - first : - 1;
	if ( picked >= 0 ) framesPicked ++;
	foldNums( [ picked ] );
	for ( const o of scene.children ) fold( new Uint32Array( o.matrixWorld.elements instanceof Float64Array ? o.matrixWorld.elements.buffer : new Float64Array( o.matrixWorld.elements ).buffer ), 32 );
	fold( new Uint32Array( new Float64Array( camera.matrixWorld.elements ).buffer ), 32 );
	fold( new Uint32Array( batch ), batch.byteLength >> 2 );

}

function median( a ) {

	const s = a.slice().sort( ( x, y ) => x - y );
	return s[ s.length >> 1 ];

}

out( `interactive hash ${hash.toString( 16 )}: ${FRAMES} frames, ${COUNT} cubes, a cube picked in ${framesPicked}, at the last cube ${picked} (${hits} intersections), theta ${state.theta.toFixed( 1 )}` );
out( JSON.stringify( { cubes: COUNT, frames: FRAMES, picking: + median( picking ).toFixed( 3 ), matrices: + median( matrices ).toFixed( 3 ), render: + median( rend ).toFixed( 3 ), frame: + median( frame ).toFixed( 3 ) } ) );
