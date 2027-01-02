// Calcul hors ligne de la lumière : lancer de rayons sur la scène simplifiée en boîtes, dans la carte graphique. Chargé seulement avec ?cuire.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GRILLE, grilleDe } from './lumiere.js';

const FS = /* glsl */`precision highp float; precision highp int; precision highp sampler2D;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC;
uniform sampler2D tBoites, tLampes, pA, pB, pC; uniform int uN, uM, uCol; uniform ivec3 uDim; uniform vec3 uMin, uTaille, uSoleilD, uSoleil, uCiel; uniform uint uPasse; uint s;
float rnd(){ s = s * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return float((w >> 22u) ^ w) * 2.3283064e-10; }
vec3 rot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
/* premier impact ; renvoie la distance, l'indice et la normale */
float tir(vec3 o, vec3 d, float mx, bool ombre, out int id, out vec3 n) {
  float t = mx; id = -1; n = vec3(0.0);
  for (int i = 0; i < uN; i++) { vec4 a = texelFetch(tBoites, ivec2(0, i), 0), b = texelFetch(tBoites, ivec2(1, i), 0), q = texelFetch(tBoites, ivec2(2, i), 0); vec3 oo = o - a.xyz, dd = d; if (q.w < 0.9999999) { vec4 c = vec4(-q.xyz, q.w); oo = rot(c, oo); dd = rot(c, dd); }
    vec3 m = 1.0 / dd, k = abs(m) * b.xyz, t1 = -m * oo - k, t2 = -m * oo + k; float tn = max(max(t1.x, t1.y), t1.z), tf = min(min(t2.x, t2.y), t2.z); if (tn > tf || tf < 0.0) continue; if (tn > 1e-4 && tn < t) { t = tn; id = i; if (ombre) return t; vec3 nn = -sign(dd) * step(t1.yzx, t1.xyz) * step(t1.zxy, t1.xyz); n = q.w < 0.9999999 ? rot(q, nn) : nn; } }
  return t;
}
bool dansBoite(vec3 p){ for (int i = 0; i < uN; i++) { vec4 a = texelFetch(tBoites, ivec2(0, i), 0), b = texelFetch(tBoites, ivec2(1, i), 0), q = texelFetch(tBoites, ivec2(2, i), 0); vec3 o = rot(vec4(-q.xyz, q.w), p - a.xyz); if (all(lessThan(abs(o), b.xyz))) return true; } return false; }
vec3 lampes(vec3 p, vec3 n, bool volume, out vec3 dir) { dir = vec3(0.0); if (uM == 0) return vec3(0.0); int k = min(int(rnd() * float(uM)), uM - 1); vec4 a = texelFetch(tLampes, ivec2(0, k), 0), c = texelFetch(tLampes, ivec2(1, k), 0); vec3 j = normalize(vec3(rnd(), rnd(), rnd()) * 2.0 - 1.0) * a.w, l = a.xyz + j - p; float d = length(l); l /= d; dir = l; float co = volume ? 0.25 : max(dot(n, l), 0.0); if (co <= 0.0) return vec3(0.0); int id; vec3 nn; if (tir(p, l, d - a.w * 2.2 - 0.02, true, id, nn) < d - a.w * 2.2 - 0.021) return vec3(0.0); return c.rgb * co / max(d * d, 0.02) * float(uM) * 0.31831; }
void main(){
  ivec2 g = ivec2(gl_FragCoord.xy); int z = g.x / uDim.x + (g.y / uDim.y) * uCol; vec4 A = texelFetch(pA, g, 0), B = texelFetch(pB, g, 0), C = texelFetch(pC, g, 0); if (z >= uDim.z) { oA = vec4(0.0); oB = vec4(0.0); oC = vec4(0.0); return; }
  vec3 p = uMin + (vec3(ivec3(g.x % uDim.x, g.y % uDim.y, z)) + 0.5) / vec3(uDim) * uTaille; s = uint(g.x) * 1973u + uint(g.y) * 9277u + uPasse * 26699u + 1u; rnd(); rnd();
  if (uPasse == 0u) { C = vec4(0.0, 0.0, 0.0, dansBoite(p) ? 1.0 : 0.0); A = vec4(0.0); B = vec4(0.0); } if (C.w > 0.5) { oA = A; oB = B; oC = C; return; }
  for (int e = 0; e < 2; e++) {
    float u = (float(uPasse * 2u + uint(e)) + rnd()) * 0.61803398875; float cz = 1.0 - 2.0 * fract(u), sz = sqrt(max(0.0, 1.0 - cz * cz)), ph = rnd() * 6.2831853; vec3 d0 = vec3(sz * cos(ph), cz, sz * sin(ph)), d = d0, o = p, f = vec3(1.0), L = vec3(0.0), dl;
    vec3 D = lampes(p, vec3(0.0), true, dl); B.rgb += D; C.xyz += dot(D, vec3(0.3, 0.6, 0.1)) * dl;
    for (int b = 0; b < 4; b++) { int id; vec3 n; float t = tir(o, d, 200.0, false, id, n); if (id < 0) { if (d.y > 0.0) { if (b == 0) A += vec4(1.0, d0); else L += f * uCiel; } break; }
      vec4 c1 = texelFetch(tBoites, ivec2(3, id), 0); o += d * t + n * 0.002; vec3 q; f *= c1.rgb; L += f * lampes(o, n, false, q); float cs = dot(n, uSoleilD); int k; vec3 m; if (cs > 0.0 && uSoleil.r > 0.0 && tir(o, uSoleilD, 200.0, true, k, m) >= 200.0) L += f * uSoleil * cs * 0.31831;
      vec3 r = normalize(vec3(rnd(), rnd(), rnd()) * 2.0 - 1.0 + 1e-4); d = normalize(n * 1.0001 + r); }
    L = min(L, vec3(12.0)); B.rgb += L; C.xyz += dot(L, vec3(0.3, 0.6, 0.1)) * d0; B.w += 1.0;
  }
  oA = A; oB = B; oC = C;
}`;

