// Matières et éclairage commun : deux cascades d'ombre pour le soleil, visibilité du ciel, poussière, projections triplanaires.
import * as THREE from 'three';

const V3 = () => new THREE.Vector3();
/** Uniformes partagés par toutes les matières (même objet partout). */
export const G = {
  gTop: { value: null }, gTopR: { value: new THREE.Vector4(-90, -60, 300, 150) },   // hauteur du dessus : x0, z0, largeur, profondeur
  gNoise: { value: null }, gTime: { value: 0 }, gFrame: { value: 0 }, gSunDir: { value: V3() }, gFill: { value: new THREE.Color(0.012, 0.010, 0.009) }, gFlash: { value: 0 }, gPulse: { value: 0 }, gCave: { value: 0 },
  gBounce: { value: new THREE.Color(0.62, 0.36, 0.22) }, gDirt: { value: new THREE.Color(0.36, 0.23, 0.14) }, gWet: { value: 0 },   // rebond du ciel sur le sol, couleur de la saleté, pluie
};

export const SHARED = /* glsl */`
  uniform sampler2D gTop, gNoise; uniform vec4 gTopR; uniform float gTime, gFrame, gFlash, gPulse, gCave; uniform vec3 gSunDir, gFill, gBounce, gDirt; uniform float gWet; uniform int gZ;   // gZ = 0 : interdit au pilote de dérouler les boucles
  float topAt(vec2 xz){ return textureLod(gTop, (xz - gTopR.xy) / gTopR.zw, 0.0).r; }
  /** Part de ciel visible : combien de points autour, au-dessus, sont dégagés. Sert d'éclairage ambiant sous les porches, dans les maisons et la mine. */
  float skyVis(vec3 w, vec3 n){
    vec3 p = w + n * 0.35; float s = 0.0, a = gFrame * 2.399;
    for (int i = 0; i < 8 + gZ; i++) { float f = (float(i) + 0.5) / 8.0, t = float(i) * 2.399963 + 0.5; vec2 o = vec2(cos(t), sin(t)) * f * 3.4; s += 1.0 - smoothstep(0.15, 1.6, topAt(p.xz + o) - p.y); }
    return s / 8.0;
  }
  /** Vrai là où la pluie tombe : rien au-dessus. */
  float open(vec3 w){ return 1.0 - smoothstep(0.25, 0.9, topAt(w.xz) - w.y); }
  /** Ronds dans l'eau : une goutte par case, décalée dans le temps. */
  vec2 rings(vec2 p, float t){ vec2 g = vec2(0.0); for (int k = 0; k < 2 + gZ; k++) { vec2 q = p * (k == 0 ? 3.1 : 5.3) + float(k) * 7.7, i = floor(q), h = fract(sin(vec2(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3)))) * 43758.5453); float u = fract(t * (0.9 + h.x * 0.6) + h.y * 9.0); vec2 d = fract(q) - 0.3 - h * 0.4; float l = length(d), r = u * 0.42; g += d / max(l, 0.01) * sin((l - r) * 46.0) * smoothstep(0.08, 0.0, abs(l - r)) * (1.0 - u) * (1.0 - u); } return g; }
  /** Nuages de cendre qui voilent lentement le soleil. */
  float veil(vec3 w){ vec2 p = (w.xz - gSunDir.xz / gSunDir.y * w.y) * 0.0045 + gTime * vec2(0.0022, 0.0011); return mix(0.5, 1.0, smoothstep(0.34, 0.6, textureLod(gNoise, p, 0.0).r)); }
`;

