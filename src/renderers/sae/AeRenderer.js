// AeRenderer: three.js drawn by ae3d, through sae's `gfx` host functions.
//
// On sae there is no WebGL: a page is untrusted code on an interpreter, so it
// describes the frame and native code draws it. render(scene, camera) walks
// the scene once and hands the host ONE batch a frame (gfx.submit): the
// camera, the lights, every visible mesh's world matrix and material
// parameters, and the geometry that is new or changed since the last batch.
// The layout is ae3d.batch's, version 3 (see _write below and ae3d's
// src/ae3d/batch/module.ae).
//
// It draws Mesh with MeshNormalMaterial, MeshStandardMaterial (its colour,
// roughness, metalness, emissive, opacity, vertex colours and colour map)
// or MeshBasicMaterial (its colour, opacity, vertex colours and colour map),
// front or both sides, indexed or not; lit by AmbientLights and up
// to four DirectionalLights, as three.js's physical model lights them
// (ae3d.batchmaterials). Two things WebGLRenderer does on the GPU are done
// here, on the CPU, before the mesh is sent:
//
// - morph targets: the mesh's positions (and normals, where it has
//   morphed normals) blended by the object's morphTargetInfluences, as
//   three.js's morphtarget_vertex blends them; a morphed mesh is sent again
//   whenever its influences change;
// - flatShading: the mesh unshared, each triangle its own three vertices,
//   with its face's normal, which is what three.js's derivative normal is.
//
// A colour map is sent as its image file's bytes (AeTextureLoader's
// texture.image.aeBytes), once and again when its version changes, and the
// GPU helper decodes it; the map's uv matrix (its offset, repeat, rotation
// and centre) goes with each draw. A mesh's vertex colours and a map are not
// drawn together yet (ae3d's vertex carries the one in the other's place).
//
// Anything else (other objects, materials, maps, lights; skinning,
// instancing, groups, drawRange) is skipped or left out with a warning once.
//
// MIT, as three.js is. Part of the sae-port branch (PORT.md).

import { Color } from '../../math/Color.js';
import { Vector3 } from '../../math/Vector3.js';
import { DoubleSide, BackSide, SRGBColorSpace } from '../../constants.js';

const MAGIC = 0x31424541; // "AEB1"
const VERSION = 3;
const HEADER_WORDS = 40;
const LIGHT_WORDS = 8;
const DRAW_WORDS = 35;
const MATERIAL_NORMAL = 1;
const MATERIAL_STANDARD = 2;
const MATERIAL_BASIC = 3;
const TEXTURE_SRGB = 1;
const FLAG_DOUBLE_SIDE = 1;
const FLAG_MESH_COLOURS = 2;
const MESH_COLOURS = 1;
const LIGHT_AMBIENT = 1;
const LIGHT_DIRECTIONAL = 2;
const MAX_DIRECTIONAL = 4;
const DERIVED_IDS = 0x40000000; // a mesh made here from a geometry (morphed or unshared): one an object

const IDENTITY3 = [ 1, 0, 0, 0, 1, 0, 0, 0, 1 ];

const _rgb = { r: 0, g: 0, b: 0 };
const _from = new Vector3();
const _to = new Vector3();

class AeRenderer {

	constructor( parameters = {} ) {

		const { width = 640, height = 480, gfx = globalThis.gfx } = parameters;
		if ( ! gfx ) throw new Error( 'AeRenderer: no gfx host (run on sae, or pass { gfx })' );

		this.isAeRenderer = true;
		this.gfx = gfx;
		this.width = width;
		this.height = height;
		this.domElement = null;
		this.outputColorSpace = SRGBColorSpace;
		this.handle = gfx.scene( width, height );
		this.info = { frame: 0, meshes: 0, draws: 0, lights: 0, bytes: 0, sent: 0 };
		this._clear = new Color( 0x000000 );
		this._clearAlpha = 1;
		this._sent = new Map(); // mesh id -> the versions sent
		this._derived = new Map(); // object -> its own mesh id
		this._derivedIds = 0;
		this._freed = [];
		this._textures = new Map(); // texture id -> the version sent
		this._texturesFreed = [];
		this._warned = new Set();
		this._loop = null;
		this._onDispose = ( event ) => this._geometryGone( event.target );
		this._onTextureDispose = ( event ) => this._textureGone( event.target );

	}

	setSize( width, height ) {

		// The scene's size is fixed when it is made; a resize is a new scene.
		if ( width === this.width && height === this.height ) return;
		this.gfx.free( this.handle );
		this.width = width;
		this.height = height;
		this.handle = this.gfx.scene( width, height );
		this._sent.clear();
		this._freed.length = 0;
		this._textures.clear();
		this._texturesFreed.length = 0;

	}

