// Personnage de Néréide, repris du marin de La Crique des Mouettes (crique/src/figure.js), en tenue d'intendant de la tour.
// Maillage plus grossier que l'original : on le voit à plus d'un mètre, et il se construit bien plus vite.
// Surfaces continues (champ de distance → maillage), squelette avec pondération, yeux, cheveux et matières.
import * as THREE from 'three';
import { rng, noise2, clamp, smoothstep } from '../../src/util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HEAD = V(0, 1.655, 0.008);                 // centre du crâne en pose de référence

// ------------------------------------------------------------ primitives de distance
function cap(a, b, r0, r1 = r0, o = {}) {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2], l2 = abx * abx + aby * aby + abz * abz || 1, sx = o.sx ?? 1, sz = o.sz ?? 1, m = Math.max(r0, r1) * Math.max(1, sx, sz);
  return { ...o, lo: [0, 1, 2].map(i => Math.min(a[i], b[i]) - m), hi: [0, 1, 2].map(i => Math.max(a[i], b[i]) + m),
    d(x, y, z) {
      const px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * abx + py * aby + pz * abz) / l2, 0, 1);
      const dx = (px - abx * t) / sx, dy = py - aby * t, dz = (pz - abz * t) / sz;
      return (Math.sqrt(dx * dx + dy * dy + dz * dz) - (r0 + (r1 - r0) * t)) * Math.min(1, sx, sz);
    } };
}
function ell(c, r, o = {}) {
  return { ...o, lo: c.map((v, i) => v - r[i]), hi: c.map((v, i) => v + r[i]),
    d(x, y, z) {
      const px = x - c[0], py = y - c[1], pz = z - c[2];
      const k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]), k1 = Math.hypot(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2]));
      return k1 ? k0 * (k0 - 1) / k1 : -Math.min(...r);
    } };
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

/** Les opérations s'appliquent dans l'ordre : union lissée, ou soustraction si `cut`. */
function field(prims, wrinkle) {
  return (x, y, z, list = prims) => {
    let d = 1;
    for (const p of list) {
      const k = p.k ?? 0.012, m = k + 0.012;
      if (x < p.lo[0] - m || x > p.hi[0] + m || y < p.lo[1] - m || y > p.hi[1] + m || z < p.lo[2] - m || z > p.hi[2] + m) continue;
      d = p.cut ? -smin(-d, p.d(x, y, z), k) : smin(d, p.d(x, y, z), k);
    }
    return wrinkle && d < 0.05 ? d + wrinkle(x, y, z) : d;
  };
}

/** « Surface nets » + normales tirées du gradient du champ. */
function mesh(prims, cell, wrinkle) {
  const f = field(prims, wrinkle), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of prims) if (!p.cut) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p.lo[i] - 0.02); hi[i] = Math.max(hi[i], p.hi[i] + 0.02); }
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / cell) + 1), [nx, ny, nz] = n;
  const F = new Float32Array(nx * ny * nz);
  // blocs de 5³ cases : ceux qui sont nettement dedans ou dehors ne sont pas calculés finement
  const B = 5, half = (B - 1) / 2 * cell, rad = half * 1.7321, raw = (x, y, z, l) => { let d = 1; for (const p of l) d = p.cut ? -smin(-d, p.d(x, y, z), p.k ?? 0.012) : smin(d, p.d(x, y, z), p.k ?? 0.012); return d; }; let todo = [];
  const blocks = k0 => {
    todo = [];
    for (let j = 0; j < nz; j += B) for (let i = 0; i < nx; i += B) {
      const c = [lo[0] + i * cell + half, lo[1] + k0 * cell + half, lo[2] + j * cell + half], near = prims.filter(p => { const m = half + (p.k ?? 0.012) + 0.02; return c.every((v, q) => v > p.lo[q] - m && v < p.hi[q] + m); });
      const d = near.some(p => !p.cut) ? raw(...c, near) : 1;
      if (Math.abs(d) < rad * 1.7 + 0.008) { todo.push([i, j, near]); continue; }
      for (let k = k0; k < Math.min(k0 + B, ny); k++) for (let b = j; b < Math.min(j + B, nz); b++) F.fill(d, (k * nz + b) * nx + i, (k * nz + b) * nx + Math.min(i + B, nx));
    }
  };
  // tri des primitives par tranche horizontale pour accélérer
  for (let k = 0; k < ny; k++) {
    const y = lo[1] + k * cell, list = prims.filter(p => y > p.lo[1] - 0.05 && y < p.hi[1] + 0.05);
    if (k % B === 0) blocks(k);
    for (const [i0, j0, near] of todo) {
      const l = list.filter(p => near.includes(p));
      for (let j = j0; j < Math.min(j0 + B, nz); j++) for (let i = i0; i < Math.min(i0 + B, nx); i++) F[(k * nz + j) * nx + i] = f(lo[0] + i * cell, y, lo[2] + j * cell, l);
    }
  }
  const pos = [], nor = [], idx = [], id = new Int32Array(F.length).fill(-1), e = cell * 0.5, c = new Float32Array(8);
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < ny - 1; k++) for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let q = 0; q < 8; q++) { c[q] = F[((k + (q >> 2 & 1)) * nz + j + (q >> 1 & 1)) * nx + i + (q & 1)]; if (c[q] < 0) mask |= 1 << q; }
    if (!mask || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (const [a, b] of edges) {
      if ((c[a] < 0) === (c[b] < 0)) continue;
      const t = c[a] / (c[a] - c[b]);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sz += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; sy += (a >> 2) + ((b >> 2) - (a >> 2)) * t; m++;
    }
    const x = lo[0] + (i + sx / m) * cell, y = lo[1] + (k + sy / m) * cell, z = lo[2] + (j + sz / m) * cell;
    const g = V(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize();
    id[(k * nz + j) * nx + i] = pos.length / 3; pos.push(x, y, z); nor.push(g.x, g.y, g.z);
  }
  const at = (i, j, k) => id[(k * nz + j) * nx + i];
  const quad = (a, b, c2, d) => {
    if (a < 0 || b < 0 || c2 < 0 || d < 0) return;
    // orientation d'après la normale, pour éviter toute erreur de sens
    const A = V(...pos.slice(a * 3, a * 3 + 3)), u = V(...pos.slice(b * 3, b * 3 + 3)).sub(A), w = V(...pos.slice(c2 * 3, c2 * 3 + 3)).sub(A);
    if (u.cross(w).dot(V(nor[a * 3], nor[a * 3 + 1], nor[a * 3 + 2])) > 0) idx.push(a, b, c2, a, c2, d); else idx.push(a, c2, b, a, d, c2);
  };
  for (let k = 1; k < ny - 1; k++) for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = F[(k * nz + j) * nx + i] < 0;
    if (s !== F[(k * nz + j) * nx + i + 1] < 0) quad(at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k));
    if (s !== F[(k * nz + j + 1) * nx + i] < 0) quad(at(i - 1, j, k - 1), at(i, j, k - 1), at(i, j, k), at(i - 1, j, k));
    if (s !== F[((k + 1) * nz + j) * nx + i] < 0) quad(at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  return geo;
}

