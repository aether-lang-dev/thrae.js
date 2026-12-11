// AeRenderer: three.js drawn by ae3d, through sae's `gfx` host functions.
//
// On sae there is no WebGL: a page is untrusted code on an interpreter, so it
// describes the frame and native code draws it. render(scene, camera) walks
// the scene once and hands the host ONE batch a frame (gfx.submit): the
// camera, the lights, every visible mesh's world matrix and material
// parameters, and the geometry that is new or changed since the last batch.
// The layout is ae3d.batch's, version 13 (see _write below and ae3d's
// src/ae3d/batch/module.ae).
//
// It draws Mesh with MeshNormalMaterial, MeshStandardMaterial (its colour,
// roughness, metalness, emissive, opacity, vertex colours, colour map,
// tangent-space normal map, roughness and metalness maps, ambient
// occlusion map and emissive map), MeshLambertMaterial (its colour,
// emissive, opacity, vertex colours, colour, normal, occlusion and
// emissive maps), MeshPhongMaterial (the Lambert's, with its specular and
// shininess) or MeshBasicMaterial (its colour, opacity, vertex colours and
// colour map, wireframe too), any of the four with an alpha map and an
// alphaTest (shadows cut by them too), front, back or both sides, indexed
// or not, LineSegments, Line and LineLoop with LineBasicMaterial, and Points
// with PointsMaterial (its colour, opacity, vertex colours, size and
// sizeAttenuation, no map); a geometry's drawRange (the part drawn sent as
// the mesh, again whenever the range moves; a line's or a point's mesh
// bare, its positions and colours alone); a transparent material blended
// over what is there by its alpha (NormalBlending) and a basic, line or
// points material added to it (AdditiveBlending), the transparent draws
// after the opaque ones in three.js's order for them (its
// reversePainterSortStable: groupOrder, renderOrder, farthest first by the
// bounding sphere's centre, then id; the opaque draws stay in the scene's
// order, which the depth test makes all but the same; a plain mesh outside
// the camera's frustum is not sent, as WebGLRenderer culls it); lit by
// AmbientLights, a HemisphereLight, up to four DirectionalLights, two
// SpotLights (a SpotLight's map projected) and three PointLights, as
// three.js's lights light them (ae3d.batchmaterials), with PCFShadowMap
// shadows from two of them when shadowMap.enabled (a PointLight's on all
// six faces of its cube), NeutralToneMapping or ACESFilmicToneMapping, and
// a Fog or a FogExp2 (version 10). An
// InstancedMesh is one draw of its first `count` instances: its
// instanceMatrix and instanceColor go in the batch as an instance set
// (ae3d keeps it), sent again only when one of them changes (its version,
// which needsUpdate raises), each copied whole into the batch. A scene's
// environment (scene.environment) made by PMREMGenerator.fromScene
// (AePMREMGenerator here) is sent once, its source scene's lights and
// draws with its blur, near and far, and ae3d makes three.js's PMREM of it
// and lights the standard, Lambert and Phong materials by it as three.js
// does (its irradiance, and the standard's radiance), through the scene's
// environmentIntensity and environmentRotation. So is an equirectangular
// texture's PMREM (a scene.environment that is a texture of
// EquirectangularReflectionMapping, which three.js makes a PMREM of
// itself, or AePMREMGenerator.fromEquirectangular's): the texture is sent
// (an Ultra HDR image's file, AeUltraHDRLoader's, for the GPU helper to
// decode) and ae3d makes its PMREM. A scene.background that is such a
// texture is drawn as three.js's WebGLBackground draws it: with
// backgroundBlurriness 0 from a plain cube of it (image.height a side, as
// WebGLCubeRenderTarget.fromEquirectangularTexture makes it), else from
// its PMREM at roughnessToMip of the blurriness, through the scene's
// backgroundIntensity and backgroundRotation. A cube texture
// (CubeTextureLoader's, AeCubeTextureLoader here: six image files' bytes)
// goes the same ways: as a MeshStandardMaterial's own envMap (a PMREM of
// it, as WebGLCubeUVMaps makes one with PMREMGenerator.fromCubemap,
// cubeSize its faces' width, 256 at least; ae3d's 512 at most), lighting
// that material in the scene's environment's place through its
// envMapIntensity and envMapRotation; as scene.environment (its PMREM);
// and as scene.background (a plain cube of it, its faces' width a side, or
// its PMREM when blurred); and (version 11) as a MeshLambertMaterial's or
// MeshPhongMaterial's own envMap, which three.js reads as it is (no PMREM:
// envmap_fragment's textureCube), here a plain cube of it named by the
// draw with its mapping (CubeReflectionMapping or CubeRefractionMapping),
// combine, reflectivity and refractionRatio, mixed into the material's
// outgoing light as envmap_fragment mixes it. A displacement map
// (version 12) on a MeshStandardMaterial, MeshLambertMaterial or
// MeshPhongMaterial is sent as a map is, with its uv matrix,
// displacementScale and displacementBias, and ae3d moves each vertex along
// its normal by it as three.js's displacementmap_vertex does (its shadow
// too). An OrthographicCamera's projection is sent as it is, and ae3d
// takes the view direction for one as three.js's isOrthographic does. A
// MeshPhysicalMaterial (version 13) is the standard's words and its own:
// its clearcoat (clearcoat, clearcoatRoughness, their maps, its normal map
// and clearcoatNormalScale), its sheen (sheenColor times sheen,
// sheenRoughness, their maps) and its specular (ior, specularIntensity,
// specularColor, their maps) and its transmission (transmission,
// thickness, their maps, attenuationDistance and attenuationColor), its maps
// in four slots (a texture and its uv matrix each, shared by the maps of one
// texture and matrix; three for a transmissive one, whose fourth unit is
// ae3d's transmission target), and ae3d draws it as meshphysical.glsl.js
// does, a transmissive draw through three.js's transmission pass (its
// target of the background and the opaque draws, and a double-sided one's
// back faces) made by ae3d; its iridescence, anisotropy, dispersion,
// diffuseRoughness and retroreflectivity are not drawn yet (warned). A cube texture of DataTextures (HDRCubeTextureLoader's:
// half floats, read without mipmaps) is sent as its faces' pixels. Things
// WebGLRenderer does on the GPU are done here, on the CPU, before the mesh
// is sent:
//
// - morph targets: the mesh's positions (and normals, where it has
//   morphed normals) blended by the object's morphTargetInfluences, as
//   three.js's morphtarget_vertex blends them; a morphed mesh is sent again
//   whenever its influences change;
// - flatShading: the mesh unshared, each triangle its own three vertices,
//   with its face's normal, which is what three.js's derivative normal is;
// - lines: a Line's or LineLoop's points made pairs, and a wireframe
//   material's triangles made their edges, as WebGLGeometries makes them.
//
// A map is sent as its image file's bytes (AeTextureLoader's
// texture.image.aeBytes), once and again when its version changes, and the
// GPU helper decodes it; each map's uv matrix (its offset, repeat, rotation
// and centre) goes with each draw, and every map reads the mesh's one uv
// (three.js's channel 0; a map on another channel is left out). A
// DataTexture of RGBA bytes, and a CanvasTexture of an AeCanvas (the 2D
// canvas's stand-in: a page has no canvas), are sent as their pixels, as
// they are (version 10), read flipped or not as their flipY says. A map
// magnified by NearestFilter is read so, one with flipY false (a glTF's,
// GLTFLoader's) flipped, one of ClampToEdgeWrapping held at its edges. A
// normal map's frame is made from the screen derivatives, as three.js
// makes it for a geometry without tangents (one with tangents is drawn so
// too, with a warning). A mesh's vertex colours and a map are not
// drawn together yet (ae3d's vertex carries the one in the other's place).
//
// A ShaderMaterial is drawn only where ae3d has a copy of its shaders,
// written by hand: the one sky gradient of webgl_lights_hemisphere, drawn
// for a ShaderMaterial whose `userData.aeShader` is 'sky' (the page marks
// it, beside its GLSL) and which has that sky's uniforms (topColor,
// bottomColor, offset, exponent); its GLSL is not read. A general answer
// for ShaderMaterial (its GLSL taken apart, or a quote shader the page
// names) can replace the mark. Anything else (other objects, materials, maps, lights; skinning,
// groups, blending other than none, normal and additive, depthWrite or
// depthTest false, an envMap on a material other than MeshStandardMaterial
// (or a cube texture on MeshLambertMaterial and MeshPhongMaterial),
// a MeshNormalMaterial's displacementMap,
// a cube texture background turned by backgroundRotation) is skipped or
// left out with a warning once.
//
// MIT, as three.js is. Part of the sae-port branch (PORT.md).

import { Color } from '../../math/Color.js';
import { Vector3 } from '../../math/Vector3.js';
import { Matrix4 } from '../../math/Matrix4.js';
import { Matrix3 } from '../../math/Matrix3.js';
import { ColorManagement } from '../../math/ColorManagement.js';
import {
	DoubleSide, BackSide, SRGBColorSpace, NoToneMapping, NeutralToneMapping, ACESFilmicToneMapping, PCFShadowMap, LinearFilter, NearestFilter,
	RGBAFormat, UnsignedByteType, HalfFloatType, ClampToEdgeWrapping, MirroredRepeatWrapping, TangentSpaceNormalMap, SRGBTransfer,
	EquirectangularReflectionMapping, NoBlending, NormalBlending, AdditiveBlending, CubeReflectionMapping, CubeRefractionMapping
} from '../../constants.js';
import { Vector4 } from '../../math/Vector4.js';
import { Frustum } from '../../math/Frustum.js';

const MAGIC = 0x31424541; // "AEB1"
const VERSION = 13;
const HEADER_WORDS = 48;
const LIGHT_WORDS = 44;
const DRAW_WORDS = 166;
const DRAW_ENV = 86; // a draw's own environment (version 9): ENV_SCENE_WORDS from here
const DRAW_ENVMAP = 97; // a Lambert's or Phong's own envMap (version 11): its mapping, combine, reflectivity, refractionRatio
const DRAW_DISPLACE = 101; // a displacement map (version 12): its id, its uv matrix's rows, its scale and bias
const DRAW_PHYSICAL = 110; // the physical material's words (version 13): four slots, the clearcoat's, sheen's, specular's
const PHYSICAL_SLOTS = 4; //   and transmission's; each slot a texture's id and its uv matrix's rows (a transmissive
                          //   draw's fourth is ae3d's transmission target: it has three)