	setPixelRatio() {}

	setClearColor( color, alpha = 1 ) {

		this._clear.set( color );
		this._clearAlpha = alpha;

	}

	// The page's frame clock calls fn(time) each frame, as WebGLRenderer's
	// does through the browser's requestAnimationFrame.
	setAnimationLoop( fn ) {

		this._loop = fn;
		if ( fn === null ) return;
		const raf = globalThis.requestAnimationFrame;
		const tick = ( time ) => {

			if ( this._loop !== fn ) return;
			fn( time );
			raf( tick );

		};

		raf( tick );

	}

	dispose() {

		this._loop = null;
		this.gfx.free( this.handle );
		this.handle = 0;

	}

	render( scene, camera ) {

		if ( scene.matrixWorldAutoUpdate === true ) scene.updateMatrixWorld();
		if ( camera.parent === null && camera.matrixWorldAutoUpdate === true ) camera.updateMatrixWorld();

		const meshes = []; // { id, geometry, object, material } to send
		const draws = []; // { id, object, material, kind, coloured, map }
		const textures = []; // { id, texture } to send
		const lights = [];
		const seenDerived = new Set();
		let directional = 0;
		scene.traverseVisible( ( object ) => {

			if ( object.isAmbientLight ) {

				lights.push( object );
				return;

			}

			if ( object.isDirectionalLight ) {

				if ( directional === MAX_DIRECTIONAL ) {

					this._warn( 'a fifth DirectionalLight' );
					return;

				}

				directional ++;
				lights.push( object );
				return;

			}

			if ( object.isLight ) {

				this._warn( object.type );
				return;

			}

			if ( ! object.isMesh ) return;
			const material = object.material;
			const standard = ! Array.isArray( material ) && material.isMeshStandardMaterial === true && material.isMeshPhysicalMaterial !== true;
			const basic = ! Array.isArray( material ) && material.isMeshBasicMaterial === true;
			if ( Array.isArray( material ) || ( ! material.isMeshNormalMaterial && ! standard && ! basic ) || material.side === BackSide || object.isInstancedMesh || object.isSkinnedMesh ) {

				this._warn( object.type + ' with ' + ( Array.isArray( material ) ? 'several materials' : material.type ) );
				return;

			}

			const kind = standard ? MATERIAL_STANDARD : basic ? MATERIAL_BASIC : MATERIAL_NORMAL;
			if ( kind !== MATERIAL_NORMAL ) this._mapsWarned( material );

			const geometry = object.geometry;
			const position = geometry.attributes.position;
			if ( position === undefined ) return;

			let coloured = kind !== MATERIAL_NORMAL && material.vertexColors === true && geometry.attributes.color !== undefined;
			const map = kind !== MATERIAL_NORMAL ? this._map( material.map, textures ) : 0;
			if ( map !== 0 && coloured ) {

				this._warn( 'vertex colours with a map (the map is drawn)' );
				coloured = false;

			}
			const morphed = geometry.morphAttributes.position !== undefined && object.morphTargetInfluences !== undefined;
			const flat = standard && material.flatShading === true;
			let id;
			let versions = this._versions( geometry ) + ( coloured ? ':c' : '' );
			if ( morphed || flat ) {

				id = this._derived.get( object );
				if ( id === undefined ) {

					id = DERIVED_IDS + ( ++ this._derivedIds );
					this._derived.set( object, id );

				}

				seenDerived.add( id );
				versions += ( flat ? ':flat' : '' ) + ( morphed ? ':' + object.morphTargetInfluences.join( ',' ) : '' );

			} else {

				id = geometry.id + 1; // ae3d's ids start at 1

			}

			const sent = this._sent.get( id );
			if ( sent === undefined || sent !== versions ) {

				if ( sent === undefined && id < DERIVED_IDS ) geometry.addEventListener( 'dispose', this._onDispose );
				const gone = this._freed.indexOf( id );
				if ( gone >= 0 ) this._freed.splice( gone, 1 ); // disposed and drawn again: sent anew
				this._sent.set( id, versions );
				if ( ! meshes.some( ( m ) => m.id === id ) ) meshes.push( { id, geometry, object, coloured, morphed, flat } );

			}

			draws.push( { id, object, material, kind, coloured, map } );

		} );

		// A mesh made for an object that is not drawn now goes.
		for ( const [ object, id ] of this._derived ) {

			if ( seenDerived.has( id ) ) continue;
			this._derived.delete( object );
			if ( this._sent.delete( id ) ) this._freed.push( id );

		}

		const background = scene.background && scene.background.isColor ? scene.background : null;
		const batch = this._write( camera, lights, textures, meshes.map( ( m ) => this._mesh( m ) ), draws, background );
		this.gfx.submit( this.handle, new Uint8Array( batch ) );
		this.info.frame ++;
		this.info.meshes = this._sent.size;
		this.info.draws = draws.length;
		this.info.lights = lights.length;
		this.info.bytes = batch.byteLength;
		this.info.sent = meshes.length;
		this.info.textures = this._textures.size;
		this.info.texturesSent = textures.length;
		this._freed.length = 0;
		this._texturesFreed.length = 0;
		return batch;

	}