const K = THREE.ShaderChunk;
K.lights_pars_begin = SHARED + K.lights_pars_begin;
K.shadowmap_pars_fragment = K.shadowmap_pars_fragment.replaceAll('interleavedGradientNoise( gl_FragCoord.xy )', 'interleavedGradientNoise( gl_FragCoord.xy + gFrame * 5.588 )');
{
  const a = K.lights_fragment_begin.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), b = K.lights_fragment_begin.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  if (a < 0 || b < a) throw new Error('version de three.js inattendue : lights_fragment_begin');
  // un soleil, deux cartes d'ombre : 0 = proche et mobile, 1 = ville entière et fixe
  K.lights_fragment_begin = K.lights_fragment_begin.slice(0, a) + `
#if defined( RE_Direct ) && NUM_DIR_LIGHTS > 0
  if ( gCave < 0.999 ) {
    float lit = 1.0; vec3 wS = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
    if ( receiveShadow ) {
      vec2 e = abs( vDirectionalShadowCoord[ 0 ].xy - 0.5 ); float k = smoothstep( 0.42, 0.49, max( e.x, e.y ) );
      if ( k < 1.0 ) lit = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, 1.0, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
      if ( k > 0.0 ) lit = mix( lit, getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, 1.0, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] ), k );
    }
    #endif
    if ( lit > 0.0 ) {
      directLight.visible = true; directLight.direction = directionalLights[ 0 ].direction; directLight.color = directionalLights[ 0 ].color * lit * veil( wS );
      RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      #ifdef TRANSLUCIDE
        reflectedLight.directDiffuse += directLight.color * material.diffuseColor * TRANSLUCIDE * RECIPROCAL_PI * ( saturate( - dot( geometryNormal, directLight.direction ) ) * 0.6 + pow( saturate( dot( geometryViewDir, - directLight.direction ) ), 4.0 ) );
      #endif
    }
  }
#endif
` + K.lights_fragment_begin.slice(b);
}
{ // atténuation adoucie de près : une source n'est pas un point ; l'arme et les mains, collées à la lanterne, en reçoivent moins
  const a = '1.0 / max( pow( lightDistance, decayExponent ), 0.01 )', b = 'getSpotLightInfo( spotLight, geometryPosition, directLight );'; if (!K.lights_pars_begin.includes(a) || !K.lights_fragment_begin.includes(b)) throw new Error('version de three.js inattendue : atténuation');
  K.lights_pars_begin = K.lights_pars_begin.replace(a, '1.0 / ( pow( lightDistance, decayExponent ) + 0.7 )'); K.lights_fragment_begin = K.lights_fragment_begin.replace(b, b + '\n#ifdef TAG\n if ( float( TAG ) < 0.25 ) directLight.color *= 0.09;\n#endif\n');
}
{ // lampes : boucle non déroulée, compilation bien plus courte ; les lampes éteintes ou hors de portée ne coûtent rien
  const a = K.lights_fragment_begin.indexOf('#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )'), b = K.lights_fragment_begin.indexOf('#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )'); if (a < 0 || b < a) throw new Error('version de three.js inattendue : lampes');
  K.lights_fragment_begin = K.lights_fragment_begin.slice(0, a) + `
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
  for ( int i = 0; i < NUM_POINT_LIGHTS + gZ; i ++ ) { PointLight pointLight = pointLights[ i ]; vec3 dP = pointLight.position - geometryPosition; if ( pointLight.color.r <= 0.0 || dot( dP, dP ) > pointLight.distance * pointLight.distance ) continue;
    getPointLightInfo( pointLight, geometryPosition, directLight ); RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
#endif
` + K.lights_fragment_begin.slice(b);
}
// la lumière du ciel est coupée là où le ciel n'est pas visible
K.lights_fragment_maps += `
#ifndef FILL
  #define FILL 1.0
#endif
#if defined( RE_IndirectDiffuse )
  { vec3 wV = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz, nV = inverseTransformDirection( geometryNormal, viewMatrix );
    float vis = gCave > 0.999 ? 0.0 : skyVis( wV, nV ); irradiance = irradiance * vis * FILL + gBounce * vis * ( 0.62 - 0.38 * nV.y ) * FILL + gFill * ( 1.0 - vis ) * ( 1.0 + 4.6 * gCave ) + vec3( 0.6, 0.65, 1.0 ) * gFlash * vis;
    #if defined( RE_IndirectSpecular )
      radiance = radiance * vis * vis + gFill * 0.35;
      #ifdef USE_CLEARCOAT
        clearcoatRadiance = clearcoatRadiance * vis * vis;
      #endif
    #endif
  }
#endif`;
// l'alpha des pixels opaques sert d'étiquette à l'anticrénelage temporel : 1 décor, 0,5 personnage, 0 arme en main
K.opaque_fragment += '\n#ifdef TAG\n  gl_FragColor.a = TAG;\n#endif\n';

const AO_CODE = `
  #ifdef TEXAO
    { float ambientOcclusion = texAO; reflectedLight.indirectDiffuse *= computeMultiBounceOcclusion( ambientOcclusion, material.diffuseContribution );
      reflectedLight.indirectSpecular *= computeSpecularOcclusion( saturate( dot( geometryNormal, geometryViewDir ) ), ambientOcclusion, material.roughness ); reflectedLight.directDiffuse *= mix( 1.0, ambientOcclusion, 0.35 ); reflectedLight.directSpecular *= mix( 0.35, 1.0, ambientOcclusion ); }
  #endif`;
const WORLD_VARY = '\nvarying vec3 vWp, vWn;\n';
const TRI = /* glsl */`
  vec3 triW(vec3 n){ vec3 b = pow(abs(n), vec3(5.0)); return b / (b.x + b.y + b.z); }
  vec4 tri(sampler2D t, vec3 p, vec3 b){ return texture2D(t, p.zy) * b.x + texture2D(t, p.xz) * b.y + texture2D(t, p.xy) * b.z; }
  /** Normale triplanaire (« whiteout ») ; ra = rugosité et occlusion. */
  vec3 triN(sampler2D t, vec3 p, vec3 n, vec3 b, float k, out vec2 ra){
    vec4 x = texture2D(t, p.zy), y = texture2D(t, p.xz), z = texture2D(t, p.xy); ra = x.ba * b.x + y.ba * b.y + z.ba * b.z;
    vec2 a = (x.xy * 2.0 - 1.0) * k, c = (y.xy * 2.0 - 1.0) * k, d = (z.xy * 2.0 - 1.0) * k;
    return normalize(vec3(n.x, a.y + n.y, a.x + n.z) * b.x + vec3(c.x + n.x, n.y, c.y + n.z) * b.y + vec3(d.x + n.x, d.y + n.y, n.z) * b.z);
  }
  vec3 toView(vec3 n){ return normalize((viewMatrix * vec4(n, 0.0)).xyz); }`;