/** Lance les passes pour une grille et renvoie les accumulations. */
async function grille(renderer, { boites, lampes, dim: [L, H, P], min, t, soleil, dirSoleil, ciel, passes, tuiles = 1 }) {
  const col = Math.min(8, P), W = L * col, Ht = H * Math.ceil(P / col), rt = () => new THREE.WebGLRenderTarget(W, Ht, { count: 3, type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), R = [rt(), rt()], q = new THREE.Quaternion(), e = new THREE.Euler();
  const bd = new Float32Array(Math.max(1, boites.length) * 16); boites.forEach((b, i) => { q.setFromEuler(e.set(b.q?.[0] || 0, 0, b.q?.[1] || 0)); bd.set([(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2, 0, Math.max(0.002, (b.x1 - b.x0) / 2), Math.max(0.002, (b.y1 - b.y0) / 2), Math.max(0.002, (b.z1 - b.z0) / 2), 0, q.x, q.y, q.z, q.w, ...b.a, 0], i * 16); });
  const ld = new Float32Array(Math.max(1, lampes.length) * 8); lampes.forEach((l, i) => ld.set([...l.p, l.r, ...l.c, 0], i * 8)); const dt = (d, w, h) => { const x = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.FloatType); x.needsUpdate = true; return x; };
  const u = { tBoites: { value: dt(bd, 4, Math.max(1, boites.length)) }, tLampes: { value: dt(ld, 2, Math.max(1, lampes.length)) }, pA: { value: null }, pB: { value: null }, pC: { value: null }, uN: { value: boites.length }, uM: { value: lampes.length }, uCol: { value: col }, uDim: { value: new THREE.Vector3(L, H, P) }, uMin: { value: new THREE.Vector3(...min) }, uTaille: { value: new THREE.Vector3(...t) }, uSoleilD: { value: dirSoleil }, uSoleil: { value: soleil }, uCiel: { value: ciel }, uPasse: { value: 0 } };
  const pass = new FullScreenQuad(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FS, depthTest: false, depthWrite: false })), px = new Float32Array(4);
  for (let k = 0; k < passes; k++) { const [a, b] = [R[k & 1], R[1 - (k & 1)]]; u.pA.value = a.textures[0]; u.pB.value = a.textures[1]; u.pC.value = a.textures[2]; u.uPasse.value = k; b.scissorTest = tuiles > 1; for (let i = 0; i < tuiles; i++) { const y0 = Math.floor(Ht * i / tuiles), y1 = Math.floor(Ht * (i + 1) / tuiles); b.scissor.set(0, tuiles > 1 ? y0 : 0, W, tuiles > 1 ? y1 - y0 : Ht); renderer.setRenderTarget(b); pass.render(renderer); renderer.readRenderTargetPixels(b, 0, 0, 1, 1, px); } if (k % 8 === 0) await new Promise(r => setTimeout(r)); }
  const fin = R[passes & 1], lire = i => { const d = new Float32Array(W * Ht * 4); renderer.readRenderTargetPixels(fin, 0, 0, W, Ht, d, undefined, i); const o = new Float32Array(L * H * P * 4); for (let z = 0; z < P; z++) for (let y = 0; y < H; y++) { const s = ((Math.floor(z / col) * H + y) * W + (z % col) * L) * 4; o.set(d.subarray(s, s + L * 4), (z * H + y) * L * 4); } return o; }, r = [lire(0), lire(1), lire(2)]; renderer.setRenderTarget(null); R.forEach(x => x.dispose()); return r;
}
/** Normalise, bouche les cases prises dans les murs avec leurs voisines, puis encode. */
function finir([A, B, C], [L, H, P], lisse = 0) {
  const n = L * H * P, v = new Float32Array(n * 10), ok = new Uint8Array(n); for (let i = 0; i < n; i++) { const c = B[i * 4 + 3]; if (!c) continue; ok[i] = 1; const o = i * 10; for (let k = 0; k < 4; k++) v[o + k] = A[i * 4 + k] / c * 2; const lum = B[i * 4] * 0.3 + B[i * 4 + 1] * 0.6 + B[i * 4 + 2] * 0.1; for (let k = 0; k < 3; k++) { v[o + 4 + k] = B[i * 4 + k] / c; v[o + 7 + k] = lum > 0 ? C[i * 4 + k] / lum : 0; } }
  // bruit du tirage : on rabat les cases isolées trop vives, puis on lisse entre voisines de même clarté
  if (lisse) { const D = [1, -1, L, -L, L * H, -L * H], lum = new Float32Array(n), calc = () => { for (let i = 0; i < n; i++) { const o = i * 10; lum[i] = v[o + 4] * 0.3 + v[o + 5] * 0.6 + v[o + 6] * 0.1 + 1e-5; } }, voisins = i => { const x = i % L, y = ((i / L) | 0) % H, z = (i / (L * H)) | 0; return [x < L - 1, x > 0, y < H - 1, y > 0, z < P - 1, z > 0]; }, t = [];
    calc(); { const k = new Float32Array(n).fill(1); for (let i = 0; i < n; i++) { if (!ok[i]) continue; const b = voisins(i); t.length = 0; for (let j = 0; j < 6; j++) if (b[j] && ok[i + D[j]]) t.push(lum[i + D[j]]); if (t.length < 3) continue; t.sort((a, c) => a - c); const m = t[(t.length * 0.66) | 0] * 1.25; if (lum[i] > m) k[i] = m / lum[i]; } for (let i = 0; i < n; i++) if (k[i] < 1) for (let c = 4; c < 7; c++) v[i * 10 + c] *= k[i]; }
    for (let it = 0; it < lisse; it++) { calc(); const w = v.slice(); for (let i = 0; i < n; i++) { if (!ok[i]) continue; const b = voisins(i), o = i * 10; let p = 1; for (let j = 0; j < 6; j++) { const q = i + D[j]; if (!b[j] || !ok[q]) continue; const e = Math.log(lum[q] / lum[i]), g = 0.7 * Math.exp(-e * e * 3.2); if (g < 0.02) continue; p += g; for (let c = 0; c < 10; c++) v[o + c] += w[q * 10 + c] * g; } for (let c = 0; c < 10; c++) v[o + c] /= p; } } }
  for (let it = 0; it < 5; it++) { const nv = []; for (let z = 0; z < P; z++) for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) { const i = (z * H + y) * L + x; if (ok[i]) continue; const s = new Float32Array(10); let m = 0; for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const X = x + a, Y = y + b, Z = z + c; if (X < 0 || Y < 0 || Z < 0 || X >= L || Y >= H || Z >= P) continue; const j = (Z * H + Y) * L + X; if (ok[j] !== 1) continue; m++; for (let k = 0; k < 10; k++) s[k] += v[j * 10 + k]; } if (m) nv.push([i, s.map(q => q / m)]); } if (!nv.length) break; for (const [i, s] of nv) { v.set(s, i * 10); ok[i] = 1; } }
  const oA = new Uint8Array(n * 4), oB = new Uint32Array(n), oC = new Uint8Array(n * 4), q = x => Math.max(0, Math.min(255, Math.round(x * 255))); for (let i = 0; i < n; i++) { const o = i * 10; oA.set([q(v[o]), q(v[o + 1] * 0.5 + 0.5), q(v[o + 2] * 0.5 + 0.5), q(v[o + 3] * 0.5 + 0.5)], i * 4); oC.set([q(v[o + 7] * 0.5 + 0.5), q(v[o + 8] * 0.5 + 0.5), q(v[o + 9] * 0.5 + 0.5), 255], i * 4); oB[i] = rgb9(v[o + 4], v[o + 5], v[o + 6]); } return { A: oA, B: new Uint8Array(oB.buffer), C: oC };
}
function rgb9(r, g, b) { const m = Math.max(r, g, b, 1e-9); let e = Math.max(-16, Math.floor(Math.log2(m))) + 16, d = 2 ** (e - 24); if (Math.floor(m / d + 0.5) === 512) { d *= 2; e++; } const f = x => Math.min(511, Math.floor(Math.max(0, x) / d + 0.5)); return ((e << 27) | (f(b) << 18) | (f(g) << 9) | f(r)) >>> 0; }

