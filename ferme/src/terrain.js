// Sol : relief calculé par des workers, mélange de boue, cailloux et herbe morte, flaques qui reflètent, collisions.
import * as THREE from 'three';
import { equiper } from './matieres.js';
import { axe, grilleVille, bordIlot, VILLE, TROTTOIR, relief, EAU, DEMI, CAMION, MAISON, PUITS, BOUCLE, ACCES, vers, versMaison, deMaison } from './relief.js';
export { EAU, DEMI, CAMION, MAISON, PUITS, BOUCLE, ACCES, vers, versMaison, deMaison, relief };

const N = { low: 260, med: 340, high: 460, ultra: 600 };
/** Lance le calcul du relief ; renvoie { N, ax, d } avec 5 valeurs par sommet. */
export async function calculerRelief(atelier, quality, type = 'relief') { const n = type === 'ville' ? { low: 200, med: 260, high: 340, ultra: 460 }[quality] : N[quality], k = atelier.nb, pas = Math.ceil((n + 1) / (k * 3)), L = []; for (let j = 0; j <= n; j += pas) L.push(atelier.faire({ type, N: n, j0: j, j1: Math.min(n + 1, j + pas) }).then(o => [j, o.v])); const d = new Float32Array((n + 1) ** 2 * 5); for (const [j, v] of await Promise.all(L)) d.set(v, j * (n + 1) * 5); return type === 'ville' ? { N: n, ax: grilleVille(n)[0].map(x => x + VILLE.x), az: grilleVille(n)[1].map(x => x + VILLE.z), d } : { N: n, ax: axe(n), d }; }

/** Rang de la cellule de grille qui contient x. */
const cel = (x, ax) => { let a = 0, b = ax.length - 2; while (a < b) { const m = a + b + 1 >> 1; if (ax[m] <= x) a = m; else b = m - 1; } return a; };
/** Retire de la grille les cellules qui touchent le rectangle (creuser.js les remplace par une maille fine) : { neuves, touchees }, en [i, j]. */
export function ouvrirSol(o, x0, x1, z0, z1) {
  const { ax, az, ouvertes } = o.userData.grille, idx = o.geometry.index, neuves = [], touchees = [];
  for (let j = cel(z0, az); j <= cel(z1, az); j++) for (let i = cel(x0, ax); i <= cel(x1, ax); i++) { const c = j * (ax.length - 1) + i; if (ouvertes.has(c)) { touchees.push([i, j]); continue; } ouvertes.add(c); idx.array.fill(0, c * 6, c * 6 + 6); idx.addUpdateRange(c * 6, 6); idx.needsUpdate = true; neuves.push([i, j]); }
  return { neuves, touchees };
}