/** Ajoute position et normale du monde, puis applique des remplacements de blocs. */
function patch(m, key, defs, { vert = '', vertBody = '', pars = '', uniforms = {}, blocks = {} }) {
  m.defines = { ...m.defines, ...defs };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, uniforms);
    s.vertexShader = WORLD_VARY + vert + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { mat4 mm = modelMatrix;
        #ifdef USE_INSTANCING
          mm = modelMatrix * instanceMatrix;
        #endif
        vWp = (mm * vec4(transformed, 1.0)).xyz; vWn = normalize(mat3(mm) * objectNormal); }\n` + vertBody);
    let f = s.fragmentShader;
    for (const [k, v] of Object.entries({ aomap_fragment: AO_CODE, ...blocks })) f = f.replace(`#include <${k}>`, v.replaceAll('@', `#include <${k}>`));
    s.fragmentShader = f.replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n' + WORLD_VARY + 'float texAO = 1.0; float gX = 0.0;\n' + TRI + pars);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

const DUST = /* glsl */`
  if (uDusty > 0.0) { vec3 wn0 = normalize(vWn) * (gl_FrontFacing ? 1.0 : -1.0); vec4 nz = texture2D(gNoise, vWp.xz * 0.11 + vWp.y * 0.07), nz2 = texture2D(gNoise, vWp.xz * 0.9 + vWp.yy * 0.6);
    float macro = texture2D(gNoise, vec2(vWp.x + vWp.z, vWp.y) * 0.045).g; diffuseColor.rgb *= 0.78 + macro * 0.44;
    float town = smoothstep(63.0, 60.0, vWp.x), dust = smoothstep(0.35, 0.95, wn0.y) * smoothstep(0.25, 0.7, nz.r * 0.6 + nz2.g * 0.5) * uDusty, foot = smoothstep(0.75, 0.0, vWp.y + (nz2.r - 0.5) * 0.7) * town * uDusty * 0.75 * (1.0 - abs(wn0.y));
    dust = max(dust, foot); vec3 dc = mix(vec3(0.16, 0.13, 0.11), gDirt, town); diffuseColor.rgb = mix(diffuseColor.rgb, dc * (0.75 + nz2.r * 0.5), dust * 0.72); gDust = dust; }
  if (gWet > 0.0 && uDusty > 0.0) { vec3 wn1 = normalize(vWn) * (gl_FrontFacing ? 1.0 : -1.0); float st = texture2D(gNoise, vec2((vWp.x + vWp.z) * 0.9, vWp.y * 0.09)).r; gWetK = gWet * open(vWp + wn1 * 0.35) * mix(smoothstep(0.42, 0.62, st) * 0.7 + 0.15, 1.0, smoothstep(0.25, 0.8, wn1.y)); diffuseColor.rgb *= 1.0 - 0.48 * gWetK; gDust *= 1.0 - gWetK; }`;

/** Matière courante : textures du générateur + poussière + salissures au pied des murs. */
function solid(name, T, o = {}, { paint = false, metal = false, dusty = 0.8, tag, thin } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.nra, vertexColors: true, roughness: 1, metalness: metal ? 1 : 0, ...o }); m.name = name; m.userData.metres = T.metres;
  const defs = { TEXAO: 1, TAG: 'uTag' }; if (paint) defs.PAINT = 1; if (metal) defs.METAL = 1; if (thin) defs.TRANSLUCIDE = thin;
  return patch(m, `solid${paint}${metal}${thin}`, defs, {
    uniforms: { uDusty: { value: dusty }, uTag: { value: +(tag ?? 1) } }, pars: 'uniform float uDusty, uTag; float gDust = 0.0, gWetK = 0.0; vec4 tN;',
    blocks: {
      map_fragment: 'vec4 tM = texture2D(map, vMapUv); gX = tM.a;',
      color_fragment: `#ifdef PAINT
          diffuseColor.rgb = mix(tM.rgb, vColor.rgb * (0.72 + 0.5 * dot(tM.rgb, vec3(0.5))), tM.a);
        #else
          diffuseColor.rgb *= tM.rgb * vColor.rgb;
        #endif\n` + DUST,
      roughnessmap_fragment: 'tN = texture2D(normalMap, vNormalMapUv); texAO = tN.a; float roughnessFactor = clamp(roughness * tN.b, 0.04, 1.0);\n#ifdef PAINT\n roughnessFactor = mix(roughnessFactor, 0.62, gX);\n#endif\n roughnessFactor = mix(roughnessFactor, 0.96, gDust) * (1.0 - 0.62 * gWetK);',
      metalnessmap_fragment: 'float metalnessFactor = metalness;\n#ifdef METAL\n metalnessFactor *= gX * (1.0 - gDust);\n#endif\n',
      normal_fragment_maps: 'vec3 mapN = vec3((tN.xy * 2.0 - 1.0) * normalScale * (1.0 - gDust * 0.6), 0.0); mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN);',
    },
  });
}

