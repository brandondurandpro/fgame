// Textures, uniformes partagés et matières « rien n'est propre » : métal rouillé et boueux, bois usé, vitres sales.
import * as THREE from 'three';
import { hasard } from './outils.js';
import { TOUR, BASSIN } from './plan.js';

const vide3 = (...v) => { const t = new THREE.Data3DTexture(new Uint8Array(v), 1, 1, 1); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
const V3 = (x = 0, y = x, z = x) => ({ value: new THREE.Vector3(x, y, z) });
/** Uniformes communs à toutes les matières. gVol* : lumière précalculée de la maison et du bunker ; gVolCam : ombre douce du pick-up. */
export const G = {
  gTemps: { value: 0 }, gImage: { value: 0 }, gBruit: { value: null }, gDetail: { value: null }, gPieds: V3(0, -999, 0),
  gVolA: { value: vide3(255, 128, 191, 128) }, gVolB: { value: vide3(0, 0, 0, 0) }, gVolC: { value: vide3(128, 128, 128, 255) }, gVolCam: { value: vide3(255, 128, 191, 128) },
  gRep: { value: new THREE.Matrix4() }, gRepCam: { value: new THREE.Matrix4() }, gCamN: { value: new THREE.Matrix3() }, gVmin: V3(0, -999, 0), gVinv: V3(1), gWmin: V3(0, -999, 0), gWinv: V3(1), gVz: { value: new THREE.Vector4(1, 0, 0, 0) }, gCamMin: V3(-1.7, -0.35, -3.1), gCamInv: V3(1 / 3.4, 1 / 2.8, 1 / 6.2), gVolOn: { value: 0 }, gCine: { value: 1 },
};

// ---------------------------------------------------------------- chargement
const taille = () => finesse;
let finesse = 2048, aniso = 8, rendu = null;
export function reglerTextures(r, taille, a) { rendu = r; finesse = taille; aniso = a; }
export async function image(url, { srvb = false, taille = finesse, retourner = true } = {}) {
  const l = new THREE.ImageBitmapLoader(); l.setOptions({ imageOrientation: retourner ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(taille < 2048 ? { resizeWidth: taille, resizeHeight: taille, resizeQuality: 'high' } : {}) });
  const t = new THREE.Texture(await l.loadAsync(url)); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srvb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
const HD = n => `../assets/hd/textures/${n}/`;
/** ville : charge aussi les façades et les décors de l'immeuble. */
export async function chargerTextures(avance, ville = true) {
  const T = {}, L = [
    ['boueSeche', 'brown_mud_dry', 'd'], ['rouille', 'rusty_metal_04', 'd'], ['rouilleFine', 'rust_coarse_01', 'd'], ['ecaille', 'wood_peeling_paint_weathered'], ['bois', 'rough_wood'], ['brique', 'red_brick_03'],
    ['beton', 'concrete_layers_02'], ['betonSale', 'dirty_concrete', 'd'], ['papier', 'decrepit_wallpaper'],
  ], FACADES = ['worn_plaster_wall', 'damaged_plaster', 'brick_wall_10', 'concrete_pavement', 'cracked_concrete'], DECO = ['floor_tiles_06', 'long_white_tiles', 'square_tiles_03', 'dirty_carpet', 'velour_velvet', 'dry_ground_01', 'red_sand', 'herringbone_parquet', 'interior_tiles'].map(f => `../assets/textures/${f}/`).concat(HD('worn_plaster_wall')), SOL = ['brown_mud_03', 'brown_mud_dry', 'brown_mud_rocks_01', 'withered_grass'];
  let n = 0; const total = L.reduce((s, l) => s + (l[2] ? 1 : 2), 0) + 9 + (ville ? 30 : 0), un = p => p.then(t => { avance(++n / total); return t; });
  await Promise.all([...L.flatMap(([k, f, seul]) => [un(image(HD(f) + 'diff.jpg', { srvb: true })).then(t => T[k] = t), ...(seul ? [] : [un(image(HD(f) + 'nor.jpg')).then(t => T[k + 'N'] = t)])]),
    pile([...SOL, 'forest_floor'].map(f => HD(f) + 'diff.jpg'), true, un).then(t => T.sol = t), pile(SOL.map(f => HD(f) + 'nor.jpg'), false, un).then(t => T.solN = t), ...(ville ? [pile(FACADES.map(f => HD(f) + 'diff.jpg'), true, un, 1024).then(t => T.facade = t), pile(FACADES.map(f => HD(f) + 'nor.jpg'), false, un, 1024).then(t => T.facadeN = t), pile(DECO.map(f => f + 'diff.jpg'), true, un, 1024).then(t => T.deco = t), pile(DECO.map(f => f + 'nor.jpg'), false, un, 1024).then(t => T.decoN = t)] : [])]);
  G.gBruit.value = bruitRepetable(); G.gDetail.value = details(); return T;
}
/** Tableau de textures (une seule unité de texture pour toutes les couches). */
async function pile(urls, srvb, un, finesse = taille()) {
  const gl = rendu.getContext(), l = new THREE.ImageBitmapLoader(); l.setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(finesse < 2048 ? { resizeWidth: finesse, resizeHeight: finesse, resizeQuality: 'high' } : {}) });
  const im = await Promise.all(urls.map(u => un(l.loadAsync(u)))), N = im[0].width, tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(N) + 1, srvb ? gl.SRGB8_ALPHA8 : gl.RGBA8, N, N, im.length); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); im.forEach((b, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, N, N, 1, gl.RGBA, gl.UNSIGNED_BYTE, b)); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D_ARRAY, e.TEXTURE_MAX_ANISOTROPY_EXT, aniso);
  rendu.resetState(); return new THREE.ExternalTexture(tex);
}

/** Quatre bruits fractals répétables dans une texture RGBA. */
function bruitRepetable(N = 512) {
  const d = new Uint8Array(N * N * 4), r = hasard(11);
  for (let c = 0; c < 4; c++) {
    const f = new Float32Array(N * N), base = [4, 5, 8, 32][c], oct = [6, 6, 5, 3][c]; let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++, amp *= 0.55) {
      const p = base << o; if (p > N) break; tot += amp; const g = Float32Array.from({ length: p * p }, r), k = p / N;
      for (let y = 0; y < N; y++) { const v = y * k, j = Math.floor(v), b = v - j, B = b * b * (3 - 2 * b), j0 = j * p, j1 = (j + 1) % p * p; for (let x = 0; x < N; x++) { const u = x * k, i = Math.floor(u), a = u - i, A = a * a * (3 - 2 * a), i1 = (i + 1) % p; let w = (g[j0 + i] * (1 - A) + g[j0 + i1] * A) * (1 - B) + (g[j1 + i] * (1 - A) + g[j1 + i1] * A) * B; if (c === 2) w = 1 - Math.abs(w * 2 - 1); f[y * N + x] += w * amp; } }
    }
    let m = 0, s = 0; for (const x of f) m += x; m /= f.length; for (const x of f) s += (x - m) ** 2; s = Math.sqrt(s / f.length);
    for (let i = 0; i < f.length; i++) d[i * 4 + c] = Math.min(255, Math.max(0, 127.5 + (f[i] - m) / s * 52));
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** R : éclaboussures (cœur 1, bord 0) ; G : rayures ; B : coulures verticales. */
function details(N = 1024) {
  const r = hasard(5), toile = f => { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); f(g); return g.getImageData(0, 0, N, N).data; };
  const boucle = (x, y, m, f) => { for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) { const X = x + i * N, Y = y + j * N; if (X > -m && X < N + m && Y > -m && Y < N + m) f(X, Y); } };
  const R = toile(g => { g.globalCompositeOperation = 'lighten'; const goutte = (x, y, a, e, v, o) => boucle(x, y, a * e + 2, (X, Y) => { g.save(); g.translate(X, Y); g.rotate(o); g.scale(e, 1); const k = g.createRadialGradient(0, 0, 0, 0, 0, a); k.addColorStop(0, `rgb(${v},${v},${v})`); k.addColorStop(0.7, `rgb(${v * 0.7 | 0},${v * 0.7 | 0},${v * 0.7 | 0})`); k.addColorStop(1, '#000'); g.fillStyle = k; g.beginPath(); g.arc(0, 0, a, 0, 7); g.fill(); g.restore(); }); for (let i = 0; i < 5200; i++) goutte(r() * N, r() * N, 0.8 + r() ** 5 * 12, 1 + r() * r() * 1.6, 60 + r() * 195 | 0, r() * 6.3); for (let k = 0; k < 26; k++) { const x = r() * N, y = r() * N, o = r() * 6.3; for (let i = 0; i < 60; i++) { const d = r() ** 0.6 * 120, a = o + r.pm(0.5); goutte(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.8 + r() ** 3 * 6, 1 + r() * 2, 120 + r() * 135 | 0, a); } } });
  const S = toile(g => { g.lineCap = 'round'; for (let i = 0; i < 420; i++) { const x = r() * N, y = r() * N, a = r() < 0.6 ? r.pm(0.35) : r() * 3.14, l = 12 + r() ** 3 * 380, b = r.pm(l * 0.08), v = 60 + r() * 195 | 0; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 0.6 + r() ** 4 * 2.2; boucle(x, y, l, (X, Y) => { g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(a) * l / 2 - b, Y + Math.sin(a) * l / 2 + b, X + Math.cos(a) * l, Y + Math.sin(a) * l); g.stroke(); }); } });
  const C = toile(g => { g.globalCompositeOperation = 'lighten'; for (let i = 0; i < 500; i++) { const x = r() * N, y = r() * N, l = 60 + r() ** 2 * 420, w = 1 + r() ** 2 * 9, v = 50 + r() * 190 | 0; boucle(x, y, l, (X, Y) => { const k = g.createLinearGradient(0, Y, 0, Y + l); k.addColorStop(0, `rgb(${v},${v},${v})`); k.addColorStop(1, '#000'); g.fillStyle = k; g.fillRect(X, Y, w, l); }); } });
  const d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4, j = ((N - 1 - y) * N + x) * 4; d[i] = R[j]; d[i + 1] = S[j]; d[i + 2] = C[j]; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
}

