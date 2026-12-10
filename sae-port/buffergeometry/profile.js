// The buffergeometry example's JavaScript on an engine without a page: Node,
// or sae's engine (sae's target/saejs), after the IIFE bundle of
// three-sae.js (THREE). It makes the example's triangles (triangles.js,
// the seeded generator) BUFGEO_MAKES times, makes the page's scene around
// the last, renders until every piece of the geometry is sent (AeRenderer
// sends a big mesh in pieces: a stand-in gfx that keeps nothing never says
// the helper is behind, so one batch carries each 6 MB of them) and then
// BUFGEO_FRAMES frames as the page's animate does (the mesh turned,
// renderer.render), and prints a hash line first (the positions, normals and
// colours, and the bytes of the first two batches: the same on every engine
// that rounds sqrt and the generator alike), then, as JSON, the median ms of
// making the triangles, the renders that send them (summed) and a frame
// after. MIT.
/* global THREE, print */
const out = typeof print === 'function' ? print : console.log;
const now = typeof __nowNs === 'function' ? () => __nowNs() / 1e6 : typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
const MAKES = typeof BUFGEO_MAKES !== 'undefined' ? BUFGEO_MAKES : 3;
const FRAMES = typeof BUFGEO_FRAMES !== 'undefined' ? BUFGEO_FRAMES : 200;
const TRIANGLES = typeof BUFGEO_TRIANGLES !== 'undefined' ? BUFGEO_TRIANGLES : 160000;
const WARM = 20;
const W = 776, H = 460;

const gfx = { scene: () => 1, submit: () => {}, free: () => {} };

// FNV-1a over 32-bit words, folded batch after batch.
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

const makes = [];
let geometry;
for ( let k = 0; k < MAKES; k ++ ) {

	const t0 = now();
	geometry = THREE.makeGeometry( THREE.seededRandom( THREE.SEED ), TRIANGLES );
	makes.push( now() - t0 );

}

fold( new Uint32Array( geometry.attributes.position.array.buffer ) );
fold( new Uint32Array( geometry.attributes.normal.array.buffer ) );
fold( new Uint32Array( geometry.attributes.color.array.buffer ) );

const camera = new THREE.PerspectiveCamera( 27, W / H, 1, 3500 );
camera.position.z = 2750;
const scene = new THREE.Scene();
scene.background = new THREE.Color( 0x050505 );
scene.fog = new THREE.Fog( 0x050505, 2000, 3500 );
scene.add( new THREE.AmbientLight( 0xcccccc ) );
const light1 = new THREE.DirectionalLight( 0xffffff, 1.5 );
light1.position.set( 1, 1, 1 );
scene.add( light1 );
const light2 = new THREE.DirectionalLight( 0xffffff, 4.5 );
light2.position.set( 0, - 1, 0 );
scene.add( light2 );
const material = new THREE.MeshPhongMaterial( { color: 0xd5d5d5, specular: 0xffffff, shininess: 250, side: THREE.DoubleSide, vertexColors: true } );
const mesh = new THREE.Mesh( geometry, material );
scene.add( mesh );
const renderer = new THREE.AeRenderer( { width: W, height: H, gfx } );

let time = 0;
function frame() {

	time += 0.016;
	mesh.rotation.x = time * 0.25;
	mesh.rotation.y = time * 0.5;
	return renderer.render( scene, camera );

}

const first = [];
let sent = 0, bytes = 0;
while ( true ) {

	const t0 = now();
	const batch = frame();
	first.push( now() - t0 );
	bytes += renderer.info.bytes;
	if ( sent < 2 ) fold( new Uint32Array( batch ) );
	sent ++;
	if ( renderer.info.pending === 0 ) break;

}

const frames = [];
for ( let k = 0; k < FRAMES + WARM; k ++ ) {

	const t0 = now();
	frame();
	if ( k >= WARM ) frames.push( now() - t0 );

}

out( `hash ${hash.toString( 16 )} (${renderer.info.draws} draws, ${renderer.info.meshes} meshes, ${sent} renders to send ${bytes} bytes)` );
out( JSON.stringify( { make_ms: median( makes ), send_ms: first.reduce( ( a, b ) => a + b, 0 ), renders: sent, frame_ms: median( frames ) } ) );