/** Roche triplanaire (mine et falaise). La chair envahit la pierre près du nid. */
function rock(name, T, nest) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }); m.name = name;
  return patch(m, 'rock', { TEXAO: 1 }, {
    uniforms: { tRM: { value: T.rock.map }, tRN: { value: T.rock.nra }, tSM: { value: T.strata.map }, tSN: { value: T.strata.nra }, tGM: { value: T.rubble.map }, tGN: { value: T.rubble.nra }, tFM: { value: T.flesh.map }, tFN: { value: T.flesh.nra }, uNest: { value: nest } },
    pars: 'uniform sampler2D tRM, tRN, tSM, tSN, tGM, tGN, tFM, tFN; uniform vec4 uNest; vec3 rN; vec2 rRA; float gFl;',
    blocks: {
      map_fragment: '',
      color_fragment: `
        vec3 n0 = normalize(vWn), bw = triW(n0); vec2 ra; vec4 nz = texture2D(gNoise, vWp.xz * 0.06 + vWp.y * 0.05), nz2 = texture2D(gNoise, vWp.zy * 0.31 + vWp.x * 0.2);
        // dehors (couleur de sommet rouge) : grès ; dedans : roche ; au sol : gravats
        float ext = vColor.r, flo = smoothstep(0.62, 0.86, n0.y + (nz2.r - 0.5) * 0.35) * (1.0 - ext);
        vec4 cA = tri(tRM, vWp * 0.27, bw); rN = triN(tRN, vWp * 0.27, n0, bw, 1.0, rRA);
        if (ext > 0.01) { vec4 cB = tri(tSM, vWp * 0.125, bw) * 0.75 + tri(tSM, vWp * 0.53, bw) * 0.25; vec3 nB = triN(tSN, vWp * 0.125, n0, bw, 1.0, ra); cA = mix(cA, cB, ext); rN = normalize(mix(rN, nB, ext)); rRA = mix(rRA, ra, ext); }
        if (flo > 0.01) { vec4 cG = texture2D(tGM, vWp.xz * 0.34); vec4 g = texture2D(tGN, vWp.xz * 0.34); vec2 gx = g.xy * 2.0 - 1.0; float k = smoothstep(0.0, 0.25, flo + (cG.a - cA.a) * 0.5 - 0.25); cA = mix(cA, cG, k); rN = normalize(mix(rN, vec3(gx.x + n0.x, n0.y, gx.y + n0.z), k)); rRA = mix(rRA, g.ba, k); }
        float d = distance(vWp * vec3(1.0, 1.6, 1.0), uNest.xyz * vec3(1.0, 1.6, 1.0)); gFl = smoothstep(uNest.w, uNest.w * 0.45, d + (nz.g - 0.5) * 16.0 + (nz2.g - 0.5) * 7.0) * (1.0 - flo * 0.6);
        float wet = smoothstep(0.52, 0.78, nz.r * 0.7 + nz2.b * 0.35) * (1.0 - ext);
        if (gFl > 0.01) { vec4 cF = tri(tFM, vWp * 0.62 + nz.rgb * 0.35, bw); vec3 nF = triN(tFN, vWp * 0.62 + nz.rgb * 0.35, n0, bw, 1.0, ra); float k = smoothstep(0.0, 0.4, gFl * 1.4 - 0.4 + cF.a * 0.4 + (0.5 - cA.a) * 0.4); cA.rgb = mix(cA.rgb, cF.rgb, k); rN = normalize(mix(rN, nF, k)); rRA = mix(rRA, ra, k); gFl = k; } else gFl = 0.0;
        diffuseColor.rgb = cA.rgb * (0.7 + nz.g * 0.6) * mix(1.0, 0.55, wet) * vColor.g; rRA.x = mix(rRA.x, rRA.x * 0.42, wet * (1.0 - gFl)); texAO = rRA.y * vColor.g;
        if (ext > 0.5) { float du = smoothstep(0.55, 0.9, n0.y) * smoothstep(0.3, 0.6, nz2.r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.38, 0.23, 0.13), du * 0.8); }`,
      roughnessmap_fragment: 'float roughnessFactor = clamp(rRA.x, 0.05, 1.0);',
      normal_fragment_maps: 'normal = toView(rN);',
      emissivemap_fragment: 'totalEmissiveRadiance += vec3(0.5, 0.04, 0.015) * gFl * gFl * (0.05 + 0.16 * gPulse) * smoothstep(0.35, 0.8, texture2D(gNoise, vWp.xz * 0.4 + vWp.y * 0.3).r);',
    },
  });
}

