// AeCanvas: a stand-in for the 2D canvas, on sae, where a page has no DOM
// and no canvas. It holds a bitmap of RGBA bytes and does, in JavaScript,
// the few things of CanvasRenderingContext2D that three.js's examples use
// to make a texture's pixels (the terrain example's generateTexture):
//
//   canvas.width, canvas.height     setting either clears the bitmap to
//                                   transparent black and the context's
//                                   state, as a canvas does
//   ctx.fillStyle, ctx.fillRect     a colour ('#rgb', '#rrggbb', '#rrggbbaa',
//                                   'rgb(r, g, b)', 'white', 'black', 'red',
//                                   'green', 'blue'), a rectangle of whole
//                                   pixels under the transform
//   ctx.getImageData, putImageData  the bitmap's bytes, unpremultiplied
//   ctx.scale, translate, setTransform, resetTransform
//                                   a transform of scales and offsets (no
//                                   rotation or skew: those throw)
//   ctx.beginPath, ctx.arc, ctx.fill
//                                   whole circles (arc from 0 to 2 pi, the
//                                   examples' FlakesTexture's), filled, their
//                                   edges anti-aliased: each pixel covered
//                                   by the radius plus a half less its
//                                   centre's distance from the circle's,
//                                   held to 0 to 1, as a GPU's canvas
//                                   covers a circle's edge (README:
//                                   Chromium's, within a level for 90% of
//                                   FlakesTexture's pixels), times the
//                                   colour's alpha, over what is there
//   ctx.drawImage( image, dx, dy[, dw, dh] )
//                                   another AeCanvas (or an ImageData-like
//                                   { width, height, data }) drawn under the
//                                   transform, read between its pixels
//                                   (imageSmoothingEnabled, the default) or at
//                                   the nearest, held at its edges, over what
//                                   is there (source-over)
//
// Anything else throws, saying it is not in the stand-in. AeRenderer sends a
// texture whose image is an AeCanvas (three.js's CanvasTexture) as its
// pixels, as they are (ae3d.batch version 10's pixel textures).
//
// How exact: the bytes a browser's canvas holds after fillRect, putImageData
// and getImageData of opaque pixels are these. drawImage reads between
// pixels as a browser's does when it magnifies (bilinear: each destination
// pixel's centre mapped back into the source, the four pixels around it
// weighted by how near it is, the edges held), each channel rounded to the
// nearest byte, a half up; a browser's own filtering is its graphics
// library's and its GPU's, so a pixel can differ from one by a level
// (sae-port/terrain/README.md measures Chromium's against this). Pixels that
// are not opaque are blended unpremultiplied, which a browser does not.
//
// MIT, as three.js is. Part of the sae-port branch (PORT.md).

class AeCanvas {

	constructor( width = 300, height = 150 ) {

		this.isAeCanvas = true;
		this._width = width;
		this._height = height;
		this._context = null;
		this.data = new Uint8ClampedArray( width * height * 4 );

	}

	get width() {

		return this._width;

	}

	set width( w ) {

		this._width = Math.max( 0, Math.floor( Number( w ) ) || 0 );
		this._clear();

	}

	get height() {

		return this._height;

	}

	set height( h ) {

		this._height = Math.max( 0, Math.floor( Number( h ) ) || 0 );
		this._clear();

	}

	_clear() {

		this.data = new Uint8ClampedArray( this._width * this._height * 4 );
		if ( this._context ) this._context._reset();

	}

	getContext( kind ) {

		if ( kind !== '2d' ) return null;
		if ( this._context === null ) this._context = new AeCanvasContext2D( this );
		return this._context;

	}

}

function notInStandIn( what ) {

	throw new Error( `AeCanvas: ${what} is not in the stand-in (src/renderers/sae/AeCanvas.js)` );

}

function byte( v ) {

	return Math.min( 255, Math.max( 0, Math.round( v ) ) );

}

// '#rgb', '#rrggbb', '#rrggbbaa' or 'rgb(r, g, b)' / 'rgba(r, g, b, a)': [r, g, b, a] bytes.
// The few CSS colour names the examples fill with (webgl_materials_physical_transmission's
// generateTexture: 'white').
const NAMED = { white: '#ffffff', black: '#000000', red: '#ff0000', green: '#008000', blue: '#0000ff' };

