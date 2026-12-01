// The dynamic instancing example's frame on an engine without a page:
// Node, or sae's engine (tools/saejs), after the IIFE bundle of
// three-sae.js (THREE). It makes the example's 10,000 instances as the page
// does (the same seeded numbers), runs FRAMES of its animate with a
// stand-in gfx that keeps nothing, and prints, as JSON, the median ms a
// frame of each part: the whole instances' loop, computeBoundingSphere and
// renderer.render (the batch written); then each of the loop's steps on
// its own over all 10,000 instances (getMatrixAt, decompose, the sine,
// updateMatrix, setMatrixAt, position.length, the colour), to show where
// the loop's time goes. MIT.
/* global THREE, print */
const out = typeof print === 'function' ? print : console.log;
const now = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
const FRAMES = typeof INSTANCING_FRAMES !== 'undefined' ? INSTANCING_FRAMES : 9;

const gfx = { scene: () => 1, submit: () => {}, free: () => {} };

let rng = 1;
function random() {

	rng = ( rng + 0x6d2b79f5 ) | 0;
	let t = rng;
	t = Math.imul( t ^ ( t >>> 15 ), t | 1 );
	t ^= t + Math.imul( t ^ ( t >>> 7 ), t | 61 );
	return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;

}

const amount = 100;
const count = amount * amount;
const dummy = new THREE.Object3D();
const seeds = [];
const baseColors = [];
const color = new THREE.Color();
const colors = [ new THREE.Color( 0x00ffff ), new THREE.Color( 0xffff00 ), new THREE.Color( 0xff00ff ) ];
const animation = { t: 0.5 };
const maxDistance = 75;
const cameraTarget = new THREE.Vector3();

const renderer = new THREE.AeRenderer( { width: 776, height: 410, gfx } );
renderer.toneMapping = THREE.NeutralToneMapping;
const camera = new THREE.PerspectiveCamera( 60, 776 / 410, 0.1, 100 );
const scene = new THREE.Scene();
scene.background = new THREE.Color( 0xadd8e6 );
scene.add( new THREE.HemisphereLight( 0xffffff, 0x666666, 2.5 ) );
const mesh = new THREE.InstancedMesh( new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), count );
mesh.instanceMatrix.setUsage( THREE.DynamicDrawUsage );
scene.add( mesh );

let i = 0;
const offset = ( amount - 1 ) / 2;
for ( let x = 0; x < amount; x ++ ) {

	for ( let z = 0; z < amount; z ++ ) {

		dummy.position.set( offset - x, 0, offset - z );
		dummy.scale.set( 1, 2, 1 );
		dummy.updateMatrix();
		color.setHSL( 1, 0.5 + ( random() * 0.5 ), 0.5 + ( random() * 0.5 ) );
		baseColors.push( color.getHex() );
		mesh.setMatrixAt( i, dummy.matrix );
		mesh.setColorAt( i, color.multiply( colors[ 0 ] ) );
		i ++;
		seeds.push( random() );

	}

}

// The example's animate at `time`, the sweep running (animation.t 0.5).
function frame( time, spent ) {

	const t0 = now();
	camera.position.x = Math.sin( time / 4 ) * 10;
	camera.position.z = Math.cos( time / 4 ) * 10;
	camera.position.y = 8 + Math.cos( time / 2 ) * 2;
	cameraTarget.x = Math.sin( time / 4 ) * - 8;
	cameraTarget.z = Math.cos( time / 2 ) * - 8;
	camera.lookAt( cameraTarget );
	camera.up.x = Math.sin( time / 400 );
	for ( let i = 0; i < mesh.count; i ++ ) {

		mesh.getMatrixAt( i, dummy.matrix );
		dummy.matrix.decompose( dummy.position, dummy.quaternion, dummy.scale );
		dummy.position.y = Math.abs( Math.sin( ( time + seeds[ i ] ) * 2 + seeds[ i ] ) );
		dummy.updateMatrix();
		mesh.setMatrixAt( i, dummy.matrix );
		if ( animation.t > 0 ) {

			const f = dummy.position.length() / maxDistance;
			if ( f <= animation.t ) color.set( baseColors[ i ] ).multiply( colors[ 1 ] );
			else color.set( baseColors[ i ] ).multiply( colors[ 0 ] );
			mesh.setColorAt( i, color );

		}

	}

	mesh.instanceMatrix.needsUpdate = true;
	if ( animation.t > 0 ) mesh.instanceColor.needsUpdate = true;
	const t1 = now();
	mesh.computeBoundingSphere();
	const t2 = now();
	renderer.render( scene, camera );
	const t3 = now();
	spent.loop.push( t1 - t0 ); spent.bounds.push( t2 - t1 ); spent.render.push( t3 - t2 ); spent.frame.push( t3 - t0 );

}

// One step of the loop over every instance, timed on its own.
function step( name, fn, spent ) {

	const t0 = now();
	for ( let i = 0; i < count; i ++ ) fn( i );
	( spent[ name ] = spent[ name ] || [] ).push( now() - t0 );

}

const median = ( a ) => {

	const s = a.slice().sort( ( x, y ) => x - y );
	return Math.round( s[ s.length >> 1 ] * 10 ) / 10;

};

const spent = { loop: [], bounds: [], render: [], frame: [] };
const steps = {};
const v = new THREE.Vector3();
for ( let k = 0; k < FRAMES; k ++ ) {

	const time = 3 + k / 60;
	frame( time, spent );
	step( 'getMatrixAt', ( i ) => mesh.getMatrixAt( i, dummy.matrix ), steps );
	step( 'decompose', () => dummy.matrix.decompose( dummy.position, dummy.quaternion, dummy.scale ), steps );
	step( 'sine', ( i ) => {

		dummy.position.y = Math.abs( Math.sin( ( time + seeds[ i ] ) * 2 + seeds[ i ] ) );

	}, steps );
	step( 'updateMatrix', () => dummy.updateMatrix(), steps );
	step( 'setMatrixAt', ( i ) => mesh.setMatrixAt( i, dummy.matrix ), steps );
	step( 'length', () => v.copy( dummy.position ).length(), steps );
	step( 'colour', ( i ) => mesh.setColorAt( i, color.set( baseColors[ i ] ).multiply( colors[ 1 ] ) ), steps );
	step( 'empty', () => {}, steps );

}

const result = { frames: FRAMES, instances: count, frame: median( spent.frame ), loop: median( spent.loop ),
	computeBoundingSphere: median( spent.bounds ), render: median( spent.render ), bytes: renderer.info.bytes, steps: {} };
for ( const name in steps ) result.steps[ name ] = median( steps[ name ] );
out( JSON.stringify( result ) );
