// Éclairage partagé par toutes les matières : ombres en cascade, dizaines de lampes, projecteurs, ombres des nuages, pluie.
import * as THREE from 'three';
import { WORLD } from './layout.js';

const V3 = () => new THREE.Vector3(), C = () => new THREE.Color(0);
/** Uniformes communs à toutes les matières (même objet partagé). */
export const G = {
  gGrid: { value: null }, gLights: { value: null }, gNight: { value: 0 }, gWet: { value: 0 }, gTime: { value: 0 }, gFrame: { value: 0 }, gFlash: { value: 0 },
  gCloud: { value: null }, gCloudOff: { value: new THREE.Vector2() }, gCloudAmt: { value: 0 }, gSunDir: { value: V3() }, gSunCol: { value: C() },
  gSpotPos: { value: [V3(), V3()] }, gSpotDir: { value: [V3(), V3()] }, gSpotCol: { value: [C(), C()] }, gSpotCos: { value: [new THREE.Vector2(0.99, 0.999), new THREE.Vector2(0.962, 0.985)] },
  gWake: { value: new THREE.Vector4() }, gWakeK: { value: 0 },   // sillage de l'hydravion : x, z, direction ; force
  gWash: { value: new THREE.Vector4(0, 0, 0, 0) },           // souffle du rotor : x, sol, z, force
};
const CELL = 2, GW = (WORLD.x1 - WORLD.x0) / CELL, GH = (WORLD.z1 - WORLD.z0) / CELL;

/** Déclarations et fonctions réutilisables (matières, océan, volumes). */
export const LIGHT_GLSL = `
  uniform sampler2D gGrid, gLights, gCloud; uniform float gNight, gWet, gTime, gFrame, gFlash, gCloudAmt; uniform vec2 gCloudOff;
  uniform vec3 gSunDir, gSunCol, gSpotPos[2], gSpotDir[2], gSpotCol[2]; uniform vec2 gSpotCos[2]; uniform vec4 gWash, gWake; uniform float gWakeK;
  float cloudShadow(vec3 w){
    vec2 p = (w.xz + gSunDir.xz / max(gSunDir.y, 0.25) * (600.0 - w.y)) / 1500.0 + gCloudOff;
    return 1.0 - gCloudAmt * smoothstep(0.5, 0.68, textureLod(gCloud, p, 0.0).r * 0.75 + textureLod(gCloud, p * 3.1 + 0.3, 0.0).r * 0.25);
  }
  ivec4 lampsAt(vec3 w){
    vec2 c = (w.xz - vec2(${WORLD.x0.toFixed(1)}, ${WORLD.z0.toFixed(1)})) / ${CELL.toFixed(1)};
    if (c.x < 0.0 || c.y < 0.0 || c.x >= ${GW.toFixed(1)} || c.y >= ${GH.toFixed(1)}) return ivec4(0);
    return ivec4(texelFetch(gGrid, ivec2(c), 0) * 255.0 + 0.5);
  }
  /** Lampe n : renvoie la couleur reçue et le vecteur vers la lampe. */
  vec3 lamp(int n, vec3 w, out vec3 L){
    vec4 a = texelFetch(gLights, ivec2(n - 1, 0), 0); L = a.xyz - w;
    float d2 = dot(L, L), f = max(0.0, 1.0 - d2 / (a.w * a.w));
    return texelFetch(gLights, ivec2(n - 1, 1), 0).rgb * gNight * f * f / (d2 + 0.25);
  }
  /** Projecteur i : 0 = phare (double faisceau), 1 = hélicoptère. */
  vec3 spot(int i, vec3 w, out vec3 L){
    L = gSpotPos[i] - w; float d2 = dot(L, L), c = dot(-L, gSpotDir[i]) / sqrt(d2); if (i == 0) c = abs(c);
    return gSpotCol[i] * smoothstep(gSpotCos[i].x, gSpotCos[i].y, c) / (d2 + (i == 0 ? 400.0 : 30.0));
  }`;