	_versions( geometry ) {

		const a = geometry.attributes;
		const index = geometry.index;
		return a.position.version + ':' + ( a.normal ? a.normal.version : - 1 ) + ':' + ( a.uv ? a.uv.version : - 1 ) + ':' + ( a.color ? a.color.version : - 1 ) + ':' + ( index ? index.version : - 1 );

	}

	_geometryGone( geometry ) {

		geometry.removeEventListener( 'dispose', this._onDispose );
		if ( this._sent.delete( geometry.id + 1 ) ) this._freed.push( geometry.id + 1 );

	}

	// A material's map as ae3d.batch names it: its texture's id once its
	// image's bytes are there (AeTextureLoader's), queued to be sent when
	// its version is new; 0 for none.
	_map( texture, textures ) {

		if ( ! texture ) return 0;
		const bytes = texture.image && texture.image.aeBytes;
		if ( ! bytes ) {

			if ( texture.image ) this._warn( 'a map without its file\'s bytes (load it with AeTextureLoader)' );
			return 0;

		}

		if ( texture.flipY === false ) this._warn( 'a map with flipY false' );
		const id = texture.id + 1;
		const sent = this._textures.get( id );
		if ( sent !== texture.version ) {

			if ( sent === undefined ) texture.addEventListener( 'dispose', this._onTextureDispose );
			const gone = this._texturesFreed.indexOf( id );
			if ( gone >= 0 ) this._texturesFreed.splice( gone, 1 );
			this._textures.set( id, texture.version );
			if ( ! textures.some( ( t ) => t.id === id ) ) textures.push( { id, texture } );

		}

		if ( texture.matrixAutoUpdate === true ) texture.updateMatrix();
		return id;

	}

	_textureGone( texture ) {

		texture.removeEventListener( 'dispose', this._onTextureDispose );
		if ( this._textures.delete( texture.id + 1 ) ) this._texturesFreed.push( texture.id + 1 );

	}

	_warn( what ) {

		if ( this._warned.has( what ) ) return;
		this._warned.add( what );
		// sae has print and no console.
		const say = globalThis.console ? globalThis.console.warn : globalThis.print;
		if ( say ) say( 'AeRenderer: ' + what + ' is not drawn yet' );

	}

	_mapsWarned( material ) {

		for ( const map of [ 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'lightMap', 'bumpMap', 'displacementMap', 'alphaMap', 'envMap' ] ) {

			if ( material[ map ] ) this._warn( material.type + "'s " + map );

		}

	}