// ---------------------------------------------------------------- morceaux de shader
export const COMMUN = /* glsl */`#define FERME
uniform float gTemps, gVolOn, gCine; uniform vec3 gPieds; uniform sampler2D gBruit, gDetail; uniform highp sampler3D gVolA, gVolCam; uniform mat4 gRep, gRepCam; uniform mat3 gCamN; uniform vec3 gVmin, gVinv, gWmin, gWinv, gCamMin, gCamInv; uniform vec4 gVz;
#ifndef SANS_LAMPES
uniform highp sampler3D gVolB, gVolC;
#endif
/* coordonnées dans les volumes de lumière (maison au-dessus, bunker en dessous) ; w = poids */
vec4 lieu(vec3 pw, vec3 n) {
  vec3 p = (gRep * vec4(pw, 1.0)).xyz + mat3(gRep) * n * 0.19;
  if (p.y < -0.2) { vec3 b = (p - gWmin) * gWinv; if (b.x > 0.0 && b.x < 1.0 && b.z > 0.0 && b.z < 1.0) return vec4(b.x, clamp(b.y, 0.0, 1.0), clamp(gVz.x + b.z * (1.0 - gVz.x), gVz.x + gVz.w, 1.0 - gVz.w), gVolOn); return vec4(0.0); }
  vec3 a = (p - gVmin) * gVinv, f = min(a, 1.0 - a); return vec4(a.xy, clamp(a.z * gVz.x, gVz.w, gVz.x - gVz.w), smoothstep(0.0, 0.05, min(f.x, min(f.y + 0.05, f.z))) * gVolOn);
}
/* visibilité du ciel : x = part visible, yzw = direction moyenne */
vec4 lireCiel(highp sampler3D t, vec3 u, float w) { vec4 c = textureLod(t, u, 0.0); c.yzw = c.yzw * 2.0 - 1.0; return mix(vec4(1.0, 0.0, 0.5, 0.0), c, w); }
float ouverture(vec4 v, vec3 d) { float e = max(0.5 * v.x + dot(v.yzw, d), 0.0), o = 0.5 + 0.5 * d.y; return clamp(mix(v.x, e / max(o, 0.2), smoothstep(0.05, 0.45, o)), 0.0, 1.0); }
/* profondeur à l'intérieur de la maison ou du bunker, en mètres */
float dedans(vec3 pw) { if (pw.x > 150.0) return 0.0; vec3 p = (gRep * vec4(pw, 1.0)).xyz; if (p.y < -0.3) return 1.0; vec2 q = min(vec2(4.24 - abs(p.x), min(-0.07 - p.z, p.z + 6.13)), 1.0); return max(min(q.x, q.y), 0.0); }
vec4 tri(sampler2D t, vec3 p, vec3 w, vec3 dx, vec3 dy) { vec4 c = vec4(0.0); if (w.x > 0.02) c += textureGrad(t, p.zy, dx.zy, dy.zy) * w.x; if (w.y > 0.02) c += textureGrad(t, p.xz, dx.xz, dy.xz) * w.y; if (w.z > 0.02) c += textureGrad(t, p.xy, dx.xy, dy.xy) * w.z; return c / max((w.x > 0.02 ? w.x : 0.0) + (w.y > 0.02 ? w.y : 0.0) + (w.z > 0.02 ? w.z : 0.0), 1e-3); }
vec3 relief(vec3 vp, vec3 n, float h, float face) { vec3 a = dFdx(vp), b = dFdy(vp), r1 = cross(b, n), r2 = cross(n, a); float d = dot(a, r1) * face; vec3 g = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(d) * n - g); }
mat3 repere(vec3 p, vec3 n, vec2 uv) { vec3 a = dFdx(p), b = dFdy(p); vec2 c = dFdx(uv), d = dFdy(uv); vec3 q = cross(b, n), r = cross(n, a), T = q * c.x + r * d.x, B = q * c.y + r * d.y; float m = max(dot(T, T), dot(B, B)); return mat3(T * (m == 0.0 ? 0.0 : inversesqrt(m)), B * (m == 0.0 ? 0.0 : inversesqrt(m)), n); }
`;
const SOMMET_DECL = 'varying vec3 vPw, vPo, vNo;\n', FRAG_DECL = 'varying vec3 vPw, vPo, vNo;\n' + COMMUN;
const SOMMET_FIN = `vPo = transformed; vNo = objectNormal; { vec4 q = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
q = instanceMatrix * q; vPo = q.xyz; vNo = mat3(instanceMatrix) * objectNormal;
#endif
vPw = (modelMatrix * q).xyz; }`;
const AMBIANCE = /* glsl */`{
  vec3 nG = normalize((vec4(nonPerturbedNormal, 0.0) * viewMatrix).xyz), nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz), rW = (vec4(reflect(-geometryViewDir, normal), 0.0) * viewMatrix).xyz, rM = normalize(mix(rW, nW, material.roughness * material.roughness));
  vec4 ou = lieu(vPw, nG), v = vec4(1.0, 0.0, 0.5, 0.0); if (ou.w > 0.0) v = lireCiel(gVolA, ou.xyz, ou.w); mat3 R = mat3(gRep); float o = ouverture(v, R * nW), s = ouverture(v, R * rM);
  vec3 c = ((gRepCam * vec4(vPw + nG * 0.06, 1.0)).xyz - gCamMin) * gCamInv, f = min(c, 1.0 - c); float k = smoothstep(0.0, 0.07, min(f.x, min(f.y + 0.07, f.z))) * gVolOn; if (k > 0.0) { v = lireCiel(gVolCam, c, k); o *= ouverture(v, gCamN * nW); s *= ouverture(v, gCamN * rM); }
  vec2 dp = vPw.xz - gPieds.xz; o *= 1.0 - 0.62 * exp(-dot(dp, dp) * 9.0) * smoothstep(0.35, 0.0, abs(vPw.y - gPieds.y)) * smoothstep(0.2, 0.8, nG.y);
  vec3 al = clamp(material.diffuseContribution, 0.0, 0.85); reflectedLight.indirectDiffuse *= mix(vec3(o), pow(vec3(o), 1.0 - 0.45 * al), 1.0); reflectedLight.indirectSpecular *= s * mix(1.0, o, 0.35);
#ifndef SANS_LAMPES
  if (ou.w > 0.0) {
    vec3 B = textureLod(gVolB, ou.xyz, 0.0).rgb * ou.w; if (vPw.x > 296.0 && vPw.x < 316.0 && vPw.z > -29.0 && vPw.z < -14.7 && vPw.y > 9.0 && vPw.y < 13.2) B *= gCine; vec3 D = textureLod(gVolC, ou.xyz, 0.0).xyz * 2.0 - 1.0; float r = min(length(D), 0.98); vec3 dl = normalize((D / max(r, 1e-3)) * R);
    float q = 0.5 + 0.5 * dot(dl, nW), p = 1.0 + 2.0 * r, a = (1.0 - r) / (1.0 + r); reflectedLight.indirectDiffuse += B * (a + (1.0 - a) * (p + 1.0) * pow(q, p)) * material.diffuseContribution;
    PhysicalMaterial m = material; m.roughness = max(m.roughness, 0.30); reflectedLight.directSpecular += B * 12.566 * r * r * clamp(dot(normal, (viewMatrix * vec4(dl, 0.0)).xyz), 0.0, 1.0) * BRDF_GGX((viewMatrix * vec4(dl, 0.0)).xyz, geometryViewDir, normal, m);
    reflectedLight.indirectSpecular += B * (material.specularColorBlended * material.dfg.x + material.dfg.y) * (1.0 - 0.5 * r);
  }
#endif
}`;
// le soleil n'entre pas sous terre, et le grain des ombres change à chaque image
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace('getSunLightInfo( sunLight, directLight );', 'getSunLightInfo( sunLight, directLight );\n#ifdef FERME\ndirectLight.color *= smoothstep(-0.7, -0.35, vPw.y);\n#endif\n');
THREE.ShaderChunk.shadowmap_pars_fragment = 'uniform float gImage;\n' + THREE.ShaderChunk.shadowmap_pars_fragment.replaceAll('interleavedGradientNoise( gl_FragCoord.xy )', 'interleavedGradientNoise( gl_FragCoord.xy + gImage * 5.588238 )');

