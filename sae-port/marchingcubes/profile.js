// The marching cubes example's frame on an engine without a page: Node, or
// sae's engine (sae's target/saejs), after the IIFE bundle of three-sae.js
// (THREE). It makes the example's scene as the page does (its lights, the
// shiny material, a MarchingCubes of MCUBES_RES, the example's 28 unless
// set, with uvs and colours enabled and 100,000 triangles' room, uvs and
// colours then off, as the example has them), runs MCUBES_FRAMES of its
// render on a fixed clock (time going up by 1/60 s times speed 1 times 0.5
// a frame: updateCubes with the example's 10 blobs and its floor, then
// renderer.render with a stand-in gfx that keeps nothing), and prints a
// hash line first (every frame's vertex count, positions and normals, the
// field, the normal cache and the palette, and the batch's bytes: it must
// be the same on every engine and with the routes or without), then, as
// JSON, the median ms a frame (after the first WARM) of updateCubes, the
// render and the two. The material's envMap is left off here (the page's
// cube texture is sent once, not each frame). MIT.
/* global THREE, print */
const out = typeof print === 'function' ? print : console.log;
const now = typeof __nowNs === 'function' ? () => __nowNs() / 1e6 : typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
const FRAMES = typeof MCUBES_FRAMES !== 'undefined' ? MCUBES_FRAMES : 200;
const RES = typeof MCUBES_RES !== 'undefined' ? MCUBES_RES : 28;
const WARM = 20;

const gfx = { scene: () => 1, submit: () => {}, free: () => {} };

const camera = new THREE.PerspectiveCamera( 45, 776 / 350, 1, 10000 );
camera.position.set( - 500, 500, 1500 );
camera.lookAt( 0, 0, 0 );
const scene = new THREE.Scene();
scene.background = new THREE.Color( 0x050505 );
const light = new THREE.DirectionalLight( 0xffffff, 3 );
light.position.set( 0.5, 0.5, 1 );
scene.add( light );
const pointLight = new THREE.PointLight( 0xff7c00, 3, 0, 0 );
pointLight.position.set( 0, 0, 100 );
scene.add( pointLight );
const ambientLight = new THREE.AmbientLight( 0x323232, 3 );
scene.add( ambientLight );
const material = new THREE.MeshStandardMaterial( { color: 0x9c0000, roughness: 0.1, metalness: 1.0 } );
const effect = new THREE.MarchingCubes( RES, material, true, true, 100000 );
effect.position.set( 0, 0, 0 );
effect.scale.set( 700, 700, 700 );
effect.enableUvs = false;
effect.enableColors = false;
scene.add( effect );
const renderer = new THREE.AeRenderer( { width: 776, height: 350, gfx } );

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

const words = ( a ) => new Uint32Array( a.buffer, a.byteOffset, a.length );
const posWords = words( effect.positionArray );
const normWords = words( effect.normalArray );
const fieldWords = words( effect.field );
const cacheWords = words( effect.normal_cache );
const paletteWords = words( effect.palette );
const scratch = new Float64Array( 1 );
const scratchWords = new Uint32Array( scratch.buffer );

const cubes = [], rend = [], frame = [];
let time = 0, vertices = 0;
for ( let k = 0; k < FRAMES; k ++ ) {

	const t0 = now();
	time += ( 1 / 60 ) * 1.0 * 0.5;
	THREE.updateCubes( effect, time, 10, true, false, false, 'shiny' );
	const t1 = now();
	const batch = renderer.render( scene, camera );
	const t2 = now();
	if ( k >= WARM ) {

		cubes.push( t1 - t0 ); rend.push( t2 - t1 ); frame.push( t2 - t0 );

	}

	vertices = effect.geometry.drawRange.count;
	scratch[ 0 ] = vertices;
	fold( scratchWords, 2 );
	fold( posWords, vertices * 3 );
	fold( normWords, vertices * 3 );
	fold( fieldWords, fieldWords.length );
	fold( cacheWords, cacheWords.length );
	fold( paletteWords, paletteWords.length );
	fold( new Uint32Array( batch ), batch.byteLength >> 2 );

}

function median( a ) {

	const s = a.slice().sort( ( x, y ) => x - y );
	return s[ s.length >> 1 ];

}

out( `marchingcubes hash ${hash.toString( 16 )}: ${FRAMES} frames, resolution ${RES}, ${vertices / 3} triangles at the last` );
out( JSON.stringify( { resolution: RES, frames: FRAMES, triangles: vertices / 3, cubes: + median( cubes ).toFixed( 3 ), render: + median( rend ).toFixed( 3 ), frame: + median( frame ).toFixed( 3 ) } ) );
