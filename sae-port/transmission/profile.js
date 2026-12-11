// The transmission example's JavaScript on an engine without a page: Node,
// or sae's engine (sae's target/saejs), after the IIFE bundle of
// three-sae.js (THREE) and the example's Ultra HDR image as base64
// (ROYAL_HDR, build.sh). A stand-in `http` hands AeUltraHDRLoader the
// file's bytes; the image is parsed (UltraHDRLoader's parse: its JPEG
// segments, MPF and XMP; the two JPEGs are the GPU helper's to decode)
// PARSES times; generateTexture's stripes are drawn on an AeCanvas; the
// example's scene is made as the page makes it and rendered FRAMES frames
// with a stand-in gfx that keeps nothing (the camera turned a little each
// frame, as a drag of OrbitControls turns it). It prints a hash line first
// (the stripes' pixels and the first two batches' bytes: the same on every
// engine), then, as JSON, the median ms of the image's parse, the first
// render (the sphere's mesh, the stripes' pixels and the image sent, the
// envMap's PMREM and the background's cube asked for) and a frame after it
// (one draw, transmissive). MIT.
/* global THREE, print, ROYAL_HDR */
const out = typeof print === 'function' ? print : console.log;
const now = typeof __nowNs === 'function' ? () => __nowNs() / 1e6 : typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
const PARSES = typeof TRANSMISSION_PARSES !== 'undefined' ? TRANSMISSION_PARSES : 5;
const FRAMES = typeof TRANSMISSION_FRAMES !== 'undefined' ? TRANSMISSION_FRAMES : 200;
const WARM = 20;

const gfx = { scene: () => 1, submit: () => {}, free: () => {} };

// FNV-1a over 32-bit words, folded after each other.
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

// saejs has no TextDecoder (a sae page has one): UltraHDRLoader reads the
// XMP metadata with it, which is ASCII.
if ( typeof TextDecoder === 'undefined' ) {

	globalThis.TextDecoder = class {

		decode( bytes ) {

			let s = '';
			for ( let i = 0; i < bytes.length; i ++ ) s += String.fromCharCode( bytes[ i ] );
			return s;

		}

	};

}

const file = decode( ROYAL_HDR );
globalThis.http = { get( path, fn ) { fn( { ok: true, status: 200, bytes: () => file } ); } };

const parses = [];
let hdrEquirect;
for ( let k = 0; k < PARSES; k ++ ) {

	const t0 = now();
	hdrEquirect = new THREE.UltraHDRLoader().setPath( 'textures/equirectangular/' ).load( 'royal_esplanade_2k.hdr.jpg' );
	parses.push( now() - t0 );

}

hdrEquirect.mapping = THREE.EquirectangularReflectionMapping;

function generateTexture() {

	const canvas = THREE.document.createElement( 'canvas' );
	canvas.width = 2;
	canvas.height = 2;
	const context = canvas.getContext( '2d' );
	context.fillStyle = 'white';
	context.fillRect( 0, 1, 2, 1 );
	return canvas;

}

const W = 776, H = 460;
const camera = new THREE.PerspectiveCamera( 40, W / H, 1, 2000 );
camera.position.set( 0, 0, 120 );
const scene = new THREE.Scene();
scene.background = hdrEquirect;
const geometry = new THREE.SphereGeometry( 20, 64, 32 );
const stripes = generateTexture();
fold( new Uint32Array( stripes.data.buffer ) );
const texture = new THREE.CanvasTexture( stripes );
texture.magFilter = THREE.NearestFilter;
texture.wrapT = THREE.RepeatWrapping;
texture.wrapS = THREE.RepeatWrapping;
texture.repeat.set( 1, 3.5 );
const material = new THREE.MeshPhysicalMaterial( {
	color: 0xffffff, metalness: 0, roughness: 0, ior: 1.5, alphaMap: texture, envMap: hdrEquirect, envMapIntensity: 1,
	transmission: 1, specularIntensity: 1, specularColor: 0xffffff, opacity: 1, side: THREE.DoubleSide, transparent: true
} );
scene.add( new THREE.Mesh( geometry, material ) );

const renderer = new THREE.AeRenderer( { width: W, height: H, gfx } );
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
const sent = [];
gfx.submit = ( h, bytes ) => sent.push( bytes );

let turn = 0;
function render() {

	turn += 0.002;
	camera.position.set( Math.sin( turn ) * 120, 0, Math.cos( turn ) * 120 );
	camera.lookAt( 0, 0, 0 );
	renderer.render( scene, camera );

}

const t0 = now();
render();
const first = now() - t0;
const firstBytes = renderer.info.bytes;
const frames = [];
for ( let k = 0; k < FRAMES; k ++ ) {

	const t1 = now();
	render();
	frames.push( now() - t1 );

}

for ( const b of sent.slice( 0, 2 ) ) fold( new Uint32Array( b.buffer, b.byteOffset, b.byteLength >> 2 ) );
out( `transmission hash ${hash.toString( 16 )}: hdr ${hdrEquirect.image.width}x${hdrEquirect.image.height}, first batch ${firstBytes} bytes, then ${renderer.info.bytes} (${renderer.info.draws} draws)` );
out( JSON.stringify( { parse: +median( parses ).toFixed( 2 ), first: +first.toFixed( 2 ), frame: +median( frames.slice( WARM ) ).toFixed( 3 ) } ) );
