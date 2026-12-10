// The sheen example's JavaScript on an engine without a page: Node, or sae's
// engine (sae's target/saejs), after the IIFE bundle of three-sae.js (THREE)
// and the chair as base64 (SHEEN_CHAIR, build.sh). It parses the chair with
// three.js's own GLTFLoader PARSES times (its images kept as bytes through
// AeBlob and AeURL, as on the page), makes the example's scene (the chair,
// the RoomEnvironment's PMREM, the grey background, ACES) and renders FRAMES
// frames as the example's animate does (controls.update, render) with a
// stand-in gfx that keeps nothing, and prints a hash line first (the parsed
// fabric's positions, normals and uvs, and the first two batches' bytes: the
// same on every engine), then, as JSON, the median ms of the parse, the
// first render (the chair's meshes, its seven images and the environment's
// scene sent) and a frame after it. MIT.
/* global THREE, print, SHEEN_CHAIR */
const out = typeof print === 'function' ? print : console.log;
const now = typeof __nowNs === 'function' ? () => __nowNs() / 1e6 : typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
const PARSES = typeof SHEEN_PARSES !== 'undefined' ? SHEEN_PARSES : 5;
const FRAMES = typeof SHEEN_FRAMES !== 'undefined' ? SHEEN_FRAMES : 200;
const WARM = 20;

const gfx = { scene: () => 1, submit: () => {}, free: () => {} };

// saejs has no AbortController (FileLoader, which GLTFParser makes, makes
// one) nor TextDecoder (GLTFLoader decodes the GLB's JSON with it); a page
// has both. Stand-ins enough for these: a controller nothing aborts, UTF-8.
if ( typeof AbortController === 'undefined' ) {

	globalThis.AbortController = class {

		constructor() {

			this.signal = { aborted: false };

		}

		abort() {}

	};

}

if ( typeof TextDecoder === 'undefined' ) {

	globalThis.TextDecoder = class {

		decode( view ) {

			const b = view instanceof Uint8Array ? view : new Uint8Array( view.buffer || view, view.byteOffset || 0, view.byteLength );
			let s = '';
			for ( let i = 0; i < b.length; ) {

				let c = b[ i ++ ];
				if ( c >= 0xf0 ) c = ( ( c & 7 ) << 18 ) | ( ( b[ i ++ ] & 63 ) << 12 ) | ( ( b[ i ++ ] & 63 ) << 6 ) | ( b[ i ++ ] & 63 );
				else if ( c >= 0xe0 ) c = ( ( c & 15 ) << 12 ) | ( ( b[ i ++ ] & 63 ) << 6 ) | ( b[ i ++ ] & 63 );
				else if ( c >= 0xc0 ) c = ( ( c & 31 ) << 6 ) | ( b[ i ++ ] & 63 );
				s += String.fromCodePoint( c );

			}

			return s;

		}

	};

}
globalThis.self = { URL: THREE.AeURL };

let hash = 0x811c9dc5;
function fold( words ) {

	let h = hash;
	for ( let i = 0; i < words.length; i ++ ) {

		h ^= words[ i ];
		h = Math.imul( h, 0x01000193 );

	}

	hash = h >>> 0;

}

const median = ( a ) => a.slice().sort( ( x, y ) => x - y )[ a.length >> 1 ];

function decode( b64 ) {

	if ( typeof atob === 'function' ) {

		const s = atob( b64 );
		const bytes = new Uint8Array( s.length );
		for ( let i = 0; i < s.length; i ++ ) bytes[ i ] = s.charCodeAt( i );
		return bytes;

	}

	return new Uint8Array( Buffer.from( b64, 'base64' ) );

}

const glb = decode( SHEEN_CHAIR ).buffer;
const parses = [];

function parseOnce( k ) {

	const t0 = now();
	new THREE.GLTFLoader().parse( glb, 'models/gltf/', ( gltf ) => {

		parses.push( now() - t0 );
		if ( k + 1 < PARSES ) parseOnce( k + 1 );
		else ready( gltf );

	}, ( e ) => out( 'sheen: the model would not parse: ' + e ) );

}

function ready( gltf ) {

	const W = 776, H = 460;
	const camera = new THREE.PerspectiveCamera( 45, W / H, 0.1, 20 );
	camera.position.set( - 0.75, 0.7, 1.25 );
	const scene = new THREE.Scene();
	scene.add( gltf.scene );
	const fabric = gltf.scene.getObjectByName( 'SheenChair_fabric' );
	const g = fabric.geometry.attributes;
	fold( new Uint32Array( g.position.array.slice().buffer ) );
	fold( new Uint32Array( g.normal.array.slice().buffer ) );
	fold( new Uint32Array( g.uv.array.slice().buffer ) );
	const renderer = new THREE.AeRenderer( { width: W, height: H, gfx } );
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	const pmremGenerator = new THREE.PMREMGenerator( renderer );
	scene.background = new THREE.Color( 0xbbbbbb );
	scene.environment = pmremGenerator.fromScene( new THREE.RoomEnvironment(), 0.04 ).texture;
	const surface = new THREE.AePointerSurface( W, H );
	const controls = new THREE.OrbitControls( camera, surface );
	controls.enableDamping = true;
	controls.target.set( 0, 0.35, 0 );
	controls.update();
	const sent = [];
	gfx.submit = ( h, bytes ) => sent.push( bytes );

	const t0 = now();
	controls.update();
	renderer.render( scene, camera );
	const first = now() - t0;
	const firstBytes = renderer.info.bytes;
	const frames = [];
	for ( let k = 0; k < FRAMES; k ++ ) {

		const t1 = now();
		controls.update();
		renderer.render( scene, camera );
		frames.push( now() - t1 );

	}

	for ( const b of sent.slice( 0, 2 ) ) fold( new Uint32Array( b.buffer, b.byteOffset, b.byteLength >> 2 ) );
	out( `sheen hash ${hash.toString( 16 )}: fabric ${g.position.count} vertices, first batch ${firstBytes} bytes, then ${renderer.info.bytes} (${renderer.info.draws} draws)` );
	out( JSON.stringify( { parse: +median( parses ).toFixed( 2 ), first: +first.toFixed( 2 ), frame: +median( frames.slice( WARM ) ).toFixed( 3 ) } ) );

}

parseOnce( 0 );