	// What is sent of a mesh: positions, normals, uvs, colours (or null) and
	// the index (or null), as float and int arrays; blended and unshared
	// first when the object or its material asks.
	_mesh( m ) {

		const { id, geometry, object, coloured, morphed, flat } = m;
		const a = geometry.attributes;
		const count = a.position.count;
		let position = floats( a.position, count, 3 );
		let normal = a.normal ? floats( a.normal, count, 3 ) : new Float32Array( count * 3 );
		let uv = a.uv ? floats( a.uv, count, 2 ) : new Float32Array( count * 2 );
		let colour = coloured ? floats( a.color, count, 3 ) : null;
		let index = geometry.index ? ints( geometry.index ) : null;

		if ( morphed ) {

			const influences = object.morphTargetInfluences;
			position = blend( position, geometry.morphAttributes.position, influences, geometry.morphTargetsRelative, count );
			if ( geometry.morphAttributes.normal !== undefined && a.normal ) {

				normal = blend( normal, geometry.morphAttributes.normal, influences, geometry.morphTargetsRelative, count );

			}

		}

		if ( flat ) {

			const n = index ? index.length : count;
			const at = ( i ) => index ? index[ i ] : i;
			const p = new Float32Array( n * 3 );
			const t = new Float32Array( n * 2 );
			const c = colour ? new Float32Array( n * 3 ) : null;
			for ( let i = 0; i < n; i ++ ) {

				const k = at( i );
				p[ i * 3 ] = position[ k * 3 ]; p[ i * 3 + 1 ] = position[ k * 3 + 1 ]; p[ i * 3 + 2 ] = position[ k * 3 + 2 ];
				t[ i * 2 ] = uv[ k * 2 ]; t[ i * 2 + 1 ] = uv[ k * 2 + 1 ];
				if ( c ) {

					c[ i * 3 ] = colour[ k * 3 ]; c[ i * 3 + 1 ] = colour[ k * 3 + 1 ]; c[ i * 3 + 2 ] = colour[ k * 3 + 2 ];

				}

			}

			const f = new Float32Array( n * 3 );
			for ( let i = 0; i + 2 < n; i += 3 ) {

				const ax = p[ i * 3 ], ay = p[ i * 3 + 1 ], az = p[ i * 3 + 2 ];
				const ux = p[ i * 3 + 3 ] - ax, uy = p[ i * 3 + 4 ] - ay, uz = p[ i * 3 + 5 ] - az;
				const vx = p[ i * 3 + 6 ] - ax, vy = p[ i * 3 + 7 ] - ay, vz = p[ i * 3 + 8 ] - az;
				let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
				const len = Math.hypot( nx, ny, nz ) || 1;
				nx /= len; ny /= len; nz /= len;
				for ( let j = 0; j < 3; j ++ ) {

					f[ ( i + j ) * 3 ] = nx; f[ ( i + j ) * 3 + 1 ] = ny; f[ ( i + j ) * 3 + 2 ] = nz;

				}

			}

			position = p; normal = f; uv = t; colour = c; index = null;

		}

		return { id, vertices: position.length / 3, position, normal, uv, colour, index };

	}

	// One batch, ae3d.batch's layout version 3, all 32-bit little-endian words.
	_write( camera, lights, textures, meshes, draws, background ) {

		let words = HEADER_WORDS + 1 + lights.length * LIGHT_WORDS + 1;
		for ( const t of textures ) words += 3 + ( ( t.texture.image.aeBytes.length + 3 ) >> 2 );
		words += 1 + this._texturesFreed.length + 1;
		for ( const m of meshes ) {

			words += 4 + m.vertices * 8 + ( m.colour ? m.vertices * 3 : 0 ) + ( m.index ? m.index.length : 0 );

		}

		words += 1 + this._freed.length + 1 + draws.length * DRAW_WORDS;
		const buffer = new ArrayBuffer( words * 4 );
		const u = new Uint32Array( buffer );
		const f = new Float32Array( buffer );

		u[ 0 ] = MAGIC; u[ 1 ] = VERSION; u[ 2 ] = words; u[ 3 ] = this.info.frame + 1;
		f.set( camera.matrixWorldInverse.elements, 4 );
		f.set( camera.projectionMatrix.elements, 20 );
		// The clear colour as the canvas is to show it: three.js clears with
		// the background (or the clear colour) in the output colour space.
		( background || this._clear ).getRGB( _rgb, this.outputColorSpace );
		f[ 36 ] = _rgb.r; f[ 37 ] = _rgb.g; f[ 38 ] = _rgb.b; f[ 39 ] = background ? 1 : this._clearAlpha;

		let at = HEADER_WORDS;
		u[ at ++ ] = lights.length;
		for ( const light of lights ) {

			// Linear, as three.js's light uniforms are: its colour times its intensity.
			f[ at + 1 ] = light.color.r * light.intensity;
			f[ at + 2 ] = light.color.g * light.intensity;
			f[ at + 3 ] = light.color.b * light.intensity;
			if ( light.isDirectionalLight ) {

				// Toward the light, as WebGLLights works it out (before the view's turn).
				_from.setFromMatrixPosition( light.matrixWorld );
				_to.setFromMatrixPosition( light.target.matrixWorld );
				_from.sub( _to );
				u[ at ] = LIGHT_DIRECTIONAL;
				f[ at + 4 ] = _from.x; f[ at + 5 ] = _from.y; f[ at + 6 ] = _from.z;

			} else {

				u[ at ] = LIGHT_AMBIENT;

			}

			at += LIGHT_WORDS;

		}

		u[ at ++ ] = textures.length;
		for ( const t of textures ) {

			const bytes = t.texture.image.aeBytes;
			u[ at ++ ] = t.id; u[ at ++ ] = bytes.length; u[ at ++ ] = t.texture.colorSpace === SRGBColorSpace ? TEXTURE_SRGB : 0;
			new Uint8Array( buffer, at * 4, bytes.length ).set( bytes );
			at += ( bytes.length + 3 ) >> 2;

		}

		u[ at ++ ] = this._texturesFreed.length;
		for ( const id of this._texturesFreed ) u[ at ++ ] = id;

		u[ at ++ ] = meshes.length;
		for ( const m of meshes ) {

			const v = m.vertices;
			u[ at ++ ] = m.id; u[ at ++ ] = v; u[ at ++ ] = m.index ? m.index.length : 0; u[ at ++ ] = m.colour ? MESH_COLOURS : 0;
			f.set( m.position, at ); at += v * 3;
			f.set( m.normal, at ); at += v * 3;
			f.set( m.uv, at ); at += v * 2;
			if ( m.colour ) {

				f.set( m.colour, at ); at += v * 3;

			}

			if ( m.index ) {

				u.set( m.index, at ); at += m.index.length;

			}

		}

		u[ at ++ ] = this._freed.length;
		for ( const id of this._freed ) u[ at ++ ] = id;

		u[ at ++ ] = draws.length;
		for ( const d of draws ) {

			const material = d.material;
			u[ at ] = d.id;
			u[ at + 1 ] = d.kind;
			u[ at + 2 ] = ( material.side === DoubleSide ? FLAG_DOUBLE_SIDE : 0 ) | ( d.coloured ? FLAG_MESH_COLOURS : 0 );
			f[ at + 3 ] = material.opacity;
			f.set( d.object.matrixWorld.elements, at + 4 );
			if ( d.kind !== MATERIAL_NORMAL ) {

				f[ at + 20 ] = material.color.r; f[ at + 21 ] = material.color.g; f[ at + 22 ] = material.color.b;

			}

			if ( d.kind === MATERIAL_STANDARD ) {

				f[ at + 23 ] = material.roughness;
				f[ at + 24 ] = material.metalness;
				const e = material.emissiveIntensity;
				f[ at + 25 ] = material.emissive.r * e; f[ at + 26 ] = material.emissive.g * e; f[ at + 27 ] = material.emissive.b * e;

			}

			// The map, and its uv matrix's first two rows (three.js's mat3 is
			// a column at a time).
			u[ at + 28 ] = d.map;
			const m3 = d.map !== 0 ? material.map.matrix.elements : IDENTITY3;
			f[ at + 29 ] = m3[ 0 ]; f[ at + 30 ] = m3[ 3 ]; f[ at + 31 ] = m3[ 6 ];
			f[ at + 32 ] = m3[ 1 ]; f[ at + 33 ] = m3[ 4 ]; f[ at + 34 ] = m3[ 7 ];

			at += DRAW_WORDS;

		}

		return buffer;

	}

}