/** Sol : terre battue et désert mélangés, sans répétition visible, avec parallaxe près de la caméra. */
function ground(T, high) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1 }); m.name = 'sol'; m.userData.keep = true;
  return patch(m, 'ground' + high, { TEXAO: 1, ...(high ? { POM: 1 } : {}) }, {
    vert: 'attribute vec3 aMix; varying vec3 vMix;\n', vertBody: 'vMix = aMix;',
    uniforms: { tDM: { value: T.dirt.map }, tDN: { value: T.dirt.nra }, tEM: { value: T.desert.map }, tEN: { value: T.desert.nra }, tSM: { value: T.strata.map }, tSN: { value: T.strata.nra } },
    pars: `varying vec3 vMix; uniform sampler2D tDM, tDN, tEM, tEN, tSM, tSN; vec3 rN; vec2 rRA; float gPud = 0.0;
      void notile(sampler2D a, sampler2D b, vec2 p, vec2 dx, vec2 dy, float idx, out vec4 ca, out vec4 cb){
        float l = idx * 7.0, i = floor(l), f = l - i; vec2 o1 = sin(vec2(3.0, 7.0) * i), o2 = sin(vec2(3.0, 7.0) * (i + 1.0));
        vec4 a1 = textureGrad(a, p + o1, dx, dy), a2 = textureGrad(a, p + o2, dx, dy); float k = smoothstep(0.25, 0.75, f - 0.35 * (a1.a - a2.a)); ca = mix(a1, a2, k); cb = mix(textureGrad(b, p + o1, dx, dy), textureGrad(b, p + o2, dx, dy), k); }`,
    blocks: {
      color_fragment: `
        vec3 n0 = normalize(vWn), V = normalize(cameraPosition - vWp); float dist = distance(cameraPosition, vWp); vec2 q = vWp.xz; vec4 nz = texture2D(gNoise, q * 0.012), nz2 = texture2D(gNoise, q * 0.09 + 0.3);
        float idx = texture2D(gNoise, q * 0.02 + 0.1).b; float street = clamp(vMix.x + (nz2.r - 0.5) * 0.5 * step(0.02, vMix.x), 0.0, 1.0);
        vec2 dxq = dFdx(q), dyq = dFdy(q);
        #ifdef POM
          float pf = smoothstep(9.0, 3.0, dist) * 0.055; if (pf > 0.0) { vec2 st = V.xz / max(V.y, 0.24) * pf; float jl = fract(52.9829189 * fract(dot(gl_FragCoord.xy + gFrame * 5.588, vec2(0.06711056, 0.00583715)))), z = 1.0; vec2 q1 = q; float l = idx * 7.0, i7 = floor(l + 0.5); vec2 off = sin(vec2(3.0, 7.0) * i7);
            for (int i = 0; i < 10 + gZ; i++) { float t = (float(i) + jl) / 10.0; q1 = q - st * t; float hh = mix(textureGrad(tEM, q1 / 6.0 + off, dxq / 6.0, dyq / 6.0).a, textureGrad(tDM, q1 / 4.0 + off, dxq / 4.0, dyq / 4.0).a, street); if (1.0 - t < hh) break; } q = q1; }
        #endif
        vec4 c1, n1, c2, n2; notile(tDM, tDN, q / 4.0, dxq / 4.0, dyq / 4.0, idx, c1, n1); notile(tEM, tEN, q / 6.0, dxq / 6.0, dyq / 6.0, idx, c2, n2);
        float k = smoothstep(0.35, 0.65, street + (c1.a - c2.a) * 0.6); vec4 c = mix(c2, c1, k), nn = mix(n2, n1, k); vec2 g = nn.xy * 2.0 - 1.0; rN = normalize(vec3(g.x + n0.x, n0.y, g.y + n0.z)); rRA = nn.ba;
        float cliff = smoothstep(0.82, 0.62, n0.y); if (cliff > 0.01) { vec3 bw = triW(n0); vec2 ra; float fk = smoothstep(120.0, 260.0, dist), ks = dist > 190.0 ? 0.013 : 0.09; vec4 cs = tri(tSM, vWp * ks, bw); vec3 ns = triN(tSN, vWp * ks, n0, bw, 1.0, ra); if (fk > 0.0) { float bd = texture2D(gNoise, vec2(vWp.y * 0.016, 0.3)).r, b2 = texture2D(gNoise, vec2(vWp.y * 0.055, 0.7) + vWp.xz * 0.0006).g; cs.rgb = mix(cs.rgb, mix(vec3(0.19, 0.075, 0.045), vec3(0.42, 0.24, 0.155), smoothstep(0.35, 0.65, bd * 0.6 + b2 * 0.4)) * (0.6 + 0.8 * texture2D(gNoise, vec2(vWp.x + vWp.z, vWp.y * 0.12) * 0.006).b), fk * 0.72); } c = mix(c, cs, cliff); rN = normalize(mix(rN, ns, cliff)); rRA = mix(rRA, ra, cliff); }
        { float ff = smoothstep(90.0, 260.0, dist) * (1.0 - cliff); c.rgb = mix(c.rgb, vec3(0.40, 0.235, 0.145) * (0.75 + 0.5 * texture2D(gNoise, q * 0.0031).g), ff * 0.8); } diffuseColor.rgb = c.rgb * (0.68 + nz.r * 0.5 + nz2.g * 0.18); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.043, 0.04), vMix.y * smoothstep(0.25, 0.6, nz2.r + vMix.y * 0.35)); diffuseColor.rgb *= 1.0 - vMix.z * 0.35; texAO = rRA.y;
        if (gWet > 0.0) { float op = gWet * open(vWp + vec3(0.0, 0.2, 0.0)), flat_ = smoothstep(0.90, 0.985, n0.y), lvl = nz.r * 0.55 + nz2.r * 0.30 + (1.0 - c.a) * 0.22 + vMix.z * 0.20, pud = smoothstep(0.545, 0.60, lvl) * op * flat_;
          diffuseColor.rgb *= mix(1.0, 0.50, op); rRA.x *= mix(1.0, 0.66, op); rN = normalize(mix(rN, n0, 0.45 * op * flat_)); if (pud > 0.0) { vec2 rp = dist < 24.0 ? rings(vWp.xz, gTime) * 0.30 * smoothstep(24.0, 8.0, dist) : vec2(0.0); rN = normalize(mix(rN, vec3(rp.x, 1.0, rp.y), pud)); rRA.x = mix(rRA.x, 0.045, pud); diffuseColor.rgb *= mix(1.0, 0.38, pud); texAO = mix(texAO, 1.0, pud); } gPud = max(pud, op * 0.85); diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.36); }`,
      lights_physical_fragment: '@\n material.specularF90 = mix(1.0, 0.22, gPud);',
      roughnessmap_fragment: 'float roughnessFactor = clamp(rRA.x, 0.05, 1.0);',
      normal_fragment_maps: 'normal = toView(rN);',
    },
  });
}

