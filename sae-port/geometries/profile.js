// The geometries example's JavaScript on an engine without a page: Node, or
// sae's engine (sae's target/saejs), after the IIFE bundle of three-sae.js
// (THREE). It makes the example's scene as the page does (the 19 geometries,
// ParametricGeometry's three included, each in one MeshPhongMaterial whose
// map is a stand-in of the UV grid's size: the renderer copies the image's
// bytes, the GPU helper decodes them), BUILDS times, then renders FRAMES
// frames of the example's render() (the camera put, the meshes turned,
// renderer.render) with a stand-in gfx that keeps nothing, and prints a hash
// line first (every geometry's positions, normals and uvs and the first two
// batches' bytes: the same on every engine bar Math's own functions), then,
// as JSON, the median ms of building the scene, the first render (every mesh
// and the texture sent) and a frame after it. MIT.
/* global THREE, print */
const out = typeof print === 'function' ? print : console.log;
const now = typeof __nowNs === 'function' ? () => __nowNs() / 1e6 : typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
const BUILDS = typeof GEOMETRIES_BUILDS !== 'undefined' ? GEOMETRIES_BUILDS : 10;
const FRAMES = typeof GEOMETRIES_FRAMES !== 'undefined' ? GEOMETRIES_FRAMES : 300;
const WARM = 30;
const W = 776, H = 460;

const gfx = { scene: () => 1, submit: () => {}, free: () => {} };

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

// The example's init, the scene it makes (webgl_geometries).
function make( map ) {

	const camera = new THREE.PerspectiveCamera( 45, W / H, 1, 2000 );
	camera.position.y = 500;

	const scene = new THREE.Scene();

	let object, geometry;

	scene.add( new THREE.AmbientLight( 0xcccccc, 1.5 ) );

	const pointLight = new THREE.PointLight( 0xffffff, 2.5, 0, 0 );
	camera.add( pointLight );
	scene.add( camera );

	const material = new THREE.MeshPhongMaterial( { map: map, side: THREE.DoubleSide } );

	const put = ( g, x, z ) => {

		object = new THREE.Mesh( g, material );
		object.position.set( x, 0, z );
		scene.add( object );

	};

	put( new THREE.SphereGeometry( 75, 20, 10 ), - 300, 300 );
	put( new THREE.IcosahedronGeometry( 75 ), - 100, 300 );
	put( new THREE.OctahedronGeometry( 75 ), 100, 300 );
	put( new THREE.TetrahedronGeometry( 75 ), 300, 300 );
	put( new THREE.PlaneGeometry( 100, 100, 4, 4 ), - 300, 100 );
	put( new THREE.BoxGeometry( 100, 100, 100, 4, 4, 4 ), - 100, 100 );
	put( new THREE.CircleGeometry( 50, 20, 0, Math.PI * 2 ), 100, 100 );
	put( new THREE.RingGeometry( 10, 50, 20, 5, 0, Math.PI * 2 ), 300, 100 );
	put( new THREE.CylinderGeometry( 25, 75, 100, 40, 5 ), - 300, - 100 );

	const points = [];
	for ( let i = 0; i < 50; i ++ ) points.push( new THREE.Vector2( Math.sin( i * 0.2 ) * Math.sin( i * 0.1 ) * 15 + 50, ( i - 5 ) * 2 ) );

	put( new THREE.LatheGeometry( points, 20 ), - 100, - 100 );
	put( new THREE.TorusGeometry( 50, 20, 20, 20 ), 100, - 100 );
	put( new THREE.TorusKnotGeometry( 50, 10, 50, 20 ), 300, - 100 );
	put( new THREE.CapsuleGeometry( 20, 50 ), - 300, - 300 );

	geometry = new THREE.ParametricGeometry( THREE.plane, 10, 10 );
	geometry.scale( 100, 100, 100 );
	geometry.center();
	put( geometry, - 100, - 300 );

	geometry = new THREE.ParametricGeometry( THREE.klein, 20, 20 );
	put( geometry, 100, - 300 );
	object.scale.multiplyScalar( 5 );

	geometry = new THREE.ParametricGeometry( THREE.mobius, 20, 20 );
	put( geometry, 300, - 300 );
	object.scale.multiplyScalar( 30 );

	return { camera, scene };

}

// The texture as AeTextureLoader leaves it (a stand-in of the JPEG's size).
function texture() {

	const t = new THREE.Texture( { width: 1024, height: 1024, aeBytes: new Uint8Array( 200000 ).fill( 7 ) } );
	t.wrapS = t.wrapT = THREE.RepeatWrapping;
	t.anisotropy = 16;
	t.colorSpace = THREE.SRGBColorSpace;
	t.needsUpdate = true;
	return t;

}

const builds = [];
let world;
for ( let k = 0; k < BUILDS; k ++ ) {

	const t0 = now();
	world = make( texture() );
	builds.push( now() - t0 );

}

let vertices = 0;
world.scene.traverse( ( o ) => {

	if ( o.isMesh !== true ) return;
	for ( const name of [ 'position', 'normal', 'uv' ] ) {

		const a = o.geometry.attributes[ name ].array;
		fold( new Uint32Array( a.buffer, a.byteOffset, a.length ) );

	}

	vertices += o.geometry.attributes.position.count;

} );

const { camera, scene } = world;
const renderer = new THREE.AeRenderer( { width: W, height: H, gfx } );
const sent = [];
gfx.submit = ( h, bytes ) => sent.push( bytes );

// The example's render() at a timer.
function frame( timer ) {

	camera.position.x = Math.cos( timer ) * 800;
	camera.position.z = Math.sin( timer ) * 800;
	camera.lookAt( scene.position );
	scene.traverse( function ( object ) {

		if ( object.isMesh === true ) {

			object.rotation.x = timer * 5;
			object.rotation.y = timer * 2.5;

		}

	} );
	renderer.render( scene, camera );

}

const t0 = now();
frame( 0.6 );
const first = now() - t0;
const firstBytes = renderer.info.bytes;
const frames = [];
for ( let k = 0; k < FRAMES; k ++ ) {

	const t1 = now();
	frame( 0.6 + k * 0.001 );
	frames.push( now() - t1 );

}

for ( const b of sent.slice( 0, 2 ) ) fold( new Uint32Array( b.buffer, b.byteOffset, b.byteLength >> 2 ) );
out( `geometries hash ${hash.toString( 16 )}: ${vertices} vertices, first batch ${firstBytes} bytes, then ${renderer.info.bytes} (${renderer.info.draws} draws, ${renderer.info.meshes} meshes)` );
out( JSON.stringify( { build: +median( builds ).toFixed( 2 ), first: +first.toFixed( 2 ), frame: +median( frames.slice( WARM ) ).toFixed( 3 ) } ) );
