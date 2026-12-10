// The clearcoat example's JavaScript on an engine without a page: Node, or
// sae's engine (sae's target/saejs), after the IIFE bundle of three-sae.js
// (THREE) and the example's six pisaHDR faces as base64 strings (PISA_HDR,
// build.sh). A stand-in `http` hands AeHDRCubeTextureLoader the faces' bytes
// and AeTextureLoader stand-in bytes of each map's size (the renderer copies
// them, the helper decodes); the cube is loaded (HDRLoader's parse of the six
// files) PARSES times; FlakesTexture draws its 4000 seeded flakes on an
// AeCanvas FLAKES times; the example's scene is made as the page makes it
// and rendered FRAMES frames as the example's render does (the light moved,
// the spheres turned) with a stand-in gfx that keeps nothing. It prints a
// hash line first (the cube's half floats, the flakes' pixels and the first
// two batches' bytes: the same on every engine), then, as JSON, the median
// ms of the cube's parse, the flakes, the first render (the spheres' mesh,
// the maps, the flakes' pixels and the cube's half floats sent) and a frame
// after it (five draws). MIT.
/* global THREE, print, PISA_HDR */
const out = typeof print === 'function' ? print : console.log;
const now = typeof __nowNs === 'function' ? () => __nowNs() / 1e6 : typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
const PARSES = typeof CLEARCOAT_PARSES !== 'undefined' ? CLEARCOAT_PARSES : 5;
const FLAKES = typeof CLEARCOAT_FLAKES !== 'undefined' ? CLEARCOAT_FLAKES : 5;
const FRAMES = typeof CLEARCOAT_FRAMES !== 'undefined' ? CLEARCOAT_FRAMES : 200;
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

const faces = {};
for ( const k of Object.keys( PISA_HDR ) ) faces[ k ] = decode( PISA_HDR[ k ] );
const sizes = { 'Carbon.png': 4054, 'Carbon_Normal.png': 9513, 'Water_1_M_Normal.jpg': 406361, 'golfball.jpg': 496438, 'Scratched_gold_01_1K_Normal.png': 1051604 };
globalThis.http = {

	get( path, fn ) {

		const name = path.slice( path.lastIndexOf( '/' ) + 1 );
		const face = faces[ name.replace( '.hdr', '' ) ];
		const bytes = face || new Uint8Array( sizes[ name ] || 1000 ).fill( 7 );
		fn( { ok: true, status: 200, bytes: () => bytes } );

	}

};

const urls = [ 'px.hdr', 'nx.hdr', 'py.hdr', 'ny.hdr', 'pz.hdr', 'nz.hdr' ];
const parses = [];
let cube;
for ( let k = 0; k < PARSES; k ++ ) {

	const t0 = now();
	cube = new THREE.HDRCubeTextureLoader().setPath( 'textures/cube/pisaHDR/' ).load( urls );
	parses.push( now() - t0 );

}

for ( let k = 0; k < 6; k ++ ) fold( new Uint32Array( cube.images[ k ].image.data.buffer ) );

// FlakesTexture with the page's seeded Math.random (page/index.ts, flakes()).
function seeded() {

	let a = 0x5eed1234;
	return () => {

		a |= 0; a = ( a + 0x6d2b79f5 ) | 0;
		let t = Math.imul( a ^ ( a >>> 15 ), 1 | a );
		t = ( t + Math.imul( t ^ ( t >>> 7 ), 61 | t ) ) ^ t;
		return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;

	};

}

const flakeTimes = [];
let canvas;
for ( let k = 0; k < FLAKES; k ++ ) {

	const random = Math.random;
	Math.random = seeded();
	const t0 = now();
	canvas = new THREE.FlakesTexture();
	flakeTimes.push( now() - t0 );
	Math.random = random;

}

fold( new Uint32Array( canvas.data.buffer ) );