/** Branche une matière standard sur l'éclairage de la scène, avec du GLSL propre à la surface. marque : corps mobile suivi par la reconstruction d'image. */
export function equiper(mat, { nom = 'simple', decl = '', sommetDecl = '', sommet = '', carte = '', surface = '', fin = '', uniforms = {}, lampes = true } = {}) {
  mat.userData.recette = { nom, decl, sommetDecl, sommet, carte, surface, fin, uniforms, lampes }; const marque = mat.userData.marque;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SOMMET_DECL + sommetDecl).replace('#include <project_vertex>', sommet + '\n#include <project_vertex>\n' + SOMMET_FIN);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + (lampes ? '' : '#define SANS_LAMPES\n') + FRAG_DECL + decl).replace('#include <map_fragment>', '#include <map_fragment>\n' + carte).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + surface).replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + AMBIANCE).replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + fin + (marque && !mat.transparent ? `\ngl_FragColor.a = ${marque.toFixed(2)};` : ''));
  };
  mat.customProgramCacheKey = () => `ferme-${nom}-${marque || 0}`; return mat;
}
/** Copie d'une matière pour un corps mobile : 0.30 le pick-up, 0.60 le personnage. */
export function marquer(mat, marque) { const m = mat.clone(); const r = mat.userData.recette; m.userData = { marque }; return equiper(m, r); }

const LOT_V = 'attribute vec4 aU, aL; varying vec4 vU, vL;\n', LOT_S = 'vU = aU; vL = aL;', LOT_F = 'varying vec4 vU, vL;\n';