/** Couleur de sommet seule, avec grain procédural : petits objets. */
function plain(name, o = {}, { dusty = 0.5, tag } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, ...o }); m.name = name; const defs = { TAG: 'uTag' };
  return patch(m, `plain`, defs, { uniforms: { uDusty: { value: dusty }, uTag: { value: +(tag ?? 1) } }, pars: 'uniform float uDusty, uTag; float gDust = 0.0, gWetK = 0.0;', blocks: { color_fragment: '@\n diffuseColor.rgb *= 0.8 + 0.4 * texture2D(gNoise, vWp.xz * 1.7 + vWp.y * 1.3).g;' + DUST, roughnessmap_fragment: 'float roughnessFactor = max(0.04, mix(roughness, 0.96, gDust) * (1.0 - 0.6 * gWetK));' } });
}

/** Chair et vêtements des morts : textures projetées dans la pose de repos, donc elles suivent le corps sans glisser. */
export function undeadMaterial(T) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 1, clearcoat: 0.0001, specularIntensity: 0.9 }); m.name = 'mort';
  const u = m.userData.u = { tKM: { value: T.skin.map }, tKN: { value: T.skin.nra }, tCM: { value: T.cloth.map }, tCN: { value: T.cloth.nra }, tLM: { value: T.leather.map }, tLN: { value: T.leather.nra }, uCloth: { value: [new THREE.Color(1, 1, 1), new THREE.Color(1, 1, 1), new THREE.Color(1, 1, 1)] }, uGore: { value: 0 }, uSeed: { value: 0 }, uGlow: { value: 0.10 }, uStripe: { value: 0 } };
  return patch(m, 'mort', { TEXAO: 1, TAG: '0.5', FILL: '1.55' }, {
    vert: 'attribute vec4 aSurf; varying vec4 vSurf; varying vec3 vRef, vRn; varying float vFac; attribute float aFac;\n', vertBody: 'vSurf = aSurf; vRef = position; vRn = normal; vFac = aFac;',
    uniforms: u,
    pars: 'varying vec4 vSurf; varying vec3 vRef, vRn; varying float vFac; uniform sampler2D tKM, tKN, tCM, tCN, tLM, tLN; uniform float uGore, uSeed, uGlow, uStripe; uniform vec3 uCloth[3]; vec3 rN; vec2 rRA; float gSang = 0.0, gEye = 0.0;',
    blocks: {
      // vSurf : x = nature (0 peau, 1 tissu, 2 cuir), y = sang, z = occlusion, w = saleté ; vFac = pièce de vêtement
      color_fragment: `
        vec3 rn = normalize(vRn), bw = triW(rn), p = vRef + uSeed * 0.37; gEye = 0.0; float cl = clamp(vSurf.x, 0.0, 1.0) * (1.0 - clamp(vSurf.x - 1.0, 0.0, 1.0)), le = clamp(vSurf.x - 1.0, 0.0, 1.0), sk = 1.0 - max(cl, le); vec2 ra; vec3 N = vec3(0.0); vec3 c = vec3(0.0); rRA = vec2(0.0); float crust = 0.0;
        vec4 big = texture2D(gNoise, p.xy * 0.9 + p.z * 0.6), mid = texture2D(gNoise, p.zy * 3.7 + p.x * 2.1);
        if (sk > 0.01) { vec4 a = tri(tKM, p * 4.2, bw); N += triN(tKN, p * 4.2, rn, bw, 1.0, ra) * sk; vec3 base = vColor.rgb * a.rgb * 1.55; crust = a.a;
          base = mix(base, base * vec3(0.62, 0.55, 0.78), smoothstep(0.5, 0.75, big.r) * 0.7); base = mix(base, base * vec3(0.78, 0.95, 0.6), smoothstep(0.5, 0.75, big.g) * 0.6);
          float vein = smoothstep(0.035, 0.0, abs(texture2D(gNoise, p.xy * 2.6 + p.z * 1.9).r - 0.5)) * smoothstep(0.35, 0.6, big.b); base *= mix(vec3(1.0), vec3(0.62, 0.58, 0.72), vein * 0.75); c += base * sk; rRA += ra * sk; }
        if (cl > 0.01) { vec4 a = tri(tCM, p * 8.5, bw); N += triN(tCN, p * 8.5, rn, bw, 1.0, ra) * cl; vec3 t = vColor.rgb * uCloth[int(clamp(vFac + 0.5, 0.0, 2.0))]; if (uStripe > 0.5 && vFac > 0.5) { float am = step(0.205, abs(vRef.x)) * step(0.70, vRef.y), q = abs(fract(mix(vRef.y, abs(vRef.x) * 0.66 - vRef.y * 0.7513, am) / 0.092 + (mid.r - 0.5) * 0.10) - 0.5) * 2.0, aa = fwidth(q) + 0.05; t *= mix(vec3(0.115, 0.115, 0.135), vec3(1.0), smoothstep(0.5 - aa, 0.5 + aa, q)); } c += t * a.rgb * 1.25 * cl; rRA += ra * cl; }
        if (le > 0.01) { vec4 a = tri(tLM, p * 3.4, bw); N += triN(tLN, p * 3.4, rn, bw, 1.0, ra) * le; c += vColor.rgb * a.rgb * 1.3 * le; rRA += ra * le; }
        // terre séchée, puis sang : sec et brun sur les bords, encore humide au centre
        float eye = step(vSurf.x, -0.5); if (eye > 0.5) { c = vColor.rgb * (0.8 + 0.3 * mid.r); N = rn; rRA = vec2(vSurf.w, 1.0); }
        float dirt = (1.0 - eye) * clamp(vSurf.w + (big.g - 0.5) * 0.8 + (mid.r - 0.5) * 0.5, 0.0, 1.0); c = mix(c, vec3(0.20, 0.135, 0.09) * (0.6 + mid.g * 0.8), dirt * 0.62);
        float bl = vSurf.y + (big.b - 0.5) * 0.55 * (1.0 - eye) + (mid.g - 0.5) * 0.55 * (1.0 - eye) + uGore * 0.35 * (1.0 - eye), b1 = smoothstep(0.42, 0.62, bl), b2 = smoothstep(0.72, 0.95, bl);
        c = mix(c, mix(vec3(0.085, 0.018, 0.012), vec3(0.15, 0.012, 0.010), b2) * (0.7 + mid.r * 0.6), b1 * 0.93); gSang = b2; rRA.x = mix(mix(rRA.x, 0.6, b1), 0.16, b2); if (gWet > 0.0 && eye < 0.5) { c *= 0.74; rRA.x *= 0.62; gSang = max(gSang, 0.30 * smoothstep(-0.2, 0.8, N.y + mid.g)); }
        diffuseColor.rgb = c * mix(0.55, 1.0, vSurf.z); gEye = eye * smoothstep(0.30, 0.55, vColor.b); rN = normalize(N); texAO = min(rRA.y, 1.0) * vSurf.z;`,
      emissivemap_fragment: 'totalEmissiveRadiance += vColor.rgb * gEye * uGlow + diffuseColor.rgb * vec3(0.030, 0.036, 0.046) * gWet * open(vWp + vec3(0.0, 0.4, 0.0));',
      roughnessmap_fragment: 'float roughnessFactor = clamp(rRA.x, 0.05, 1.0);',
      // passage du repère de repos au repère animé : on applique l'écart de relief à la normale interpolée
      normal_fragment_maps: `{ vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition), r1 = dFdx(vRef), r2 = dFdy(vRef); vec3 e = rN - rn; e -= rn * dot(e, rn);
        float a = dot(r1, r1), b = dot(r1, r2), d = dot(r2, r2), D = a * d - b * b; if (abs(D) > 1e-14) { float u = dot(e, r1), v = dot(e, r2); normal = normalize(normal + clamp(dp1 * ((d * u - b * v) / D) + dp2 * ((a * v - b * u) / D), -1.5, 1.5)); } }`,
      lights_physical_fragment: '@\n#ifdef USE_CLEARCOAT\n material.clearcoat = gSang;\n#endif',
    },
  });
}