function parseColour( s ) {

	s = String( s ).trim().toLowerCase();
	if ( NAMED[ s ] !== undefined ) s = NAMED[ s ];
	let m = /^#([0-9a-f]{3})$/.exec( s );
	if ( m ) return [ 0, 1, 2 ].map( ( k ) => parseInt( m[ 1 ][ k ] + m[ 1 ][ k ], 16 ) ).concat( 255 );
	m = /^#([0-9a-f]{6}|[0-9a-f]{8})$/.exec( s );
	if ( m ) {

		const out = [];
		for ( let k = 0; k < m[ 1 ].length; k += 2 ) out.push( parseInt( m[ 1 ].slice( k, k + 2 ), 16 ) );
		if ( out.length === 3 ) out.push( 255 );
		return out;

	}

	// rgb()'s numbers may have fractions (FlakesTexture's do): each
	// rounded to the nearest byte, as a browser's CSS parser rounds them.
	m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec( s );
	if ( m ) return [ byte( + m[ 1 ] ), byte( + m[ 2 ] ), byte( + m[ 3 ] ), Math.round( 255 * ( m[ 4 ] === undefined ? 1 : + m[ 4 ] ) ) ];
	notInStandIn( `the colour '${s}'` );

}

class AeCanvasContext2D {

	constructor( canvas ) {

		this.canvas = canvas;
		this._reset();

	}

	_reset() {

		this._fill = [ 0, 0, 0, 255 ];
		this._fillStyle = '#000000';
		this.imageSmoothingEnabled = true;
		this.imageSmoothingQuality = 'low';
		this.globalAlpha = 1;
		this.globalCompositeOperation = 'source-over';
		// a, d: the scales; e, f: the offsets (no rotation or skew).
		this._t = [ 1, 0, 0, 1, 0, 0 ];

	}

	get fillStyle() {

		return this._fillStyle;

	}

	set fillStyle( s ) {

		this._fill = parseColour( s );
		this._fillStyle = s;

	}

	scale( x, y ) {

		this._t[ 0 ] *= x; this._t[ 3 ] *= y;

	}

	translate( x, y ) {

		this._t[ 4 ] += this._t[ 0 ] * x; this._t[ 5 ] += this._t[ 3 ] * y;

	}

	setTransform( a, b, c, d, e, f ) {

		if ( b !== 0 || c !== 0 ) notInStandIn( 'a rotation or skew' );
		this._t = [ a, 0, 0, d, e, f ];

	}

	resetTransform() {

		this._t = [ 1, 0, 0, 1, 0, 0 ];

	}

	rotate() {

		notInStandIn( 'rotate' );

	}

	_plain() {

		if ( this.globalAlpha !== 1 || this.globalCompositeOperation !== 'source-over' ) notInStandIn( 'globalAlpha or a compositing other than source-over' );

	}

	// The pixels a rectangle covers, under the transform: [x0, y0, x1, y1],
	// whole pixels, clipped to the canvas.
	_box( x, y, w, h ) {

		const t = this._t;
		let x0 = t[ 0 ] * x + t[ 4 ], x1 = t[ 0 ] * ( x + w ) + t[ 4 ];
		let y0 = t[ 3 ] * y + t[ 5 ], y1 = t[ 3 ] * ( y + h ) + t[ 5 ];
		if ( x1 < x0 ) [ x0, x1 ] = [ x1, x0 ];
		if ( y1 < y0 ) [ y0, y1 ] = [ y1, y0 ];
		// A pixel is covered when its centre is inside.
		return [ Math.max( 0, Math.round( x0 ) ), Math.max( 0, Math.round( y0 ) ),
			Math.min( this.canvas.width, Math.round( x1 ) ), Math.min( this.canvas.height, Math.round( y1 ) ) ];

	}

	beginPath() {

		this._circles = [];

	}

	// A whole circle (startAngle to endAngle at least 2 pi), under the
	// transform's scales and offsets; any other arc throws.
	arc( x, y, r, start, end, anticlockwise = false ) {

		if ( Math.abs( end - start ) < Math.PI * 2 - 1e-9 ) notInStandIn( 'an arc that is not a whole circle' );
		if ( this._t[ 0 ] !== this._t[ 3 ] ) notInStandIn( 'an arc under unequal scales' );
		if ( ! this._circles ) this._circles = [];
		const t = this._t;
		this._circles.push( [ t[ 0 ] * x + t[ 4 ], t[ 3 ] * y + t[ 5 ], Math.abs( t[ 0 ] ) * r ] );

	}

	closePath() {}