export function creerMatieres(T) {
  const M = {}, u = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));

  // ---- métal : peinture passée, éclats, rouille, coulures, poussière et boue
  const metal = (nom, { boueBas = 0.3, boueHaut = 1.15, roues = false, echelle = 1, rouille = 0 } = {}) => equiper(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0 }), {
    nom: 'metal-' + nom, sommetDecl: LOT_V, sommet: LOT_S, decl: LOT_F + 'uniform sampler2D tRouille, tRouilleFine, tBoue; uniform vec2 uBoue; uniform float uRouille;', uniforms: u({ uRouille: rouille,  tRouille: T.rouille, tRouilleFine: T.rouilleFine, tBoue: T.boueSeche, uBoue: new THREE.Vector2(boueBas, boueHaut) }),
    surface: /* glsl */`{
      vec3 p = vPo * ${echelle.toFixed(2)}, q = abs(normalize(vNo)); q *= q; q *= q; vec3 w = q / (q.x + q.y + q.z), dx = dFdx(p), dy = dFdy(p); p += vU.z * 3.7; float yy = vPo.y;
      #define TR(t, s) tri(t, p * (s), w, dx * (s), dy * (s))
      vec4 n1 = TR(gBruit, 0.31), n2 = TR(gBruit, 1.37), n3 = TR(gBruit, 5.3), dt = TR(gDetail, 1.05), dt2 = TR(gDetail, 2.7);
      vec3 rs = TR(tRouille, 0.62).rgb, rf = TR(tRouilleFine, 0.9).rgb; float peau = smoothstep(-0.01, 0.05, rs.b - rs.r * 0.62);
      float up = smoothstep(0.35, 0.95, normalize((vec4(normal, 0.0) * viewMatrix).xyz).y), coul = tri(gBruit, p * vec3(4.1, 0.22, 4.1), w, dx * vec3(4.1, 0.22, 4.1), dy * vec3(4.1, 0.22, 4.1)).g;
      vec3 base = diffuseColor.rgb; float met = vL.x, rug = vL.y;
      /* peinture : passée au soleil, encrassée dans les creux et le long des coulures */
      base *= 0.80 + 0.34 * n2.r; float cra = smoothstep(0.42, 0.86, n1.g * 0.42 + n3.g * 0.22 + coul * 0.36) * 0.75 + vU.y * 0.8;
      base = mix(base, base * vec3(0.50, 0.40, 0.29), clamp(cra, 0.0, 1.0)); rug += (n2.g - 0.5) * 0.22 + 0.16 * cra;
      float ray = smoothstep(0.25, 0.8, dt.g) * smoothstep(0.35, 0.65, n2.b); base = mix(base, vec3(0.20, 0.13, 0.085), ray * 0.55 * step(0.0, vU.x));
      /* rouille : seuil bruité, bord écaillé pris sur un scan, auréole autour */
      float sr = vU.x < -0.5 ? -1.0 : n1.r * 0.34 + n2.g * 0.28 + n3.r * 0.13 + vU.x * 0.56 + vU.y * 0.10 + (0.5 - peau) * 0.17 + smoothstep(0.55, 0.9, coul) * 0.07 - uRouille;
      float rou = smoothstep(0.560, 0.592, sr), aur = smoothstep(0.40, 0.575, sr) * (1.0 - rou), bord = smoothstep(0.545, 0.565, sr) * (1.0 - smoothstep(0.575, 0.60, sr));
      vec3 cr = mix(rf * vec3(0.95, 0.80, 0.72), rs * vec3(1.55, 1.15, 0.95) * (1.0 - peau) + rf * peau, 0.5) * (0.55 + 0.85 * n3.g); cr = mix(cr, vec3(0.42, 0.155, 0.035) * (0.5 + n3.r), smoothstep(0.62, 0.9, n2.b) * 0.55);
      base = mix(base, base * vec3(0.78, 0.50, 0.28), aur * 0.85); base = mix(base, base * 0.35, bord * 0.5); base = mix(base, cr, rou); met *= 1.0 - max(rou, cra * 0.6) ; rug = mix(rug + aur * 0.18, 0.82 + 0.15 * n3.r, rou);
      /* poussière sur le dessus */
      float pou = up * (0.20 + 0.55 * n2.r) * (0.6 + 0.4 * n3.g); vec3 cp = vec3(0.250, 0.185, 0.120); base = mix(base, cp, pou * 0.62); rug = mix(rug, 0.95, pou * 0.7); met *= 1.0 - pou * 0.8;
      /* boue : voile, projections, paquets */
      float hb = 1.0 - smoothstep(uBoue.x, uBoue.y, yy); ${roues ? '' : 'hb *= smoothstep(-0.3, 0.0, vPw.y) * (1.0 - smoothstep(0.0, 0.1, dedans(vPw)));'} float mv = hb * 0.92;
      ${roues ? 'float dr = min(length(vPo.zy - vec2(1.49, 0.42)), length(vPo.zy - vec2(-1.49, 0.42))); mv += smoothstep(0.95, 0.46, dr) * 0.34 * smoothstep(1.45, 0.8, yy); mv += 0.20 * smoothstep(0.0, -0.9, vPo.z) * hb;' : ''}
      mv = (mv + vU.y * 0.28 + 0.03) * vL.z; float paq = smoothstep(0.50, 0.60, mv * 0.66 + (n2.b - 0.5) * 0.55 + (n3.g - 0.5) * 0.30 + (n1.g - 0.5) * 0.30), voi = clamp(smoothstep(0.12, 0.95, mv + (n2.r - 0.5) * 0.7 + (coul - 0.5) * 0.35) * 0.86, 0.0, 1.0);
      float gou = max(smoothstep(1.02 - mv * 0.95, 1.10 - mv * 0.95, dt.r + 0.12 * n3.r), smoothstep(1.02 - mv * 0.88, 1.12 - mv * 0.88, dt2.r)) * step(0.02, mv);
      vec4 tb = TR(tBoue, 1.3); float gr = dot(tb.rgb, vec3(0.4, 0.5, 0.1)), hum = smoothstep(0.62, 0.2, yy + (n1.r - 0.5) * 0.5); vec3 cb = tb.rgb * mix(vec3(0.86, 0.76, 0.66), vec3(0.50, 0.42, 0.35), hum);
      vec3 cv = mix(cb, vec3(0.19, 0.135, 0.083), 0.6); base = mix(base, cv, voi * 0.74); float bo = max(paq, gou); base = mix(base, mix(cv * 0.8, cb, paq), bo); rug = mix(mix(rug, 0.9, voi), mix(0.93, 0.62, hum), bo); met *= (1.0 - voi * 0.9) * (1.0 - bo);
      float ht = paq * (0.0030 + gr * 0.0085) + gou * (1.0 - paq) * 0.0016 + (1.0 - rou) * 0.0007 * step(-0.5, vU.x) + rou * n3.a * 0.0010 + n2.r * 0.0022;
      normal = relief(-vViewPosition, normal, ht, faceDirection);
      diffuseColor.rgb = base; roughnessFactor = clamp(rug, 0.06, 1.0); metalnessFactor = clamp(met, 0.0, 1.0);
    }` });
  M.epave = metal('epave', { roues: true, boueHaut: 1.1, rouille: -0.10 }); M.metal = metal('camion', { roues: true, boueHaut: 1.32, rouille: 0.034 }); M.tole = metal('maison', { boueBas: 0.0, boueHaut: 0.55 });

  // ---- bois : fil scanné, grisaille, peinture qui pèle, clous, éclaboussures au pied
  M.bois = equiper(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }), {
    nom: 'bois', sommetDecl: LOT_V + 'varying vec2 vUv0;', sommet: LOT_S + 'vUv0 = uv;', decl: LOT_F + 'varying vec2 vUv0; uniform sampler2D tBois, tBoisN, tEcaille, tEcailleN, tBoue;', uniforms: u({ tBois: T.bois, tBoisN: T.boisN, tEcaille: T.ecaille, tEcailleN: T.ecailleN, tBoue: T.boueSeche }),
    surface: /* glsl */`{
      vec2 a = vUv0 * 0.62, b = vUv0.yx * vec2(0.55, 0.85); vec3 f = texture2D(tBois, a).rgb, fn = texture2D(tBoisN, a).xyz * 2.0 - 1.0, e = texture2D(tEcaille, b).rgb, en = texture2D(tEcailleN, b).xyz * 2.0 - 1.0;
      vec4 n1 = texture2D(gBruit, vUv0 * 0.23 + vU.z), n2 = texture2D(gBruit, vUv0 * vec2(1.9, 1.1)), nw = texture2D(gBruit, vec2(vPw.x + vPw.z, vPw.y) * 0.21), nh = texture2D(gBruit, vec2((vPw.x + vPw.z) * 1.7, vPw.y * 0.16));
      float brun = vU.w, cover = vU.x, up = smoothstep(0.5, 0.95, normalize((vec4(normal, 0.0) * viewMatrix).xyz).y);
      vec3 bo = f * mix(vec3(0.80, 0.72, 0.63), vec3(0.62, 0.40, 0.25), brun) * (0.62 + 0.75 * vU.z); bo *= mix(vec3(1.0), vec3(0.78, 0.60, 0.44), smoothstep(0.45, 0.8, n1.r) * 0.7);
      /* peinture : reste où la couverture dépasse un seuil mêlant grand bruit, scan écaillé et usure des bords */
      float nu = smoothstep(0.0, 0.09, e.r - e.b), bdr = min(vL.z, vL.w - vL.z), fin = min(vL.x, vL.y - vL.x); float s = cover - (nu * 0.34 + (nw.r - 0.5) * 0.75 + (n2.g - 0.5) * 0.30 + smoothstep(0.02, 0.0, bdr) * 0.22 + smoothstep(0.10, 0.0, fin) * 0.25 + (vU.z - 0.5) * 0.18);
      float pe = smoothstep(0.0, 0.035, s) * step(0.01, cover); vec3 cpe = diffuseColor.rgb * (0.80 + 0.30 * n2.r) * (0.86 + 0.28 * dot(e, vec3(3.0))); cpe = mix(cpe, cpe * vec3(0.62, 0.52, 0.38), smoothstep(0.45, 0.85, nh.g * 0.6 + nw.g * 0.4) * 0.9);
      vec3 c = mix(bo, cpe, pe); float ru = mix(0.90, 0.68, pe); vec3 nt = normalize(mix(fn * vec3(1.25, 1.25, 1.0), vec3(en.y, en.x, en.z), pe));
      /* clous rouillés tous les 41 cm */
      if (vL.w > 0.06) { vec2 k = vec2(mod(vL.x + 0.02, 0.41) - 0.04, min(vL.z, vL.w - vL.z) - 0.018); float d = length(k), t = smoothstep(0.0055, 0.0035, d); c = mix(c, vec3(0.10, 0.045, 0.02), t); c = mix(c, c * vec3(0.62, 0.38, 0.22), smoothstep(0.022, 0.004, d) * 0.7); }
      /* crasse des creux, coulures sombres, mousse, boue projetée */
      c *= mix(vec3(1.0), vec3(0.42, 0.34, 0.27), clamp(vU.y + smoothstep(0.55, 0.92, nh.r) * 0.55, 0.0, 1.0)); c = mix(c, vec3(0.055, 0.065, 0.022), smoothstep(0.62, 0.85, nw.b * 0.6 + n2.b * 0.4) * smoothstep(1.6, 0.2, vPw.y) * 0.55);
      float de = smoothstep(-0.3, 0.0, vPw.y) * (1.0 - smoothstep(0.0, 0.10, dedans(vPw))); float mb = smoothstep(1.05, 0.0, vPw.y) * de, pj = max(smoothstep(0.50, 0.62, mb * 0.72 + (n2.b - 0.5) * 0.5 + (nw.r - 0.5) * 0.5), smoothstep(1.02 - mb * 0.9, 1.1 - mb * 0.9, texture2D(gDetail, vec2(vPw.x + vPw.z, vPw.y) * 0.9).r) * de); vec3 cb = texture2D(tBoue, vUv0 * 0.9).rgb * vec3(0.74, 0.62, 0.52); c = mix(c, cb, clamp(max(pj * 0.92, mb * 0.42), 0.0, 1.0)); ru = mix(ru, 0.92, pj);
      float po = up * (0.25 + 0.5 * n2.r); c = mix(c, vec3(0.20, 0.145, 0.092), po * 0.6);
      mat3 tb = repere(-vViewPosition, normal, vUv0); nt.xy *= 1.0 - 0.7 * pj; normal = normalize(tb * nt); normal = relief(-vViewPosition, normal, pe * 0.0011 + pj * 0.002, faceDirection);
      diffuseColor.rgb = c; roughnessFactor = ru; metalnessFactor = 0.0;
    }` });

  // ---- brique encrassée
  M.brique = equiper(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93 }), {
    nom: 'brique', decl: 'uniform sampler2D tBrique, tBriqueN;', uniforms: u({ tBrique: T.brique, tBriqueN: T.briqueN }),
    surface: /* glsl */`{ vec3 q = abs(normalize(vNo)), p = vPo; vec2 t = q.x > 0.6 ? p.zy : q.y > 0.6 ? p.xz : p.xy; t *= 0.62; vec3 c = texture2D(tBrique, t).rgb; vec4 n = texture2D(gBruit, t * 0.6), m = texture2D(gBruit, vec2(t.x * 2.4, t.y * 0.3)); c *= vec3(0.80, 0.62, 0.52) * (0.55 + 0.7 * n.r); c = mix(c, vec3(0.035, 0.028, 0.022), smoothstep(0.45, 0.85, m.g) * 0.75); c = mix(c, vec3(0.20, 0.145, 0.09), smoothstep(0.7, 0.0, vPw.y) * 0.6); vec3 k = texture2D(tBriqueN, t).xyz * 2.0 - 1.0; normal = normalize(repere(-vViewPosition, normal, t) * k); diffuseColor.rgb = c * vColor.rgb; }` });

  // ---- vitres : reflet plein, saleté opaque ; `essuie` dégage l'arc des essuie-glaces
  const verre = (nom, { essuie = false, sale = 0.5 } = {}) => equiper(new THREE.MeshStandardMaterial({ color: 0x0b0d0b, roughness: 0.05, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), {
    nom: 'verre-' + nom, sommetDecl: 'varying vec2 vUv0;', sommet: 'vUv0 = uv;', decl: 'varying vec2 vUv0; float gOpaque = 0.0;',
    surface: /* glsl */`{ vec2 t = vUv0; vec4 a = texture2D(gBruit, t * 0.55 + 0.31), b = texture2D(gBruit, t * 2.3), d = texture2D(gDetail, t * 1.15), k = texture2D(gDetail, t * vec2(1.4, 0.7) + 0.4);
      float s = smoothstep(0.30, 0.95, a.r * 0.45 + b.g * 0.30 + k.b * 0.45) * ${(sale * 1.25).toFixed(2)} + ${(sale * 0.34).toFixed(2)}, g = smoothstep(0.42, 0.62, d.r) * 0.75;
      ${essuie ? 'float net = 0.0; for (int i = 0; i < 2; i++) { vec2 q = t - vec2(i == 0 ? -0.30 : 0.34, 1.285); float r = length(q), an = atan(q.y, q.x); net = max(net, smoothstep(0.10, 0.14, r) * smoothstep(0.50, 0.47, r) * smoothstep(0.30, 0.40, an) * smoothstep(2.75, 2.62, an)); } s = mix(s, s * 0.22 + smoothstep(0.55, 0.9, b.r) * 0.08, net); g *= 1.0 - 0.75 * net; s += smoothstep(1.42, 1.34, t.y) * 0.5;' : ''}
      gOpaque = clamp(max(s, g), 0.0, 0.97); diffuseColor.rgb = mix(vec3(0.29, 0.215, 0.14), vec3(0.16, 0.10, 0.06), g) * (0.7 + 0.6 * b.r); roughnessFactor = mix(0.04, 0.9, smoothstep(0.1, 0.8, gOpaque)); normal = relief(-vViewPosition, normal, a.g * 0.006 + g * 0.0007, faceDirection); }`,
    fin: 'float al = clamp(gOpaque + 0.10, 0.0, 1.0); gl_FragColor = vec4(totalDiffuse * al + totalSpecular * (1.0 - 0.65 * gOpaque), al);' });
  M.vitre = verre('maison', { sale: 0.42 }); M.pareBrise = verre('parebrise', { essuie: true, sale: 0.55 }); M.vitreCamion = verre('camion', { sale: 0.62 });

  // ---- béton du bunker : banches, coulures, bande peinte écaillée, sol humide.  aU : peinture, humidité, hasard, haut de la bande ; aL : plafond
  M.beton = equiper(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), {
    nom: 'beton', sommetDecl: LOT_V, sommet: LOT_S, decl: LOT_F + 'uniform sampler2D tBeton, tBetonN, tSale;', uniforms: u({ tBeton: T.beton, tBetonN: T.betonN, tSale: T.betonSale }),
    surface: /* glsl */`{ vec3 q = abs(normalize(vNo)), p = vPo; float plat = step(0.6, q.y), sol = plat * step(0.0, vNo.y); vec2 t = q.x > 0.6 ? p.zy : q.y > 0.6 ? p.xz : p.xy, s = t * 0.42 + vU.z * 3.7, m = t * 0.36 + vU.z * 1.3;
      vec4 n1 = texture2D(gBruit, m * 0.55), n2 = texture2D(gBruit, m * 2.4), n3 = texture2D(gBruit, m * 9.0), nc = texture2D(gBruit, vec2(t.x * 1.15 + vU.z, t.y * 0.055)), dt = texture2D(gDetail, t * vec2(0.55, 0.32));
      vec3 a = texture2D(tBeton, s).rgb, b = texture2D(tSale, m).rgb, k = texture2D(tBetonN, s).xyz * 2.0 - 1.0; vec3 c = mix(a * vec3(0.92, 0.88, 0.80), b * vec3(0.72, 0.68, 0.60), clamp(sol * 0.75 + smoothstep(0.5, 0.7, n1.r) * 0.6, 0.0, 1.0)); c *= 0.70 + 0.5 * n1.g; float ru = 0.92, h = 0.0;
      float su = vU.x - (n1.r * 0.45 + n2.g * 0.33 + n3.r * 0.22) - smoothstep(0.35, 0.0, vPo.y - vL.x) * 0.22 * (1.0 - plat), pe = smoothstep(0.0, 0.03, su) * step(0.01, vU.x) * (plat > 0.5 ? 1.0 : smoothstep(0.006, -0.006, vPo.y - vU.w)); vec3 cp = vColor.rgb * (0.78 + 0.35 * n2.r); if (plat < 0.5) cp = mix(cp, vec3(0.55, 0.42, 0.10) * (0.7 + 0.5 * n2.g), smoothstep(0.036, 0.030, abs(vPo.y - vU.w + 0.075)) * step(0.0, vU.w + 50.0));
      c = mix(c, c * 0.45, smoothstep(-0.03, 0.0, su) * (1.0 - pe) * step(0.01, vU.x) * step(vPo.y, vU.w)); c = mix(c, cp, pe); ru = mix(ru, 0.55 + 0.2 * n2.g, pe); h += pe * 0.0012;
      /* eau et crasse */
      float cou = smoothstep(0.52, 0.82, nc.g * 0.75 + n2.r * 0.25) * (1.0 - plat); c = mix(c, c * vec3(0.36, 0.30, 0.22), cou * (0.35 + 0.65 * vU.y)); c = mix(c, vec3(0.25, 0.10, 0.03) * (0.5 + n2.r), smoothstep(0.72, 0.95, nc.b * 0.6 + dt.b * 0.5) * (1.0 - plat) * 0.55 * vU.y);
      float pied = smoothstep(0.55, 0.0, vPo.y - vL.x + (n2.r - 0.5) * 0.35) * (1.0 - plat); c *= mix(vec3(1.0), vec3(0.45, 0.40, 0.32), pied * 0.8); c = mix(c, vec3(0.045, 0.052, 0.022), smoothstep(0.60, 0.80, n1.b * 0.5 + n2.b * 0.5) * vU.y * (pied + 0.25) * 0.8);
      float mo = smoothstep(0.62 - vU.y * 0.32, 0.72 - vU.y * 0.32, n1.r * 0.7 + n2.g * 0.3) * sol; c *= mix(1.0, 0.48, mo); ru = mix(ru, 0.13, mo * smoothstep(0.35, 0.7, vU.y)); c = mix(c, c * vec3(0.6, 0.5, 0.4), sol * smoothstep(0.4, 0.8, n2.b) * 0.6);
      k.xy *= (1.0 - 0.8 * mo) * (1.0 - 0.5 * pe); normal = normalize(repere(-vViewPosition, normal, t) * k); normal = relief(-vViewPosition, normal, h, faceDirection); diffuseColor.rgb = c; roughnessFactor = ru; metalnessFactor = 0.0; }` });

  // ---- murs intérieurs : papier peint décollé, plâtre dessous, auréoles
  M.mur = equiper(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }), {
    nom: 'mur', sommetDecl: LOT_V + 'varying vec2 vUv0;', sommet: LOT_S + 'vUv0 = uv;', decl: LOT_F + 'varying vec2 vUv0; uniform sampler2D tPapier, tPapierN, tSale;', uniforms: u({ tPapier: T.papier, tPapierN: T.papierN, tSale: T.betonSale }),
    surface: /* glsl */`{ vec2 t = vUv0; vec4 n1 = texture2D(gBruit, t * 0.21 + vU.z), n2 = texture2D(gBruit, t * 0.9 + vU.z), n3 = texture2D(gBruit, t * 4.0), nc = texture2D(gBruit, vec2(t.x * 1.6, t.y * 0.12) + vU.z); vec3 pa = texture2D(tPapier, t * 0.5).rgb, pl = texture2D(tSale, t * 0.55).rgb * vec3(1.15, 1.02, 0.84), k = texture2D(tPapierN, t * 0.5).xyz * 2.0 - 1.0;
      vec3 c = pa * vColor.rgb * 2.1; float ry = fract(t.x / 0.21), mo = smoothstep(0.44, 0.47, ry) * smoothstep(0.56, 0.53, ry), fl = smoothstep(0.050, 0.044, length(vec2(fract(t.x / 0.21) - 0.5 - 0.5 * sign(fract(t.x / 0.21) - 0.5), (fract(t.y / 0.26) - 0.5) * 1.24)) * (0.42 + 0.10 * sin(atan(fract(t.y / 0.26) - 0.5, fract(t.x / 0.21) - step(0.5, fract(t.x / 0.21))) * 6.0))); c = mix(c, c * vec3(0.72, 0.58, 0.46), (mo * 0.5 + fl * 0.55) * vU.w * (0.5 + 0.7 * n2.r));
      float su = vU.x - (n1.r * 0.5 + n2.g * 0.32 + n3.r * 0.14), pe = smoothstep(0.0, 0.012, su), bo = smoothstep(-0.02, 0.0, su) * (1.0 - pe); c = mix(pl * (0.65 + 0.5 * n2.r), c, pe); c = mix(c, vec3(0.42, 0.36, 0.26), bo * 0.7);
      c *= mix(vec3(1.0), vec3(0.58, 0.44, 0.28), smoothstep(0.5, 0.85, nc.g * 0.6 + n1.g * 0.4) * vU.y); c = mix(c, vec3(0.09, 0.075, 0.05), smoothstep(0.62, 0.9, n1.b * 0.6 + n2.b * 0.4) * vU.y * 0.6); float ba = smoothstep(0.6, 0.0, vPo.y - 0.55); c *= 1.0 - 0.45 * ba;
      normal = normalize(repere(-vViewPosition, normal, t) * vec3(k.xy * 0.9, k.z)); normal = relief(-vViewPosition, normal, pe * 0.0010, faceDirection); diffuseColor.rgb = c; roughnessFactor = 0.92; metalnessFactor = 0.0; }` });

  // ---- eau noire du dernier niveau
  M.eau = equiper(new THREE.MeshStandardMaterial({ color: 0x0c0d08, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.86 }), { nom: 'eau', surface: `{ vec2 p = vPw.xz; vec2 a = texture2D(gBruit, p * 0.35 + gTemps * 0.010).rg + texture2D(gBruit, p * 0.8 - gTemps * 0.013).gr - 1.0; vec3 n = normalize(vec3(a.x * 0.05, 1.0, a.y * 0.05)); normal = normalize((viewMatrix * vec4(n, 0.0)).xyz); float f = smoothstep(0.55, 0.8, texture2D(gBruit, p * 0.12 + 0.3).r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.040, 0.018), f); roughnessFactor = mix(0.05, 0.35, f * 0.6); }` });

  /** Habille une matière de modèle scanné : poussière, crasse, éclairage de la scène. */
  M.habiller = (m, { teinte: k = null, crasse = 0.5, marque = 0, lueur = 0 } = {}) => { const n = m.clone(); n.userData = { marque }; if (k) n.color.multiply(new THREE.Color(k)); if (n.map) n.map.anisotropy = 4; if (n.transmission > 0) { n.transmission = 0; n.transparent = true; n.opacity = 0.28; } if (lueur) { n.emissive = new THREE.Color(lueur); }
    return equiper(n, { nom: 'modele', decl: 'uniform float uCrasse;', uniforms: u({ uCrasse: crasse }), surface: `{ vec3 nw = normalize((vec4(normal, 0.0) * viewMatrix).xyz); vec4 a = texture2D(gBruit, vec2(vPw.x + vPw.y * 0.31, vPw.z - vPw.y * 0.47) * 0.8), b = texture2D(gBruit, vec2(vPw.x - vPw.z, vPw.y) * 1.9); float up = smoothstep(0.4, 0.95, nw.y) * (0.25 + 0.75 * a.r), sa = smoothstep(0.42, 0.85, b.g * 0.6 + a.g * 0.4); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.50, 0.42, 0.32), sa * uCrasse); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.21, 0.165, 0.115), up * uCrasse * 0.62); roughnessFactor = mix(roughnessFactor, 0.95, max(up, sa * 0.5) * uCrasse); metalnessFactor *= 1.0 - up * uCrasse * 0.8; }` }); };

  M.tissu = equiper(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), { nom: 'tissu', sommetDecl: 'varying vec2 vUv0;', sommet: 'vUv0 = uv;', decl: 'varying vec2 vUv0;', surface: `{ vec4 a = texture2D(gBruit, vUv0 * 0.9), b = texture2D(gBruit, vUv0 * 5.0); float tr = sin(vUv0.x * 900.0) * sin(vUv0.y * 900.0); diffuseColor.rgb *= (0.62 + 0.55 * b.r) * (0.92 + 0.10 * tr); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.45, 0.36, 0.26), smoothstep(0.45, 0.8, a.g)); normal = relief(-vViewPosition, normal, a.r * 0.006 + tr * 0.0002, faceDirection); }` });

  // ---- intérieurs de la ville : carrelages, moquettes, velours, terre et murs peints.  aU : couche, saleté, hasard, motif ; aL : échelle, rugosité, humidité, part de teinte
  const f3 = x => x.toFixed(3); M.deco = equiper(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), {
    nom: 'deco', sommetDecl: LOT_V, sommet: LOT_S, uniforms: u({ tDeco: T.deco, tDecoN: T.decoN }),
    decl: LOT_F + `uniform mediump sampler2DArray tDeco, tDecoN; const float F0[6] = float[6](${[...TOUR.F, TOUR.TOIT].map(f3).join(', ')});
      float eventail(vec2 p){ float l = floor(p.y * 2.0), v = 1.0; for (int i = 2; i >= 0; i--) { float r = l - float(i), o = mod(r, 2.0) * 0.5; vec2 c = vec2(floor(p.x - o + 0.5) + o, r * 0.5); float d = length(p - c); if (d < 0.5) v = d * 2.0; } return v; }
      float al(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float caustique(vec2 p){ float t = gTemps * 0.7; vec2 q = p * 2.2; float c = 0.0; for (int i = 0; i < 3; i++) { q += vec2(sin(q.y * 1.3 + t), cos(q.x * 1.4 - t * 0.8)) * 0.55; c += 1.0 / (0.25 + abs(sin(q.x + q.y * 0.6)) * 5.0); } return pow(c / 7.0, 2.2); }`,
    surface: /* glsl */`{
      vec3 q = abs(normalize(vNo)), p = vPo; float plat = step(0.6, q.y), sol = plat * step(0.0, vNo.y * faceDirection); vec2 t = q.x > 0.6 ? p.zy : q.y > 0.6 ? p.xz : p.xy, s = t * vL.x; float L = floor(vU.x + 0.5), mo = floor(vU.w + 0.5), sale = vU.y;
      vec4 n1 = texture2D(gBruit, t * 0.13 + vU.z), n2 = texture2D(gBruit, t * 0.71 + vU.z), n3 = texture2D(gBruit, t * 4.3), nc = texture2D(gBruit, vec2(t.x * 1.3 + vU.z, t.y * 0.09)), dt = texture2D(gDetail, t * 0.62); float hf = 9.0; for (int i = 0; i < 6; i++) { float d = p.y - F0[i]; if (d > -0.05) hf = min(hf, d); }
      vec3 a = texture(tDeco, vec3(s, L)).rgb, k = texture(tDecoN, vec3(s, L)).xyz * 2.0 - 1.0; float lu = dot(a, vec3(0.3, 0.6, 0.1)); vec3 c = mix(a, vec3(lu * 2.6), vL.w) * vColor.rgb; float ru = vL.y, h = 0.0;
      if (mo == 1.0) { vec2 g = t / 1.15, f = fract(g) - 0.5, e = fract(g + 0.5) - 0.5; float r = length(f), an = atan(f.y, f.x), fl = 0.17 + 0.045 * cos(an * 8.0), an2 = abs(r - 0.34 - 0.03 * cos(an * 16.0)), lo = abs(e.x) + abs(e.y); vec3 fo = vec3(0.155, 0.010, 0.016), o = vec3(0.42, 0.235, 0.055), bl = vec3(0.018, 0.035, 0.105);
        vec3 m = mix(fo, bl, step(r, 0.36)); m = mix(m, o, smoothstep(0.014, 0.008, an2)); m = mix(m, vec3(0.30, 0.022, 0.025), step(r, fl)); m = mix(m, o, smoothstep(0.012, 0.006, abs(r - fl))); m = mix(m, o, step(r, 0.05)); m = mix(m, o, smoothstep(0.012, 0.007, abs(lo - 0.17))); m = mix(m, vec3(0.03, 0.10, 0.06), step(lo, 0.12)); m = mix(m, o, step(lo, 0.035)); c = m * (0.55 + lu * 7.0) * vColor.rgb; }
      else if (mo == 2.0) { float v = eventail(t / 0.42), li = smoothstep(0.10, 0.06, abs(fract(v * 5.0) - 0.5)) * step(v, 0.97) + smoothstep(0.94, 0.97, v); c = mix(vColor.rgb * (0.7 + lu * 0.8), vec3(0.40, 0.25, 0.085) * (0.6 + 0.8 * n2.r), clamp(li, 0.0, 1.0) * (0.45 + 0.5 * n2.g)); ru = mix(ru, 0.5, li); if (hf < 1.12) { c = vec3(0.075, 0.032, 0.018) * (0.6 + 0.9 * texture2D(gBruit, vec2(t.x * 6.0, t.y * 0.5)).g); ru = 0.55; float cp = fract(t.x / 0.9); c *= 1.0 - 0.5 * smoothstep(0.03, 0.01, abs(abs(cp - 0.5) - 0.42)) * step(0.18, hf) * step(hf, 0.95); } if (abs(hf - 1.14) < 0.035) { c = vec3(0.34, 0.20, 0.07); ru = 0.45; } }
      else if (mo == 3.0) { float b = smoothstep(1.205, 1.195, hf); c = mix(c, c * vec3(0.36, 0.42, 0.44), b * (1.0 - plat)); c = mix(c, vec3(0.05), smoothstep(0.022, 0.018, abs(hf - 1.215)) * (1.0 - plat)); }
      else if (mo == 5.0) { vec2 g = t / 0.46, id = floor(g), f = fract(g) - 0.5; float x = al(id), y = al(id + 7.3), z = al(id + 3.1), ca = cos(z * 6.3), sa = sin(z * 6.3); f = mat2(ca, sa, -sa, ca) * (f - (vec2(x, y) - 0.5) * 0.35); vec3 m = vec3(0.022, 0.018, 0.060), v = z < 0.33 ? vec3(0.45, 0.05, 0.16) : z < 0.66 ? vec3(0.03, 0.28, 0.32) : vec3(0.52, 0.30, 0.04); float d = x < 0.35 ? abs(length(f) - 0.16) - 0.035 : x < 0.7 ? abs(f.y - 0.07 * sin(f.x * 22.0)) - 0.032 + step(0.27, abs(f.x)) : max(abs(f.x) * 0.87 + f.y * 0.5, -f.y) - 0.13; m = mix(m, v, smoothstep(0.012, 0.0, d)); c = m * (0.45 + lu * 7.0) * vColor.rgb; }
      /* peinture et enduit partis par plaques */
      if (plat < 0.5 && (L == 9.0 || mo == 2.0)) { float su = n1.r * 0.48 + n2.g * 0.34 + n3.r * 0.12 + sale * 0.16 + smoothstep(0.7, 0.0, hf) * 0.06, pe = smoothstep(0.655, 0.67, su); vec3 b = vec3(0.30, 0.265, 0.215) * (0.55 + 0.7 * n2.r); c = mix(c, b, pe); c *= 1.0 - 0.45 * smoothstep(0.640, 0.655, su) * (1.0 - pe); h -= pe * 0.0022; ru = mix(ru, 0.95, pe); }
      /* crasse, coulures, poussière, flaques */
      float cr = smoothstep(0.40, 0.85, n1.g * 0.5 + n2.b * 0.3 + n3.g * 0.2); c *= mix(vec3(1.0), vec3(0.50, 0.42, 0.33), cr * sale); c = mix(c, c * vec3(0.40, 0.33, 0.25), smoothstep(0.55, 0.85, nc.g * 0.75 + n2.r * 0.25) * (1.0 - plat) * sale * 0.8); c *= mix(vec3(1.0), vec3(0.42, 0.36, 0.29), smoothstep(0.45, 0.0, hf + (n2.r - 0.5) * 0.3) * (1.0 - plat) * (0.3 + 0.7 * sale));
      float po = sol * sale * (0.25 + 0.55 * n2.r); c = mix(c, vec3(0.215, 0.178, 0.135) * (0.6 + 0.6 * n3.r), po * 0.55); ru = mix(ru, 0.95, po * 0.8); c = mix(c, vec3(0.035, 0.028, 0.020), smoothstep(0.55, 0.75, dt.r) * sol * sale * 0.6);
      float fl = smoothstep(0.66 - vL.z * 0.34, 0.72 - vL.z * 0.34, n1.r * 0.66 + n2.g * 0.34) * sol * step(0.01, vL.z); c *= 1.0 - 0.45 * fl; ru = mix(ru, 0.07, fl); k.xy *= 1.0 - 0.9 * fl;
      if (mo == 4.0) { float pr = clamp((${f3(BASSIN.eau)} - p.y) * 1.6, 0.0, 1.0); c *= mix(vec3(1.0), vec3(0.46, 0.74, 0.66), pr); c *= 1.0 + pr * caustique(t) * 1.6; c = mix(c, vec3(0.035, 0.062, 0.030), smoothstep(0.45, 0.75, n1.b * 0.6 + n2.b * 0.4) * 0.6 * pr); }
      normal = normalize(repere(-vViewPosition, normal, s) * vec3(k.xy * 1.1, k.z)); if (h != 0.0) normal = relief(-vViewPosition, normal, h, faceDirection); diffuseColor.rgb = c; roughnessFactor = clamp(ru, 0.05, 1.0); metalnessFactor = 0.0; }` });
  // ---- dessins : enseignes, affiches, fresque.  aU : lueur, saleté, clignotement, écaillage
  M.affiche = (tex, sang = false) => equiper(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), { nom: 'affiche' + (sang ? 'T' : ''), sommetDecl: LOT_V + 'varying vec2 vUv0;', sommet: LOT_S + 'vUv0 = uv;', decl: LOT_F + 'varying vec2 vUv0; uniform sampler2D tAff;', uniforms: u({ tAff: tex }),
    surface: `{ vec4 a = texture2D(tAff, vUv0); ${sang ? 'if (a.a < 0.35) discard;' : ''} vec2 t = vec2(vPo.x + vPo.z, vPo.y); vec4 n1 = texture2D(gBruit, t * 0.33 + vU.z), n2 = texture2D(gBruit, t * 1.9 + vU.z), n3 = texture2D(gBruit, t * 9.0); vec3 c = a.rgb * vColor.rgb; float sa = smoothstep(0.35, 0.85, n1.g * 0.5 + n2.r * 0.5) * vU.y; c *= mix(vec3(1.0), vec3(0.45, 0.37, 0.28), sa); c = mix(c, vec3(0.30, 0.26, 0.20) * (0.5 + 0.7 * n2.r), smoothstep(0.66, 0.675, n1.r * 0.5 + n2.g * 0.36 + n3.r * 0.14 + vU.w * 0.2) * step(0.01, vU.w)); float cl = vU.z > 1.5 ? mix(0.12, 1.0, step(0.32, fract(sin(floor(gTemps * 11.0) + vU.z * 91.7) * 43758.5))) : 1.0; cl = mix(cl, 1.0, step(0.0, sin(gTemps * 0.8 + vU.z * 7.0))); diffuseColor.rgb = c * (vU.x > 0.0 ? 0.5 : 1.0); totalEmissiveRadiance = c * vU.x * cl * (1.0 - 0.6 * sa); roughnessFactor = 0.55 + 0.35 * sa; }` });
  // ---- tubes et voyants : couleur du sommet, intensité aU.x, clignotement si aU.y > 0
  M.lueur = equiper(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), { nom: 'lueur', sommetDecl: LOT_V, sommet: LOT_S, decl: LOT_F, surface: `{ float f = step(0.30, fract(sin(floor(gTemps * 13.0) + vU.z * 57.3) * 43758.5)); f = vU.y > 0.0 ? mix(max(f, 0.08), 1.0, step(-0.2, sin(gTemps * 0.9 + vU.z * 11.0))) : 1.0; totalEmissiveRadiance = vColor.rgb * vU.x * f; diffuseColor.rgb = vColor.rgb * 0.25 + 0.02; }` });
  // ---- écran du cinéma : la fresque filmée en noir et blanc, amorce, rayures et grain
  M.film = tex => equiper(new THREE.MeshStandardMaterial({ color: 0x24221f, roughness: 0.95 }), { nom: 'film', sommetDecl: 'varying vec2 vUv0;', sommet: 'vUv0 = uv;', decl: `varying vec2 vUv0; uniform sampler2D tFilm; uniform float uLampe; float hf(float x){ return fract(sin(x * 91.17) * 43758.5453); }`, uniforms: { tFilm: { value: tex }, uLampe: G.gCine },
    surface: `{ float im = floor(gTemps * 16.0), t = mod(gTemps, 46.0); vec2 v = vUv0 + vec2(hf(im) - 0.5, hf(im + 3.0) - 0.5) * 0.004; float l; if (t < 6.0) { vec2 q = (v - 0.5) * vec2(3.6, 1.0); float r = length(q), a = atan(q.x, q.y) / 6.2831853 + 0.5; l = 0.62 - 0.25 * step(a, fract(t)); l = mix(l, 0.05, smoothstep(0.008, 0.004, abs(r - 0.38)) + smoothstep(0.008, 0.004, abs(r - 0.32)) + smoothstep(0.004, 0.002, min(abs(q.x), abs(q.y)))); float n = 5.0 - floor(t); vec2 d = q / 0.19; float s = 0.0; bool A = n != 4.0 && n != 1.0, B = n != 5.0, C = n != 2.0, D = n != 4.0 && n != 1.0, E = n == 2.0 || n == 0.0, F = n == 4.0 || n == 5.0 || n == 0.0, g = n > 1.0; vec2 o = abs(d); if (A && o.x < 0.6 && abs(d.y - 1.0) < 0.13) s = 1.0; if (g && o.x < 0.6 && o.y < 0.13) s = 1.0; if (D && o.x < 0.6 && abs(d.y + 1.0) < 0.13) s = 1.0; if (B && abs(d.x - 0.55) < 0.13 && d.y > 0.0 && d.y < 1.1) s = 1.0; if (C && abs(d.x - 0.55) < 0.13 && d.y < 0.0 && d.y > -1.1) s = 1.0; if (F && abs(d.x + 0.55) < 0.13 && d.y > 0.0 && d.y < 1.1) s = 1.0; if (E && abs(d.x + 0.55) < 0.13 && d.y < 0.0 && d.y > -1.1) s = 1.0; l = mix(l, 0.04, s); }
      else { float b = t < 26.0 ? 0.5 : 0.0, x0 = t < 26.0 ? 0.02 + (t - 6.0) * 0.022 : 0.34 + (t - 26.0) * 0.020; vec2 s = vec2(x0 + v.x * 0.30, b + 0.02 + v.y * 0.46); l = pow(dot(texture2D(tFilm, s).rgb, vec3(0.35, 0.5, 0.15)), 1.15) * 1.5; }
      l *= 0.86 + 0.14 * hf(im + 9.0); l += (hf(dot(floor(vUv0 * vec2(420.0, 120.0)), vec2(1.7, 9.3)) + im) - 0.5) * 0.12; float ra = hf(floor(im / 5.0) + 2.0); l = mix(l, 1.1, smoothstep(0.0016, 0.0006, abs(vUv0.x - ra)) * step(0.45, hf(floor(im / 5.0)))); vec2 bo = min(vUv0, 1.0 - vUv0); l *= smoothstep(0.0, 0.05, bo.x) * smoothstep(0.0, 0.09, bo.y) * (1.0 - 0.5 * dot(vUv0 - 0.5, vUv0 - 0.5)); vec4 n = texture2D(gBruit, vUv0 * vec2(2.0, 0.7)); l *= 0.75 + 0.35 * n.r; if (n.b > 0.80) discard; totalEmissiveRadiance = vec3(1.0, 0.92, 0.78) * max(l, 0.0) * 0.55 * uLampe; }` });
  // ---- eau : bassin et mare, reflet plan de la scène si uR vaut 1
  M.surface = (uni, y, { teinte: ct = 0x1f6a62, opaque = 0.62, vagues = 0.05 } = {}) => equiper(new THREE.MeshStandardMaterial({ color: ct, roughness: 0.07, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), { nom: 'surface', decl: 'uniform sampler2D tReflet; uniform float uReflet, uYe, uOp, uVa; uniform mat4 uRefM;', uniforms: { tReflet: uni.tReflet, uRefM: uni.uRefM, uReflet: uni.uReflet, ...u({ uYe: y, uOp: opaque, uVa: vagues }) },
    surface: `{ vec2 p = vPw.xz; vec2 a = texture2D(gBruit, p * 0.23 + gTemps * 0.012).rg + texture2D(gBruit, p * 0.61 - gTemps * 0.017).gr - 1.0; normal = normalize((viewMatrix * vec4(normalize(vec3(a.x * uVa, 1.0, a.y * uVa)), 0.0)).xyz); vec4 n = texture2D(gBruit, p * 0.10 + 0.3); diffuseColor.rgb *= 0.7 + 0.6 * n.r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.085, 0.030), smoothstep(0.52, 0.75, n.g * 0.6 + n.r * 0.4) * 0.7); }`,
    fin: `{ float f = 0.02 + 0.98 * pow(1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0), 5.0); vec3 sp = totalSpecular; if (uReflet > 0.5) { vec4 rm = uRefM * vec4(vPw.x, uYe, vPw.z, 1.0); vec2 s = rm.xy / rm.w; vec3 nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz); s += vec2(-nW.x, nW.z) * 0.35; sp = reflectedLight.directSpecular + textureLod(tReflet, clamp(s, 0.002, 0.998), 0.6).rgb * f * 1.6; } float al = mix(uOp, 1.0, f); gl_FragColor = vec4(totalDiffuse * al + sp, al); }` });
  // ---- peaux des animaux empaillés : 0 éléphant, 1 zèbre
  M.peau = k => equiper(new THREE.MeshStandardMaterial({ roughness: 0.92 }), { nom: 'peau' + k, sommetDecl: 'attribute float aQ; varying float vQ; varying vec3 vR;', sommet: 'vQ = aQ; vR = position;', decl: 'varying float vQ; varying vec3 vR;',
    surface: k ? `{ vec3 p = vR; vec4 b = texture2D(gBruit, p.zy * 1.1 + p.x * 0.4), d = texture2D(gBruit, p.zy * 9.0 + p.x * 5.0); float s, w = (b.r - 0.5) * 1.1 + (b.g - 0.5) * 0.7; if (p.y < 0.80 && p.z > -0.80) s = sin(p.y * 62.0 + w * 2.0 + p.z * 6.0); else if (p.z > 0.86) s = sin((p.y + p.z * 0.9) * 74.0 + w * 2.0 + abs(p.x) * 40.0); else if (p.z > 0.46) s = sin((p.z * 0.75 + p.y * 0.75) * 46.0 + w * 2.0); else if (p.z < -0.28) s = sin((p.y * 1.25 - p.z * 0.65) * 34.0 + w * 2.5); else s = sin(p.z * 44.0 + (p.y - 1.0) * 5.0 + w * 2.8); float n = smoothstep(-0.12, 0.12, s + 0.08); vec3 c = mix(vec3(0.030, 0.024, 0.020), vec3(0.52, 0.45, 0.35), n); if (p.z > 1.16 && p.y < 1.45) c = vec3(0.035, 0.028, 0.024); if (p.y < 0.095) c = vec3(0.045, 0.036, 0.028); if (p.y > 1.30 && p.y < 1.80 && abs(p.x) < 0.035 && p.z < 0.80 && p.z > 0.25 && p.y - 1.30 > (p.z - 0.30) * 0.62) c = mix(vec3(0.05, 0.04, 0.03), c, 0.4); if (length(vec3(abs(p.x) - 0.090, p.y - 1.548, p.z - 1.026)) < 0.020) { c = vec3(0.01); roughnessFactor = 0.1; } c *= 0.72 + 0.5 * d.r; c = mix(c, vec3(0.24, 0.18, 0.11), smoothstep(0.45, 0.75, b.b * 0.6 + d.g * 0.4) * 0.45); diffuseColor.rgb = c; normal = relief(-vViewPosition, normal, d.r * 0.002, faceDirection); }`
      : `{ vec3 p = vR; vec4 a = texture2D(gBruit, p.zy * 0.45 + p.x * 0.3), b = texture2D(gBruit, p.zy * 2.3 + p.x * 1.1), d = texture2D(gBruit, vec2(p.z * 3.1 + p.x * 3.0, p.y * 9.0)), e = texture2D(gBruit, vec2(p.x * 7.0 + p.z * 7.5, p.y * 6.0)); float ri = smoothstep(0.10, 0.0, abs(d.r - 0.5)) + smoothstep(0.08, 0.0, abs(e.g - 0.5)) * 0.7; vec3 c = mix(vec3(0.150, 0.128, 0.108), vec3(0.235, 0.198, 0.160), a.r) * (0.7 + 0.5 * b.r) * (1.0 - 0.45 * min(ri, 1.0)); c = mix(c, vec3(0.33, 0.215, 0.115), smoothstep(0.42, 0.8, a.g * 0.6 + b.g * 0.4) * 0.65); c = mix(c, vec3(0.28, 0.17, 0.085), smoothstep(0.7, 0.0, p.y) * 0.6); if (p.y < 0.13 && p.y > 0.02 && fract(atan(p.x, p.z) * 5.0) > 0.4) c *= 1.25; float oe = length(vec3(abs(p.x) - 0.378, p.y - 2.20, p.z - 1.79)); if (oe < 0.034) { c = vec3(0.012); roughnessFactor = 0.08; } else c *= smoothstep(0.02, 0.085, oe) * 0.5 + 0.5; if (vQ > 0.5) { c = mix(vec3(0.60, 0.52, 0.38), vec3(0.30, 0.20, 0.10), smoothstep(0.4, 0.8, b.r * 0.6 + d.g * 0.4)); roughnessFactor = 0.42; } diffuseColor.rgb = c; normal = relief(-vViewPosition, normal, vQ > 0.5 ? 0.0 : -ri * 0.006 + b.r * 0.010, faceDirection); }` });
  M.plastique = equiper(new THREE.MeshStandardMaterial({ color: 0xcfc4b4, roughness: 0.34 }), { nom: 'plastique', surface: '{ vec4 a = texture2D(gBruit, vPw.xy * 0.9 + vPw.z), b = texture2D(gBruit, vPw.zy * 4.0 + vPw.x); diffuseColor.rgb *= 0.62 + 0.5 * a.r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.12, 0.08), smoothstep(0.5, 0.8, a.g * 0.6 + b.r * 0.4) * 0.6); roughnessFactor = mix(0.3, 0.8, b.g); }' });

  // ---- simples
  const simple = (couleur, o = {}, nom = 'simple') => equiper(new THREE.MeshStandardMaterial({ color: couleur, roughness: 0.8, ...o }), { nom });
  M.optique = equiper(new THREE.MeshStandardMaterial({ color: 0xb8ab8a, roughness: 0.16, metalness: 0.55, emissive: 0xffd9a0, emissiveIntensity: 0 }), { nom: 'optique', surface: `{ float r = length(vPo.xy - vec2(sign(vPo.x) * 0.755, 1.025)); vec4 n = texture2D(gBruit, vPo.xy * 2.1), d = texture2D(gDetail, vPo.xy * 1.7); float st = sin(vPo.x * 420.0) * 0.00035 + sin(vPo.y * 140.0) * 0.0005; normal = relief(-vViewPosition, normal, st, faceDirection); float s = smoothstep(0.25, 0.9, n.r * 0.7 + smoothstep(0.09, 0.0, vPo.y - 0.935) * 0.6); s = max(s * 0.8, smoothstep(0.5, 0.65, d.r)); diffuseColor.rgb = mix(diffuseColor.rgb * mix(0.35, 1.0, smoothstep(0.095, 0.03, r)), vec3(0.24, 0.175, 0.11), s); roughnessFactor = mix(0.12, 0.9, s); metalnessFactor *= 1.0 - s; totalEmissiveRadiance *= (1.0 - 0.7 * s) * (0.35 + 1.6 * smoothstep(0.09, 0.0, r)); }` });
  M.ambre = simple(0xb4560e, { roughness: 0.32, emissive: 0xa04508, emissiveIntensity: 0.10 }); M.feuHaut = simple(0xe8d8b0, { roughness: 0.3 }); M.rouge = simple(0x4a0705, { roughness: 0.32 }); M.ampoule = simple(0xffe2b0, { emissive: 0xffb45e, emissiveIntensity: 9 }); M.noir = simple(0x0a0908, { roughness: 0.95, side: THREE.DoubleSide });
  M.rideau = simple(0x8d8064, { side: THREE.DoubleSide, roughness: 0.95 }, 'simple');
  M.neon = (c, k) => simple(0x0c0c0c, { emissive: c, emissiveIntensity: k });
  M.simple = simple; return M;
}
