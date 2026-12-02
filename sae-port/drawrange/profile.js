// The drawrange example's frame on an engine without a page: Node, or
// sae's engine (sae's target/saejs), after the IIFE bundle of three-sae.js
// (THREE). It makes the example's particles as the page does (the same
// seeded numbers, DRAWRANGE_COUNT of them drawn, the example's 500 unless
// set; 1,000 at most), runs DRAWRANGE_FRAMES of its animate (the loop,
// connectParticles, then renderer.render with a stand-in gfx that keeps
// nothing), and prints a hash line first (every frame's connections, the
// lines' positions and colours, the particles' places, velocities and
// connection counts, and the batch's bytes: it must be the same on every
// engine and with the routes or without), then, as JSON, the median ms a
// frame (after the first WARM) of the loop, the render and the two. MIT.
/* global THREE, print */
const out = typeof print === 'function' ? print : console.log;
const now = typeof __nowNs === 'function' ? () => __nowNs() / 1e6 : typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
const FRAMES = typeof DRAWRANGE_FRAMES !== 'undefined' ? DRAWRANGE_FRAMES : 200;
const COUNT = typeof DRAWRANGE_COUNT !== 'undefined' ? DRAWRANGE_COUNT : 500;
const WARM = 20;

const gfx = { scene: () => 1, submit: () => {}, free: () => {} };

let rng = 1;
function random() {

	rng = ( rng + 0x6d2b79f5 ) | 0;
	let t = rng;
	t = Math.imul( t ^ ( t >>> 15 ), t | 1 );
	t ^= t + Math.imul( t ^ ( t >>> 7 ), t | 61 );
	return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;

}

const particlesData = [];
const maxParticleCount = 1000;
const particleCount = COUNT;
const r = 800;
const rHalf = r / 2;
const effectController = { showDots: true, showLines: true, minDistance: 150, limitConnections: false, maxConnections: 20, particleCount: COUNT };

const camera = new THREE.PerspectiveCamera( 45, 776 / 350, 1, 4000 );
camera.position.z = 1750;
const scene = new THREE.Scene();
const group = new THREE.Group();
scene.add( group );
const helper = new THREE.BoxHelper( new THREE.Mesh( new THREE.BoxGeometry( r, r, r ) ) );
helper.material.color.setHex( 0x474747 );
helper.material.blending = THREE.AdditiveBlending;
helper.material.transparent = true;
group.add( helper );
const segments = maxParticleCount * maxParticleCount;
const positions = new Float32Array( segments * 3 );
const colors = new Float32Array( segments * 3 );
const pMaterial = new THREE.PointsMaterial( { color: 0xFFFFFF, size: 3, blending: THREE.AdditiveBlending, transparent: true, sizeAttenuation: false } );
const particles = new THREE.BufferGeometry();
const particlePositions = new Float32Array( maxParticleCount * 3 );
for ( let i = 0; i < maxParticleCount; i ++ ) {

	const x = random() * r - r / 2;
	const y = random() * r - r / 2;
	const z = random() * r - r / 2;
	particlePositions[ i * 3 ] = x;
	particlePositions[ i * 3 + 1 ] = y;
	particlePositions[ i * 3 + 2 ] = z;
	particlesData.push( { velocity: new THREE.Vector3( - 1 + random() * 2, - 1 + random() * 2, - 1 + random() * 2 ), numConnections: 0 } );

}

particles.setDrawRange( 0, particleCount );
particles.setAttribute( 'position', new THREE.BufferAttribute( particlePositions, 3 ).setUsage( THREE.DynamicDrawUsage ) );
const pointCloud = new THREE.Points( particles, pMaterial );
group.add( pointCloud );
const geometry = new THREE.BufferGeometry();
geometry.setAttribute( 'position', new THREE.BufferAttribute( positions, 3 ).setUsage( THREE.DynamicDrawUsage ) );
geometry.setAttribute( 'color', new THREE.BufferAttribute( colors, 3 ).setUsage( THREE.DynamicDrawUsage ) );
geometry.computeBoundingSphere();
geometry.setDrawRange( 0, 0 );
const material = new THREE.LineBasicMaterial( { vertexColors: true, blending: THREE.AdditiveBlending, transparent: true } );
const linesMesh = new THREE.LineSegments( geometry, material );
group.add( linesMesh );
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

const posWords = new Uint32Array( positions.buffer );
const colWords = new Uint32Array( colors.buffer );
const partWords = new Uint32Array( particlePositions.buffer );
const scratch = new Float64Array( 2 );
const scratchWords = new Uint32Array( scratch.buffer );

const loop = [], rend = [], frame = [];
let connections = 0;
for ( let k = 0; k < FRAMES; k ++ ) {

	const t0 = now();
	const numConnected = THREE.connectParticles( particlesData, particlePositions, positions, colors, particleCount, effectController, rHalf );
	linesMesh.geometry.setDrawRange( 0, numConnected * 2 );
	linesMesh.geometry.attributes.position.needsUpdate = true;
	linesMesh.geometry.attributes.color.needsUpdate = true;
	pointCloud.geometry.attributes.position.needsUpdate = true;
	const t1 = now();
	group.rotation.y = k * 0.001;
	const batch = renderer.render( scene, camera );
	const t2 = now();
	if ( k >= WARM ) {

		loop.push( t1 - t0 ); rend.push( t2 - t1 ); frame.push( t2 - t0 );

	}

	connections = numConnected;
	scratch[ 0 ] = numConnected;
	fold( scratchWords, 2 );
	fold( posWords, numConnected * 6 );
	fold( colWords, numConnected * 6 );
	fold( partWords, particleCount * 3 );
	for ( let i = 0; i < maxParticleCount; i ++ ) {

		const p = particlesData[ i ];
		scratch[ 0 ] = p.velocity.x; scratch[ 1 ] = p.velocity.y;
		fold( scratchWords, 4 );
		scratch[ 0 ] = p.velocity.z; scratch[ 1 ] = p.numConnections;
		fold( scratchWords, 4 );

	}

	fold( new Uint32Array( batch ), batch.byteLength >> 2 );

}

function median( a ) {

	const s = a.slice().sort( ( x, y ) => x - y );
	return s[ s.length >> 1 ];

}

out( `drawrange hash ${hash.toString( 16 )}: ${FRAMES} frames, ${particleCount} particles, ${connections} connections at the last` );
out( JSON.stringify( { particles: particleCount, frames: FRAMES, connections, loop: + median( loop ).toFixed( 3 ), render: + median( rend ).toFixed( 3 ), frame: + median( frame ).toFixed( 3 ) } ) );
