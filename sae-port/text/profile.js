// The text example's work on an engine without a page: Node, or sae's
// engine (sae's target/saejs), after the IIFE bundle of three-sae.js
// (THREE). It makes the example's scene as the page does (makeText), parses
// the typeface JSON (FONT_JSON, a path, or the file beside the page), then
// times the example's createText for the words "three.js" (WARM runs, then
// the median of RUNS: Font.generateShapes and TextGeometry's extrusion and
// triangulation) and for each letter typed after it (refreshText as a key
// does), then renderer.render with a stand-in gfx that keeps nothing. It
// prints a hash line first (the geometry's positions, normals and groups,
// the batch's bytes): the same on every engine bar Math's own functions. MIT.
/* global THREE, print, __nowNs, FONT_TEXT */
const out = typeof print === 'function' ? print : console.log;
const now = typeof __nowNs === 'function' ? () => __nowNs() / 1e6 : typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
const RUNS = typeof TEXT_RUNS !== 'undefined' ? TEXT_RUNS : 10;
const W = 776, H = 460;
const gfx = { scene: () => 1, submit: () => {}, free: () => {} };

const json = FONT_TEXT; // build.sh's dist/font.js
let t = now();
const font = new THREE.FontLoader().parse( JSON.parse( json ) );
const parse = now() - t;

const state = THREE.makeText( W, H, 0.55 );
state.font = font;
const renderer = new THREE.AeRenderer( { width: W, height: H, gfx } );

let hash = 0x811c9dc5;
function fold( words, n ) {

	let h = hash;
	for ( let i = 0; i < n; i ++ ) {

		h ^= words[ i ];
		h = Math.imul( h, 0x01000193 );

	}

	hash = h >>> 0;

}

function foldGeometry( g ) {

	for ( const name of [ 'position', 'normal', 'uv' ] ) {

		const a = g.attributes[ name ].array;
		fold( new Uint32Array( a.buffer, a.byteOffset, a.length ), a.length );

	}

	for ( const gr of g.groups ) fold( [ gr.start, gr.count, gr.materialIndex ], 3 );

}

function median( a ) {

	const s = a.slice().sort( ( x, y ) => x - y );
	return s[ s.length >> 1 ];

}

const words = 'three.js';
const times = [];
let vertices = 0;
for ( let k = 0; k < RUNS + 2; k ++ ) {

	state.text = words;
	t = now();
	THREE.refreshText( state );
	const ms = now() - t;
	if ( k >= 2 ) times.push( ms );
	vertices = state.textGeo.attributes.position.count;

}

foldGeometry( state.textGeo );

const typed = [];
state.text = '';
state.firstLetter = false;
for ( const ch of 'three.js' ) {

	t = now();
	THREE.onKeyPress( state, ch );
	typed.push( now() - t );

}

// Where TextGeometry's time goes: Font.generateShapes, then ExtrudeGeometry
// (its triangulation, ShapeUtils.triangulateShape, wrapped to be timed, and
// the rest: the bevel, the lids and the side walls), once, after a warm-up.
const parts = { generateShapes: 0, triangulate: 0, isClockWise: 0, extrudeTotal: 0, triangulateCalls: 0 };
{

	const real = THREE.ShapeUtils.triangulateShape, realCW = THREE.ShapeUtils.isClockWise;
	for ( let k = 0; k < 4; k ++ ) {

		t = now();
		const shapes = font.generateShapes( words, 70 );
		const tg = now() - t;
		if ( k === 3 ) THREE.ShapeUtils.triangulateShape = function ( ...a ) {

			const t0 = now();
			const r = real.apply( this, a );
			parts.triangulate += now() - t0;
			parts.triangulateCalls ++;
			return r;

		};

		if ( k === 3 ) THREE.ShapeUtils.isClockWise = function ( ...a ) {

			const t0 = now();
			const r = realCW.apply( this, a );
			parts.isClockWise += now() - t0;
			return r;

		};

		t = now();
		new THREE.ExtrudeGeometry( shapes, { depth: 20, curveSegments: 4, bevelThickness: 2, bevelSize: 1.5, bevelEnabled: true } );
		const te = now() - t;
		if ( k === 3 ) { parts.generateShapes = tg; parts.extrudeTotal = te; }

	}

	THREE.ShapeUtils.triangulateShape = real;
	THREE.ShapeUtils.isClockWise = realCW;
	for ( const key in parts ) parts[ key ] = + parts[ key ].toFixed( 2 );

}

const rend = [];
state.scene.updateMatrixWorld();
let batch;
for ( let k = 0; k < RUNS + 2; k ++ ) {

	t = now();
	batch = renderer.render( state.scene, state.camera );
	if ( k >= 2 ) rend.push( now() - t );

}

fold( new Uint32Array( batch ), batch.byteLength >> 2 );
out( `text hash ${hash.toString( 16 )}: "${words}", ${vertices} vertices, ${state.textGeo.groups.length} groups, ${renderer.info.draws} draws, batch ${batch.byteLength} bytes` );
// A key's whole cost: the text made, then the first render that sends it.
const keyed = [];
state.text = '';
for ( const ch of 'sae' ) {

	t = now();
	THREE.onKeyPress( state, ch );
	const made = now() - t;
	t = now();
	renderer.render( state.scene, state.camera );
	keyed.push( [ + made.toFixed( 2 ), + ( now() - t ).toFixed( 2 ) ] );

}

out( JSON.stringify( { fontParse: + parse.toFixed( 2 ), createText: + median( times ).toFixed( 2 ), typedLettersTotal: + typed.reduce( ( a, b ) => a + b, 0 ).toFixed( 2 ), typedLast: + typed[ typed.length - 1 ].toFixed( 2 ), render: + median( rend ).toFixed( 3 ), breakdown: parts, keyedMadeAndFirstRender: keyed } ) );