const SLOT_WORDS = 7;
// The physical maps, each read from a slot (its texture and uv matrix), at
// its word of the draw's physical words, and the materials' property that
// turns it on in three.js (WebGLPrograms' HAS_CLEARCOAT and the rest; the
// specular's always).
const PHYSICAL_MAPS = [
	[ 'clearcoatMap', 30, 'clearcoat' ], [ 'clearcoatRoughnessMap', 31, 'clearcoat' ], [ 'clearcoatNormalMap', 32, 'clearcoat' ],
	[ 'sheenColorMap', 39, 'sheen' ], [ 'sheenRoughnessMap', 40, 'sheen' ],
	[ 'specularIntensityMap', 46, null ], [ 'specularColorMap', 47, null ],
	[ 'transmissionMap', 49, 'transmission' ], [ 'thicknessMap', 51, 'transmission' ]
];
const ENVMAP_REFLECTION = 1;
const ENVMAP_REFRACTION = 2;
const ENV_HEAD_WORDS = 13;
const ENV_SCENE_WORDS = 11;
const BACKGROUND_WORDS = 13;
const GAIN_WORDS = 11;
const CUBE_WORDS = 12; // a cube texture's: each face's offset and bytes
const PIXEL_WORDS = 2; // a texture of pixels (version 10): its width and height
const ENV_PMREM = 0;
const ENV_CUBE = 1;
const MAX_CUBE_SIDE = 1024;
// A mesh of more vertices than PIECE_VERTICES (not indexed, not morphed or
// flat-shaded) is sent in pieces of that many, each its own mesh drawn in the
// mesh's place: a batch may be 16 MB (sae's GFX_BATCH_MAX) and 8 MB may wait
// for the helper, and 160,000 triangles of positions, normals, uvs and colours
// are 21 MB. No more than PIECES_BYTES of pieces go in a batch, and only once
// the helper has drawn the last (a picture of the last batch is back); the
// pieces not sent yet are not drawn (info.pending counts them).
const PIECE_VERTICES = 65520;
const PIECES_BYTES = 6 * 1024 * 1024;
const BACKGROUND_NO_TONE = 1;
const TONE_NEUTRAL = 1;
const TONE_ACES = 2;
const ENV_OF_TEXTURE = 0x20000000; // an environment made of a texture: its PMREM's id is this + the texture's,
const CUBE_OF_TEXTURE = 0x30000000; //   its plain cube's this + the texture's
const INSTANCE_MATRICES = 1;
const INSTANCE_COLOURS = 2;
const MATERIAL_NORMAL = 1;
const MATERIAL_STANDARD = 2;
const MATERIAL_BASIC = 3;
const MATERIAL_LAMBERT = 4;
const MATERIAL_SKY = 5; // ae3d's copy of webgl_lights_hemisphere's sky ShaderMaterial
const MATERIAL_PHONG = 6;
const MATERIAL_PHYSICAL = 7; // version 13: MeshPhysicalMaterial
const TEXTURE_SRGB = 1;
const TEXTURE_LINEAR = 2;
const TEXTURE_NEAREST = 4;
const TEXTURE_FLIP = 8;
const TEXTURE_GAIN_MAP = 16;
const TEXTURE_HALF = 32;
const TEXTURE_CLAMP_S = 64;
const TEXTURE_CLAMP_T = 128;
const TEXTURE_CUBE = 256;
const TEXTURE_PIXELS = 512;
const TEXTURE_ANISOTROPY_SHIFT = 16; // version 12: the flags' bits 16 to 20, texture.anisotropy (at most 16)
const FOG_LINEAR = 1;
const FOG_EXP2 = 2;
const FLAG_DOUBLE_SIDE = 1;
const FLAG_MESH_COLOURS = 2;
const FLAG_BACK_SIDE = 4;
const FLAG_CASTS = 8;
const FLAG_RECEIVES = 16;
const FLAG_NO_TONE = 32;
const FLAG_NO_FOG = 64;
const FLAG_NORMAL_BLENDING = 128;
const FLAG_ADDITIVE_BLENDING = 256;
const MESH_COLOURS = 1;
const MESH_LINES = 2;
const MESH_POINTS = 4;
const MESH_BARE = 8;
const LIGHT_AMBIENT = 1;
const LIGHT_DIRECTIONAL = 2;
const LIGHT_HEMISPHERE = 3;
const LIGHT_SPOT = 4;
const LIGHT_POINT = 5;
const MAX_DIRECTIONAL = 4;
const MAX_SPOT = 2;
const MAX_POINT = 3;
const MAX_SLOTS = 2;
const _vp = new Matrix4();
const DERIVED_IDS = 0x40000000; // a mesh made here from a geometry (morphed or unshared): one an object

const IDENTITY3 = [ 1, 0, 0, 0, 1, 0, 0, 0, 1 ];
const NO_MORE = [ 0, 0, 0, 0, 0 ];
const MORE_AT = [ 48, 57, 64, 71, 79 ]; // where each of MAPS starts in a draw

