// The cube map example's JavaScript on an engine without a page: Node, or
// sae's engine (sae's target/saejs), after the IIFE bundle of three-sae.js
// (THREE) and the example's model as a string (WALT_OBJ, build.sh). It
// parses the model with the examples' OBJLoader PARSES times, makes the
// example's scene as the page does (its lights, the three heads and their
// materials, the reflecting cube as the background; the cube textures'
// images stand-ins of their size, whose bytes the renderer copies, not
// reads), renders FRAMES frames with a stand-in gfx that keeps nothing,
// and prints a hash line first (the parsed positions and normals and every
// batch's bytes: the same on every engine), then, as JSON, the median ms
// of the parse, the first render (the mesh and both cube textures sent)
// and a frame after it (three draws). MIT.
/* global THREE, print, WALT_OBJ */
const out = typeof print === 'function' ? print : console.log;
const now = typeof __nowNs === 'function' ? () => __nowNs() / 1e6 : typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
const PARSES = typeof CUBEMAP_PARSES !== 'undefined' ? CUBEMAP_PARSES : 5;
const FRAMES = typeof CUBEMAP_FRAMES !== 'undefined' ? CUBEMAP_FRAMES : 200;
const WARM = 20;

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

const parses = [];
let object;
for ( let k = 0; k < PARSES; k ++ ) {

	const t0 = now();
	object = new THREE.OBJLoader().parse( WALT_OBJ );
	parses.push( now() - t0 );

}

const geometry = object.children[ 0 ].geometry;
fold( new Uint32Array( geometry.attributes.position.array.buffer ) );
fold( new Uint32Array( geometry.attributes.normal.array.buffer ) );

// A cube texture as AeCubeTextureLoader leaves it: six faces' bytes (here
// stand-ins of a JPEG's size: the renderer copies them, the helper decodes).
function cube( mapping ) {

	const face = () => ( { width: 512, height: 512, aeBytes: new Uint8Array( 50000 ).fill( 7 ) } );
	const t = new THREE.CubeTexture( [ face(), face(), face(), face(), face(), face() ], mapping );
	t.colorSpace = THREE.SRGBColorSpace;
	t.needsUpdate = true;
	return t;

}

const camera = new THREE.PerspectiveCamera( 50, 776 / 460, 0.1, 100 );
camera.position.z = 13;
camera.lookAt( 0, 0, 0 );
const reflectionCube = cube( THREE.CubeReflectionMapping );
const refractionCube = cube( THREE.CubeRefractionMapping );
const scene = new THREE.Scene();
scene.background = reflectionCube;
scene.add( new THREE.AmbientLight( 0xffffff, 3 ) );
scene.add( new THREE.PointLight( 0xffffff, 200 ) );
const cubeMaterial3 = new THREE.MeshLambertMaterial( { color: 0xffaa00, envMap: reflectionCube, combine: THREE.MixOperation, reflectivity: 0.3 } );
const cubeMaterial2 = new THREE.MeshLambertMaterial( { color: 0xfff700, envMap: refractionCube, refractionRatio: 0.95 } );
const cubeMaterial1 = new THREE.MeshLambertMaterial( { color: 0xffffff, envMap: reflectionCube } );
const head = object.children[ 0 ];
head.scale.setScalar( 0.1 );
head.position.y = - 3;
head.material = cubeMaterial1;
const head2 = head.clone();
head2.position.x = - 6;
head2.material = cubeMaterial2;
const head3 = head.clone();
head3.position.x = 6;
head3.material = cubeMaterial3;
scene.add( head, head2, head3 );

const renderer = new THREE.AeRenderer( { width: 776, height: 460, gfx } );
const sent = [];
gfx.submit = ( h, bytes ) => sent.push( bytes );

const t0 = now();
renderer.render( scene, camera );
const first = now() - t0;
const firstBytes = renderer.info.bytes;
const frames = [];
for ( let k = 0; k < FRAMES; k ++ ) {

	const t1 = now();
	renderer.render( scene, camera );
	frames.push( now() - t1 );

}

for ( const b of sent.slice( 0, 2 ) ) fold( new Uint32Array( b.buffer, b.byteOffset, b.byteLength >> 2 ) );
out( `cubemap hash ${hash.toString( 16 )}: ${geometry.attributes.position.count} vertices, first batch ${firstBytes} bytes, then ${renderer.info.bytes} (${renderer.info.draws} draws)` );
out( JSON.stringify( { parse: +median( parses ).toFixed( 2 ), first: +first.toFixed( 2 ), frame: +median( frames.slice( WARM ) ).toFixed( 3 ) } ) );