const K = THREE.ShaderChunk;
K.lights_pars_begin = LIGHT_GLSL + K.lights_pars_begin;
K.shadowmap_pars_fragment = K.shadowmap_pars_fragment.replaceAll('interleavedGradientNoise( gl_FragCoord.xy )', 'interleavedGradientNoise( gl_FragCoord.xy + gFrame * 5.588 )');
// la boucle des lumières directionnelles devient : un soleil, deux cascades d'ombre (0 = proche, 1 = île entière)
{
  const a = K.lights_fragment_begin.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), b = K.lights_fragment_begin.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  if (a < 0 || b < a) throw new Error('version de three.js inattendue : lights_fragment_begin');
  K.lights_fragment_begin = K.lights_fragment_begin.slice(0, a) + `
#if defined( RE_Direct )
  vec3 wPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
  #if NUM_DIR_LIGHTS > 0
  {
    float lit = 1.0;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
    if ( receiveShadow ) {
      vec2 e = abs( vDirectionalShadowCoord[ 0 ].xy - 0.5 ); float k = smoothstep( 0.42, 0.49, max( e.x, e.y ) );
      if ( k < 1.0 ) lit = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, 1.0, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
      if ( k > 0.0 ) lit = mix( lit, getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, 1.0, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] ), k );
    }
    #endif
    directLight.visible = true; directLight.direction = directionalLights[ 0 ].direction;
    directLight.color = directionalLights[ 0 ].color * lit * cloudShadow( wPos );
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    #ifdef FEUILLAGE
      // lumière qui traverse les feuilles
      float back = pow( saturate( dot( geometryViewDir, - directLight.direction ) ), 3.0 ) * 1.4 + saturate( - dot( geometryNormal, directLight.direction ) ) * 0.55;
      reflectedLight.directDiffuse += directLight.color * material.diffuseColor * vec3( 1.15, 1.2, 0.5 ) * back * RECIPROCAL_PI;
    #endif
  }
  #endif
  if ( gNight > 0.0 ) {
    ivec4 ids = lampsAt( wPos ); vec3 L;
    for ( int i = 0; i < 4; i ++ ) {
      if ( ids[ i ] == 0 ) break;
      directLight.color = lamp( ids[ i ], wPos, L );
      if ( directLight.color.r > 0.0 ) { directLight.direction = normalize( ( viewMatrix * vec4( L, 0.0 ) ).xyz ); RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
    }
  }
  for ( int i = 0; i < 2; i ++ ) if ( gSpotCol[ i ].r > 0.0 ) {
    vec3 L; directLight.color = spot( i, wPos, L );
    if ( directLight.color.r > 0.0 ) { directLight.direction = normalize( ( viewMatrix * vec4( L, 0.0 ) ).xyz ); RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
  }
#endif
` + K.lights_fragment_begin.slice(b);
}
K.lights_fragment_begin = K.lights_fragment_begin.replace('vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );', 'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor ) + vec3( 0.75, 0.85, 1.0 ) * gFlash * ( 0.6 + 0.4 * geometryNormal.y );');
// surfaces mouillées par la pluie
K.lights_physical_fragment = `
  #ifndef SEC
  if ( gWet > 0.0 ) {
    float w = gWet * ( 0.3 + 0.7 * saturate( dot( normal, ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) ) );
    roughnessFactor = mix( roughnessFactor, roughnessFactor * 0.42, w ); diffuseColor.rgb *= mix( 1.0, 0.6, w * ( 1.0 - metalnessFactor ) );
  }
  #endif
` + K.lights_physical_fragment;
// l'alpha des objets mobiles sert de marqueur à l'anticrénelage temporel (voir pipeline.js)
K.opaque_fragment += '\n#ifdef MASQUE\n  gl_FragColor.a = MASQUE;\n#endif\n';

/** Branche les uniformes communs sur chaque matière standard de la scène. */
export function enhance(root) {
  root.traverse(o => {
    for (const m of o.material ? [o.material].flat() : []) {
      if (!m.isMeshStandardMaterial || m.userData.lit) continue;
      m.userData.lit = true;
      const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.onBeforeCompile = (s, r) => { prev.call(m, s, r); Object.assign(s.uniforms, G); };
      m.customProgramCacheKey = () => key; m.needsUpdate = true;
    }
  });
}
export function define(m, name, value = '') { m.defines = { ...m.defines, [name]: value }; return m; }

// ------------------------------------------------------------- lampes fixes
export const LAMPS = [];
/** Ajoute une lampe (couleur, puissance, portée en mètres). */
export function addLamp(x, y, z, color = 0xffb060, power = 14, reach = 13) {
  if (LAMPS.length >= 255) return;
  const c = new THREE.Color(color).multiplyScalar(power); LAMPS.push({ x, y, z, r: c.r, g: c.g, b: c.b, power, reach });
}
/** Chaque case de 2 m retient ses quatre lampes les plus fortes : le coût ne dépend plus du nombre de lampes. */
export function bakeLamps() {
  LAMPS.sort((a, b) => b.power - a.power);
  const grid = new Uint8Array(GW * GH * 4), data = new Float32Array(256 * 2 * 4);
  LAMPS.forEach((l, i) => { data.set([l.x, l.y, l.z, l.reach], i * 4); data.set([l.r, l.g, l.b, 1], (256 + i) * 4); });
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const x = WORLD.x0 + (i + 0.5) * CELL, z = WORLD.z0 + (j + 0.5) * CELL, best = [];
    LAMPS.forEach((l, n) => { const d2 = (l.x - x) ** 2 + (l.z - z) ** 2, f = 1 - d2 / (l.reach + 1.5) ** 2; if (f > 0) best.push([l.power * f * f / (d2 + 4), n + 1]); });
    best.sort((a, b) => b[0] - a[0]); for (let k = 0; k < Math.min(4, best.length); k++) grid[(j * GW + i) * 4 + k] = best[k][1];
  }
  const g = new THREE.DataTexture(grid, GW, GH), d = new THREE.DataTexture(data, 256, 2, THREE.RGBAFormat, THREE.FloatType);
  g.needsUpdate = d.needsUpdate = true; G.gGrid.value = g; G.gLights.value = d;
}