/** Matière avec micro-relief calculé dans l'espace de référence (ne glisse pas pendant l'animation). */
function material(o, scale, depth, rough = 0) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, ...o });
  m.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 vRef;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRef = position;');
    s.fragmentShader = `varying vec3 vRef;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x), mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x), f.y),
                   mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x), mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x), f.y), f.z); }
      ` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grain = n3(vRef*${(scale * 0.23).toFixed(1)});
        diffuseColor.rgb *= 0.9 + 0.2 * mix(grain, n3(vRef*${scale.toFixed(1)}), 0.4);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (grain - 0.5) * ${rough.toFixed(2)}, 0.05, 1.0);`)
      .replace('#include <normal_fragment_maps>', `
        {
          float fade = clamp(1.0 - length(vViewPosition) * ${(scale / 4000).toFixed(3)}, 0.0, 1.0);
          float H = (n3(vRef*${scale.toFixed(1)}) * 0.65 + grain * 0.35) * ${depth.toFixed(5)} * fade;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(H) * r1 + dFdy(H) * r2));
        }`);
  };
  m.customProgramCacheKey = () => `marin${scale}_${depth}_${rough}`;
  return m;
}

// ------------------------------------------------------------ squelette
const JOINTS = { hips: [0, 0.94, 0], spine: [0, 1.06, -0.005], chest: [0, 1.25, -0.01], neck: [0, 1.51, -0.012], head: [0, 1.6, -0.005] };
for (const [n, s] of [['L', 1], ['R', -1]]) Object.assign(JOINTS, {
  ['arm' + n]: [s * 0.19, 1.43, -0.012], ['fore' + n]: [s * 0.245, 1.15, -0.018], ['hand' + n]: [s * 0.29, 0.9, 0.0],
  ['leg' + n]: [s * 0.095, 0.91, 0], ['shin' + n]: [s * 0.105, 0.5, 0.008], ['foot' + n]: [s * 0.112, 0.095, -0.012],
});
const PARENT = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', armL: 'chest', armR: 'chest', foreL: 'armL', foreR: 'armR', handL: 'foreL', handR: 'foreR', legL: 'hips', legR: 'hips', shinL: 'legL', shinR: 'legR', footL: 'shinL', footR: 'shinR' };
const NAMES = Object.keys(JOINTS);

/** Poids : chaque primitive appartient à un os ; un sommet mélange les os des primitives les plus proches. */
function skin(geo, prims, sigma = 0.022) {
  const p = geo.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4), bound = prims.filter(q => q.bone);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), best = {};
    let min = 1e9;
    const ds = bound.map(q => { const d = Math.max(0, q.d(x, y, z)); if (d < min) min = d; return d; });
    bound.forEach((q, j) => { const w = Math.exp(-(ds[j] - min) / sigma); if (w > (best[q.bone] ?? 0.02)) best[q.bone] = w; });
    const top = Object.entries(best).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, t) => s + t[1], 0);
    top.forEach(([b, w], j) => { si[i * 4 + j] = NAMES.indexOf(b); sw[i * 4 + j] = w / sum; });
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return geo;
}
function paint(geo, fn) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { fn(col, p.getX(i), p.getY(i), p.getZ(i)); c.set([col.r, col.g, col.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}

// ------------------------------------------------------------ tête
function headPrims() {
  const H = (x, y, z) => [HEAD.x + x, HEAD.y + y, HEAD.z + z], o = k => ({ k, bone: 'head' });
  const P = [
    ell(H(0, 0.022, -0.012), [0.076, 0.092, 0.095], o(0.02)), ell(H(0, -0.022, 0.016), [0.062, 0.078, 0.069], o(0.025)),
    ell(H(0, -0.087, 0.058), [0.027, 0.019, 0.022], o(0.022)), cap(H(0, -0.05, -0.016), H(0, -0.18, -0.02), 0.047, 0.051, { k: 0.025, bone: 'neck' }),
  ];
  for (const s of [-1, 1]) P.push(
    cap(H(s * 0.052, -0.048, 0.0), H(s * 0.018, -0.086, 0.05), 0.016, 0.015, o(0.032)),
    ell(H(s * 0.04, -0.016, 0.052), [0.022, 0.018, 0.019], o(0.028)),
    ell(H(s * 0.031, -0.043, 0.045), [0.028, 0.034, 0.033], o(0.032)),
    cap(H(s * 0.012, 0.028, 0.073), H(s * 0.05, 0.026, 0.06), 0.01, 0.008, o(0.022)),
    ell(H(s * 0.031, 0.006, 0.088), [0.02, 0.013, 0.019], { k: 0.009, cut: true }),
    // paupières autour du globe
    cap(H(s * 0.017, 0.008, 0.0735), H(s * 0.031, 0.0128, 0.0782), 0.0032, 0.0034, o(0.004)),
    cap(H(s * 0.031, 0.0128, 0.0782), H(s * 0.046, 0.008, 0.0715), 0.0034, 0.003, o(0.004)),
    cap(H(s * 0.017, 0.006, 0.0735), H(s * 0.031, -0.0018, 0.0762), 0.0025, 0.0028, o(0.004)),
    cap(H(s * 0.031, -0.0018, 0.0762), H(s * 0.046, 0.006, 0.0708), 0.0028, 0.0025, o(0.004)),
    // oreilles
    ell(H(s * 0.076, -0.008, -0.012), [0.011, 0.031, 0.02], o(0.006)),
    ell(H(s * 0.087, -0.006, -0.008), [0.007, 0.018, 0.01], { k: 0.004, cut: true }),
    cap(H(s * 0.08, -0.014, -0.002), H(s * 0.081, -0.006, -0.005), 0.0045, 0.003, o(0.003)),
  );
  // nez
  P.push(cap(H(0, 0.012, 0.079), H(0.0016, -0.006, 0.0945), 0.0072, 0.0086, o(0.012)), cap(H(0.0016, -0.006, 0.0945), H(0.0004, -0.028, 0.1015), 0.0084, 0.0092, o(0.008)), ell(H(0, -0.032, 0.1), [0.0125, 0.011, 0.0115], o(0.008)));
  for (const s of [-1, 1]) P.push(cap(H(s * 0.019, -0.006, 0.072), H(s * 0.044, -0.007, 0.067), 0.0036, 0.003, o(0.007)));
  for (const s of [-1, 1]) P.push(ell(H(s * 0.0105, -0.034, 0.09), [0.0088, 0.0072, 0.0095], o(0.007)), ell(H(s * 0.0068, -0.0412, 0.0935), [0.0038, 0.0028, 0.0055], { k: 0.002, cut: true }));
  // bouche
  for (const s of [-1, 1]) P.push(
    cap(H(s * 0.023, -0.0575, 0.0745), H(s * 0.004, -0.0525, 0.0848), 0.0022, 0.0033, o(0.008)),
    cap(H(s * 0.021, -0.06, 0.0745), H(s * 0.004, -0.066, 0.0828), 0.0024, 0.0043, o(0.008)));
  P.push(cap(H(-0.022, -0.0588, 0.082), H(0, -0.0585, 0.0905), 0.0012, 0.0013, { k: 0.002, cut: true }), cap(H(0, -0.0585, 0.0905), H(0.022, -0.0588, 0.082), 0.0013, 0.0012, { k: 0.002, cut: true }));
  return P;
}

/** 0..1 : profondeur relative des rides d'un visage d'environ 50 ans. */
function creases(X, Y, Z) {
  const x = X - HEAD.x, y = Y - HEAD.y, z = Z - HEAD.z, ax = Math.abs(x);
  if (z < 0.03 || y > 0.09 || y < -0.085 || ax > 0.072) return 0;
  const line = (d, w) => Math.exp(-((d / w) ** 2)), wob = (noise2(x * 130, y * 40) - 0.5) * 0.005;
  const seg = (px, py, qx, qy, w) => { const dx = qx - px, dy = qy - py, t = clamp(((ax - px) * dx + (y - py) * dy) / (dx * dx + dy * dy), 0, 1); return line(Math.hypot(ax - px - dx * t, y - py - dy * t), w) * Math.sin(0.35 + t * 2.4); };
  let c = 0;
  for (const [h, k] of [[0.047, 0.8], [0.0585, 1], [0.069, 0.6]]) c += k * line(y - h - wob - x * x * 2.5, 0.0017) * smoothstep(0.052, 0.025, ax + (noise2(x * 60, h * 900) - 0.5) * 0.03);
  c += seg(0.0065, 0.027, 0.009, 0.046, 0.0016) * 0.8;                                  // ride du lion
  c += seg(0.049, 0.008, 0.064, 0.017, 0.0013) + seg(0.05, 0.004, 0.066, 0.003, 0.0013) + seg(0.049, -0.001, 0.062, -0.012, 0.0013);   // pattes-d'oie
  c += seg(0.015, -0.009, 0.044, -0.014, 0.0022) * 0.8;                                 // cernes
  c += seg(0.0165, -0.031, 0.031, -0.066, 0.0028) * 1.6;                                // sillons naso-géniens
  c += seg(0.036, -0.026, 0.05, -0.052, 0.0022) * 0.6;
  return Math.min(c, 1.6);
}
const ageing = (x, y, z) => creases(x, y, z) * 0.0012 + (noise2(x * 420 + z * 310, y * 420) - 0.5) * 0.00055;

const SKIN = new THREE.Color(0xac7a62), LIP = new THREE.Color(0xa8685c), FLUSH = new THREE.Color(0xa0645a), STUBBLE = new THREE.Color(0x7a6a60), DARK = new THREE.Color(0x4a2a22);
const blob = (x, y, z, cx, cy, cz, rx, ry, rz) => Math.max(0, 1 - Math.hypot((Math.abs(x) - cx) / rx, (y - cy) / ry, (z - cz) / rz));
function skinTone(c, X, Y, Z) {
  const x = X - HEAD.x, y = Y - HEAD.y, z = Z - HEAD.z;
  c.copy(SKIN);
  c.lerp(FLUSH, Math.min(1, blob(x, y, z, 0.042, -0.022, 0.068, 0.028, 0.022, 0.03) * 0.7 + blob(x, y, z, 0, -0.032, 0.103, 0.018, 0.016, 0.02) * 0.55 + blob(x, y, z, 0.082, -0.008, -0.01, 0.02, 0.035, 0.025) * 0.6));
  const beard = smoothstep(-0.028, -0.048, y) * smoothstep(-0.01, 0.035, z) * smoothstep(-0.135, -0.105, y);
  c.lerp(STUBBLE, beard * (0.25 + 0.45 * noise2(X * 900 + Z * 500, Y * 900)));
  const lip = Math.max(0, 1 - Math.pow(Math.abs(x) / 0.024, 4)) * smoothstep(0.0095, 0.0055, Math.abs(y + 0.0595)) * smoothstep(0.074, 0.082, z);
  c.lerp(LIP, lip * 0.65);
  const line = z > 0.02 ? 0.064 + Math.max(0, 1 - Math.abs(Math.abs(x) - 0.042) / 0.022) * 0.015 - smoothstep(0.052, 0.068, Math.abs(x)) * 0.02 : z > -0.02 ? 0.022 : -0.045;
  if (!(Math.abs(x) > 0.062 && y < 0.022 && z > -0.04) && y > -0.06) c.lerp(DARK, smoothstep(line - 0.004, line + 0.012, y) * 0.8);
  // hâle, couperose, taches et creux des rides
  c.lerp(FLUSH, smoothstep(0.55, 0.8, noise2(X * 260, Y * 260 + Z * 190)) * 0.35 * smoothstep(0.02, 0.07, z));
  c.lerp(DARK, smoothstep(0.74, 0.86, noise2(X * 520 + 9, Y * 520 + Z * 410)) * 0.3);
  c.lerp(DARK, Math.min(1, creases(X, Y, Z)) * 0.3);
  c.lerp(DARK, smoothstep(0.0028, 0.001, Math.abs(y + 0.0586)) * lip + blob(x, y, z, 0.007, -0.041, 0.093, 0.0055, 0.005, 0.008) + blob(x, y, z, 0.031, 0.006, 0.07, 0.022, 0.016, 0.02) * 0.35);
}

function eyeTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d'), r = rng(31);
  g.fillStyle = '#d9d2cc'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(170,60,50,${r() * 0.25})`; g.beginPath(); const x = r() * 512, y = 130 + r() * 250; g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 30, y - 20 - r() * 40); g.stroke(); }
  const iris = 512 * 29 / 180;                  // v = angle depuis l'axe du regard
  g.fillStyle = '#2d241c'; g.fillRect(0, 0, 512, iris + 4);
  g.fillStyle = '#4d6b72'; g.fillRect(0, 0, 512, iris);
  for (let i = 0; i < 700; i++) { g.fillStyle = r() < 0.5 ? `rgba(160,190,180,${r() * 0.5})` : `rgba(30,40,40,${r() * 0.5})`; g.fillRect(r() * 512, r() * iris, 1 + r() * 3, 8 + r() * 30); }
  g.fillStyle = 'rgba(150,105,50,.55)'; g.fillRect(0, iris * 0.38, 512, iris * 0.18);
  g.fillStyle = '#050404'; g.fillRect(0, 0, 512, iris * 0.4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const GREY = new THREE.Color(0x8f8a84);
/** Mèches en rubans : une liste de polylignes [points], largeur à la racine. */
function ribbons(strands, width, color, r, grey = 0) {
  const pos = [], col = [], nor = [], idx = [], c = new THREE.Color();
  for (const { pts, n } of strands) {
    const base = pos.length / 3, tint = 0.65 + r() * 0.8, white = r() < grey * (0.5 + smoothstep(0.035, 0.07, Math.abs(pts[0].x)));
    pts.forEach((p, i) => {
      const next = pts[Math.min(i + 1, pts.length - 1)], prev = pts[Math.max(0, i - 1)];
      const side = next.clone().sub(prev).cross(n).normalize().multiplyScalar(width * (1 - i / pts.length * 0.85));
      c.copy(white ? GREY : color).multiplyScalar(tint * (0.75 + i / pts.length * 0.5));
      for (const s of [-1, 1]) { pos.push(p.x + side.x * s, p.y + side.y * s, p.z + side.z * s); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); }
      if (i) { const a = base + (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** Cheveux courts coiffés, sourcils et cils, plantés sur la surface réelle de la tête. */
function hair(headGeo, prims) {
  const r = rng(77), f = field(prims, ageing), p = headGeo.attributes.position, nn = headGeo.attributes.normal, strands = [];
  const normal = q => V(f(q.x + 0.002, q.y, q.z) - f(q.x - 0.002, q.y, q.z), f(q.x, q.y + 0.002, q.z) - f(q.x, q.y - 0.002, q.z), f(q.x, q.y, q.z + 0.002) - f(q.x, q.y, q.z - 0.002)).normalize();
  const scalp = [];
  for (let i = 0; i < p.count; i++) {
    const q = V(p.getX(i), p.getY(i), p.getZ(i)).sub(HEAD);
    const line = q.z > 0.02 ? 0.064 + Math.max(0, 1 - Math.abs(Math.abs(q.x) - 0.042) / 0.022) * 0.015 - smoothstep(0.052, 0.068, Math.abs(q.x)) * 0.02 : q.z > -0.02 ? 0.022 : -0.045;
    const ear = Math.abs(q.x) > 0.062 && q.y < 0.022 && q.z > -0.04;
    if (q.y > line + (r() - 0.5) * 0.008 && !ear && q.y > -0.06) scalp.push(i);
  }
  for (let s = 0; s < 5500; s++) {
    const i = scalp[r() * scalp.length | 0];
    let q = V(p.getX(i) + (r() - 0.5) * 0.004, p.getY(i) + (r() - 0.5) * 0.004, p.getZ(i) + (r() - 0.5) * 0.004);
    const n = V(nn.getX(i), nn.getY(i), nn.getZ(i)), top = smoothstep(0.04, 0.095, q.y - HEAD.y);
    const len = 0.022 + top * 0.04 + r() * 0.012, flow = V(0.45 * top + (r() - 0.5) * 0.35, -0.75 + top * 0.5, -0.8).normalize(), pts = [q.clone()];
    for (let k = 1; k <= 4; k++) {
      q = q.clone().addScaledVector(flow, len / 4);
      const d = f(q.x, q.y, q.z), lift = 0.0015 + Math.sin(k / 4 * 2.2) * (0.003 + top * 0.012) * (0.6 + r() * 0.5);
      q.addScaledVector(normal(q), lift - d); pts.push(q);
    }
    strands.push({ pts, n });
  }
  // barbe et moustache : poils courts plantés sur le bas du visage, bouche dégagée
  const beard = [], chin = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - HEAD.x, y = p.getY(i) - HEAD.y, z = p.getZ(i) - HEAD.z, ax = Math.abs(x);
    const top = -0.05 + smoothstep(0.022, 0.062, ax) * 0.04;                 // ligne des joues
    const mouth = ax < 0.026 && y > -0.072 && y < -0.052 && z > 0.06;
    const nose = y > -0.047 && z > 0.084;
    if (y < top && y > -0.125 && z > -0.012 + Math.max(0, -y - 0.09) * 0.6 && !mouth && !nose) chin.push(i);
  }
  for (let s = 0; s < 4000; s++) {
    const i = chin[r() * chin.length | 0];
    let q = V(p.getX(i) + (r() - 0.5) * 0.003, p.getY(i) + (r() - 0.5) * 0.003, p.getZ(i) + (r() - 0.5) * 0.003);
    const n = V(nn.getX(i), nn.getY(i), nn.getZ(i)), x = q.x - HEAD.x, y = q.y - HEAD.y;
    const full = smoothstep(-0.045, -0.085, y), len = 0.006 + full * 0.018 + r() * 0.006;
    const flow = V(x * 3 + (r() - 0.5) * 0.7, -1, (r() - 0.5) * 0.5).normalize(), pts = [q.clone()];
    for (let k = 1; k <= 3; k++) {
      q = q.clone().addScaledVector(flow, len / 3);
      q.addScaledVector(normal(q), 0.001 + k / 3 * (0.002 + full * 0.007) * (0.5 + r()) - f(q.x, q.y, q.z)); pts.push(q);
    }
    beard.push({ pts, n });
  }
  const brows = [], lashes = [], at = (x, y, z) => V(x, y, z).add(HEAD);
  /** Point de la peau devant (x, y) : on avance depuis l'extérieur, à pas bornés (loin de toute forme le champ vaut 1 :
      sans borne le rayon sautait par-dessus la tête et filait à 48 m, des sourcils en pointillé au sol derrière le
      personnage). null si le rayon passe vraiment à côté. */
  const surf = (x, y) => { const q = at(x, y, 0.13); for (let i = 0; i < 60; i++) { const d = f(q.x, q.y, q.z); if (d < 0.0004) break; q.z -= Math.min(d, 0.01) * 0.8; } return q.z > HEAD.z ? q : null; };
  for (const s of [-1, 1]) {
    for (let i = 0; i < 700; i++) {                                           // moustache
      const t = r(), x = s * (0.001 + t * 0.029), y = -0.0475 - t * t * 0.012 - r() * 0.006;
      const a = surf(x, y); if (!a) continue;
      const n = normal(a), drop = 0.004 + r() * 0.004 + t * 0.004;
      beard.push({ pts: [a.clone().addScaledVector(n, 0.001), a.clone().add(V(s * 0.004, -drop * 0.5, 0.0045)), a.clone().add(V(s * (0.007 + t * 0.004), -drop * 1.3, 0.003 - t * 0.006))], n });
    }
    for (let i = 0; i < 520; i++) {
      const t = r(), x = s * (0.011 + t * 0.042), y = 0.027 + Math.sin(t * 2.6) * 0.006 + (r() - 0.5) * 0.0095 * (1 - t * 0.5);
      const a = surf(x, y), b = surf(x + s * 0.0075, y + 0.0035 - t * 0.0055); if (!a || !b) continue;
      const n = normal(a);
      brows.push({ pts: [a.addScaledVector(n, 0.0006), b.addScaledVector(n, 0.0018)], n });
    }
    for (let i = 0; i < 90; i++) {
      const t = r(), upper = i < 66, x = s * (0.0175 + t * 0.028), y = upper ? 0.0078 + Math.sin(t * Math.PI) * 0.0035 : 0.0055 - Math.sin(t * Math.PI) * 0.0062;
      const a = at(x, y, 0.0755 + Math.sin(t * Math.PI) * (upper ? 0.0052 : 0.0036) - t * 0.002), len = upper ? 0.0065 : 0.003;
      lashes.push({ pts: [a, a.clone().add(V(s * (t - 0.4) * len * 0.8, upper ? len * 0.15 : -len * 0.4, len * 0.7)), a.clone().add(V(s * (t - 0.4) * len * 1.4, upper ? len * 0.65 : -len * 0.7, len))], n: V(0, 1, 0.3).normalize() });
    }
  }
  return { scalp: ribbons(strands, 0.0012, new THREE.Color(0x3a2a1e), r, 0.32), beard: ribbons(beard, 0.0007, new THREE.Color(0x3d2b1e), r, 0.34), brows: ribbons(brows, 0.0002, new THREE.Color(0x3a2a1c), r, 0.25), lashes: ribbons(lashes, 0.00018, new THREE.Color(0x140c08), r) };
}

// ------------------------------------------------------------ corps et vêtements
function handPrims(s, n) {
  const W = JOINTS['hand' + n], o = k => ({ k, bone: 'hand' + n });
  const P = (x, y, z) => [W[0] + s * x, W[1] + y, W[2] + z];
  const list = [cap(P(-0.004, 0.025, -0.004), P(0.004, -0.02, 0.0), 0.027, 0.026, { ...o(0.012), sx: 0.75, sz: 1.2 }), ell(P(0.006, -0.048, 0.004), [0.018, 0.045, 0.043], o(0.012))];
  [[0.029, 0.04, 0.0095], [0.01, 0.047, 0.0098], [-0.01, 0.044, 0.0093], [-0.029, 0.033, 0.0083]].forEach(([z, len, rad]) => {
    const a = P(0.008, -0.078, z), b = P(0.0, -0.078 - len * 0.62, z * 1.05), c = P(-0.014, -0.078 - len * 1.08, z * 1.08);
    list.push(cap(a, b, rad, rad * 0.9, o(0.004)), cap(b, c, rad * 0.9, rad * 0.78, o(0.002)));
  });
  list.push(cap(P(-0.002, -0.022, 0.028), P(-0.008, -0.055, 0.05), 0.015, 0.0115, o(0.012)), cap(P(-0.008, -0.055, 0.05), P(-0.016, -0.085, 0.052), 0.0112, 0.009, o(0.003)));
  return list;
}

function jacketPrims() {
  const b = (bone, k = 0.035, extra = {}) => ({ bone, k, ...extra });
  const P = [
    cap([0, 0.96, 0], [0, 1.13, -0.002], 0.122, 0.11, b('spine', 0.04, { sx: 1.26, sz: 0.93 })),
    cap([0, 1.13, -0.002], [0, 1.32, -0.006], 0.112, 0.134, b('spine', 0.05, { sx: 1.18, sz: 0.9 })),
    cap([0, 1.28, -0.008], [0, 1.4, -0.012], 0.128, 0.11, b('chest', 0.05, { sx: 1.2, sz: 0.88 })),
    cap([-0.105, 1.425, -0.015], [0.105, 1.425, -0.015], 0.052, 0.052, b('chest', 0.065)),
    cap([0, 1.49, -0.014], [0, 1.555, -0.008], 0.074, 0.07, b('neck', 0.02)),
    cap([0, 1.49, -0.008], [0, 1.64, -0.002], 0.059, 0.059, { k: 0.004, cut: true }),
  ];
  for (const [n, s] of [['L', 1], ['R', -1]]) {
    const A = JOINTS['arm' + n], F = JOINTS['fore' + n], W = JOINTS['hand' + n];
    P.push(cap([s * 0.13, 1.44, -0.015], A, 0.054, 0.056, b('chest', 0.05)), cap(A, F, 0.056, 0.045, b('arm' + n, 0.03)),
      cap(F, [W[0] - s * 0.002, W[1] + 0.035, W[2]], 0.049, 0.038, b('fore' + n, 0.022)),
      cap([W[0] - s * 0.008, W[1] + 0.048, W[2]], [W[0] - s * 0.003, W[1] + 0.022, W[2]], 0.0415, 0.041, b('fore' + n, 0.004)),
      // poches à rabat
      ell([s * 0.082, 1.08, 0.099], [0.05, 0.012, 0.014], b('spine', 0.006)), ell([s * 0.082, 1.05, 0.094], [0.046, 0.04, 0.013], b('spine', 0.01)));
  }
  P.push({ cut: true, k: 0.003, lo: [-0.12, 1.53, -0.12], hi: [0.12, 1.72, 0.12], d: (x, y, z) => Math.max(1.542 + z * -0.12 - y, Math.hypot(x, z + 0.012) - 0.1) });
  P.push({ cut: true, k: 0.004, lo: [-0.3, 0.8, -0.2], hi: [0.3, 0.945, 0.2], d: (x, y) => Math.max(y - 0.945, Math.abs(x) - 0.19) });
  P.push(cap([0, 0.975, 0.11], [0, 1.43, 0.096], 0.004, 0.004, { k: 0.004, cut: true }));
  return P;
}
const folds = (x, y, z) => {
  let d = (noise2(x * 38 + z * 21, y * 30) - 0.5) * 0.0045;
  for (const [cy, amp, ax] of [[1.15, 0.0045, 0.245], [1.02, 0.003, 0], [0.5, 0.0045, 0.105], [0.17, 0.005, 0.11], [0.88, 0.003, 0.08]]) {
    const w = Math.exp(-(((y - cy) / 0.055) ** 2) - ((Math.abs(x) - ax) / 0.11) ** 2);
    if (w > 0.02) d += Math.sin(y * 150 + Math.sin(x * 40 + z * 55) * 2.5 + noise2(x * 25, z * 25) * 5) * amp * w;
  }
  return d;
};

function trouserPrims() {
  const P = [ell([0, 0.935, -0.004], [0.15, 0.09, 0.103], { bone: 'hips', k: 0.035 })];
  for (const [n, s] of [['L', 1], ['R', -1]]) {
    const L = JOINTS['leg' + n], K = JOINTS['shin' + n], F = JOINTS['foot' + n];
    P.push(cap([L[0] * 0.93, L[1], L[2]], K, 0.082, 0.057, { bone: 'leg' + n, k: 0.02 }), cap(K, [F[0], 0.2, F[2]], 0.058, 0.052, { bone: 'shin' + n, k: 0.02 }),
      ell([s * 0.07, 0.9, -0.045], [0.075, 0.08, 0.07], { bone: 'leg' + n, k: 0.03 }));
  }
  return P;
}
function bootPrims() {
  const P = [];
  for (const [n, s] of [['L', 1], ['R', -1]]) {
    const F = JOINTS['foot' + n], x = F[0];
    P.push(cap([x, 0.27, -0.008], [x, 0.1, -0.012], 0.062, 0.054, { bone: 'shin' + n, k: 0.012 }),
      cap([x, 0.082, -0.022], [x + s * 0.006, 0.055, 0.115], 0.054, 0.046, { bone: 'foot' + n, k: 0.028, sx: 1.04 }),
      cap([x, 0.022, -0.042], [x + s * 0.007, 0.022, 0.125], 0.0, 0.0, { bone: 'foot' + n }),
      cap([x, 0.028, -0.03], [x + s * 0.007, 0.028, 0.118], 0.053, 0.05, { bone: 'foot' + n, k: 0.004, sx: 1.12 }),
      cap([x, 0.268, -0.008], [x, 0.29, -0.008], 0.066, 0.066, { bone: 'shin' + n, k: 0.003 }));
  }
  P.push(ell([0, -0.052, 0.04], [0.3, 0.05, 0.3], { cut: true, k: 0.002 }));
  return P;
}

/** Allège un maillage en fusionnant les sommets d'une même case : mêmes attributs, index réduit. */
function lighter(geo, cell) {
  const p = geo.attributes.position, seen = new Map(), rep = new Uint32Array(p.count), src = geo.index.array, out = [];
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) / cell)},${Math.round(p.getY(i) / cell)},${Math.round(p.getZ(i) / cell)}`; if (!seen.has(k)) seen.set(k, i); rep[i] = seen.get(k); }
  for (let i = 0; i < src.length; i += 3) { const a = rep[src[i]], b = rep[src[i + 1]], c = rep[src[i + 2]]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
  const g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(geo.attributes)) g.setAttribute(n, a); g.setIndex(out); return g;
}
const GHOST = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

export function figure() {
  const bones = {}, root = new THREE.Group();
  for (const n of NAMES) { const b = bones[n] = new THREE.Bone(); const p = PARENT[n], at = V(...JOINTS[n]); if (p) at.sub(V(...JOINTS[p])); b.position.copy(at); (p ? bones[p] : root).add(b); }
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(NAMES.map(n => bones[n]));
  const fine = [], coarse = [];
  const add = (geo, mat) => {
    const m = new THREE.SkinnedMesh(geo, mat), l = new THREE.SkinnedMesh(lighter(geo, 0.017), GHOST); l.userData.mat = mat;
    for (const o of [m, l]) { root.add(o); o.bind(skeleton, new THREE.Matrix4()); o.receiveShadow = true; o.frustumCulled = false; }
    l.castShadow = true; fine.push(m); coarse.push(l); return m;
  };
  /** De près : maillage fin (l'allégé ne sert qu'aux ombres). De loin : maillage allégé seul. */
  const detail = near => { for (const m of fine) m.visible = near; for (const l of coarse) l.material = near ? GHOST : l.userData.mat; };
  const color = hex => { const k = new THREE.Color(hex); return c => c.copy(k); };
  const part = (prims, cell, tone, mat, wr, sigma) => add(skin(paint(mesh(prims, cell, wr), tone), prims, sigma), mat);

  const skinMat = material({ roughness: 0.5, specularIntensity: 0.55, sheen: 0.25, sheenColor: 0xff9a80, sheenRoughness: 0.6, emissive: 0x160403 }, 1300, 0.00022, 0.3);
  const headP = headPrims(), head = part(headP, 0.003, skinTone, skinMat, ageing, 0.018);
  head.receiveShadow = false;
  for (const [n, s] of [['L', 1], ['R', -1]]) part(handPrims(s, n), 0.0042, (c, x, y, z) => { c.copy(SKIN).lerp(FLUSH, smoothstep(0.82, 0.76, y) * 0.5); }, skinMat);

  const coat = material({ roughness: 0.72, clearcoat: 0.05, clearcoatRoughness: 0.6, side: THREE.DoubleSide }, 420, 0.0006, 0.35);
  const seam = new THREE.Color(0xb98a3c), yellow = new THREE.Color(0x16343f);
  part(jacketPrims(), 0.01, (c, x, y, z) => {
    c.copy(yellow);
    const line = (v, at, w = 0.0035) => smoothstep(w, w * 0.4, Math.abs(v - at));
    c.lerp(seam, line(y, 0.99, 0.022) * 0.7);   // un ourlet assez large pour le maillage
  }, coat, folds, 0.028);
  part(trouserPrims(), 0.011, (c, x, y, z) => { c.set(0x22242c); c.offsetHSL(0, 0, (noise2(x * 60 + z * 40, y * 14) - 0.5) * 0.05 + Math.max(0, z) * 0.12); if (Math.abs(y - 0.955) < 0.02) c.set(0x3a2516); }, material({ roughness: 0.88 }, 900, 0.00045, 0.2), folds, 0.028);
  part(bootPrims(), 0.0085, (c, x, y) => { c.set(y < 0.04 ? 0x161310 : 0x3b2415); if (Math.abs(y - 0.043) < 0.004) c.set(0x8a6a40); if (y > 0.263) c.set(0x23150c); }, material({ roughness: 0.55, clearcoat: 0.2 }, 650, 0.0007, 0.4), null, 0.012);

  // yeux : globes avec cornée brillante, solidaires de la tête
  const attach = o => { o.position.sub(V(...JOINTS.head)); bones.head.add(o); return o; };
  const eyeMat = new THREE.MeshPhysicalMaterial({ map: eyeTexture(), roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.03 });
  const eyes = [-1, 1].map(s => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 40, 40).rotateX(Math.PI / 2), eyeMat); e.position.set(HEAD.x + s * 0.031, HEAD.y + 0.007, HEAD.z + 0.0648); return attach(e); });
  const H = hair(head.geometry, headP), hairMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide, anisotropy: 0, sheen: 0.3, sheenColor: 0x9a6a40 });
  for (const [geo, cast] of [[H.scalp, true], [H.beard, true], [H.brows, false], [H.lashes, false]]) { const m = new THREE.Mesh(geo, hairMat); m.castShadow = cast; m.receiveShadow = true; m.position.set(0, 0, 0); attach(m); }

  // boutons-pression et tirette, portés par le buste
  const metal = new THREE.MeshStandardMaterial({ color: 0x8d8a80, metalness: 0.9, roughness: 0.3 });
  const f = field(jacketPrims(), folds);
  const onCoat = (x, y) => { let z = 0.25; while (z > 0 && f(x, y, z) > 0.0008) z -= Math.max(f(x, y, z) * 0.6, 0.0006); return z; };
  const clip = (geo, x, y, bone) => { const m = new THREE.Mesh(geo, metal); m.position.set(x, y, onCoat(x, y) + 0.002).sub(V(...JOINTS[bone])); bones[bone].add(m); m.castShadow = true; };
  for (const y of [1.06, 1.17, 1.3]) clip(new THREE.SphereGeometry(0.007, 12, 8).scale(1, 1, 0.5), 0.027, y, y > 1.25 ? 'chest' : 'spine');
  for (const s of [-1, 1]) clip(new THREE.SphereGeometry(0.0055, 10, 8).scale(1, 1, 0.5), s * 0.082, 1.066, 'spine');

  return { root, detail, head: bones.head, hips: bones.hips, spine: bones.spine, neck: bones.neck, eyes,
    armL: bones.armL, armR: bones.armR, foreL: bones.foreL, foreR: bones.foreR, legL: bones.legL, legR: bones.legR, shinL: bones.shinL, shinR: bones.shinR };
}