const W = 776, H = 460;
const camera = new THREE.PerspectiveCamera( 27, W / H, 0.25, 50 );
camera.position.z = 10;
const scene = new THREE.Scene();
const group = new THREE.Group();
scene.add( group );
const geometry = new THREE.SphereGeometry( .8, 64, 32 );
const loader = new THREE.TextureLoader();
const diffuse = loader.load( 'textures/carbon/Carbon.png' );
diffuse.colorSpace = THREE.SRGBColorSpace;
diffuse.wrapS = diffuse.wrapT = THREE.RepeatWrapping;
diffuse.repeat.set( 10, 10 );
const normalMap = loader.load( 'textures/carbon/Carbon_Normal.png' );
normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
normalMap.repeat.set( 10, 10 );
const normalMap2 = loader.load( 'textures/water/Water_1_M_Normal.jpg' );
const normalMap3 = new THREE.CanvasTexture( canvas );
normalMap3.wrapS = normalMap3.wrapT = THREE.RepeatWrapping;
normalMap3.repeat.set( 10, 6 );
normalMap3.anisotropy = 16;
const normalMap4 = loader.load( 'textures/golfball.jpg' );
const clearcoatNormalMap = loader.load( 'textures/pbr/Scratched_gold/Scratched_gold_01_1K_Normal.png' );
const materials = [
	new THREE.MeshPhysicalMaterial( { clearcoat: 1.0, clearcoatRoughness: 0.1, metalness: 0.9, roughness: 0.5, color: 0x0000ff, normalMap: normalMap3, normalScale: new THREE.Vector2( 0.15, 0.15 ) } ),
	new THREE.MeshPhysicalMaterial( { roughness: 0.5, clearcoat: 1.0, clearcoatRoughness: 0.1, map: diffuse, normalMap: normalMap } ),
	new THREE.MeshPhysicalMaterial( { metalness: 0.0, roughness: 0.1, clearcoat: 1.0, normalMap: normalMap4, clearcoatNormalMap, clearcoatNormalScale: new THREE.Vector2( 2.0, - 2.0 ) } ),
	new THREE.MeshPhysicalMaterial( { clearcoat: 1.0, metalness: 1.0, color: 0xff0000, normalMap: normalMap2, normalScale: new THREE.Vector2( 0.15, 0.15 ), clearcoatNormalMap, clearcoatNormalScale: new THREE.Vector2( 2.0, - 2.0 ) } )
];
const places = [ [ - 1, 1 ], [ 1, 1 ], [ - 1, - 1 ], [ 1, - 1 ] ];
for ( let k = 0; k < 4; k ++ ) {

	const mesh = new THREE.Mesh( geometry, materials[ k ] );
	mesh.position.x = places[ k ][ 0 ];
	mesh.position.y = places[ k ][ 1 ];
	group.add( mesh );

}

scene.background = cube;
scene.environment = cube;
const particleLight = new THREE.Mesh( new THREE.SphereGeometry( .05, 8, 8 ), new THREE.MeshBasicMaterial( { color: 0xffffff } ) );
scene.add( particleLight );
particleLight.add( new THREE.PointLight( 0xffffff, 30 ) );

const renderer = new THREE.AeRenderer( { width: W, height: H, gfx } );
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
const sent = [];
gfx.submit = ( h, bytes ) => sent.push( bytes );

let timer = 0;
function render() {

	particleLight.position.x = Math.sin( timer * 7 ) * 3;
	particleLight.position.y = Math.cos( timer * 5 ) * 4;
	particleLight.position.z = Math.cos( timer * 3 ) * 3;
	for ( let i = 0; i < group.children.length; i ++ ) group.children[ i ].rotation.y += 0.005;
	timer += 0.004;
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
out( `clearcoat hash ${hash.toString( 16 )}: cube ${cube.images[ 0 ].image.width} a face, first batch ${firstBytes} bytes, then ${renderer.info.bytes} (${renderer.info.draws} draws)` );
out( JSON.stringify( { parse: +median( parses ).toFixed( 2 ), flakes: +median( flakeTimes ).toFixed( 2 ), first: +first.toFixed( 2 ), frame: +median( frames.slice( WARM ) ).toFixed( 3 ) } ) );