const touche = (b, min, t, m = 0.3) => b.q || (b.x1 > min[0] - m && b.x0 < min[0] + t[0] + m && b.y1 > min[1] - m && b.y0 < min[1] + t[1] + m && b.z1 > min[2] - m && b.z0 < min[2] + t[2] + m);
/** Calcule une partie : 'maison', 'bunker0', 'bunker1' ou 'camion'. */
export async function cuire(renderer, partie, { chantier, boitesCamion, soleil, dirSoleil, ciel, passes = 192 }) {
  const { L, H, maison, bunker, camion } = GRILLE, zero = new THREE.Vector3(); if (partie === 'camion') { const d = [camion.L, camion.H, camion.P]; return finir(await grille(renderer, { boites: boitesCamion, lampes: [], dim: d, min: camion.min, t: camion.t, soleil: zero, dirSoleil, ciel: zero, passes }), d); }
  const g = partie === 'maison' ? maison : bunker, d = [L, H, g.P], sol = [[-60, -1.47, -60, 60], [3.32, 60, -60, 60], [-1.47, 3.32, -60, -6.07], [-1.47, 3.32, -4.83, 60]].map(([x0, x1, z0, z1]) => ({ x0, x1, z0, z1, y0: -0.5, y1: 0.0, a: [0.16, 0.115, 0.075] })); if (partie !== 'maison') sol.push({ x0: -60, x1: 60, z0: -60, z1: 60, y0: 0.56, y1: 0.66, a: [0.2, 0.15, 0.1] });
  const boites = [...chantier.boites, ...sol].filter(b => touche(b, g.min, g.t) && (partie === 'maison' ? b.y1 > -0.7 : b.y0 < 0.6 || b.q)).filter(b => partie === 'maison' || !b.q), lampes = chantier.lampes.filter(l => partie === 'maison' ? l.groupe === 0 : partie === 'bunker0' ? l.groupe === 1 : l.groupe > 0); console.info(partie, boites.length, 'boîtes', lampes.length, 'lampes');
  return finir(await grille(renderer, { boites, lampes, dim: d, min: g.min, t: g.t, soleil: partie === 'maison' ? soleil : zero, dirSoleil, ciel: partie === 'maison' ? ciel : zero, passes }), d);
}
/** Immeuble de la ville, tranche par tranche. o : { boites, lampes, soleil, dirSoleil, ciel, passes } ; avance(k, ms) est appelé après chaque étage. */
export async function cuireTour(renderer, { bat, boites, lampes, soleil, dirSoleil, ciel, passes = 128, tuiles = 3, bornes, avance = () => {} }) {
  const { L, H, P, min, t } = grilleDe(bat), n = L * H * P, T = [0, 1, 2].map(() => new Float32Array(n * 4)), dy = t[1] / H, lignes = bornes.map(y => Math.max(0, Math.min(H, Math.round((y - min[1]) / dy)))); lignes[0] = 0; lignes[lignes.length - 1] = H;
  for (let k = 0; k < lignes.length - 1; k++) { const a = lignes[k], h = lignes[k + 1] - a, m = [min[0], min[1] + a * dy, min[2]], e = [t[0], h * dy, t[2]], pres = (y0, y1, d) => y1 > m[1] - d && y0 < m[1] + e[1] + d, B = boites.filter(b => pres(b.y0, b.y1, 2.2)), Lp = lampes.filter(l => pres(l.p[1], l.p[1], 1.0)), d = performance.now(); console.info('étage', k, B.length, 'boîtes', Lp.length, 'lampes', h, 'lignes');
    const R = await grille(renderer, { boites: B, lampes: Lp, dim: [L, h, P], min: m, t: e, soleil, dirSoleil, ciel, passes, tuiles }); for (let i = 0; i < 3; i++) for (let z = 0; z < P; z++) T[i].set(R[i].subarray(z * h * L * 4, (z + 1) * h * L * 4), (z * H + a) * L * 4); avance(k, performance.now() - d | 0, B.length, Lp.length); }
  return finir(T, [L, H, P], 3);
}
export function base64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s); }