const _rgb = { r: 0, g: 0, b: 0 };
const _from = new Vector3();
const _to = new Vector3();
const _origin = new Vector3();
const _rotation4 = new Matrix4();
const _rotation3 = new Matrix3();
const _clip = new Vector4();
const _screen = new Matrix4();
const _frustum = new Frustum();
const MAPS = [ 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap' ]; // the draw's words 48 to 85, in order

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
		this.toneMapping = NoToneMapping;
		this.toneMappingExposure = 1;
		this.shadowMap = { enabled: false, type: PCFShadowMap };
		this.transmissionResolutionScale = 1;
		this.handle = gfx.scene( width, height );
		this.info = { frame: 0, meshes: 0, draws: 0, culled: 0, lights: 0, bytes: 0, sent: 0, pending: 0 };
		this._clear = new Color( 0x000000 );
		this._clearAlpha = 1;
		this._sent = new Map(); // mesh id -> the versions sent
		this._derived = new Map(); // object (or its group's key, or a geometry's group's) -> its own mesh id
		this._groupKeys = new WeakMap(); // object -> the keys of its groups' meshes
		this._shadowsMade = new WeakSet(); // the light shadows whose maps have been made
		this._derivedIds = 0;
		this._freed = [];
		this._sets = new Map(); // instanced object -> { id, count, matrices, colours }: the versions sent
		this._setsFreed = [];
		this._textures = new Map(); // texture id -> the version sent
		this._texturesFreed = [];
		this._envs = new Map(); // a PMREM texture -> its environment's id, sent
		this._envsOf = new Map(); // an equirectangular texture -> { pmrem, cube }: its environments' ids, sent
		this._envsFreed = [];
		this._warned = new Set();
		this._loop = null;
		this._more = false;
		this._piecesFrame = 0; // the frame of the last batch that carried pieces
		this._onDispose = ( event ) => this._geometryGone( event.target );
		this._onTextureDispose = ( event ) => this._textureGone( event.target );
		this._onEnvironmentDispose = ( event ) => this._environmentGone( event.target );
		this._onEquirectDispose = ( event ) => this._equirectGone( event.target );

	}

	setSize( width, height ) {

		// The scene's size is fixed when it is made; a resize is a new scene.
		if ( width === this.width && height === this.height ) return;
		this.gfx.free( this.handle );
		this.width = width;
		this.height = height;
		this.handle = this.gfx.scene( width, height );
		this._sent.clear();
		this._piecesFrame = 0;
		this._freed.length = 0;
		this._sets.clear();
		this._setsFreed.length = 0;
		this._textures.clear();
		this._texturesFreed.length = 0;
		this._envs.clear();
		this._envsOf.clear();
		this._envsFreed.length = 0;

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
		const sets = []; // { id, object, count, parts } to send
		const lights = [];
		const seenDerived = new Set();
		const seenSets = new Set();
		const shadows = this.shadowMap.enabled === true;
		if ( shadows && this.shadowMap.type !== PCFShadowMap ) this._warn( 'a shadow map type other than PCFShadowMap (drawn as PCF)' );
		const screen = _screen.multiplyMatrices( camera.projectionMatrix, camera.matrixWorldInverse );
		// The camera's frustum, as WebGLRenderer makes it to cull with
		// (its projection times its view, in WebGL's clip space).
		_frustum.setFromProjectionMatrix( screen );
		const envs = [];
		const w = { lights, draws, textures, meshes, sets, envs, seenDerived, seenSets, shadows, env: false, directional: 0, spots: 0, points: 0, hemispheres: 0, slots: 0, screen, culled: 0,
			pending: 0, pieceBytes: 0, paced: this._paced() };
		scene.traverseVisible( ( object ) => this._visit( object, w ) );

		// three.js's WebGLRenderList: the opaque draws, then the transmissive
		// ones (a MeshPhysicalMaterial's transmission over 0, transparent or
		// not), then the transparent ones, in three.js's order for them
		// (reversePainterSortStable); the opaque and transmissive ones stay
		// in the scene's order. ae3d draws the transmissive ones through its
		// transmission target (the background and the opaque draws).
		if ( draws.some( ( d ) => d.transparent || d.trans ) ) {

			const clear = draws.filter( ( d ) => d.transparent && ! d.trans ).sort( farthestFirst );
			const trans = draws.filter( ( d ) => d.trans );
			const opaque = draws.filter( ( d ) => ! d.transparent && ! d.trans );
			draws.length = 0;
			draws.push( ...opaque, ...trans, ...clear );

		}

		if ( draws.some( ( d ) => d.trans ) && this.transmissionResolutionScale !== 1 ) this._warn( 'a transmissionResolutionScale other than 1 (drawn at 1)' );

		// An instance set whose object is not drawn now goes.
		for ( const [ object, entry ] of this._sets ) {

			if ( seenSets.has( object ) ) continue;
			this._sets.delete( object );
			this._setsFreed.push( entry.id );

		}

		// A mesh made for an object that is not drawn now goes.
		for ( const [ object, id ] of this._derived ) {

			if ( seenDerived.has( id ) ) continue;
			this._derived.delete( object );
			if ( this._sent.delete( id ) ) this._freed.push( id );

		}

		// The scene's environment (scene.environment): a PMREM of a scene
		// (AePMREMGenerator.fromScene's), sent once with that scene's lights
		// and draws for ae3d to make as three.js makes it; its meshes,
		// textures and instance sets go in this batch with the frame's. Or
		// a PMREM of an equirectangular texture (the texture itself, which
		// three.js makes a PMREM of, or AePMREMGenerator.fromEquirectangular's).
		let environment = 0;
		const pmrem = scene.environment;
		if ( pmrem ) {

			if ( pmrem.isAePMREM === true && pmrem.aeSource && pmrem.aeSource.scene ) {

				environment = this._environment( pmrem, envs, textures, meshes, sets, seenDerived, seenSets );

			} else if ( pmrem.isAePMREM === true && pmrem.aeSource && pmrem.aeSource.equirectangular ) {

				environment = this._equirect( pmrem.aeSource.equirectangular, ENV_PMREM, envs, textures, pmrem );

			} else if ( pmrem.isTexture === true && ( pmrem.mapping === EquirectangularReflectionMapping || isCube( pmrem ) ) ) {

				environment = this._equirect( pmrem, ENV_PMREM, envs, textures, null );

			} else {

				this._warn( 'scene.environment that is not a PMREM of a scene, an equirectangular texture or a cube texture' );

			}

		}

		// The scene's background: a colour (the clear colour), or an
		// environment drawn first, as WebGLBackground draws one.
		const sb = scene.background;
		const background = sb && sb.isColor ? sb : null;
		const back = { id: 0, flags: 0, blur: 0 };
		if ( sb && ! sb.isColor ) {

			const blur = Math.min( Math.max( scene.backgroundBlurriness, 0 ), 1 );
			if ( sb.isAePMREM === true && sb.aeSource && sb.aeSource.scene ) {

				back.id = this._environment( sb, envs, textures, meshes, sets, seenDerived, seenSets );
				back.blur = blur;

			} else if ( sb.isTexture === true && ( sb.mapping === EquirectangularReflectionMapping || isCube( sb ) ) ) {

				// WebGLEnvironments: its PMREM to be blurred, else a plain
				// cube (a cube texture's own faces, three.js's backgroundCube
				// reading it with flipEnvMap -1, as its plain cube is made).
				if ( isCube( sb ) && ( scene.backgroundRotation.x !== 0 || scene.backgroundRotation.y !== 0 || scene.backgroundRotation.z !== 0 ) ) this._warn( 'a cube texture background turned by backgroundRotation (drawn unturned)' );
				back.id = this._equirect( sb, blur > 0 ? ENV_PMREM : ENV_CUBE, envs, textures, null );
				back.blur = blur;
				if ( ColorManagement.getTransfer( sb.colorSpace ) === SRGBTransfer ) back.flags = BACKGROUND_NO_TONE;

			} else {

				this._warn( 'scene.background that is not a colour, a PMREM of a scene, an equirectangular texture or a cube texture' );

			}

			if ( back.id === 0 ) {

				back.blur = 0;
				back.flags = 0;

			}

		}

		if ( this.toneMapping !== NoToneMapping && this.toneMapping !== NeutralToneMapping && this.toneMapping !== ACESFilmicToneMapping ) this._warn( 'a tone mapping other than NeutralToneMapping or ACESFilmicToneMapping' );
		const batch = this._write( camera, lights, textures, meshes.map( ( m ) => this._mesh( m ) ), sets, envs, environment, scene, draws, background, scene.fog && ( scene.fog.isFog || scene.fog.isFogExp2 ) ? scene.fog : null, back );
		this.gfx.submit( this.handle, new Uint8Array( batch ) );
		this.info.frame ++;
		this.info.meshes = this._sent.size;
		this.info.draws = draws.length;
		this.info.culled = w.culled;
		this.info.pending = w.pending;
		if ( w.pieceBytes > 0 ) this._piecesFrame = this.info.frame;
		this.info.lights = lights.length;
		this.info.bytes = batch.byteLength;
		this.info.sent = meshes.length;
		this.info.textures = this._textures.size;
		this.info.texturesSent = textures.length;
		this.info.instances = draws.reduce( ( n, d ) => n + ( d.set ? d.set.drawn : 0 ), 0 );
		this.info.instanceSetsSent = sets.length;
		this._freed.length = 0;
		this._texturesFreed.length = 0;
		this._setsFreed.length = 0;
		this._envsFreed.length = 0;
		this.info.environments = this._envs.size + [ ...this._envsOf.values() ].filter( ( v ) => typeof v === 'object' ).reduce( ( n, v ) => n + ( v.pmrem >= 0 ? 1 : 0 ) + ( v.cube >= 0 ? 1 : 0 ), 0 );
		this.info.background = back.id;
		this.info.environmentsSent = envs.length;
		// Pieces left to send, and no frame loop to send them: the next
		// frame sends them.
		if ( w.pending > 0 && this._loop === null && this._more === false && typeof globalThis.requestAnimationFrame === 'function' ) {

			this._more = true;
			globalThis.requestAnimationFrame( () => {

				this._more = false;
				if ( this._loop === null && this.handle !== 0 ) this.render( scene, camera );

			} );

		}

		return batch;

	}

	// Whether the helper has drawn the last batch that carried pieces of a
	// big mesh (a picture of it or a later one is back), so that more may go:
	// the helper's queue holds 8 MB. Without a gfx.stats (a stand-in), always.
	_paced() {

		if ( typeof this.gfx.stats !== 'function' ) return true;
		const s = this.gfx.stats( this.handle );
		return s.picture_frame >= this._piecesFrame;

	}

	// One object of a scene being walked (render, and an environment's
	// scene): a light, or a mesh or lines drawn, into `w`'s lists.
	_visit( object, w ) {

		if ( object.isAmbientLight ) {

			w.lights.push( { light: object } );
			return;

		}

		if ( object.isDirectionalLight || object.isSpotLight || object.isHemisphereLight || object.isPointLight ) {

			if ( object.isDirectionalLight && w.directional === MAX_DIRECTIONAL ) return this._warn( 'a fifth DirectionalLight' );
			if ( object.isSpotLight && w.spots === MAX_SPOT ) return this._warn( 'a third SpotLight' );
			if ( object.isPointLight && w.points === MAX_POINT ) return this._warn( 'a fourth PointLight' );
			if ( object.isHemisphereLight && w.hemispheres === 1 ) return this._warn( 'a second HemisphereLight' );
			if ( object.isDirectionalLight ) w.directional ++;
			if ( object.isSpotLight ) w.spots ++;
			if ( object.isPointLight ) w.points ++;
			if ( object.isHemisphereLight ) w.hemispheres ++;
			const entry = { light: object, shadow: false, map: 0 };
			const casts = w.shadows && object.castShadow === true && ! object.isHemisphereLight;
			const map = object.isSpotLight && ! w.env ? this._map( object.map, w.textures ) : 0;
			if ( w.env && object.isSpotLight && object.map ) this._warn( "a SpotLight's map in an environment's scene" );
			if ( casts || map !== 0 ) {

				if ( w.slots === MAX_SLOTS ) {

					this._warn( 'a third light casting a shadow or projecting a map' );

				} else {

					w.slots ++;
					entry.shadow = casts;
					entry.map = map;
					// A shadow's camera's projection made when its map is
					// first made, as WebGLShadowMap makes it (its left,
					// right, top, bottom, near and far, set after the
					// light was made, take effect then).
					if ( casts && ! this._shadowsMade.has( object.shadow ) ) {

						this._shadowsMade.add( object.shadow );
						object.shadow.camera.updateProjectionMatrix();

					}

					if ( object.isPointLight ) {

						// Its cube's cameras are made by ae3d from its position,
						// near and far; the far is its distance, as WebGLShadowMap
						// sets it each frame.
						const camera = object.shadow.camera;
						const far = object.distance || camera.far;
						if ( far !== camera.far ) {

							camera.far = far;
							camera.updateProjectionMatrix();

						}

					} else {

						object.shadow.updateMatrices( object );

					}

				}

			}

			w.lights.push( entry );
			return;

		}

		if ( object.isLight ) {

			this._warn( object.type );
			return;

		}

		const lines = object.isLine === true;
		const points = object.isPoints === true;
		if ( ! object.isMesh && ! lines && ! points ) return;
		// Outside the camera's frustum, not drawn, as WebGLRenderer's
		// projectObject culls (object.frustumCulled, Frustum.intersectsObject:
		// the geometry's bounding sphere in world space). Only a plain mesh,
		// drawn and nothing else: not one casting a shadow (its shadow may
		// fall in view), not an instance set, a skinned, morphed or
		// flat-shaded one (each a mesh of its own that culling would make
		// and free over again), not lines or points, not in an
		// environment's scene.
		if ( object.isMesh === true && object.frustumCulled === true && ! w.env && object.isInstancedMesh !== true && object.isSkinnedMesh !== true &&
			! ( w.shadows && object.castShadow === true ) && object.morphTargetInfluences === undefined && ! Array.isArray( object.material ) &&
			object.material.flatShading !== true && ! _frustum.intersectsObject( object ) ) {

			w.culled ++;
			return;

		}

		// A mesh with a material array is drawn a group at a time, each with
		// its own material, as WebGLRenderer.projectObject draws it (nothing
		// for a geometry without groups, nor for a group whose material is
		// missing or not visible).
		if ( Array.isArray( object.material ) ) {

			const groups = object.geometry.groups;
			for ( let g = 0; g < groups.length; g ++ ) {

				const material = object.material[ groups[ g ].materialIndex ];
				if ( material && material.visible ) this._visitOne( object, material, groups[ g ], g, w );

			}

			return;

		}

		this._visitOne( object, object.material, null, 0, w );

	}

	// The key of an object's g-th group in _derived.
	_groupKey( object, g ) {

		let keys = this._groupKeys.get( object );
		if ( keys === undefined ) this._groupKeys.set( object, keys = [] );
		return keys[ g ] || ( keys[ g ] = { object, group: g } );

	}

	// One draw of a mesh, lines or points: `material` its material, or its
	// group `group` (the g-th of its geometry's) one of a material array's.
	_visitOne( object, material, group, g, w, piece = undefined ) {

		const lines = object.isLine === true;
		const points = object.isPoints === true;
		const one = true;
		const standard = one && material.isMeshStandardMaterial === true;
		const physical = standard && material.isMeshPhysicalMaterial === true;
		const lambert = one && material.isMeshLambertMaterial === true;
		const phong = one && material.isMeshPhongMaterial === true;
		const basic = one && ( ( ! lines && ! points && material.isMeshBasicMaterial === true ) || ( lines && material.isLineBasicMaterial === true ) ||
			( points && material.isPointsMaterial === true ) );
		// The sky: a ShaderMaterial the page marks as webgl_lights_hemisphere's
		// (userData.aeShader 'sky'), with that sky's four uniforms.
		const un = one && material.isShaderMaterial === true ? material.uniforms : null;
		const sky = un !== null && material.userData.aeShader === 'sky' && un.topColor !== undefined &&
			un.bottomColor !== undefined && un.offset !== undefined && un.exponent !== undefined;
		if ( ! one || ( ! material.isMeshNormalMaterial && ! standard && ! lambert && ! phong && ! basic && ! sky ) || ( ( lines || points ) && ! basic ) || ( object.isInstancedMesh && sky ) || object.isSkinnedMesh ||
			( points && w.env ) ) {

			this._warn( object.type + ' with ' + ( Array.isArray( material ) ? 'several materials' : material.type ) );
			return;

		}

		const kind = sky ? MATERIAL_SKY : physical ? MATERIAL_PHYSICAL : standard ? MATERIAL_STANDARD : lambert ? MATERIAL_LAMBERT : phong ? MATERIAL_PHONG : basic ? MATERIAL_BASIC : MATERIAL_NORMAL;
		if ( kind !== MATERIAL_NORMAL && kind !== MATERIAL_SKY ) this._mapsWarned( material, kind );

		const geometry = object.geometry;
		const position = geometry.attributes.position;
		if ( position === undefined ) return;
		if ( points && geometry.index ) {

			this._warn( 'indexed Points' );
			return;

		}

		// Lines: a Line's strip or LineLoop's loop made pairs; a wireframe
		// mesh's triangles made their edges. Points: each vertex one.
		const shape = points ? 'points' : lines ? ( object.isLineSegments ? 'segments' : object.isLineLoop ? 'loop' : 'strip' ) : ( basic && material.wireframe === true ? 'wireframe' : '' );
		// The part drawn (geometry.drawRange, as WebGLRenderer.renderBufferDirect
		// takes it: of the index, or of the vertices): null for all of it.
		let range = drawn( geometry, shape, group );
		if ( range !== null && shape === 'wireframe' ) {

			this._warn( "a wireframe's drawRange (drawn whole)" );
			range = null;

		}

		if ( range !== null && range.end - range.start < ( shape === 'points' ? 1 : shape === '' ? 3 : 2 ) ) return;
		if ( ! lines && material.wireframe === true && ! basic ) this._warn( material.type + ' wireframe' );
		let coloured = kind !== MATERIAL_NORMAL && kind !== MATERIAL_SKY && material.vertexColors === true && geometry.attributes.color !== undefined;
		const plain = kind !== MATERIAL_NORMAL && kind !== MATERIAL_SKY;
		if ( points && ( material.map || material.alphaMap ) ) this._warn( "PointsMaterial's map or alphaMap" );
		const map = plain && ! points ? this._map( this._uv0( material.map ), w.textures ) : 0;
		const alphaMap = plain && ! points ? this._map( this._uv0( material.alphaMap ), w.textures ) : 0;
		// The lit materials' other maps (MAPS' order), each on the mesh's uv.
		const more = [ 0, 0, 0, 0, 0 ];
		if ( kind === MATERIAL_STANDARD || kind === MATERIAL_PHYSICAL || kind === MATERIAL_LAMBERT || kind === MATERIAL_PHONG ) {

			for ( let k = 0; k < MAPS.length; k ++ ) {

				const texture = material[ MAPS[ k ] ];
				if ( ! texture ) continue;
				if ( k === 0 && material.normalMapType !== TangentSpaceNormalMap ) {

					this._warn( 'an object-space normal map' );
					continue;

				}

				if ( k === 0 && geometry.attributes.tangent !== undefined ) this._warn( "a geometry's tangents (its normal map's frame is made from the screen derivatives)" );
				more[ k ] = this._map( this._uv0( texture ), w.textures );

			}

		}

		// The displacement map (version 12), on the mesh's uv as the rest.
		const displace = kind === MATERIAL_STANDARD || kind === MATERIAL_PHYSICAL || kind === MATERIAL_LAMBERT || kind === MATERIAL_PHONG ? this._map( this._uv0( material.displacementMap ), w.textures ) : 0;
		// The physical maps (version 13), each in a slot: a texture and its
		// uv matrix, shared by the maps of one texture and one matrix (a
		// glTF's clearcoat and clearcoatRoughness textures, its sheen's).
		// A transmission (its words since step 21: ae3d's transmission pass);
		// not in an environment's scene (three.js's would draw its own
		// pass in each cube face's render).
		const trans = kind === MATERIAL_PHYSICAL && material.transmission > 0 && ! w.env;
		if ( kind === MATERIAL_PHYSICAL && material.transmission > 0 && w.env ) this._warn( "a transmission in an environment's scene" );
		const slots = kind === MATERIAL_PHYSICAL ? this._slots( material, w.textures, trans ) : null;
		if ( kind === MATERIAL_NORMAL && material.displacementMap ) this._warn( "MeshNormalMaterial's displacementMap" );

		if ( ( map !== 0 || alphaMap !== 0 || displace !== 0 || more.some( ( m ) => m !== 0 ) || ( slots !== null && slots.list.length > 0 ) ) && coloured ) {

			this._warn( 'vertex colours with a map (the map is drawn)' );
			coloured = false;

		}
		const morphed = geometry.morphAttributes.position !== undefined && object.morphTargetInfluences !== undefined;
		const flat = ( standard || lambert || phong ) && material.flatShading === true;
		// A big mesh in pieces (PIECE_VERTICES), each drawn as the part of
		// the vertices its range names.
		if ( piece === undefined && shape === '' && ! morphed && ! flat && ! geometry.index && ! object.isInstancedMesh ) {

			const from = range !== null ? range.start : 0, to = range !== null ? range.end : position.count;
			if ( to - from > PIECE_VERTICES ) {

				for ( let at = from; at < to; at += PIECE_VERTICES ) this._visitOne( object, material, group, g, w, { start: at, end: Math.min( at + PIECE_VERTICES, to ) } );
				return;

			}

		}

		if ( piece !== undefined ) range = piece;
		let id;
		// A line's or a point's mesh with no map is sent bare: positions
		// and colours alone.
		const bare = ( lines || points ) && map === 0 && alphaMap === 0;
		let versions = this._versions( geometry ) + ( coloured ? ':c' : '' ) + ( shape ? ':' + shape : '' ) + ( bare ? ':bare' : '' ) +
			( range !== null ? ':' + range.start + '-' + range.end : '' );
		if ( morphed || flat || shape || range !== null ) {

			// A material array's group, not morphed, is the geometry's alone
			// (its vertices, the group's range, the shape): every object of
			// that geometry draws the one derived mesh, in as many
			// materials as it has draws.
			const key = piece !== undefined ? 'p' + geometry.id + ':' + g + ( coloured ? 'c' : '' ) + ':' + piece.start : group === null ? object : morphed ? this._groupKey( object, g ) :
				'g' + geometry.id + ':' + g + ( coloured ? 'c' : '' ) + ( flat ? 'f' : '' ) + ( bare ? 'b' : '' ) + shape;
			id = this._derived.get( key );
			if ( id === undefined ) {

				id = DERIVED_IDS + ( ++ this._derivedIds );
				this._derived.set( key, id );

			}

			w.seenDerived.add( id );
			versions += ( flat ? ':flat' : '' ) + ( morphed ? ':' + object.morphTargetInfluences.join( ',' ) : '' );

		} else {

			id = geometry.id + 1; // ae3d's ids start at 1

		}

		const sent = this._sent.get( id );
		// A piece waits its turn: not drawn if never sent (else its old mesh
		// is).
		const wait = ( sent === undefined || sent !== versions ) && piece !== undefined &&
			( ! w.paced || ( w.pieceBytes > 0 && w.pieceBytes + ( piece.end - piece.start ) * ( coloured ? 11 : 8 ) * 4 > PIECES_BYTES ) );
		if ( wait ) w.pending ++;
		if ( wait && sent === undefined ) return;
		if ( ! wait && ( sent === undefined || sent !== versions ) ) {

			if ( piece !== undefined ) w.pieceBytes += ( piece.end - piece.start ) * ( coloured ? 11 : 8 ) * 4;
			if ( sent === undefined && id < DERIVED_IDS ) geometry.addEventListener( 'dispose', this._onDispose );
			const gone = this._freed.indexOf( id );
			if ( gone >= 0 ) this._freed.splice( gone, 1 ); // disposed and drawn again: sent anew
			this._sent.set( id, versions );
			if ( ! w.meshes.some( ( m ) => m.id === id ) ) w.meshes.push( { id, geometry, object, coloured, morphed, flat, shape, range, bare } );

		}

		const set = object.isInstancedMesh ? this._set( object, w.sets, w.seenSets ) : null;
		// The standard material's own envMap (version 9): WebGLCubeUVMaps
		// makes it a PMREM (of a cube texture, fromCubemap; of an
		// equirectangular one, fromEquirectangular), which lights it in the
		// scene's environment's place.
		let own = 0;
		const envMap = kind === MATERIAL_STANDARD || kind === MATERIAL_PHYSICAL ? material.envMap : null;
		// A Lambert's or Phong's own envMap (version 11): a cube texture,
		// which WebGLRenderer reads as it is (its usePMREM false for these
		// two with an envMap): a plain cube of it here.
		const cubeMap = kind === MATERIAL_LAMBERT || kind === MATERIAL_PHONG ? material.envMap : null;
		if ( cubeMap ) {

			if ( w.env ) this._warn( "a material's envMap in an environment's scene" );
			else if ( isCube( cubeMap ) ) own = this._equirect( cubeMap, ENV_CUBE, w.envs, w.textures, null );
			else this._warn( material.type + "'s envMap that is not a cube texture" );

		}

		if ( envMap ) {

			if ( w.env ) this._warn( "a material's envMap in an environment's scene" );
			else if ( envMap.isAePMREM === true && envMap.aeSource && envMap.aeSource.scene ) own = this._environment( envMap, w.envs, w.textures, w.meshes, w.sets, w.seenDerived, w.seenSets );
			else if ( envMap.isAePMREM === true && envMap.aeSource && envMap.aeSource.equirectangular ) own = this._equirect( envMap.aeSource.equirectangular, ENV_PMREM, w.envs, w.textures, envMap );
			else if ( envMap.isTexture === true && ( envMap.mapping === EquirectangularReflectionMapping || isCube( envMap ) ) ) own = this._equirect( envMap, ENV_PMREM, w.envs, w.textures, null );
			else this._warn( 'an envMap that is not a cube texture, an equirectangular texture or a PMREM' );

		}

		const draw = { id, object, material, kind, coloured, map, alphaMap, more, displace, slots, own, lines: shape !== '' && shape !== 'points', points, set, transparent: material.transparent === true, trans };
		if ( material.depthWrite === false || material.depthTest === false ) this._warn( 'depthWrite or depthTest false (depth is tested and written)' );
		if ( draw.transparent && ! w.env ) {

			// Where three.js sorts it (WebGLRenderer's projectObject): the
			// bounding sphere's centre in clip space, its group's
			// renderOrder, its own, its id.
			let sphere;
			if ( object.boundingSphere !== undefined ) {

				if ( object.boundingSphere === null ) object.computeBoundingSphere();
				sphere = object.boundingSphere;

			} else {

				if ( geometry.boundingSphere === null ) geometry.computeBoundingSphere();
				sphere = geometry.boundingSphere;

			}

			_clip.set( sphere.center.x, sphere.center.y, sphere.center.z, 1 ).applyMatrix4( object.matrixWorld ).applyMatrix4( w.screen );
			draw.z = _clip.z;
			draw.groupOrder = groupOrder( object );
			draw.renderOrder = object.renderOrder;

		}

		w.draws.push( draw );


	}

	// The scene's environment as ae3d.batch names it: its id, its source
	// scene walked and queued to be sent the first time it is seen (a PMREM
	// is made once, as three.js's is: its scene changed later is not seen).
	_environment( pmrem, envs, textures, meshes, sets, seenDerived, seenSets ) {

		const id = pmrem.id + 1;
		if ( this._envs.has( pmrem ) ) return id;
		this._envs.set( pmrem, id );
		pmrem.addEventListener( 'dispose', this._onEnvironmentDispose );
		const gone = this._envsFreed.indexOf( id );
		if ( gone >= 0 ) this._envsFreed.splice( gone, 1 );
		const source = pmrem.aeSource;
		const scene = source.scene;
		if ( scene.matrixWorldAutoUpdate === true ) scene.updateMatrixWorld();
		const w = { lights: [], draws: [], textures, meshes, sets, seenDerived, seenSets, shadows: false, env: true, directional: 0, spots: 0, points: 0, hemispheres: 0, slots: 0 };
		scene.traverseVisible( ( object ) => this._visit( object, w ) );
		// three.js's cubeSize: options.size rounded down to a power of two,
		// 256 at least (ae3d's 512 at most).
		let side = Math.max( 256, Math.pow( 2, Math.floor( Math.log2( source.options.size || 256 ) ) ) );
		if ( side > 512 ) {

			this._warn( 'an environment over 512 a side (made 512)' );
			side = 512;

		}

		// fromScene clears to the scene's background colour, or the
		// renderer's clear colour when it has none (a render target of
		// linear colour: linear).
		const clear = scene.background && scene.background.isColor ? scene.background : this._clear;
		if ( scene.background && ! scene.background.isColor ) this._warn( "an environment's scene's background that is not a colour" );
		if ( scene.fog ) this._warn( "an environment's scene's fog" );
		const position = source.options.position || _origin;
		envs.push( { id, side, sigma: pmrem.aeSigma || 0, near: source.near, far: source.far, position, clear, source: 0, kind: ENV_PMREM, lights: w.lights, draws: w.draws } );
		return id;

	}

	// An equirectangular texture's or a cube texture's environment of `kind` (its PMREM, or a
	// plain cube for a sharp background): its id, the texture queued as a
	// map is, the environment queued to be made the first time it is seen
	// (again when the texture's version moves). `owner`: the
	// AePMREMGenerator texture it stands for (its id the environment's),
	// or null for the one three.js makes of the texture itself. 0 while the
	// texture's file has not come.
	_equirect( texture, kind, envs, textures, owner ) {

		const map = this._map( texture, textures );
		if ( map === 0 ) return 0;
		const image = texture.image;
		let side;
		if ( isCube( texture ) ) {

			// A cube texture's: PMREMGenerator's cubeSize for fromCubemap
			// (its faces' width, a power of two, 256 at least; ae3d's 512 at
			// most), or its faces' width for a plain cube.
			const width = image[ 0 ].isDataTexture === true ? image[ 0 ].image.width : image[ 0 ].width;
			if ( kind === ENV_PMREM ) {

				side = Math.max( 256, Math.pow( 2, Math.floor( Math.log2( Math.max( 1, width ) ) ) ) );
				if ( side > 512 ) {

					this._warn( 'a cube texture\'s PMREM over 512 a side (made 512)' );
					side = 512;

				}

			} else {

				side = Math.min( MAX_CUBE_SIDE, Math.max( 16, Math.pow( 2, Math.floor( Math.log2( Math.max( 1, width ) ) ) ) ) );
				if ( side !== width ) this._warn( 'a background cube not ' + width + ' a side (made ' + side + ')' );

			}

		} else if ( kind === ENV_PMREM ) {

			// PMREMGenerator's cubeSize: the width over 4, a power of two,
			// 64 to 512 here.
			side = Math.min( 512, Math.max( 64, Math.pow( 2, Math.floor( Math.log2( Math.max( 1, image.width / 4 ) ) ) ) ) );
			if ( image.width / 4 > 1024 ) this._warn( 'an equirectangular PMREM over 512 a side (made 512)' );

		} else {

			// WebGLCubeRenderTarget's size: the height (a power of two here,
			// at most 1024).
			side = Math.min( MAX_CUBE_SIDE, Math.max( 16, Math.pow( 2, Math.floor( Math.log2( Math.max( 1, image.height ) ) ) ) ) );
			if ( side !== image.height ) this._warn( 'a background cube not ' + image.height + ' a side (made ' + side + ')' );

		}

		let id;
		if ( owner !== null ) {

			id = owner.id + 1;
			const sent = this._envsOf.get( owner );
			if ( sent === texture.version ) return id;
			if ( sent === undefined ) owner.addEventListener( 'dispose', this._onEnvironmentDispose );
			this._envsOf.set( owner, texture.version );
			this._envs.set( owner, id );

		} else {

			id = ( kind === ENV_PMREM ? ENV_OF_TEXTURE : CUBE_OF_TEXTURE ) + texture.id;
			let made = this._envsOf.get( texture );
			if ( made === undefined ) {

				made = { pmrem: - 1, cube: - 1 };
				this._envsOf.set( texture, made );
				texture.addEventListener( 'dispose', this._onEquirectDispose );

			}

			const key = kind === ENV_PMREM ? 'pmrem' : 'cube';
			if ( made[ key ] === texture.version ) return id;
			made[ key ] = texture.version;

		}

		const gone = this._envsFreed.indexOf( id );
		if ( gone >= 0 ) this._envsFreed.splice( gone, 1 );
		envs.push( { id, side, source: map, kind, lights: [], draws: [] } );
		return id;

	}

	_equirectGone( texture ) {

		texture.removeEventListener( 'dispose', this._onEquirectDispose );
		const made = this._envsOf.get( texture );
		if ( made === undefined ) return;
		this._envsOf.delete( texture );
		if ( made.pmrem >= 0 ) this._envsFreed.push( ENV_OF_TEXTURE + texture.id );
		if ( made.cube >= 0 ) this._envsFreed.push( CUBE_OF_TEXTURE + texture.id );

	}

	_environmentGone( pmrem ) {

		pmrem.removeEventListener( 'dispose', this._onEnvironmentDispose );
		this._envsOf.delete( pmrem );
		const id = this._envs.get( pmrem );
		if ( id !== undefined ) {

			this._envs.delete( pmrem );
			this._envsFreed.push( id );

		}

	}

	_versions( geometry ) {

		const a = geometry.attributes;
		const index = geometry.index;
		return a.position.version + ':' + ( a.normal ? a.normal.version : - 1 ) + ':' + ( a.uv ? a.uv.version : - 1 ) + ':' + ( a.color ? a.color.version : - 1 ) + ':' + ( index ? index.version : - 1 );

	}

	// An InstancedMesh's instance set as ae3d.batch names it: its id, and how
	// many of its instances are drawn (its count). Its matrices and colours
	// are queued to be sent when the set is new, its size changed, or
	// either one's version moved (needsUpdate).
	_set( object, sets, seen ) {

		seen.add( object );
		const matrix = object.instanceMatrix;
		const colour = object.instanceColor;
		const count = matrix.count;
		let entry = this._sets.get( object );
		let parts = 0;
		if ( entry === undefined || entry.count !== count ) {

			if ( entry === undefined ) entry = { id: object.id + 1, count, matrices: - 1, colours: - 1 };
			entry.count = count;
			entry.colours = - 1;
			this._sets.set( object, entry );
			const gone = this._setsFreed.indexOf( entry.id );
			if ( gone >= 0 ) this._setsFreed.splice( gone, 1 );
			parts = INSTANCE_MATRICES | ( colour ? INSTANCE_COLOURS : 0 );

		} else {

			if ( matrix.version !== entry.matrices ) parts |= INSTANCE_MATRICES;
			if ( colour && colour.version !== entry.colours ) parts |= INSTANCE_COLOURS;

		}

		if ( matrix.isInterleavedBufferAttribute || ( colour && colour.isInterleavedBufferAttribute ) ) this._warn( 'an interleaved instanceMatrix or instanceColor' );
		entry.matrices = matrix.version;
		if ( colour ) entry.colours = colour.version;
		if ( parts !== 0 ) sets.push( { id: entry.id, object, count, parts } );
		return { id: entry.id, drawn: Math.max( 0, Math.min( object.count, count ) ) };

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
		const bytes = this._bytes( texture );
		if ( ! bytes ) {

			if ( texture.image && ! isCube( texture ) ) this._warn( 'a map without its file\'s bytes (load it with AeTextureLoader, or make it a DataTexture of RGBA bytes)' );
			return 0;

		}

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

	// A texture's bytes: AeTextureLoader's image file, a cube texture's six,
	// or the RGBA pixels of a DataTexture or an AeCanvas (version 10), as
	// they are, its first row the image's first (read at v = 1 unless flipY
	// is false).
	_bytes( texture ) {

		const image = texture.image;
		if ( ! image ) return null;
		if ( isCube( texture ) ) return this._cubeBytes( texture );
		if ( image.aeBytes ) return image.aeBytes;
		if ( ! isPixels( texture ) ) return null;
		const data = image.data;
		return data instanceof Uint8Array ? data : new Uint8Array( data.buffer, data.byteOffset, data.byteLength );

	}

	// A cube texture's six image files (AeCubeTextureLoader's bytes, px, nx,
	// py, ny, pz, nz), one after another, made once a version, with where
	// each is (texture._aeCube.places, its offset and bytes); null till all
	// six have come.
	_cubeBytes( texture ) {

		const images = texture.image;
		if ( images.length !== 6 ) return null;
		if ( images[ 0 ] && images[ 0 ].isDataTexture === true ) return this._pixelCubeBytes( texture );
		for ( let k = 0; k < 6; k ++ ) if ( ! images[ k ] || ! images[ k ].aeBytes ) return null;
		if ( texture._aeCube && texture._aeCube.version === texture.version ) return texture._aeCube.bytes;
		let total = 0;
		for ( let k = 0; k < 6; k ++ ) total += images[ k ].aeBytes.length;
		const bytes = new Uint8Array( total );
		const places = [];
		let at = 0;
		for ( let k = 0; k < 6; k ++ ) {

			bytes.set( images[ k ].aeBytes, at );
			places.push( at, images[ k ].aeBytes.length );
			at += images[ k ].aeBytes.length;

		}

		texture._aeCube = { version: texture.version, bytes, places };
		return bytes;

	}

	// A cube texture of six DataTextures (version 13: HDRCubeTextureLoader's,
	// each face's pixels RGBA, half floats or bytes, square, all one size):
	// their data one after another, as they are (each its first row the
	// face's first, as WebGLTextures uploads a CubeTexture, flipY false);
	// texture._aeCube.pixels its faces' side and whether they are half
	// floats. null till all six have come, or for faces of another kind.
	_pixelCubeBytes( texture ) {

		const images = texture.image;
		if ( texture._aeCube && texture._aeCube.version === texture.version ) return texture._aeCube.bytes;
		let side = 0, half = false;
		for ( let k = 0; k < 6; k ++ ) {

			const t = images[ k ];
			const img = t && t.isDataTexture === true ? t.image : null;
			if ( ! img || ! img.data ) return null;
			const h = t.type === HalfFloatType && img.data instanceof Uint16Array;
			const b = t.type === UnsignedByteType && ( img.data instanceof Uint8Array || img.data instanceof Uint8ClampedArray );
			if ( t.format !== RGBAFormat || ( ! h && ! b ) || img.width !== img.height || img.data.length !== img.width * img.height * 4 ||
				( k > 0 && ( img.width !== side || h !== half ) ) ) {

				this._warn( 'a cube texture of DataTextures not square RGBA half floats or bytes, all one size' );
				return null;

			}

			side = img.width;
			half = h;

		}

		const face = side * side * 4 * ( half ? 2 : 1 );
		const bytes = new Uint8Array( face * 6 );
		for ( let k = 0; k < 6; k ++ ) {

			const data = images[ k ].image.data;
			bytes.set( new Uint8Array( data.buffer, data.byteOffset, face ), k * face );

		}

		texture._aeCube = { version: texture.version, bytes, places: null, pixels: { side, half } };
		return bytes;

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

	_mapsWarned( material, kind ) {

		const not = [ 'lightMap', 'bumpMap', 'specularMap' ];
		if ( kind !== MATERIAL_STANDARD && kind !== MATERIAL_PHYSICAL && kind !== MATERIAL_LAMBERT && kind !== MATERIAL_PHONG ) not.push( 'envMap' );
		if ( kind === MATERIAL_PHYSICAL ) {

			// What ae3d.batch has no words for yet: three.js's other physical
			// layers (each on when its property is over 0); a transmission's
			// dispersion (three refraction rays) among them.
			for ( const layer of [ 'iridescence', 'anisotropy', 'dispersion', 'diffuseRoughness', 'retroreflectivity' ] ) {

				if ( material[ layer ] > 0 ) this._warn( "MeshPhysicalMaterial's " + layer );

			}

		}
		if ( kind === MATERIAL_BASIC ) not.push( 'aoMap' );
		for ( const map of not ) {

			if ( material[ map ] ) this._warn( material.type + "'s " + map );

		}

	}

	// A map read on the mesh's one uv (three.js's channel 0), or null with
	// a warning once for one on another.
	_uv0( texture ) {

		if ( ! texture ) return null;
		if ( texture.channel !== 0 ) {

			this._warn( 'a map on uv channel ' + texture.channel );
			return null;

		}

		return texture;

	}

	// What is sent of a mesh: positions, normals, uvs, colours (or null) and
	// the index (or null), as float and int arrays; blended and unshared
	// first when the object or its material asks.
	_mesh( m ) {

		const { id, geometry, object, coloured, morphed, flat, shape, range, bare } = m;
		const a = geometry.attributes;
		let count = a.position.count;
		let position = floats( a.position, count, 3 );
		// No normals or uv: zeros, made once the part drawn is known (a
		// drawRange's lines may be a small part of a large buffer).
		let normal = a.normal ? floats( a.normal, count, 3 ) : null;
		let uv = a.uv ? floats( a.uv, count, 2 ) : null;
		let colour = coloured ? floats( a.color, count, 3 ) : null;
		let index = geometry.index ? ints( geometry.index ) : null;

		if ( morphed ) {

			const influences = object.morphTargetInfluences;
			position = blend( position, geometry.morphAttributes.position, influences, geometry.morphTargetsRelative, count );
			if ( geometry.morphAttributes.normal !== undefined && a.normal ) {

				normal = blend( normal, geometry.morphAttributes.normal, influences, geometry.morphTargetsRelative, count );

			}

		}

		if ( range ) {

			// The part drawn: of the index, or of the vertices.
			if ( index ) {

				index = index.subarray( range.start, range.end );

			} else {

				position = position.subarray( range.start * 3, range.end * 3 );
				if ( normal ) normal = normal.subarray( range.start * 3, range.end * 3 );
				if ( uv ) uv = uv.subarray( range.start * 2, range.end * 2 );
				if ( colour ) colour = colour.subarray( range.start * 3, range.end * 3 );
				count = range.end - range.start;

			}

		}

		if ( normal === null ) normal = new Float32Array( count * 3 );
		if ( uv === null ) uv = new Float32Array( count * 2 );

		if ( flat ) {

			const n = index ? index.length : count;
			const p = new Float32Array( n * 3 );
			const t = new Float32Array( n * 2 );
			const c = colour ? new Float32Array( n * 3 ) : null;
			unshare( p, t, c, position, uv, colour, index, n );
			const f = new Float32Array( n * 3 );
			faceNormals( f, p, n );

			position = p; normal = f; uv = t; colour = c; index = null;

		}

		if ( shape === 'segments' && ! index ) {

			// LINES not indexed: its vertices in order, a pair a segment (an
			// odd one left over, as WebGL leaves it).
			const even = ( position.length / 3 ) & ~ 1;
			position = position.subarray( 0, even * 3 );
			normal = normal.subarray( 0, even * 3 );
			uv = uv.subarray( 0, even * 2 );
			if ( colour ) colour = colour.subarray( 0, even * 3 );

		} else if ( shape && shape !== 'points' ) {

			// Pairs of points, a segment each, as WebGLRenderer draws them:
			// LINES as they are, a strip's and a loop's points in order (the
			// loop closed), a wireframe's triangles' three edges each
			// (WebGLGeometries.getWireframeAttribute).
			const n = index ? index.length : position.length / 3;
			const at = ( i ) => index ? index[ i ] : i;
			const pairs = [];
			if ( shape === 'segments' ) {

				for ( let i = 0; i + 1 < n; i += 2 ) pairs.push( at( i ), at( i + 1 ) );

			} else if ( shape === 'wireframe' ) {

				for ( let i = 0; i + 2 < n; i += 3 ) {

					const a = at( i ), b = at( i + 1 ), c = at( i + 2 );
					pairs.push( a, b, b, c, c, a );

				}

			} else {

				for ( let i = 0; i + 1 < n; i ++ ) pairs.push( at( i ), at( i + 1 ) );
				if ( shape === 'loop' && n > 1 ) pairs.push( at( n - 1 ), at( 0 ) );

			}

			index = Uint32Array.from( pairs );

		}

		return { id, vertices: position.length / 3, position, normal: bare ? null : normal, uv: bare ? null : uv, colour, index,
			lines: shape !== '' && shape !== undefined && shape !== 'points', points: shape === 'points', bare: bare === true };

	}

	// A draw's blending flag, as WebGLRenderer.setMaterial sets the blend
	// state: AdditiveBlending adds (the basic material's: meshes, lines and
	// points), NormalBlending blends over by the alpha on a transparent
	// material, NoBlending (and NormalBlending on an opaque one) writes.
	_blending( material, d, env ) {

		const b = material.blending;
		if ( b === NoBlending ) return 0;
		if ( b === AdditiveBlending ) {

			if ( d.kind === MATERIAL_BASIC && ! env ) return FLAG_ADDITIVE_BLENDING;
			this._warn( 'AdditiveBlending on ' + material.type + ( env ? " in an environment's scene" : '' ) + ' (blended over by its alpha)' );

		} else if ( b !== NormalBlending ) {

			this._warn( 'a blending other than NoBlending, NormalBlending and AdditiveBlending (blended over by its alpha)' );

		}

		return material.transparent === true ? FLAG_NORMAL_BLENDING : 0;

	}

	// A light's 44 words at `at`.
	_light( u, f, at, entry ) {

		const light = entry.light;
		// Linear, as three.js's light uniforms are: its colour times its intensity.
		f[ at + 1 ] = light.color.r * light.intensity;
		f[ at + 2 ] = light.color.g * light.intensity;
		f[ at + 3 ] = light.color.b * light.intensity;
		if ( light.isDirectionalLight || light.isSpotLight ) {

			// Toward the light, as WebGLLights works it out (before the view's turn).
			_from.setFromMatrixPosition( light.matrixWorld );
			_to.setFromMatrixPosition( light.target.matrixWorld );
			_to.subVectors( _from, _to );
			u[ at ] = light.isSpotLight ? LIGHT_SPOT : LIGHT_DIRECTIONAL;
			f[ at + 4 ] = _to.x; f[ at + 5 ] = _to.y; f[ at + 6 ] = _to.z;
			f[ at + 7 ] = _from.x; f[ at + 8 ] = _from.y; f[ at + 9 ] = _from.z;

		} else if ( light.isPointLight ) {

			_from.setFromMatrixPosition( light.matrixWorld );
			u[ at ] = LIGHT_POINT;
			f[ at + 7 ] = _from.x; f[ at + 8 ] = _from.y; f[ at + 9 ] = _from.z;
			f[ at + 13 ] = light.distance;
			f[ at + 14 ] = light.decay;

		} else if ( light.isHemisphereLight ) {

			// Its sky's direction: its position, as WebGLLights takes it.
			_from.setFromMatrixPosition( light.matrixWorld );
			u[ at ] = LIGHT_HEMISPHERE;
			f[ at + 4 ] = _from.x; f[ at + 5 ] = _from.y; f[ at + 6 ] = _from.z;
			f[ at + 10 ] = light.groundColor.r * light.intensity;
			f[ at + 11 ] = light.groundColor.g * light.intensity;
			f[ at + 12 ] = light.groundColor.b * light.intensity;

		} else {

			u[ at ] = LIGHT_AMBIENT;

		}

		if ( light.isSpotLight ) {

			f[ at + 13 ] = light.distance;
			f[ at + 14 ] = light.decay;
			f[ at + 15 ] = Math.cos( light.angle );
			f[ at + 16 ] = Math.cos( light.angle * ( 1 - light.penumbra ) );

		}

		u[ at + 17 ] = entry.map || 0;
		if ( entry.shadow || entry.map ) {

			const shadow = light.shadow;
			u[ at + 18 ] = entry.shadow ? 1 : 0;
			f[ at + 19 ] = shadow.intensity;
			f[ at + 20 ] = shadow.bias;
			f[ at + 21 ] = shadow.normalBias;
			f[ at + 22 ] = shadow.radius;
			u[ at + 23 ] = shadow.mapSize.x;
			u[ at + 24 ] = light.isPointLight ? shadow.mapSize.x : shadow.mapSize.y; // a cube's faces are square
			if ( light.isPointLight ) {

				// Its camera's near and far; ae3d makes its six faces.
				f[ at + 41 ] = shadow.camera.near;
				f[ at + 42 ] = shadow.camera.far;

			} else {

				// Its camera's projection times its view (updateMatrices ran
				// when the scene was walked).
				_vp.multiplyMatrices( shadow.camera.projectionMatrix, shadow.camera.matrixWorldInverse );
				f.set( _vp.elements, at + 25 );

			}

		}

	}

	// A draw's 48 words at `at` (an environment's casts and receives no
	// shadow).
	_draw( u, f, at, d, env ) {

		const material = d.material;
		u[ at ] = d.id;
		u[ at + 1 ] = d.kind;
		const object = d.object;
		const casts = ! env && this.shadowMap.enabled === true && object.castShadow === true && ! d.lines && ! d.points;
		const receives = ! env && this.shadowMap.enabled === true && object.receiveShadow === true && ! d.lines && ! d.points;
		const flat = d.lines || d.points;
		u[ at + 2 ] = ( material.side === DoubleSide && ! flat ? FLAG_DOUBLE_SIDE : 0 ) | ( material.side === BackSide && ! flat ? FLAG_BACK_SIDE : 0 ) |
			( d.coloured ? FLAG_MESH_COLOURS : 0 ) | ( casts ? FLAG_CASTS : 0 ) | ( receives ? FLAG_RECEIVES : 0 ) |
			( material.toneMapped === false ? FLAG_NO_TONE : 0 ) | ( material.fog === false ? FLAG_NO_FOG : 0 ) | this._blending( material, d, env );
		f[ at + 3 ] = material.opacity;
		f.set( d.object.matrixWorld.elements, at + 4 );
		if ( d.kind === MATERIAL_SKY ) {

			// The sky's uniforms: its top colour, its bottom (where the
			// emissive goes), its offset and exponent (the roughness's and
			// metalness's places).
			const un = material.uniforms;
			f[ at + 20 ] = un.topColor.value.r; f[ at + 21 ] = un.topColor.value.g; f[ at + 22 ] = un.topColor.value.b;
			f[ at + 23 ] = un.offset.value; f[ at + 24 ] = un.exponent.value;
			f[ at + 25 ] = un.bottomColor.value.r; f[ at + 26 ] = un.bottomColor.value.g; f[ at + 27 ] = un.bottomColor.value.b;

		} else if ( d.kind !== MATERIAL_NORMAL ) {

			f[ at + 20 ] = material.color.r; f[ at + 21 ] = material.color.g; f[ at + 22 ] = material.color.b;

		}

		const standard = d.kind === MATERIAL_STANDARD || d.kind === MATERIAL_PHYSICAL;
		if ( standard || d.kind === MATERIAL_LAMBERT || d.kind === MATERIAL_PHONG ) {

			// The Phong's shininess in the roughness's place.
			f[ at + 23 ] = standard ? material.roughness : d.kind === MATERIAL_PHONG ? material.shininess : 1;
			f[ at + 24 ] = standard ? material.metalness : 0;
			const e = material.emissiveIntensity;
			f[ at + 25 ] = material.emissive.r * e; f[ at + 26 ] = material.emissive.g * e; f[ at + 27 ] = material.emissive.b * e;

		}

		if ( d.kind === MATERIAL_PHONG ) {

			f[ at + 35 ] = material.specular.r; f[ at + 36 ] = material.specular.g; f[ at + 37 ] = material.specular.b;

		}

		if ( d.points ) {

			// PointsMaterial's size (WebGLMaterials' size uniform: its size
			// times the pixel ratio, 1 here) and, with sizeAttenuation, its
			// scale (half the drawing buffer's height), in the roughness's
			// and metalness's places.
			f[ at + 23 ] = material.size;
			f[ at + 24 ] = material.sizeAttenuation ? this.height * 0.5 : 0;

		}

		// The map, and its uv matrix's first two rows (three.js's mat3 is
		// a column at a time).
		u[ at + 28 ] = d.map;
		const m3 = d.map !== 0 ? material.map.matrix.elements : IDENTITY3;
		f[ at + 29 ] = m3[ 0 ]; f[ at + 30 ] = m3[ 3 ]; f[ at + 31 ] = m3[ 6 ];
		f[ at + 32 ] = m3[ 1 ]; f[ at + 33 ] = m3[ 4 ]; f[ at + 34 ] = m3[ 7 ];

		// The alpha map and its own uv matrix (three.js's
		// alphaMapTransform); the alpha test.
		u[ at + 38 ] = d.alphaMap;
		const a3 = d.alphaMap !== 0 ? material.alphaMap.matrix.elements : IDENTITY3;
		f[ at + 39 ] = a3[ 0 ]; f[ at + 40 ] = a3[ 3 ]; f[ at + 41 ] = a3[ 6 ];
		f[ at + 42 ] = a3[ 1 ]; f[ at + 43 ] = a3[ 4 ]; f[ at + 44 ] = a3[ 7 ];
		f[ at + 45 ] = d.kind !== MATERIAL_NORMAL && d.kind !== MATERIAL_SKY ? material.alphaTest : 0;

		// An InstancedMesh's set and how many of its instances are drawn.
		if ( d.set ) {

			u[ at + 46 ] = d.set.id; u[ at + 47 ] = d.set.drawn;

		}

		// The other maps (version 7): each its texture's id and its uv
		// matrix's rows (normalMapTransform and the rest, each map's own);
		// the normal map's scale, the occlusion map's intensity.
		const more = d.more || NO_MORE;
		for ( let k = 0; k < MAPS.length; k ++ ) {

			const m = MORE_AT[ k ];
			u[ at + m ] = more[ k ];
			const e = more[ k ] !== 0 ? material[ MAPS[ k ] ].matrix.elements : IDENTITY3;
			f[ at + m + 1 ] = e[ 0 ]; f[ at + m + 2 ] = e[ 3 ]; f[ at + m + 3 ] = e[ 6 ];
			f[ at + m + 4 ] = e[ 1 ]; f[ at + m + 5 ] = e[ 4 ]; f[ at + m + 6 ] = e[ 7 ];

		}

		// WebGLMaterials negates a BackSide material's normalScale (the
		// frame of its normal map is that of the turned-round normal); a
		// DoubleSide one's back faces are turned by ae3d (tbn_turn).
		const nsign = material.side === BackSide ? - 1 : 1;
		f[ at + 55 ] = more[ 0 ] !== 0 ? nsign * material.normalScale.x : 1;
		f[ at + 56 ] = more[ 0 ] !== 0 ? nsign * material.normalScale.y : 1;
		f[ at + 78 ] = more[ 3 ] !== 0 ? material.aoMapIntensity : 1;

		// Its own environment (version 9: the material's envMap, a PMREM),
		// its envMapIntensity and its envMapRotation as WebGLMaterials makes
		// the uniform for a PMREM (the rotation's matrix, transposed), a
		// column at a time; none: intensity 1, unturned.
		const own = env ? 0 : d.own || 0;
		u[ at + DRAW_ENV ] = own;
		f[ at + DRAW_ENV + 1 ] = own !== 0 ? material.envMapIntensity : 1;
		if ( own !== 0 ) _rotation3.setFromMatrix4( _rotation4.makeRotationFromEuler( material.envMapRotation ) ).transpose();
		else _rotation3.identity();
		f.set( _rotation3.elements, at + DRAW_ENV + 2 );

		// A Lambert's or Phong's own envMap (version 11): its mapping,
		// combine, reflectivity and refractionRatio. Its rotation above is
		// WebGLMaterials' uniform less the turn round of x it gives a
		// CubeTexture, which ae3d's plain cube of it has already.
		const lit = d.kind === MATERIAL_LAMBERT || d.kind === MATERIAL_PHONG;
		u[ at + DRAW_ENVMAP ] = own !== 0 && lit ? ( material.envMap.mapping === CubeRefractionMapping ? ENVMAP_REFRACTION : ENVMAP_REFLECTION ) : 0;
		u[ at + DRAW_ENVMAP + 1 ] = lit ? material.combine : 0;
		f[ at + DRAW_ENVMAP + 2 ] = lit ? material.reflectivity : 1;
		f[ at + DRAW_ENVMAP + 3 ] = lit ? material.refractionRatio : 0.98;

		// The displacement map (version 12): its id, its uv matrix's rows
		// (displacementMapTransform), displacementScale, displacementBias;
		// none: scale 1, bias 0.
		const dm = d.displace || 0;
		u[ at + DRAW_DISPLACE ] = dm;
		const d3 = dm !== 0 ? material.displacementMap.matrix.elements : IDENTITY3;
		f[ at + DRAW_DISPLACE + 1 ] = d3[ 0 ]; f[ at + DRAW_DISPLACE + 2 ] = d3[ 3 ]; f[ at + DRAW_DISPLACE + 3 ] = d3[ 6 ];
		f[ at + DRAW_DISPLACE + 4 ] = d3[ 1 ]; f[ at + DRAW_DISPLACE + 5 ] = d3[ 4 ]; f[ at + DRAW_DISPLACE + 6 ] = d3[ 7 ];
		f[ at + DRAW_DISPLACE + 7 ] = dm !== 0 ? material.displacementScale : 1;
		f[ at + DRAW_DISPLACE + 8 ] = dm !== 0 ? material.displacementBias : 0;

		if ( d.kind === MATERIAL_PHYSICAL ) this._physical( u, f, at + DRAW_PHYSICAL, material, d.slots, d.trans );

	}

	// A MeshPhysicalMaterial's words (version 13) at `at`, as
	// WebGLMaterials.refreshUniformsPhysical sets its uniforms: its slots
	// (each a texture's id and its uv matrix's rows, the matrix of the maps
	// it holds), then the clearcoat (clearcoat, clearcoatRoughness, its
	// map's, roughness map's and normal map's slots, clearcoatNormalScale,
	// negated for a BackSide material), the sheen (sheenColor times sheen,
	// sheenRoughness, its colour map's and roughness map's slots), the
	// specular (ior, specularIntensity, specularColor, their maps' slots),
	// the transmission (transmission, its map's slot, thickness, its map's
	// slot, attenuationDistance, 0 for its Infinity, attenuationColor:
	// refreshUniformsPhysical's, when `trans`); a layer that is off (its
	// property 0) all 0, as three.js's program leaves it out.
	_physical( u, f, at, material, slots, trans ) {

		for ( let k = 0; k < slots.list.length; k ++ ) {

			const s = slots.list[ k ], e = s.matrix.elements, o = at + k * SLOT_WORDS;
			u[ o ] = s.id;
			f[ o + 1 ] = e[ 0 ]; f[ o + 2 ] = e[ 3 ]; f[ o + 3 ] = e[ 6 ];
			f[ o + 4 ] = e[ 1 ]; f[ o + 5 ] = e[ 4 ]; f[ o + 6 ] = e[ 7 ];

		}

		for ( const [ name, word ] of PHYSICAL_MAPS ) u[ at + word ] = slots.of[ name ] || 0;
		if ( material.clearcoat > 0 ) {

			f[ at + 28 ] = material.clearcoat; f[ at + 29 ] = material.clearcoatRoughness;
			const nsign = material.side === BackSide ? - 1 : 1;
			f[ at + 33 ] = nsign * material.clearcoatNormalScale.x; f[ at + 34 ] = nsign * material.clearcoatNormalScale.y;

		}

		if ( material.sheen > 0 ) {

			f[ at + 35 ] = material.sheenColor.r * material.sheen; f[ at + 36 ] = material.sheenColor.g * material.sheen;
			f[ at + 37 ] = material.sheenColor.b * material.sheen; f[ at + 38 ] = material.sheenRoughness;

		}

		f[ at + 41 ] = material.ior; f[ at + 42 ] = material.specularIntensity;
		f[ at + 43 ] = material.specularColor.r; f[ at + 44 ] = material.specularColor.g; f[ at + 45 ] = material.specularColor.b;
		if ( trans ) {

			f[ at + 48 ] = Math.min( material.transmission, 1 ); f[ at + 50 ] = Math.max( material.thickness, 0 );
			f[ at + 52 ] = Number.isFinite( material.attenuationDistance ) ? Math.max( material.attenuationDistance, 0 ) : 0;
			f[ at + 53 ] = material.attenuationColor.r; f[ at + 54 ] = material.attenuationColor.g; f[ at + 55 ] = material.attenuationColor.b;

		} else {

			u[ at + 49 ] = 0; u[ at + 51 ] = 0;

		}

	}

	// A MeshPhysicalMaterial's maps in slots (version 13): { list: [{ id,
	// matrix }], of: { mapName: its slot, 1 to 4 } }, a map whose layer is off
	// left out as three.js leaves it out; a map of a texture and matrix a
	// slot holds already shares it; past four slots (three for a
	// transmissive draw, `trans`) a map is left out with a warning.
	_slots( material, textures, trans ) {

		const most = trans ? PHYSICAL_SLOTS - 1 : PHYSICAL_SLOTS;
		const list = [], of = {};
		for ( const [ name, , layer ] of PHYSICAL_MAPS ) {

			const texture = material[ name ];
			if ( ! texture || ( layer !== null && ! ( material[ layer ] > 0 ) ) || ( layer === 'transmission' && ! trans ) ) continue;
			const id = this._map( this._uv0( texture ), textures );
			if ( id === 0 ) continue;
			let k = list.findIndex( ( s ) => s.id === id && s.matrix.equals( texture.matrix ) );
			if ( k < 0 ) {

				if ( list.length === most ) {

					this._warn( 'a MeshPhysicalMaterial with more than ' + most + ' textures in its physical maps (' + name + ')' );
					continue;

				}

				list.push( { id, matrix: texture.matrix } );
				k = list.length - 1;

			}

			of[ name ] = k + 1;

		}

		return { list, of };

	}

	// One batch, ae3d.batch's layout version 13, all 32-bit little-endian words.
	_write( camera, lights, textures, meshes, sets, envs, environment, scene, draws, background, fog, back ) {

		let words = HEADER_WORDS + 1 + lights.length * LIGHT_WORDS + 1;
		for ( const t of textures ) {

			const cube = isCube( t.texture ) ? ( this._bytes( t.texture ), t.texture._aeCube.pixels ? PIXEL_WORDS : CUBE_WORDS ) : 0;
			words += 3 + ( t.texture.image.aeGainMap ? GAIN_WORDS : 0 ) + cube + ( isPixels( t.texture ) ? PIXEL_WORDS : 0 ) + ( ( this._bytes( t.texture ).length + 3 ) >> 2 );

		}
		words += 1 + this._texturesFreed.length + 1;
		for ( const m of meshes ) {

			words += 4 + m.vertices * ( m.bare ? 3 : 8 ) + ( m.colour ? m.vertices * 3 : 0 ) + ( m.index ? m.index.length : 0 );

		}

		words += 1 + this._freed.length + 1;
		for ( const e of sets ) {

			words += 3 + ( e.parts & INSTANCE_MATRICES ? e.count * 16 : 0 ) + ( e.parts & INSTANCE_COLOURS ? e.count * 3 : 0 );

		}

		words += 1 + this._setsFreed.length + 1;
		for ( const e of envs ) words += ENV_HEAD_WORDS + 1 + e.lights.length * LIGHT_WORDS + 1 + e.draws.length * DRAW_WORDS;
		words += 1 + this._envsFreed.length + ENV_SCENE_WORDS + BACKGROUND_WORDS + 1 + draws.length * DRAW_WORDS;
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
		// The tone mapping and its exposure; the fog, its colour as the
		// canvas shows it (three.js's getUnlitUniformColorSpace), a Fog's
		// near and far, a FogExp2's density.
		u[ 40 ] = this.toneMapping === NeutralToneMapping ? TONE_NEUTRAL : this.toneMapping === ACESFilmicToneMapping ? TONE_ACES : 0;
		f[ 41 ] = this.toneMappingExposure;
		u[ 42 ] = fog ? ( fog.isFogExp2 ? FOG_EXP2 : FOG_LINEAR ) : 0;
		if ( fog ) {

			fog.color.getRGB( _rgb, this.outputColorSpace );
			f[ 43 ] = _rgb.r; f[ 44 ] = _rgb.g; f[ 45 ] = _rgb.b;
			if ( fog.isFogExp2 ) {

				f[ 46 ] = fog.density; f[ 47 ] = 0;

			} else {

				f[ 46 ] = fog.near; f[ 47 ] = fog.far;

			}

		}

		let at = HEADER_WORDS;
		u[ at ++ ] = lights.length;
		for ( const entry of lights ) {

			this._light( u, f, at, entry );
			at += LIGHT_WORDS;

		}

		u[ at ++ ] = textures.length;
		for ( const t of textures ) {

			const bytes = this._bytes( t.texture );
			const tx = t.texture;
			const gain = tx.image.aeGainMap;
			const linear = tx.generateMipmaps === false || tx.minFilter === LinearFilter || tx.minFilter === NearestFilter;
			// flipY false: a glTF's image, a DataTexture's rows.
			const pixels = isPixels( tx );
			const flip = tx.flipY === false && ( tx.image.aeBytes !== undefined || pixels );
			if ( tx.wrapS === MirroredRepeatWrapping || tx.wrapT === MirroredRepeatWrapping ) this._warn( 'MirroredRepeatWrapping (it repeats)' );
			u[ at ++ ] = t.id; u[ at ++ ] = bytes.length;
			if ( isCube( tx ) ) {

				// A cube texture: its colours sRGB or not, then where each
				// of its six files is.
				const pixels = tx._aeCube.pixels;
				const mips = tx.generateMipmaps !== false && tx.minFilter !== LinearFilter && tx.minFilter !== NearestFilter;
				if ( pixels ) {

					// A cube of pixels (version 13): its faces' side, its
					// half floats (not sRGB) or bytes, read without mipmaps
					// or not.
					u[ at ++ ] = TEXTURE_CUBE | TEXTURE_PIXELS | ( pixels.half ? TEXTURE_HALF : tx.colorSpace === SRGBColorSpace ? TEXTURE_SRGB : 0 ) |
						( mips ? 0 : TEXTURE_LINEAR );
					u[ at ] = pixels.side; u[ at + 1 ] = pixels.side;
					at += PIXEL_WORDS;

				} else {

					u[ at ++ ] = TEXTURE_CUBE | ( tx.colorSpace === SRGBColorSpace ? TEXTURE_SRGB : 0 ) | ( mips ? 0 : TEXTURE_LINEAR );
					u.set( tx._aeCube.places, at );
					at += CUBE_WORDS;

				}

				new Uint8Array( buffer, at * 4, bytes.length ).set( bytes );
				at += ( bytes.length + 3 ) >> 2;
				continue;

			}

			u[ at ++ ] = gain ? ( TEXTURE_GAIN_MAP | ( tx.type === HalfFloatType ? TEXTURE_HALF : 0 ) ) :
				( tx.colorSpace === SRGBColorSpace ? TEXTURE_SRGB : 0 ) | ( linear ? TEXTURE_LINEAR : 0 ) | ( tx.magFilter === NearestFilter ? TEXTURE_NEAREST : 0 ) |
				( flip ? TEXTURE_FLIP : 0 ) | ( tx.wrapS === ClampToEdgeWrapping ? TEXTURE_CLAMP_S : 0 ) | ( tx.wrapT === ClampToEdgeWrapping ? TEXTURE_CLAMP_T : 0 ) |
				( pixels ? TEXTURE_PIXELS : 0 ) | ( anisotropy( tx ) << TEXTURE_ANISOTROPY_SHIFT );
			if ( pixels ) {

				// Its pixels' width and height (version 10), the RGBA bytes after.
				u[ at ] = tx.image.width; u[ at + 1 ] = tx.image.height;
				at += PIXEL_WORDS;

			}

			if ( gain ) {

				// Where the primary image and the gain map are in the file,
				// and UltraHDRLoader's metadata (AeUltraHDRLoader's).
				u[ at ] = gain.primary; u[ at + 1 ] = gain.primaryBytes; u[ at + 2 ] = gain.gainMap; u[ at + 3 ] = gain.gainMapBytes;
				f[ at + 4 ] = gain.gainMapMin; f[ at + 5 ] = gain.gainMapMax; f[ at + 6 ] = gain.gamma;
				f[ at + 7 ] = gain.offsetSDR; f[ at + 8 ] = gain.offsetHDR; f[ at + 9 ] = gain.hdrCapacityMin; f[ at + 10 ] = gain.hdrCapacityMax;
				at += GAIN_WORDS;

			}

			new Uint8Array( buffer, at * 4, bytes.length ).set( bytes );
			at += ( bytes.length + 3 ) >> 2;

		}

		u[ at ++ ] = this._texturesFreed.length;
		for ( const id of this._texturesFreed ) u[ at ++ ] = id;

		u[ at ++ ] = meshes.length;
		for ( const m of meshes ) {

			const v = m.vertices;
			u[ at ++ ] = m.id; u[ at ++ ] = v; u[ at ++ ] = m.index ? m.index.length : 0;
			u[ at ++ ] = ( m.colour ? MESH_COLOURS : 0 ) | ( m.lines ? MESH_LINES : 0 ) | ( m.points ? MESH_POINTS : 0 ) | ( m.bare ? MESH_BARE : 0 );
			f.set( m.position, at ); at += v * 3;
			if ( ! m.bare ) {

				f.set( m.normal, at ); at += v * 3;
				f.set( m.uv, at ); at += v * 2;

			}

			if ( m.colour ) {

				f.set( m.colour, at ); at += v * 3;

			}

			if ( m.index ) {

				u.set( m.index, at ); at += m.index.length;

			}

		}

		u[ at ++ ] = this._freed.length;
		for ( const id of this._freed ) u[ at ++ ] = id;

		// The instance sets: each part the attribute's array, copied whole.
		u[ at ++ ] = sets.length;
		for ( const e of sets ) {

			u[ at ++ ] = e.id; u[ at ++ ] = e.count; u[ at ++ ] = e.parts;
			if ( e.parts & INSTANCE_MATRICES ) {

				f.set( e.object.instanceMatrix.array.subarray( 0, e.count * 16 ), at ); at += e.count * 16;

			}

			if ( e.parts & INSTANCE_COLOURS ) {

				f.set( e.object.instanceColor.array.subarray( 0, e.count * 3 ), at ); at += e.count * 3;

			}

		}

		u[ at ++ ] = this._setsFreed.length;
		for ( const id of this._setsFreed ) u[ at ++ ] = id;

		// The environments sent: each one's scene, its lights and draws.
		u[ at ++ ] = envs.length;
		for ( const e of envs ) {

			u[ at ] = e.id; u[ at + 1 ] = e.side;
			if ( e.source === 0 ) {

				f[ at + 2 ] = e.sigma; f[ at + 3 ] = e.near; f[ at + 4 ] = e.far;
				f[ at + 5 ] = e.position.x; f[ at + 6 ] = e.position.y; f[ at + 7 ] = e.position.z;
				f[ at + 8 ] = e.clear.r; f[ at + 9 ] = e.clear.g; f[ at + 10 ] = e.clear.b;

			}

			// Its source (0 its scene, else the equirectangular texture) and
			// its kind (a PMREM, or a plain cube for a sharp background).
			u[ at + 11 ] = e.source; u[ at + 12 ] = e.kind;
			at += ENV_HEAD_WORDS;
			u[ at ++ ] = e.lights.length;
			for ( const entry of e.lights ) {

				this._light( u, f, at, entry );
				at += LIGHT_WORDS;

			}

			u[ at ++ ] = e.draws.length;
			for ( const d of e.draws ) {

				this._draw( u, f, at, d, true );
				at += DRAW_WORDS;

			}

		}

		u[ at ++ ] = this._envsFreed.length;
		for ( const id of this._envsFreed ) u[ at ++ ] = id;

		// The scene's environment: its id (0 none), its intensity and its
		// rotation as WebGLMaterials makes envMapRotation (the rotation's
		// matrix, transposed), a column at a time.
		u[ at ] = environment;
		f[ at + 1 ] = environment !== 0 ? scene.environmentIntensity : 1;
		_rotation3.setFromMatrix4( _rotation4.makeRotationFromEuler( scene.environmentRotation ) ).transpose();
		f.set( _rotation3.elements, at + 2 );
		at += ENV_SCENE_WORDS;

		// The background (0 none: the clear colour), its flags, blurriness
		// and intensity, and its rotation as WebGLBackground makes
		// backgroundRotation for a render target's cube (the rotation's
		// matrix, transposed), a column at a time.
		u[ at ] = back.id; u[ at + 1 ] = back.flags; f[ at + 2 ] = back.blur;
		f[ at + 3 ] = back.id !== 0 ? scene.backgroundIntensity : 1;
		_rotation3.setFromMatrix4( _rotation4.makeRotationFromEuler( scene.backgroundRotation ) ).transpose();
		f.set( _rotation3.elements, at + 4 );
		at += BACKGROUND_WORDS;

		u[ at ++ ] = draws.length;
		for ( const d of draws ) {

			this._draw( u, f, at, d, false );
			at += DRAW_WORDS;

		}

		return buffer;

	}

}

// A cube texture of six images (CubeTextureLoader's), read as a reflection
// or a refraction (the standard material reads either as a reflection).
function isCube( texture ) {

	return texture.isCubeTexture === true && texture.isRenderTargetTexture !== true &&
		( texture.mapping === CubeReflectionMapping || texture.mapping === CubeRefractionMapping ) && Array.isArray( texture.image );

}

// A texture's anisotropy as the batch carries it (version 12): three.js's
// texture.anisotropy, a whole number 1 to 16 (WebGLTextures caps it at the
// context's most, which the GPU helper does); ae3d reads it for a
// mipmapped texture not magnified to the nearest texel, as WebGLTextures
// sets TEXTURE_MAX_ANISOTROPY only for one.
function anisotropy( texture ) {

	const a = Math.floor( texture.anisotropy );
	return a > 1 ? Math.min( a, 16 ) : 1;

}

// A texture sent as its pixels (version 10): a DataTexture of RGBA bytes,
// or a CanvasTexture of an AeCanvas (the 2D canvas's stand-in), w * h * 4
// bytes of them.
function isPixels( texture ) {

	const image = texture.image;
	if ( ! image || ! image.data || ! ( image.width > 0 ) || ! ( image.height > 0 ) ) return false;
	if ( image.data.length !== image.width * image.height * 4 ) return false;
	if ( image.isAeCanvas === true ) return true;
	return texture.isDataTexture === true && texture.format === RGBAFormat && texture.type === UnsignedByteType &&
		( image.data instanceof Uint8Array || image.data instanceof Uint8ClampedArray );

}

// The part of a geometry WebGLRenderer.renderBufferDirect draws (its
// drawRange, of the index or else of the vertices), as { start, end },
// whole segments or triangles (WebGL leaves a part one over); null for the
// whole of it.
function drawn( geometry, shape, group = null ) {

	const r = geometry.drawRange;
	const total = geometry.index ? geometry.index.count : geometry.attributes.position.count;
	let start = Math.max( r.start, 0 );
	let end = Math.min( r.start + r.count, total );
	// A group of a material array: its part of the range, as
	// WebGLRenderer.renderBufferDirect takes it.
	if ( group !== null ) {

		start = Math.max( start, group.start );
		end = Math.min( end, group.start + group.count );

	} else if ( start === 0 && end === total ) return null;
	if ( ! ( end > start ) ) return { start, end: start };
	const per = shape === 'segments' ? 2 : shape === '' ? 3 : 1;
	end = start + Math.floor( ( end - start ) / per ) * per;
	return { start, end };

}

// The renderOrder of the group an object is drawn in (WebGLRenderer's
// projectObject: the nearest Group above it), 0 for none.
function groupOrder( object ) {

	for ( let p = object.parent; p !== null; p = p.parent ) if ( p.isGroup ) return p.renderOrder;
	return 0;

}

// three.js's order for transparent draws (WebGLRenderLists'
// reversePainterSortStable): groupOrder, renderOrder, the farthest first,
// then the object's id.
function farthestFirst( a, b ) {

	if ( a.groupOrder !== b.groupOrder ) return a.groupOrder - b.groupOrder;
	if ( a.renderOrder !== b.renderOrder ) return a.renderOrder - b.renderOrder;
	if ( a.z !== b.z ) return b.z - a.z;
	return a.object.id - b.object.id;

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
	scaled( out, base, keep, count * 3 );
	for ( let t = 0; t < targets.length; t ++ ) {

		const w = influences[ t ] || 0;
		if ( w === 0 ) continue;
		addScaled( out, floats( targets[ t ], count, 3 ), w, count * 3 );

	}

	return out;

}

// The numeric loops of _mesh and blend, each over typed arrays alone, so
// each can be routed whole (sae-port/accel): out[i] = from[i] * k for the
// first n items ...
function scaled( out, from, k, n ) {

	for ( let i = 0; i < n; i ++ ) out[ i ] = from[ i ] * k;

}

// ... out[i] += from[i] * w ...
function addScaled( out, from, w, n ) {

	for ( let i = 0; i < n; i ++ ) out[ i ] += from[ i ] * w;

}

// ... item index[i] (or i, without an index) of position, uv and colour (if
// any) as item i of p, t and c, for i < n: a mesh unshared, a vertex a
// corner, for flat shading ...
function unshare( p, t, c, position, uv, colour, index, n ) {

	for ( let i = 0; i < n; i ++ ) {

		const k = index ? index[ i ] : i;
		p[ i * 3 ] = position[ k * 3 ]; p[ i * 3 + 1 ] = position[ k * 3 + 1 ]; p[ i * 3 + 2 ] = position[ k * 3 + 2 ];
		t[ i * 2 ] = uv[ k * 2 ]; t[ i * 2 + 1 ] = uv[ k * 2 + 1 ];
		if ( c ) {

			c[ i * 3 ] = colour[ k * 3 ]; c[ i * 3 + 1 ] = colour[ k * 3 + 1 ]; c[ i * 3 + 2 ] = colour[ k * 3 + 2 ];

		}

	}

}

// ... and each triangle's face normal (three.js's derivative normal) for
// its three corners, from the unshared positions p.
function faceNormals( f, p, n ) {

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

}

export { AeRenderer };
