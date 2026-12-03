// `window` and `document` for the examples' code that names them, on sae,
// where a page has neither: build.sh injects these (esbuild --inject) in
// place of the globals. FirstPersonControls listens for its keys on
// `window` (keydown, keyup) and compares its element with `document`; the
// page hands this window sae's keys (ui.on_key) as keydown and keyup
// events. Nothing else of a browser's window is here. MIT, as three.js is.

class KeyWindow {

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
		if ( list !== undefined ) for ( const fn of list.slice() ) fn.call( this, event );
		return true;

	}

}

const window = new KeyWindow();
const document = { isAeDocument: true };

export { window, document };