	// The path's circles filled: each pixel's coverage (the most any of the
	// circles gives it) times the fill's alpha, over what is there.
	fill() {

		this._plain();
		const circles = this._circles || [];
		if ( circles.length === 0 ) return;
		const c = this._fill, d = this.canvas.data, cw = this.canvas.width, ch = this.canvas.height;
		const r0 = c[ 0 ], g0 = c[ 1 ], b0 = c[ 2 ], a0 = c[ 3 ];
		let x0 = cw, y0 = ch, x1 = 0, y1 = 0;
		for ( let k = 0; k < circles.length; k ++ ) {

			const cx = circles[ k ][ 0 ], cy = circles[ k ][ 1 ], r = circles[ k ][ 2 ] + 0.5;
			x0 = Math.min( x0, Math.floor( cx - r ) ); y0 = Math.min( y0, Math.floor( cy - r ) );
			x1 = Math.max( x1, Math.ceil( cx + r ) ); y1 = Math.max( y1, Math.ceil( cy + r ) );

		}

		x0 = Math.max( 0, x0 ); y0 = Math.max( 0, y0 ); x1 = Math.min( cw, x1 ); y1 = Math.min( ch, y1 );
		for ( let py = y0; py < y1; py ++ ) {

			for ( let px = x0; px < x1; px ++ ) {

				let cover = 0;
				for ( let k = 0; k < circles.length; k ++ ) {

					const dx = px + 0.5 - circles[ k ][ 0 ], dy = py + 0.5 - circles[ k ][ 1 ];
					const v = circles[ k ][ 2 ] + 0.5 - Math.sqrt( dx * dx + dy * dy );
					if ( v > cover ) cover = v;

				}

				if ( cover <= 0 ) continue;
				const o = ( py * cw + px ) * 4;
				if ( cover >= 1 && a0 === 255 ) {

					d[ o ] = r0; d[ o + 1 ] = g0; d[ o + 2 ] = b0; d[ o + 3 ] = 255;

				} else {

					over( d, o, r0, g0, b0, Math.round( a0 * Math.min( 1, cover ) ) );

				}

			}

		}

	}

	fillRect( x, y, w, h ) {

		this._plain();
		const [ x0, y0, x1, y1 ] = this._box( x, y, w, h );
		const c = this._fill, d = this.canvas.data, cw = this.canvas.width;
		for ( let py = y0; py < y1; py ++ ) {

			for ( let px = x0; px < x1; px ++ ) over( d, ( py * cw + px ) * 4, c[ 0 ], c[ 1 ], c[ 2 ], c[ 3 ] );

		}

	}

	createImageData( w, h ) {

		return { width: w, height: h, data: new Uint8ClampedArray( w * h * 4 ), colorSpace: 'srgb' };

	}

	getImageData( sx, sy, sw, sh ) {

		const out = this.createImageData( sw, sh );
		const d = this.canvas.data, cw = this.canvas.width, ch = this.canvas.height;
		if ( sx === 0 && sy === 0 && sw === cw && sh === ch ) {

			out.data.set( d );
			return out;

		}

		for ( let y = 0; y < sh; y ++ ) {

			const py = sy + y;
			if ( py < 0 || py >= ch ) continue;
			for ( let x = 0; x < sw; x ++ ) {

				const px = sx + x;
				if ( px < 0 || px >= cw ) continue;
				const s = ( py * cw + px ) * 4, o = ( y * sw + x ) * 4;
				out.data[ o ] = d[ s ]; out.data[ o + 1 ] = d[ s + 1 ]; out.data[ o + 2 ] = d[ s + 2 ]; out.data[ o + 3 ] = d[ s + 3 ];

			}

		}

		return out;

	}

	// The image's bytes put as they are (no transform, no blending), as a
	// canvas's putImageData puts them.
	putImageData( image, dx, dy ) {

		const d = this.canvas.data, cw = this.canvas.width, ch = this.canvas.height;
		const w = image.width, h = image.height, s = image.data;
		if ( dx === 0 && dy === 0 && w === cw && h === ch ) {

			d.set( s );
			return;

		}

		for ( let y = 0; y < h; y ++ ) {

			const py = dy + y;
			if ( py < 0 || py >= ch ) continue;
			for ( let x = 0; x < w; x ++ ) {

				const px = dx + x;
				if ( px < 0 || px >= cw ) continue;
				const o = ( py * cw + px ) * 4, i = ( y * w + x ) * 4;
				d[ o ] = s[ i ]; d[ o + 1 ] = s[ i + 1 ]; d[ o + 2 ] = s[ i + 2 ]; d[ o + 3 ] = s[ i + 3 ];

			}

		}

	}

	drawImage( image, dx, dy, dw, dh ) {

		if ( arguments.length !== 3 && arguments.length !== 5 ) notInStandIn( 'drawImage with a source rectangle' );
		this._plain();
		const iw = image.width, ih = image.height;
		if ( ! ( image.isAeCanvas || ( image.data && image.data.length === iw * ih * 4 ) ) ) notInStandIn( 'drawImage of anything but an AeCanvas or an ImageData' );
		if ( dw === undefined ) {

			dw = iw; dh = ih;

		}

		if ( iw === 0 || ih === 0 || dw === 0 || dh === 0 ) return;
		const t = this._t;
		// The destination rectangle in the canvas's pixels.
		const ox = t[ 0 ] * dx + t[ 4 ], oy = t[ 3 ] * dy + t[ 5 ];
		const sx = iw / ( t[ 0 ] * dw ), sy = ih / ( t[ 3 ] * dh );
		const [ x0, y0, x1, y1 ] = this._box( dx, dy, dw, dh );
		drawScaled( image.data, iw, ih, this.canvas.data, this.canvas.width, x0, y0, x1, y1, ox, oy, sx, sy, this.imageSmoothingEnabled );

	}

}

