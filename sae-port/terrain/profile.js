// The terrain example's start-up on an engine without a page: Node, or sae's
// engine (sae's target/saejs), after the IIFE bundle of three-sae.js
// (THREE). It does what the page's init does, timing each step:
//
//   height     generateHeight( 256, 256 ): four octaves of ImprovedNoise
//   geometry   the PlaneGeometry (7500 by 7500, 255 by 255 squares), turned
//              flat, its vertices raised to the heights
//   texture    generateTexture: the heights shaded on a 256-pixel AeCanvas,
//              drawn 4 times the size (of which `upscale` is drawImage's
//              share) and the per-pixel noise added
//   render     the first renderer.render (the batch written: the mesh and the
//              texture's 4 MB of pixels) with a stand-in gfx that keeps
//              nothing; then FRAMES more renders, the frame's cost
//
// and prints a hash line first (the heights, the vertices, the texture's
// pixels and the first batch's bytes: it must be the same with the routes or
// without; engines differ, the generator's Math.sin being each one's own),
// then the times as JSON (ms; `start` is everything before the first batch
// is handed over, `first` that and the render). TERRAIN_RUNS > 1 runs the
// start-up that many times and gives each step's median. MIT.
/* global THREE, print */
const out = typeof print === 'function' ? print : console.log;
const now = typeof __nowNs === 'function' ? () => __nowNs() / 1e6 : typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
const RUNS = typeof TERRAIN_RUNS !== 'undefined' ? TERRAIN_RUNS : 1;
const FRAMES = typeof TERRAIN_FRAMES !== 'undefined' ? TERRAIN_FRAMES : 20;
const worldWidth = 256, worldDepth = 256;

const gfx = { scene: () => 1, submit: () => {}, free: () => {} };

// drawImage's share of generateTexture.
const ctx2d = new THREE.AeCanvas( 1, 1 ).getContext( '2d' );
const drawImage = Object.getPrototypeOf( ctx2d ).drawImage;
let upscaleMs = 0;
Object.getPrototypeOf( ctx2d ).drawImage = function () {

	const t = now();
	const r = drawImage.apply( this, arguments );
	upscaleMs += now() - t;
	return r;

};

// FNV-1a over bytes, folded.
let hash = 0x811c9dc5;
function fold( bytes ) {

	let h = hash;
	for ( let i = 0; i < bytes.length; i ++ ) {

		h ^= bytes[ i ];
		h = Math.imul( h, 0x01000193 );

	}

	hash = h >>> 0;

}

const runs = [];
let frameMs = 0;
for ( let r = 0; r < RUNS; r ++ ) {

	upscaleMs = 0;
	const t0 = now();
	const camera = new THREE.PerspectiveCamera( 60, 776 / 350, 1, 10000 );
	const scene = new THREE.Scene();
	scene.background = new THREE.Color( 0xefd1b5 );
	scene.fog = new THREE.FogExp2( 0xefd1b5, 0.0025 );

	const data = THREE.generateHeight( worldWidth, worldDepth );
	const t1 = now();

	camera.position.set( 100, 800, - 800 );
	camera.lookAt( - 100, 810, - 800 );

	const geometry = new THREE.PlaneGeometry( 7500, 7500, worldWidth - 1, worldDepth - 1 );
	geometry.rotateX( - Math.PI / 2 );

	const vertices = geometry.attributes.position.array;

	for ( let i = 0, j = 0, l = vertices.length; i < l; i ++, j += 3 ) {

		vertices[ j + 1 ] = data[ i ] * 10;

	}

	const t2 = now();
	const canvas = THREE.generateTexture( data, worldWidth, worldDepth, () => new THREE.AeCanvas() );
	const t3 = now();
	const texture = new THREE.CanvasTexture( canvas );
	texture.wrapS = THREE.ClampToEdgeWrapping;
	texture.wrapT = THREE.ClampToEdgeWrapping;
	texture.colorSpace = THREE.SRGBColorSpace;

	const mesh = new THREE.Mesh( geometry, new THREE.MeshBasicMaterial( { map: texture } ) );
	scene.add( mesh );

	const renderer = new THREE.AeRenderer( { width: 776, height: 350, gfx } );
	const t4 = now();
	const batch = renderer.render( scene, camera );
	const t5 = now();
	for ( let k = 0; k < FRAMES; k ++ ) renderer.render( scene, camera );
	frameMs = FRAMES > 0 ? ( now() - t5 ) / FRAMES : 0;

	if ( r === 0 ) {

		fold( data );
		fold( new Uint8Array( vertices.buffer, vertices.byteOffset, vertices.byteLength ) );
		fold( canvas.data );
		fold( new Uint8Array( batch ) );
		out( `terrain hash ${hash.toString( 16 )}: heights ${data.length}, vertices ${vertices.length / 3}, texture ${canvas.width}x${canvas.height}, first batch ${batch.byteLength} bytes, seed now ${THREE.random.seed}` );

	}

	runs.push( { height: t1 - t0, geometry: t2 - t1, texture: t3 - t2, upscale: upscaleMs, render: t5 - t4, start: t4 - t0, first: t5 - t0 } );
	geometry.dispose();

}

function median( k ) {

	const s = runs.map( ( x ) => x[ k ] ).sort( ( x, y ) => x - y );
	return + s[ s.length >> 1 ].toFixed( 2 );

}

const res = { runs: RUNS };
for ( const k of [ 'height', 'geometry', 'texture', 'upscale', 'render', 'start', 'first' ] ) res[ k ] = median( k );
res.frame = + frameMs.toFixed( 3 );
out( JSON.stringify( res ) );
