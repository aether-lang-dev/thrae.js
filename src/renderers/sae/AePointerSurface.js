// AePointerSurface: what three.js's controls (OrbitControls and its kin)
// take as their DOM element, on sae, where a page has no DOM and no
// pointer events. A page shows its picture in a vg scene (gfx.view) and
// passes that view's drags and wheel steps here, from the view's block:
//
//   gfx.view( renderer.handle, () => {
//     vg.on_drag( ( x, y ) => surface.drag( x, y ) );
//     vg.on_drag_end( ( x, y ) => surface.dragEnd( x, y ) );
//     vg.on_scroll( ( dx, dy ) => surface.scroll( dx, dy ) );
//   } );
//   const controls = new OrbitControls( camera, surface );
//
// and the surface hands the controls the pointer events a browser would:
// pointerdown on the surface at the press (sae's on_drag comes once at the
// press, then a move at a time), pointermove and pointerup on its
// ownerDocument (where OrbitControls listens once a pointer is down),
// wheel on the surface. One mouse pointer, its left button (or the button
// `button` names, 2 its right: sae's drags are the left button's, and a
// page that wants the right one's meaning, FirstPersonControls' backward,
// sets it): a drag turns the camera, a wheel step dollies it. sae's vg coordinates are the view's
// own pixels when its viewBox is its size, so x and y are clientX and
// clientY with the view at (0, 0).
//
// MIT, as three.js is. Part of the sae-port branch (PORT.md).

class Listeners {

	constructor() {

		this._by = new Map();

	}

	addEventListener( type, fn ) {

		if ( ! this._by.has( type ) ) this._by.set( type, [] );
		const list = this._by.get( type );
		if ( list.indexOf( fn ) < 0 ) list.push( fn );

	}

	removeEventListener( type, fn ) {

		const list = this._by.get( type );
		if ( list === undefined ) return;
		const i = list.indexOf( fn );
		if ( i >= 0 ) list.splice( i, 1 );

	}

	dispatchEvent( event ) {

		const list = this._by.get( event.type );
		if ( list === undefined ) return true;
		for ( const fn of list.slice() ) fn.call( this, event );
		return true;

	}

}

class AePointerSurface extends Listeners {

	constructor( width = 640, height = 480 ) {

		super();
		this.isAePointerSurface = true;
		this.clientWidth = width;
		this.clientHeight = height;
		this.style = {};
		this.ownerDocument = new Listeners();
		// A wheel notch is about 1 in sae's units (GTK's raw delta) and about
		// 100 pixels in a browser's, which three.js's controls' zoom speeds
		// are tuned for.
		this.wheelScale = 100;
		// The button a drag is, in the events (0 the left, 2 the right).
		this.button = 0;
		this._down = false;

	}

	// The view's size, when the page makes its picture another size.
	setSize( width, height ) {

		this.clientWidth = width;
		this.clientHeight = height;

	}

	getBoundingClientRect() {

		const w = this.clientWidth, h = this.clientHeight;
		return { x: 0, y: 0, left: 0, top: 0, right: w, bottom: h, width: w, height: h };

	}

	getRootNode() {

		return this.ownerDocument;

	}

	setPointerCapture() {}

	releasePointerCapture() {}

	hasPointerCapture() {

		return this._down;

	}

	focus() {}

	// sae's vg.on_drag(x, y, dx, dy): the press first, then each move.
	drag( x, y ) {

		if ( ! this._down ) {

			this._down = true;
			this.dispatchEvent( this._event( 'pointerdown', x, y, 1 ) );
			return;

		}

		const event = this._event( 'pointermove', x, y, 1 );
		this.dispatchEvent( event );
		this.ownerDocument.dispatchEvent( event );

	}

	// sae's vg.on_drag_end(x, y): the release.
	dragEnd( x, y ) {

		if ( ! this._down ) return;
		this._down = false;
		const event = this._event( 'pointerup', x, y, 0 );
		this.dispatchEvent( event );
		this.ownerDocument.dispatchEvent( event );

	}

	// sae's vg.on_scroll(dx, dy): a wheel step, dy < 0 away from the user
	// (as a browser's deltaY), times wheelScale.
	scroll( dx, dy, x = this.clientWidth / 2, y = this.clientHeight / 2 ) {

		const event = this._event( 'wheel', x, y, 0 );
		event.deltaX = dx * this.wheelScale;
		event.deltaY = dy * this.wheelScale;
		event.deltaMode = 0;
		this.dispatchEvent( event );

	}

	_event( type, x, y, buttons ) {

		return {
			type, target: this, currentTarget: this,
			pointerId: 1, pointerType: 'mouse', isPrimary: true, button: this.button, buttons: buttons ? ( this.button === 2 ? 2 : 1 ) : 0,
			clientX: x, clientY: y, pageX: x, pageY: y, offsetX: x, offsetY: y,
			ctrlKey: false, metaKey: false, shiftKey: false, altKey: false,
			defaultPrevented: false,
			preventDefault() {

				this.defaultPrevented = true;

			},
			stopPropagation() {}
		};

	}

}

export { AePointerSurface };