// `count` items of `size` from a three.js attribute, as a Float32Array (the
// attribute's own when it is one already; colours of four keep three).
function floats( attribute, count, size ) {

	if ( ! attribute.isInterleavedBufferAttribute && attribute.itemSize === size && attribute.array instanceof Float32Array && ! attribute.normalized ) {

		return attribute.array.subarray( 0, count * size );

	}

	const out = new Float32Array( count * size );
	for ( let i = 0; i < count; i ++ ) {

		out[ i * size ] = attribute.getX( i );
		if ( size > 1 ) out[ i * size + 1 ] = attribute.getY( i );
		if ( size > 2 ) out[ i * size + 2 ] = attribute.getZ( i );

	}

	return out;

}

function ints( index ) {

	if ( ! index.isInterleavedBufferAttribute && ( index.array instanceof Uint32Array || index.array instanceof Uint16Array || index.array instanceof Uint8Array ) ) {

		return index.array.subarray( 0, index.count );

	}

	const out = new Uint32Array( index.count );
	for ( let i = 0; i < index.count; i ++ ) out[ i ] = index.getX( i );
	return out;

}

// `base` (count items of three) blended with `targets` by `influences`, as
// three.js's morphtarget_vertex does: added to the base when the targets
// are relative, else the base weighted by what the influences leave.
function blend( base, targets, influences, relative, count ) {

	const out = new Float32Array( count * 3 );
	let sum = 0;
	for ( let t = 0; t < targets.length; t ++ ) sum += influences[ t ] || 0;
	const keep = relative ? 1 : 1 - sum;
	for ( let i = 0; i < count * 3; i ++ ) out[ i ] = base[ i ] * keep;
	for ( let t = 0; t < targets.length; t ++ ) {

		const w = influences[ t ] || 0;
		if ( w === 0 ) continue;
		const target = targets[ t ];
		for ( let i = 0; i < count; i ++ ) {

			out[ i * 3 ] += target.getX( i ) * w;
			out[ i * 3 + 1 ] += target.getY( i ) * w;
			out[ i * 3 + 2 ] += target.getZ( i ) * w;

		}

	}

	return out;

}

export { AeRenderer };