// source-over of one unpremultiplied colour onto the pixel at o.
function over( d, o, r, g, b, a ) {

	if ( a === 255 || d[ o + 3 ] === 0 ) {

		d[ o ] = r; d[ o + 1 ] = g; d[ o + 2 ] = b; d[ o + 3 ] = a;
		return;

	}

	if ( a === 0 ) return;
	const sa = a / 255, da = d[ o + 3 ] / 255, oa = sa + da * ( 1 - sa );
	d[ o ] = ( r * sa + d[ o ] * da * ( 1 - sa ) ) / oa;
	d[ o + 1 ] = ( g * sa + d[ o + 1 ] * da * ( 1 - sa ) ) / oa;
	d[ o + 2 ] = ( b * sa + d[ o + 2 ] * da * ( 1 - sa ) ) / oa;
	d[ o + 3 ] = oa * 255;

}

// The source (src, sw by sh) drawn into the destination's pixels x0..x1,
// y0..y1 (dst, dw wide): each pixel's centre mapped back into the source
// ((x + 0.5 - ox) * sx across), read between the four pixels around it
// (or the nearest, smooth false), the source held at its edges; each
// channel rounded to the nearest byte, a half up.
export function drawScaled( src, sw, sh, dst, dw, x0, y0, x1, y1, ox, oy, sx, sy, smooth ) {

	for ( let y = y0; y < y1; y ++ ) {

		const v = ( y + 0.5 - oy ) * sy;
		let r0, r1, fy;
		if ( smooth ) {

			const fv = v - 0.5;
			const iy = Math.floor( fv );
			fy = fv - iy;
			r0 = Math.min( sh - 1, Math.max( 0, iy ) ) * sw;
			r1 = Math.min( sh - 1, Math.max( 0, iy + 1 ) ) * sw;

		} else {

			r0 = r1 = Math.min( sh - 1, Math.max( 0, Math.floor( v ) ) ) * sw;
			fy = 0;

		}

		for ( let x = x0; x < x1; x ++ ) {

			const u = ( x + 0.5 - ox ) * sx;
			let c0, c1, fx;
			if ( smooth ) {

				const fu = u - 0.5;
				const ix = Math.floor( fu );
				fx = fu - ix;
				c0 = Math.min( sw - 1, Math.max( 0, ix ) );
				c1 = Math.min( sw - 1, Math.max( 0, ix + 1 ) );

			} else {

				c0 = c1 = Math.min( sw - 1, Math.max( 0, Math.floor( u ) ) );
				fx = 0;

			}

			const p00 = ( r0 + c0 ) * 4, p10 = ( r0 + c1 ) * 4, p01 = ( r1 + c0 ) * 4, p11 = ( r1 + c1 ) * 4;
			const w00 = ( 1 - fx ) * ( 1 - fy ), w10 = fx * ( 1 - fy ), w01 = ( 1 - fx ) * fy, w11 = fx * fy;
			const o = ( y * dw + x ) * 4;
			const a = src[ p00 + 3 ] * w00 + src[ p10 + 3 ] * w10 + src[ p01 + 3 ] * w01 + src[ p11 + 3 ] * w11;
			const r = src[ p00 ] * w00 + src[ p10 ] * w10 + src[ p01 ] * w01 + src[ p11 ] * w11;
			const g = src[ p00 + 1 ] * w00 + src[ p10 + 1 ] * w10 + src[ p01 + 1 ] * w01 + src[ p11 + 1 ] * w11;
			const b = src[ p00 + 2 ] * w00 + src[ p10 + 2 ] * w10 + src[ p01 + 2 ] * w01 + src[ p11 + 2 ] * w11;
			if ( a >= 254.5 || dst[ o + 3 ] === 0 ) {

				dst[ o ] = Math.floor( r + 0.5 ); dst[ o + 1 ] = Math.floor( g + 0.5 ); dst[ o + 2 ] = Math.floor( b + 0.5 ); dst[ o + 3 ] = Math.floor( a + 0.5 );

			} else {

				over( dst, o, r, g, b, a );

			}

		}

	}

}

export { AeCanvas, AeCanvasContext2D };
