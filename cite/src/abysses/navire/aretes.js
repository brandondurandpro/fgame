// Géométrie du vaisseau : des listes de triangles que l'on coupe au plan, puis que l'on prépare pour l'ombrage.
// preparer() calcule des normales à arêtes franches et, pour chaque triangle, la distance à ses arêtes vives,
// la normale de la face voisine et le sens (saillant ou rentrant) : le nuanceur en tire des arrondis de 1 à 2 cm,
// l'usure des arêtes saillantes et la crasse des angles rentrants (matiere.js).
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';

const sous = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const point = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unite = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Une BufferGeometry → liste de triangles [[p0, p1, p2], …]. La géométrie est libérée. */
export function triangles(g) {
  const h = g.index ? g.toNonIndexed() : g, p = h.attributes.position, l = [];
  for (let i = 0; i < p.count; i += 3) l.push([0, 1, 2].map(k => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]));
  if (h !== g) h.dispose();
  g.dispose();
  return l;
}

/** Polygone convexe coupé par le plan n·p = d : la partie du côté demandé (signe +1 : n·p > d). */
function cote(poly, n, d, signe) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], sa = (point(a, n) - d) * signe, sb = (point(b, n) - d) * signe;
    if (sa > 0) out.push(a);
    if ((sa > 0) !== (sb > 0)) { const t = sa / (sa - sb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
  }
  return out;
}
const eventail = (poly, dans) => {
  for (let i = 2; i < poly.length; i++) {
    const t = [poly[0], poly[i - 1], poly[i]], n = croix(sous(t[1], t[0]), sous(t[2], t[0]));
    if (Math.hypot(n[0], n[1], n[2]) > 1e-9) dans.push(t);
  }
};

/** Sépare des triangles selon un volume convexe donné par ses plans [n, d] (dedans : n·p < d pour tous). */
export function decouper(liste, plans) {
  const dedans = [], dehors = [];
  for (const t of liste) {
    if (plans.some(([n, d]) => t.every(p => point(p, n) >= d - 1e-6))) { dehors.push(t); continue; }   // séparé : intact
    let reste = t;
    for (const [n, d] of plans) {
      const ext = cote(reste, n, d, 1);
      if (ext.length >= 3) eventail(ext, dehors);
      reste = cote(reste, n, d, -1);
      if (reste.length < 3) break;
    }
    if (reste.length >= 3) eventail(reste, dedans);
  }
  return { dedans, dehors };
}
/** Subdivise jusqu'à ce qu'aucune arête ne s'étende de plus de `pas` sur cet axe : deux triangles voisins coupent leur
 *  arête commune aux mêmes milieux, donc aucune fente une fois courbés. */
export function affiner(liste, axe, pas) {
  const out = [], file = [...liste], milieu = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  while (file.length) {
    const t = file.pop();
    let k = -1, m = pas;
    for (let i = 0; i < 3; i++) { const d = Math.abs(t[i][axe] - t[(i + 1) % 3][axe]); if (d > m) { m = d; k = i; } }
    if (k < 0) { out.push(t); continue; }
    const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], h = milieu(a, b);
    file.push([a, h, c], [h, b, c]);
  }
  return out;
}
export const plansBoite = (x0, x1, y0, y1, z0, z1) => [[[-1, 0, 0], -x0], [[1, 0, 0], x1], [[0, -1, 0], -y0], [[0, 1, 0], y1], [[0, 0, -1], -z0], [[0, 0, 1], z1]];

export const normale = t => unite(croix(sous(t[1], t[0]), sous(t[2], t[0])));
export const centre = t => [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3];

/** Soude les sommets confondus : un numéro par position. */
export function souder(liste, pas = 2e-4) {
  const cle = new Map();
  const ids = liste.map(t => t.map(p => {
    const k = `${Math.round(p[0] / pas)},${Math.round(p[1] / pas)},${Math.round(p[2] / pas)}`;
    let v = cle.get(k); if (v === undefined) cle.set(k, v = cle.size); return v;
  }));
  return { ids, n: cle.size };
}

const VIF = Math.cos(30 * Math.PI / 180);

/**
 * Triangles → BufferGeometry prête pour la matière du vaisseau.
 * zone : nombre ou (triangle, normale, centre) → nombre.
 */
