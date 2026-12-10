// The displacement map example's JavaScript on an engine without a page:
// Node, or sae's engine (sae's target/saejs), after the IIFE bundle of
// three-sae.js (THREE) and the example's model as a string (NINJA_OBJ,
// build.sh). It parses the model with the examples' OBJLoader PARSES times,
// makes the example's scene as the page does (its OrthographicCamera, its
// lights, the head and its MeshStandardMaterial with the normal, occlusion
// and displacement maps and the cube envMap; the images stand-ins of their
// size, whose bytes the renderer copies, not reads), renders FRAMES frames
// as the example's animate does (the red light moved, the scene rendered)
// with a stand-in gfx that keeps nothing, and prints a hash line first (the
// parsed positions, normals and uvs, and the first two batches' bytes: the
// same on every engine), then, as JSON, the median ms of the parse, the
// first render (the mesh, its maps and the cube texture sent) and a frame
// after it (one draw). MIT.
/* global THREE, print, NINJA_OBJ */
const out = typeof print === 'function' ? print : console.log;
const now = typeof __nowNs === 'function' ? () => __nowNs() / 1e6 : typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
const PARSES = typeof DISPLACEMENT_PARSES !== 'undefined' ? DISPLACEMENT_PARSES : 5;
const FRAMES = typeof DISPLACEMENT_FRAMES !== 'undefined' ? DISPLACEMENT_FRAMES : 200;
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
let group;
for ( let k = 0; k < PARSES; k ++ ) {

	const t0 = now();
	group = new THREE.OBJLoader().parse( NINJA_OBJ );
	parses.push( now() - t0 );

}

const geometry = group.children[ 0 ].geometry;
geometry.center();
fold( new Uint32Array( geometry.attributes.position.array.buffer ) );
fold( new Uint32Array( geometry.attributes.normal.array.buffer ) );
fold( new Uint32Array( geometry.attributes.uv.array.buffer ) );

// A texture as AeTextureLoader leaves it, and a cube texture as
// AeCubeTextureLoader does: its file's bytes (stand-ins of their size: the
// renderer copies them, the helper decodes).
function map( bytes ) {

	const t = new THREE.Texture();
	t.image = { aeBytes: new Uint8Array( bytes ).fill( 7 ), width: 0, height: 0 };
	t.needsUpdate = true;
	return t;

}

function cube() {

	const face = () => ( { width: 512, height: 512, aeBytes: new Uint8Array( 50000 ).fill( 7 ) } );
	const t = new THREE.CubeTexture( [ face(), face(), face(), face(), face(), face() ] );
	t.needsUpdate = true;
	return t;

}

const W = 776, H = 460, height = 500;
const scene = new THREE.Scene();
const aspect = W / H;
const camera = new THREE.OrthographicCamera( - height * aspect, height * aspect, height, - height, 1, 10000 );
camera.position.z = 1500;
camera.lookAt( 0, 0, 0 );
scene.add( camera );
scene.add( new THREE.AmbientLight( 0xffffff, 0 ) );
const pointLight = new THREE.PointLight( 0xff0000, 1.5, 0, 0 );
pointLight.position.z = 2500;
scene.add( pointLight );
const pointLight2 = new THREE.PointLight( 0xff6666, 3, 0, 0 );
camera.add( pointLight2 );
const pointLight3 = new THREE.PointLight( 0x0000ff, 1.5, 0, 0 );
pointLight3.position.x = - 1000;
pointLight3.position.z = 1000;
scene.add( pointLight3 );
const material = new THREE.MeshStandardMaterial( {
	color: 0xc1c1c1, roughness: 0.4, metalness: 1.0,
	normalMap: map( 547380 ), normalScale: new THREE.Vector2( 1, - 1 ),
	aoMap: map( 72545 ), aoMapIntensity: 1,
	displacementMap: map( 89169 ), displacementScale: 2.436143, displacementBias: - 0.428408,
	envMap: cube(), envMapIntensity: 1.0,
	side: THREE.DoubleSide
} );
const mesh = new THREE.Mesh( geometry, material );
mesh.scale.multiplyScalar( 25 );
scene.add( mesh );

const renderer = new THREE.AeRenderer( { width: W, height: H, gfx } );
const sent = [];
gfx.submit = ( h, bytes ) => sent.push( bytes );

let r = 0.0;
function render() {

	pointLight.position.x = 2500 * Math.cos( r );
	pointLight.position.z = 2500 * Math.sin( r );
	r += 0.01;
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
out( `displacement hash ${hash.toString( 16 )}: ${geometry.attributes.position.count} vertices, first batch ${firstBytes} bytes, then ${renderer.info.bytes} (${renderer.info.draws} draws)` );
out( JSON.stringify( { parse: +median( parses ).toFixed( 2 ), first: +first.toFixed( 2 ), frame: +median( frames.slice( WARM ) ).toFixed( 3 ) } ) );