export function makeMaterials(T, quality, nest) {
  const M = {}, S = (n, t, o, x) => M[n] = solid(n, T[t], o, x);
  S('wood', 'wood'); S('painted', 'wood', {}, { paint: true }); S('timber', 'timber'); S('shingle', 'shingle', {}, { dusty: 0.6 }); S('adobe', 'adobe'); S('brick', 'brick');
  S('iron', 'iron', {}, { metal: true, dusty: 0.5 }); S('tin', 'tin', {}, { metal: true, dusty: 0.6 }); S('cloth', 'cloth', { side: THREE.DoubleSide }, { dusty: 0.6, thin: '0.7' }); S('leather', 'leather'); S('straw', 'straw', {}, { dusty: 0.3 }); S('dirtm', 'dirt', {}, { dusty: 0 }); S('rubble', 'rubble', {}, { dusty: 0 }); S('stone', 'rock');
  if (T.ashlar) { S('ashlar', 'ashlar'); S('plaster', 'plaster', {}, { dusty: 0.35 }); S('flags', 'flags', {}, { dusty: 0.15 }); }
  M.rock = rock('roche', T, nest); M.ground = ground(T, quality !== 'low');
  M.plain = plain('uni'); M.bone = plain('os', { roughness: 0.65 }, { dusty: 0.4 }); M.brass = plain('laiton', { metalness: 0.9, roughness: 0.34 }, { dusty: 0.35 }); M.plant = plain('plante', { roughness: 0.75, side: THREE.DoubleSide, defines: { TRANSLUCIDE: '0.5' } }, { dusty: 0.35 });
  M.glass = plain('verre', { metalness: 0.1, roughness: 0.12, color: 0x8a8f8a }, { dusty: 0.7 }); M.bottle = plain('bouteille', { metalness: 0.0, roughness: 0.08 }, { dusty: 0.3 });
  M.vitrail = plain('vitrail', { roughness: 0.15 }, { dusty: 0.3 }); { const p = M.vitrail.onBeforeCompile; M.vitrail.onBeforeCompile = (s, r) => { p(s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vColor.rgb * 5.0 * vec3(1.0, 0.72, 0.5) * (0.35 + texture2D(gNoise, vWp.zy * 1.3).g * 0.9);'); }; M.vitrail.customProgramCacheKey = () => 'vitrail'; }
  M.mirror = plain('miroir', { metalness: 1, roughness: 0.06 }, { dusty: 0.6 });
  M.char = plain('charbon', { roughness: 0.85, color: 0x1a1614 }, { dusty: 0.25 });
  S('flesh', 'flesh', {}, { dusty: 0 }); M.heart = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 1, clearcoat: 0.7, clearcoatRoughness: 0.25 }); M.heart.name = 'coeur';
  patch(M.heart, 'coeur', { TEXAO: 1 }, { uniforms: { tFM: { value: T.flesh.map }, tFN: { value: T.flesh.nra } }, vert: 'varying vec3 vRef;\n', vertBody: 'vRef = position;', pars: 'varying vec3 vRef; uniform sampler2D tFM, tFN; vec3 rN; vec2 rRA; float gV;', blocks: { color_fragment: 'vec3 n0 = normalize(vWn), bw = triW(n0); vec4 cF = tri(tFM, vRef * 0.55, bw); rN = triN(tFN, vRef * 0.55, n0, bw, 1.3, rRA); diffuseColor.rgb = cF.rgb; gV = cF.a; texAO = rRA.y;', roughnessmap_fragment: 'float roughnessFactor = clamp(rRA.x, 0.08, 1.0);', normal_fragment_maps: 'normal = toView(rN);', emissivemap_fragment: 'totalEmissiveRadiance += vec3(1.1, 0.07, 0.02) * (0.10 + 0.9 * gPulse) * (0.25 + gV * 1.2) * (0.4 + 0.6 * pow(1.0 - abs(dot(normalize(vWn), normalize(cameraPosition - vWp))), 2.0));' } });
  // lampes et braises
  M.flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 6.2, 1.7) }); M.flame.name = 'flamme';
  M.ember = new THREE.MeshStandardMaterial({ color: 0x080605, roughness: 1, emissive: 0xff3a08, emissiveIntensity: 1 }); M.ember.name = 'braise';
  patch(M.ember, 'ember', {}, { blocks: { emissivemap_fragment: '{ vec4 a = texture2D(gNoise, vWp.xz * 0.8 + vWp.y * 0.9), b = texture2D(gNoise, vWp.zy * 2.3 + gTime * 0.02); float e = smoothstep(0.5, 0.78, a.r * 0.55 + b.g * 0.5 + 0.05 * sin(gTime * 2.0 + a.b * 20.0)); totalEmissiveRadiance *= e * e * 5.0; }' } });
  { const C = { tag: '0.5', dusty: 0.3 }; S('hat', 'cloth', { side: THREE.DoubleSide }, C); S('gorewood', 'timber', {}, C); S('goresteel', 'iron', {}, { ...C, metal: true }); M.gore = plain('moignon', { roughness: 0.22 }, { tag: '0.5', dusty: 0 }); }
  // armes et mains (étiquette 0 : solidaires de l'écran)
  const V = { tag: '0.0', dusty: 0 };
  S('gunsteel', 'steel', { metalness: 1 }, V); S('walnut', 'walnut', {}, V); S('glove', 'leather', {}, V); S('sleeve', 'cloth', {}, V);
  M.hands = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 'mains', { TEXAO: 1, TAG: '0.0', FILL: '1.25' }, { uniforms: { tLM: { value: T.leather.map }, tLN: { value: T.leather.nra }, tCM: { value: T.cloth.map }, tCN: { value: T.cloth.nra } }, vert: 'attribute float aLayer; varying float vLay; varying vec3 vRef, vRn;\n', vertBody: 'vRef = position; vRn = normal; vLay = aLayer;', pars: 'varying float vLay; varying vec3 vRef, vRn; uniform sampler2D tLM, tLN, tCM, tCN; vec3 rN; vec2 rRA;',
    blocks: { color_fragment: 'vec3 n0 = normalize(vRn), bw = triW(n0); vec2 r2; float k = smoothstep(0.4, 0.6, vLay); vec4 a = mix(vec4(0.30), tri(tLM, vRef * 9.0, bw), 0.5), b = tri(tCM, vRef * 7.0, bw); vec3 na = triN(tLN, vRef * 9.0, n0, bw, 0.55, rRA), nb = triN(tCN, vRef * 7.0, n0, bw, 1.0, r2); rN = normalize(mix(na, nb, k)); rRA = mix(rRA, r2, k); diffuseColor.rgb = vColor.rgb * mix(a.rgb * 2.1, b.rgb * 1.5, k); texAO = rRA.y;', roughnessmap_fragment: 'float roughnessFactor = clamp(rRA.x, 0.05, 1.0);',
      normal_fragment_maps: `{ vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition), r1 = dFdx(vRef), r2 = dFdy(vRef); vec3 e = rN - n0; e -= n0 * dot(e, n0); float a = dot(r1, r1), b = dot(r1, r2), d = dot(r2, r2), D = a * d - b * b; if (abs(D) > 1e-18) { float u = dot(e, r1), v = dot(e, r2); normal = normalize(normal + clamp(dp1 * ((d * u - b * v) / D) + dp2 * ((a * v - b * u) / D), -1.5, 1.5)); } }` } });
  M.gunbrass = plain('laiton arme', { metalness: 1, roughness: 0.3 }, V); M.gunplain = plain('uni arme', { roughness: 0.6 }, V);
  M.gunglow = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.4, 1.4) }); M.gunglow.defines = { TAG: '0.0' };
  M.water = plain('eau', { color: 0x0b0d0c, roughness: 0.04, metalness: 0.0 }, { dusty: 0 });
  return M;
}
/** Attribue une matière quelconque aux uniformes partagés (panneaux peints, etc.). */
export const adopt = (m, key, x = {}) => patch(m, key, x.defs || {}, x);