export function preparer(liste, zone = 0) {
  const { ids } = souder(liste);
  // plaques cintrées : la normale de face vient aussi du cintrage (un éclat de triangle presque plat en aurait une folle,
  // prise pour une arête vive, qui salirait toute la face)
  const N = liste.map(t => t.n ? unite([0, 1, 2].map(k => t.n[0][k] + t.n[1][k] + t.n[2][k])) : normale(t)), aires = liste.map(t => { const c = croix(sous(t[1], t[0]), sous(t[2], t[0])); return Math.hypot(c[0], c[1], c[2]) / 2; });
  const aretes = new Map(), sommets = new Map();
  liste.forEach((t, i) => {
    for (let k = 0; k < 3; k++) {
      (sommets.get(ids[i][k]) ?? sommets.set(ids[i][k], []).get(ids[i][k])).push(i);
      const a = ids[i][(k + 1) % 3], b = ids[i][(k + 2) % 3], key = a < b ? `${a}|${b}` : `${b}|${a}`;   // l'arête face au sommet k
      (aretes.get(key) ?? aretes.set(key, []).get(key)).push([i, k]);
    }
  });
  const n = liste.length * 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), zn = new Float32Array(n);
  const D = new Float32Array(n * 3).fill(10), C = new Float32Array(n * 3), V = [0, 1, 2].map(() => new Float32Array(n * 3));
  // les arêtes vives, vues de chaque côté, rangées par sommet
  let seules = 0;
  const vives = new Map(), ranger = (v, e) => (vives.get(v) ?? vives.set(v, []).get(v)).push(e);
  for (const l of aretes.values()) {
    if (l.length < 2) { seules++; continue; }
    for (const [i, k] of l) {
      if (liste[i].lisse) continue;                 // tubes : surface continue, aucun arrondi à simuler
      // la face voisine la plus écartée de la nôtre
      let j = -1, m = 2;
      for (const [o] of l) if (o !== i) { const d = point(N[i], N[o]); if (d < m) { m = d; j = o; } }
      if (j < 0 || m > VIF || m < -0.985) continue;
      const a = liste[i][(k + 1) % 3], b = liste[i][(k + 2) % 3];
      // saillant si l'autre face plonge sous la nôtre
      const e = { a, dir: unite(sous(b, a)), face: i, autre: N[j], signe: point(croix(N[i], N[j]), sous(b, a)) > 0 ? 1 : -1 };   // d'après le sens de l'arête, sûr même cintré
      ranger(ids[i][(k + 1) % 3], e); ranger(ids[i][(k + 2) % 3], e);
    }
  }
  // chaque triangle reçoit les (au plus trois) droites vives de son côté qui passent par ses sommets : la distance à
  // une droite varie linéairement sur le triangle, l'arrondi reste donc continu d'un triangle à l'autre
  liste.forEach((t, i) => {
    const trouvees = [];
    for (let s = 0; s < 3; s++) for (const e of vives.get(ids[i][s]) ?? []) {
      if (point(N[e.face], N[i]) < VIF) continue;
      const lat = unite(croix(N[i], e.dir)), d = [0, 0, 0];
      let plus = false, moins = false, loin = 0;
      for (let v = 0; v < 3; v++) {
        const w = sous(t[v], e.a), c = point(w, lat);
        if (c > 1e-4) plus = true; else if (c < -1e-4) moins = true;
        d[v] = Math.hypot(...croix(w, e.dir)); loin = Math.max(loin, d[v]);
      }
      if ((plus && moins) || loin < 1e-5) continue;
      const pres = Math.min(...d);
      if (trouvees.some(f => point(f.e.autre, e.autre) > 0.999 && f.d.every((x, v) => Math.abs(x - d[v]) < 2e-3))) continue;
      trouvees.push({ e, d, pres, somme: d[0] + d[1] + d[2] });
    }
    trouvees.sort((a, b) => a.pres - b.pres || a.somme - b.somme);
    trouvees.slice(0, 3).forEach(({ e, d }, k) => {
      for (let v = 0; v < 3; v++) {
        D[(i * 3 + v) * 3 + k] = d[v];
        C[(i * 3 + v) * 3 + k] = e.signe;
        V[k].set(e.autre, (i * 3 + v) * 3);
      }
    });
  });
  liste.forEach((t, i) => {
    const z = typeof zone === 'function' ? zone(t, N[i], centre(t)) : zone;
    for (let k = 0; k < 3; k++) {
      let m = [0, 0, 0];
      for (const j of sommets.get(ids[i][k])) if (point(N[i], N[j]) >= VIF) { m[0] += N[j][0] * aires[j]; m[1] += N[j][1] * aires[j]; m[2] += N[j][2] * aires[j]; }
      m = t.n ? t.n[k] : Math.hypot(...m) > 1e-12 ? unite(m) : N[i];
      pos.set(t[k], (i * 3 + k) * 3); nor.set(m, (i * 3 + k) * 3); zn[i * 3 + k] = z;
    }
  });
  const g = new THREE.BufferGeometry();
  const att = (nom, a, k) => g.setAttribute(nom, new THREE.BufferAttribute(a, k));
  att('position', pos, 3); att('normal', nor, 3); att('zone', zn, 1); att('aD', D, 3); att('aC', C, 3); att('aN0', V[0], 3); att('aN1', V[1], 3); att('aN2', V[2], 3);
  g.userData.aretesSeules = seules;
  return g;
}

