// The procedural text example (examples/webgl_geometry_text.html) as
// functions of thrae.js's own source, so that the page, profile.js and
// reference/ref.html run the same code: makeText builds the example's
// init() up to its renderer (camera, scene, fog, lights, the two Phong
// materials, the group, the translucent plane), createText and refreshText
// are the example's, onKeyPress and onKeyDown its keyboard handlers, and
// attachPointer its pointer handlers, line for line, with these differences:
//
// - The example's free variables (camera, scene, group, textMesh1,
//   textGeo, text, font, ...) are on a state object the caller keeps.
// - The font arrives parsed (a FontLoader's `parse` of the typeface JSON);
//   the page gets the file with sae's http, the reference with fetch, where
//   the example's FontLoader.load does both.
// - The point light's hue is a number the caller gives (the example's is
//   Math.random()), so that pictures can be compared; `changeColor` takes
//   the next from the caller's `random`.
// - The key handlers take the character typed (sae's key names, turned to
//   text by the page) where the example reads event.which, and the
//   pointer ones take events from an AePointerSurface (or a browser's).
// - No GUI panel (lil-gui): the page has buttons for its four entries.
//
// The JavaScript that costs is three.js's library: FontLoader's
// Font.generateShapes and TextGeometry (ExtrudeGeometry, with its
// triangulation by ShapeUtils/Earcut), once for each letter typed.
// Portions Copyright 2010-2025 three.js authors. MIT, as three.js is.

import {
	Color, DirectionalLight, Fog, Group, Mesh, MeshBasicMaterial, MeshPhongMaterial, PerspectiveCamera,
	PlaneGeometry, PointLight, Scene, Vector3
} from 'three';
import { TextGeometry } from '../../examples/jsm/geometries/TextGeometry.js';

export const depth = 20, size = 70, hover = 30, curveSegments = 4, bevelThickness = 2, bevelSize = 1.5;
export const mirror = true;

export const fontMap = { 'helvetiker': 0, 'optimer': 1, 'gentilis': 2, 'droid/droid_sans': 3, 'droid/droid_serif': 4 };

// The example's init(), up to the renderer and its events.
export function makeText( width, height, hue ) {

	const camera = new PerspectiveCamera( 30, width / height, 1, 1500 );
	camera.position.set( 0, 400, 700 );

	const cameraTarget = new Vector3( 0, 150, 0 );

	// SCENE

	const scene = new Scene();
	scene.background = new Color( 0x000000 );
	scene.fog = new Fog( 0x000000, 250, 1400 );

	// LIGHTS

	const dirLight = new DirectionalLight( 0xffffff, 0.4 );
	dirLight.position.set( 0, 0, 1 ).normalize();
	scene.add( dirLight );

	const pointLight = new PointLight( 0xffffff, 4.5, 0, 0 );
	pointLight.color.setHSL( hue, 1, 0.5 );
	pointLight.position.set( 0, 100, 90 );
	scene.add( pointLight );

	const materials = [
		new MeshPhongMaterial( { color: 0xffffff, flatShading: true } ), // front
		new MeshPhongMaterial( { color: 0xffffff } ) // side
	];

	const group = new Group();
	group.position.y = 100;

	scene.add( group );

	const plane = new Mesh(
		new PlaneGeometry( 10000, 10000 ),
		new MeshBasicMaterial( { color: 0xffffff, opacity: 0.5, transparent: true } )
	);
	plane.position.y = 100;
	plane.rotation.x = - Math.PI / 2;
	scene.add( plane );

	return {
		camera, cameraTarget, scene, group, pointLight, materials, plane,
		width, height,
		textMesh1: null, textMesh2: null, textGeo: null,
		text: 'three.js', bevelEnabled: true, font: undefined, firstLetter: true,
		targetRotation: 0, targetRotationOnPointerDown: 0, pointerX: 0, pointerXOnPointerDown: 0,
		windowHalfX: width / 2
	};

}

export function createText( s ) {

	s.textGeo = new TextGeometry( s.text, {

		font: s.font,

		size: size,
		depth: depth,
		curveSegments: curveSegments,

		bevelThickness: bevelThickness,
		bevelSize: bevelSize,
		bevelEnabled: s.bevelEnabled

	} );

	s.textGeo.computeBoundingBox();

	const centerOffset = - 0.5 * ( s.textGeo.boundingBox.max.x - s.textGeo.boundingBox.min.x );

	s.textMesh1 = new Mesh( s.textGeo, s.materials );

	s.textMesh1.position.x = centerOffset;
	s.textMesh1.position.y = hover;
	s.textMesh1.position.z = 0;

	s.textMesh1.rotation.x = 0;
	s.textMesh1.rotation.y = Math.PI * 2;

	s.group.add( s.textMesh1 );

	if ( mirror ) {

		s.textMesh2 = new Mesh( s.textGeo, s.materials );

		s.textMesh2.position.x = centerOffset;
		s.textMesh2.position.y = - hover;
		s.textMesh2.position.z = depth;

		s.textMesh2.rotation.x = Math.PI;
		s.textMesh2.rotation.y = Math.PI * 2;

		s.group.add( s.textMesh2 );

	}

}

export function refreshText( s ) {

	s.group.remove( s.textMesh1 );
	if ( mirror ) s.group.remove( s.textMesh2 );

	if ( ! s.text ) return;

	createText( s );

}

// onDocumentKeyDown: the first key clears the text; backspace takes a letter.
export function onKeyDown( s, keyCode ) {

	if ( s.firstLetter ) {

		s.firstLetter = false;
		s.text = '';

	}

	if ( keyCode == 8 ) {

		s.text = s.text.substring( 0, s.text.length - 1 );
		refreshText( s );

		return false;

	}

}

// onDocumentKeyPress: a letter typed is added.
export function onKeyPress( s, ch ) {

	s.text += ch;

	refreshText( s );

}

// The example's pointer handlers: pointerdown on the container, then
// pointermove and pointerup on the document.
export function attachPointer( s, container, document ) {

	function onPointerDown( event ) {

		if ( event.isPrimary === false ) return;

		s.pointerXOnPointerDown = event.clientX - s.windowHalfX;
		s.targetRotationOnPointerDown = s.targetRotation;

		document.addEventListener( 'pointermove', onPointerMove );
		document.addEventListener( 'pointerup', onPointerUp );

	}

	function onPointerMove( event ) {

		if ( event.isPrimary === false ) return;

		s.pointerX = event.clientX - s.windowHalfX;

		s.targetRotation = s.targetRotationOnPointerDown + ( s.pointerX - s.pointerXOnPointerDown ) * 0.02;

	}

	function onPointerUp( event ) {

		if ( event.isPrimary === false ) return;

		document.removeEventListener( 'pointermove', onPointerMove );
		document.removeEventListener( 'pointerup', onPointerUp );

	}

	container.addEventListener( 'pointerdown', onPointerDown );

}

// The example's animate(), up to renderer.render.
export function animateText( s ) {

	s.group.rotation.y += ( s.targetRotation - s.group.rotation.y ) * 0.05;

	s.camera.lookAt( s.cameraTarget );

}