/** uniCommun : uniformes d'un premier sol, à partager (reflet) ; il s'agit alors des rues de la ville. */
export function creerSol(T, R, uniCommun = null) {
  const { ax, d } = R, az = R.az || ax, ville = !!R.az && !R.passage, n = ax.length, nz_ = az.length, N2 = n * nz_, pos = new Float32Array(N2 * 3), nor = new Float32Array(N2 * 3), s4 = new Float32Array(N2 * 4), idx = [], H = new Float32Array(N2);
  for (let k = 0; k < N2; k++) H[k] = d[k * 5];
  for (let j = 0; j < nz_; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i; pos[k * 3] = ax[i]; pos[k * 3 + 1] = Math.max(H[k], EAU - 0.004); pos[k * 3 + 2] = az[j]; s4[k * 4] = H[k]; s4[k * 4 + 1] = d[k * 5 + 1]; s4[k * 4 + 2] = d[k * 5 + 3]; s4[k * 4 + 3] = d[k * 5 + 2];
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), c = Math.max(0, j - 1), e = Math.min(nz_ - 1, j + 1), nx = -(H[j * n + b] - H[j * n + a]) / (ax[b] - ax[a]), nz = -(H[e * n + i] - H[c * n + i]) / (az[e] - az[c]), l = Math.hypot(nx, 1, nz); nor[k * 3] = nx / l; nor[k * 3 + 1] = 1 / l; nor[k * 3 + 2] = nz / l;
    if (i < n - 1 && j < nz_ - 1) idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s4, 4)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  const f = x => x.toFixed(3), uni = uniCommun || { tSol: { value: T.sol }, tSolN: { value: T.solN }, tReflet: { value: null }, uReflet: { value: 0 }, uRefM: { value: new THREE.Matrix4() } };
  const mat = equiper(new THREE.MeshStandardMaterial({ roughness: 1 }), {
    nom: ville ? 'sol-ville' : 'sol', lampes: !ville, uniforms: uni, sommetDecl: 'attribute vec4 aS; varying vec4 vS;', sommet: 'vS = aS;',
    decl: `varying vec4 vS; uniform mediump sampler2DArray tSol, tSolN; uniform sampler2D tReflet; uniform float uReflet; uniform mat4 uRefM; float gEau, gMouille;
      vec3 co(vec2 p, float l){ return texture(tSol, vec3(p, l)).rgb; } vec3 nm(vec2 p, float l){ return texture(tSolN, vec3(p, l)).xyz * 2.0 - 1.0; }`,
    surface: /* glsl */`{
      ${ville ? '' : `vec3 lm = (gRep * vec4(vPw, 1.0)).xyz; if (lm.x > ${f(PUITS.x0)} && lm.x < ${f(PUITS.x1)} && lm.z > ${f(PUITS.z0)} && lm.z < ${f(PUITS.z1)}) discard;`}
      vec2 p = vPw.xz, q = mat2(0.80, 0.60, -0.60, 0.80) * p; vec4 n1 = texture2D(gBruit, p * 0.045), n2 = texture2D(gBruit, q * 0.21), n3 = texture2D(gBruit, p * 1.1), n4 = texture2D(gBruit, q * 0.011); float dist = length(vViewPosition), loin = smoothstep(14.0, 60.0, dist);
      vec3 a = co(q * 0.36, 0.0), b = co(p * 0.47, 1.0), c = co(q * 0.52 + 0.3, 2.0), d = co(p * 0.40, 3.0), e = co(q * 0.45, 4.0); if (loin > 0.0) { b = mix(b, co(q * 0.09, 1.0), loin * 0.6); d = mix(d, co(q * 0.075, 3.0), loin * 0.6); } float la = dot(a, vec3(0.6, 0.3, 0.1)), lb = dot(b, vec3(0.6, 0.3, 0.1)), lc = dot(c, vec3(0.6, 0.3, 0.1));
      vec3 na = nm(q * 0.36, 0.0), nb = nm(p * 0.47, 1.0), nc = nm(q * 0.52 + 0.3, 2.0), nd = nm(p * 0.40, 3.0); mat2 r = mat2(0.80, -0.60, 0.60, 0.80); na.xy = r * na.xy; nc.xy = r * nc.xy;
      a *= vec3(1.06, 0.83, 0.64); b *= vec3(0.78, 0.70, 0.62); c *= vec3(0.94, 0.80, 0.66); float bois = smoothstep(20.0, 34.0, length(p) + (n1.r - 0.5) * 16.0) * smoothstep(3.0, 7.0, abs(vS.z) + (n2.g - 0.5) * 3.0);
      vec3 he = mix(d * vec3(0.62, 0.54, 0.34), d * vec3(0.44, 0.47, 0.22), smoothstep(0.45, 0.62, n1.b * 0.5 + n2.r * 0.5)); d = mix(he, e * vec3(0.70, 0.50, 0.32), clamp(smoothstep(0.46, 0.64, n2.g) + bois * 0.8, 0.0, 1.0)); d *= mix(1.0, 0.62, bois);
      /* poids : chaque sol a sa hauteur, le plus haut l'emporte */
      float hum = clamp(vS.y + (n2.r - 0.5) * 0.35, 0.0, 1.0), pis = smoothstep(2.6, 1.2, abs(vS.z)) * smoothstep(12.0, 26.0, length(p)), orn = pis * smoothstep(0.42, 0.12, abs(abs(vS.z) - 0.84)), wa = 0.18 + hum * 1.35 + (n1.r - 0.5) * 0.9 + orn * 0.5, wb = 0.66 + (n1.g - 0.5) * 1.1 + pis * 0.25, wc = 0.30 + (n2.b - 0.5) * 1.5 - hum * 0.4 + pis * 0.4, wd = (1.0 - vS.w) * 1.9 - 0.25 + (n2.r - 0.5) * 0.9 + pis * smoothstep(0.45, 0.1, abs(vS.z)) * 1.1;
      vec4 w = vec4(wa + la * 1.6, wb + lb * 1.4, wc + lc * 2.0, wd + dot(d, vec3(0.5))); float m = max(max(w.x, w.y), max(w.z, w.w)) - 0.22; w = max(w - m, 0.0); w /= w.x + w.y + w.z + w.w;
      vec3 col = a * w.x + b * w.y + c * w.z + d * w.w; vec3 nt = na * w.x * vec3(1.5, 1.5, 1.0) + nb * w.y * vec3(1.3, 1.3, 1.0) + nc * w.z * vec3(1.2, 1.2, 1.0) + nd * w.w;
      col *= 0.58 + 0.75 * n1.g; col *= mix(1.0, 0.70 + 0.6 * n4.r, loin); float micro = (la * w.x + lb * w.y + lc * w.z + 0.15 * w.w) * 0.055 - 0.011;
      /* eau : le relief fin du scan dessine la berge */
      float prof = ${EAU.toFixed(3)} - (vS.x + micro), eau = smoothstep(-0.0015, 0.0035, prof), mou = clamp(max(smoothstep(-0.055, 0.0, prof), hum * 0.75 + (n2.g - 0.5) * 0.5) * smoothstep(0.25, 0.8, vS.w), 0.0, 1.0); ${ville ? '' : 'eau *= smoothstep(24.0, 18.0, length(p));'} gEau = eau; gMouille = mou;
      col *= mix(1.0, 0.40, mou); float ru = mix(0.94, mix(0.55, 0.20, smoothstep(0.35, 0.95, mou)), mou);
      vec3 vase = vec3(0.105, 0.066, 0.034); col = mix(col, mix(col, vase, 1.0 - exp(-max(prof, 0.0) * 55.0)), eau); ru = mix(ru, 0.03, eau);
      vec3 N = normalize(vNo); nt.xy *= (1.0 - 0.35 * mou) * (1.0 - 0.5 * loin); vec3 wn = normalize(N + vec3(nt.x, 0.0, -nt.y) * 0.95); vec2 on = vec2(texture2D(gBruit, p * 0.6 + gTemps * 0.012).r, texture2D(gBruit, p * 0.6 - gTemps * 0.010).g) - 0.5; wn = normalize(mix(wn, normalize(vec3(on.x * 0.020, 1.0, on.y * 0.020)), eau));
      col *= mix(vec3(1.0), vec3(0.54, 0.42, 0.33), clamp((vS.w - 1.0) * 1.4, 0.0, 1.0)); /* terre remuée à la pelle */
      normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); diffuseColor.rgb = col; roughnessFactor = ru; metalnessFactor = 0.0;
    }`,
    fin: /* glsl */`if (uReflet > 0.0 && gMouille > 0.05) { vec4 rm = uRefM * vec4(vPw.x, ${f(EAU)}, vPw.z, 1.0); vec2 s = rm.xy / rm.w; vec3 nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz); s += vec2(-nW.x, nW.z) * mix(0.10, 0.035, gEau); vec3 rf = textureLod(tReflet, clamp(s, 0.002, 0.998), mix(4.5, 0.4, gEau)).rgb; float f = 0.02 + 0.98 * pow(1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0), 5.0); gl_FragColor.rgb = mix(gl_FragColor.rgb, totalDiffuse + reflectedLight.directSpecular + rf * f * mix(0.45 * gMouille, 1.0, gEau), uReflet * max(gEau, gMouille * 0.8)); }`,
  });
  const o = new THREE.Mesh(g, mat); o.receiveShadow = true; o.name = 'sol'; o.userData.uni = uni; o.userData.grille = { ax, az, ouvertes: new Set() };
  // hauteur interpolée dans la grille affichée
  o.userData.hauteur = (x, z) => { const i = cel(x, ax), j = cel(z, az), u = Math.min(1, Math.max(0, (x - ax[i]) / (ax[i + 1] - ax[i]))), v = Math.min(1, Math.max(0, (z - az[j]) / (az[j + 1] - az[j]))), k = j * n + i; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + n] * (1 - u) + H[k + n + 1] * u) * v; };
  if (ville) { const h = o.userData.hauteur; o.userData.hauteur = (x, z) => { const b = bordIlot(x - VILLE.x, z - VILLE.z); return b < 0 ? TROTTOIR : h(x, z); }; }
  o.userData.nature = (x, z) => { const i = cel(x, ax), j = cel(z, az), k = (j * n + i) * 5; return { hum: d[k + 1], cour: d[k + 2], piste: d[k + 3] }; }; return o;
}