// ------------------------------------------------------------------ pièces ajoutées, toujours chanfreinées
/** Pavé chanfreiné centré en (x, y, z), tourné de rx, ry, rz (dans cet ordre). */
export function bloc(w, h, d, x = 0, y = 0, z = 0, c = 0.025, rx = 0, ry = 0, rz = 0) {
  c = Math.min(c, w * 0.3, h * 0.3, d * 0.3);
  const pts = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1])
    pts.push(new THREE.Vector3(sx * (w / 2), sy * (h / 2 - c), sz * (d / 2 - c)), new THREE.Vector3(sx * (w / 2 - c), sy * (h / 2), sz * (d / 2 - c)), new THREE.Vector3(sx * (w / 2 - c), sy * (h / 2 - c), sz * (d / 2)));
  return triangles(new ConvexGeometry(pts).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z));
}

/** Plaque polygonale chanfreinée : contour [[x, y]], épaisseur ep suivant +z, trous éventuels. */
export function plaque(contour, ep, c = 0.02, trous = []) {
  const v = p => new THREE.Vector2(p[0], p[1]);
  const s = new THREE.Shape(contour.map(v));
  for (const t of trous) s.holes.push(new THREE.Path(t.map(v)));
  const g = new THREE.ExtrudeGeometry(s, { depth: ep - 2 * c, bevelThickness: c, bevelSize: c, bevelOffset: -c, bevelSegments: 1 });
  return triangles(g.translate(0, 0, c));
}

/** Cylindre à bords cassés, d'axe y, transformé par la matrice donnée. */
export function rouleau(r, h, n = 14, c = 0.012, matrice = null) {
  c = Math.min(c, r * 0.4, h * 0.3);
  const profil = [[0, -h / 2], [r - c, -h / 2], [r, -h / 2 + c], [r, h / 2 - c], [r - c, h / 2], [0, h / 2]].map(p => new THREE.Vector2(p[0], p[1]));
  const g = new THREE.LatheGeometry(profil, n);
  if (matrice) g.applyMatrix4(matrice);
  return triangles(g).filter(t => Math.hypot(...croix(sous(t[1], t[0]), sous(t[2], t[0]))) > 1e-9);
}

const HAUT = new THREE.Vector3(0, 1, 0);
/** Barre ronde d'un point à un autre. */
export function barre(a, b, r, n = 10) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length();
  const m = new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(HAUT, d.normalize()), new THREE.Vector3(1, 1, 1));
  return rouleau(r, l, n, r * 0.3, m);
}

/** Tuyau ou câble lisse passant par des points (rayon r, n côtés), avec ses normales exactes. */
export function tube(points, r, n = 6, pas = 10) {
  const courbe = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(courbe, pas, r, n, false), p = g.attributes.position, q = g.attributes.normal, idx = g.index, l = [];
  for (let i = 0; i < idx.count; i += 3) {
    const v = [0, 1, 2].map(k => idx.getX(i + k));
    const t = v.map(j => [p.getX(j), p.getY(j), p.getZ(j)]);
    t.n = v.map(j => [q.getX(j), q.getY(j), q.getZ(j)]); t.lisse = true;
    l.push(t);
  }
  g.dispose();
  return l;
}

/** Boulon à tête hexagonale posé en p, d'axe nor : la tête seule, sans fond (16 triangles, on en pose des milliers). */
export function boulon(p, nor, r = 0.028) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromUnitVectors(HAUT, new THREE.Vector3(...nor).normalize()), new THREE.Vector3(1, 1, 1));
  const coin = (k, y) => [Math.cos(-k * Math.PI / 3) * r, y, Math.sin(-k * Math.PI / 3) * r], h = r * 0.45, l = [];
  for (let k = 0; k < 6; k++) { const a = coin(k, -h), b = coin(k + 1, -h), c = coin(k + 1, h), d = coin(k, h); l.push([a, b, c], [a, c, d]); }
  for (let k = 1; k < 5; k++) l.push([coin(0, h), coin(k, h), coin(k + 1, h)]);
  return transformer(l, m);
}

/** Applique une matrice à des triangles (les miroirs retournent l'enroulement). */
export function transformer(liste, m) {
  const v = new THREE.Vector3(), miroir = m.determinant() < 0;
  return liste.map(t => {
    const u = t.map(p => v.set(...p).applyMatrix4(m).toArray());
    const s = miroir ? [u[0], u[2], u[1]] : u;
    if (t.n) {
      const nm = new THREE.Matrix3().getNormalMatrix(m), n = t.n.map(x => v.set(...x).applyMatrix3(nm).normalize().toArray());
      s.n = miroir ? [n[0], n[2], n[1]] : n; s.lisse = t.lisse;
    }
    return s;
  });
}
