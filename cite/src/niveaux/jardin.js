// Le jardin intérieur : une serre de bronze sur l'océan. Fontaine, bassins à nénuphars, grands arbres en cuves,
// massifs, kiosque, lierre, et une allée dégagée jusqu'au grand vitrail (pan 1) dont la lumière tombe au sol.
// decorer({ lot, monde, M, j, n, y, h, groupe, q }) : lot.add(matiere, geometrie, tuile) ; monde.obstacles[j] / monde.disques[j] ;
// y = sol, h = plafond ; peut renvoyer une fonction (secondes, position) appelée tant que le niveau est affiché.
// Les formes végétales reprennent celles de jardins.js, en feuilles plus petites et plus nombreuses (vues de près).
import * as THREE from 'three';
import { EP, NOYAU, pan } from '../tour.js';
import { pilier } from '../hall.js';
import { rng, lerp } from '../../../src/util.js';

const TAU = Math.PI * 2;
const boite = (w, h, d, x, y, z, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z);
const cyl = (r0, r1, h, x, y, z, n = 24) => new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y + h / 2, z);
const anneau = (r, e, x, y, z, n = 40) => new THREE.TorusGeometry(r, e, 6, n).rotateX(Math.PI / 2).translate(x, y, z);
const disque = (r, x, y, z, n = 48) => new THREE.CircleGeometry(r, n).rotateX(-Math.PI / 2).translate(x, y, z);

/** Géométrie à couleurs par sommet, pour le feuillage. */
function geoVerte(pos, nor, col) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Houppier : un cœur bosselé et des centaines de feuilles, éclairés comme un volume (normales rayonnantes). */
function houppier(r, nb, taille, noyau) {
  const pos = [], nor = [], col = [], v = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const pousse = (p, nn, k) => { pos.push(p.x, p.y, p.z); nor.push(nn.x, nn.y, nn.z); col.push(k, k, k * 0.92); };
  const coeur = new THREE.IcosahedronGeometry(noyau, 1), cp = coeur.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    v.fromBufferAttribute(cp, i);
    const k = 1 + 0.3 * Math.sin(v.x * 7.1 + v.y * 3.3) * Math.sin(v.z * 6.4);
    pousse(a.copy(v).multiplyScalar(k), n.copy(v).normalize(), 0.32 + 0.2 * Math.max(0, v.y));
  }
  for (let i = 0; i < nb; i++) {
    const u = r() * 2 - 1, t = r() * TAU, s = Math.sqrt(1 - u * u), d = 0.55 + r() * 0.5;
    v.set(s * Math.cos(t), u, s * Math.sin(t)); c.copy(v).multiplyScalar(d);
    n.set(v.x, v.y + 0.5, v.z).normalize();
    a.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(taille);
    b.crossVectors(a, v).normalize().multiplyScalar(taille * 0.55);
    const clarte = lerp(0.65, 1.35, (v.y + 1) / 2) * (0.8 + r() * 0.4);
    const p = [c.clone().add(a), c.clone().add(b), c.clone().sub(a), c.clone().sub(b)];
    for (const i2 of [0, 1, 2, 0, 2, 3]) pousse(p[i2], n, clarte);
  }
  return geoVerte(pos, nor, col);
}

/** Touffe de lierre : des feuilles à plat contre la paroi (plan xy, vers +z). */
function rideau(r, nb) {
  const pos = [], nor = [], col = [], n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < nb; i++) {
    const ang = r() * 7, d = Math.sqrt(r());
    c.set(Math.cos(ang) * d * 0.9, Math.sin(ang) * d * 1.15, 0.03 + r() * 0.2);
    n.set((r() - 0.5) * 0.9, (r() - 0.2) * 0.9, 1).normalize();
    a.set(r() - 0.5, r() - 0.5, 0).normalize().multiplyScalar(0.17);
    b.crossVectors(n, a).normalize().multiplyScalar(0.11);
    const p = [c.clone().add(a), c.clone().add(b), c.clone().sub(a), c.clone().sub(b)], clarte = 0.65 + r() * 0.7;
    for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(p[k].x, p[k].y, p[k].z); nor.push(n.x, n.y, n.z); col.push(clarte, clarte, clarte * 0.92); }
  }
  return geoVerte(pos, nor, col);
}

/** Fougère : des frondes arquées et dentelées autour d'un pied (rayon 1). */
function fougere(r) {
  const pos = [], nor = [], col = [];
  const tri = (a, b, c, k) => { for (const p of [a, b, c]) { pos.push(...p); nor.push(0, 1, 0); col.push(k, k, k * 0.9); } };
  for (let f = 0; f < 13; f++) {
    const a = f / 13 * TAU + r() * 0.3, long = 0.75 + r() * 0.35, haut = 0.5 + r() * 0.5, s = Math.sin(a), c = Math.cos(a);
    const P = t => [s * long * t, haut * Math.sin(t * 2.4) * 0.9 + 0.02, c * long * t];
    for (let i = 0; i < 9; i++) {
      const t0 = i / 9, p = P(t0), q = P(t0 + 1 / 9), l = 0.17 * (1 - t0 * 0.8), k = 0.7 + t0 * 0.55;
      for (const e of [-1, 1]) tri(p, q, [p[0] + c * l * e + s * 0.07, p[1] - 0.03, p[2] - s * l * e + c * 0.07], k);
    }
  }
  return geoVerte(pos, nor, col);
}

/** Fleur : six pétales en coupe et un cœur clair (rayon 1). */
function fleur() {
  const pos = [], nor = [], col = [];
  const tri = (a, b, c, k) => { for (const p of [a, b, c]) { pos.push(...p); nor.push(0, 1, 0); col.push(k, k, k); } };
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU, b = a + 0.5, c = a - 0.5;
    tri([0, 0, 0], [Math.sin(c) * 0.65, 0.3, Math.cos(c) * 0.65], [Math.sin(a), 0.5, Math.cos(a)], 1);
    tri([0, 0, 0], [Math.sin(a), 0.5, Math.cos(a)], [Math.sin(b) * 0.65, 0.3, Math.cos(b) * 0.65], 0.85);
    tri([0, 0.28, 0], [Math.sin(a) * 0.25, 0.18, Math.cos(a) * 0.25], [Math.sin(a + 1.05) * 0.25, 0.18, Math.cos(a + 1.05) * 0.25], 1.5);
  }
  return geoVerte(pos, nor, col);
}

function toile(w, h, peindre) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; peindre(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
const mouchetis = (r, fond, teintes, n, min, max) => toile(512, 512, (g, w, h) => {
  g.fillStyle = fond; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, l = min + r() * (max - min);
    g.fillStyle = teintes[r() * teintes.length | 0];
    for (const dx of [0, -w]) for (const dy of [0, -h]) { g.beginPath(); g.ellipse(x + dx, y + dy, l, l * (0.35 + r() * 0.5), r() * 3, 0, TAU); g.fill(); }
  }
});

const VERTS = [0x4f8a34, 0x6a9e3c, 0x357a46, 0x86a844, 0x3f7c34, 0x2c6a48];
const PETALES = [0xff7a5c, 0xc78bff, 0xfff1d8, 0xffc247, 0xff5f8f, 0x7fd8ff];

export function decorer({ lot, monde, M, j, n, y, h, groupe }) {
  const r = rng(908), obstacles = monde.obstacles[j], disques = monde.disques[j];
  const F = k => pan(k, n.ap, EP);

  // ------------------------------------------------------------ matières
  const mat = o => new THREE.MeshStandardMaterial(o);
  const mousse = mat({ map: mouchetis(r, '#24391d', ['#3c5e24', '#557a2c', '#2d4a22', '#6b8a35', '#1d3018', '#7a8a3a'], 5200, 1.5, 7), roughness: 0.95, metalness: 0 });
  mousse.emissive.set(0xffffff); mousse.emissiveMap = mousse.map; mousse.emissiveIntensity = 0.07;
  const terre = mat({ color: 0x2c1c10, roughness: 1, metalness: 0 });
  const pierre = mat({ map: mouchetis(r, '#7d755f', ['#8f866c', '#6a6450', '#a39a7c', '#55604a', '#726a58'], 1800, 2, 12), roughness: 0.75, metalness: 0.05 });
  const ecorce = mat({ map: toile(256, 256, (g, w) => {
    g.fillStyle = '#4a3322'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 520; i++) { g.fillStyle = ['#2e1f13', '#65482f', '#3b2818', '#75593a', '#47522c'][r() * (r() < 0.06 ? 5 : 4) | 0]; g.fillRect(r() * w, r() * w, 2 + r() * 6, 14 + r() * 50); }
  }), roughness: 0.95, metalness: 0 });
  const rides = mouchetis(r, '#0d2c30', ['rgba(110,220,205,.22)', 'rgba(30,90,100,.5)', 'rgba(210,255,240,.14)', 'rgba(8,30,38,.6)'], 420, 6, 34);
  const eau = mat({ color: 0x0a2a2c, roughness: 0.07, metalness: 0.55, emissive: 0xffffff, emissiveMap: rides, emissiveIntensity: 0.75 });
  const luciole = mat({ color: 0x101a14, emissive: 0x8fffd0, emissiveIntensity: 1.5 });

  const feuillage = mat({ vertexColors: true, roughness: 0.7, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.9 });
  // les deux faces d'une feuille gardent la même normale ; une faible lueur évite le noir dans la pénombre
  feuillage.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.13;');
  };
  feuillage.customProgramCacheKey = () => 'feuillage-serre';

  const formes = { houppier: houppier(r, 520, 0.14, 0.5), buisson: houppier(r, 260, 0.17, 0.42), lierre: rideau(r, 120), fougere: fougere(r), fleur: fleur() };
  const lots = { houppier: [], buisson: [], lierre: [], fougere: [], fleur: [] };
  const plante = (type, x, yy, z, sx, sy = sx, sz = sx, c = VERTS[r() * VERTS.length | 0], ry = r() * TAU) => lots[type].push({ x, y: yy, z, sx, sy, sz, ry, c });
  const fleurit = (x, yy, z, s = 0.09 + r() * 0.08) => plante('fleur', x, yy, z, s, s, s, PETALES[r() * PETALES.length | 0]);

  /** Branche effilée d'un point à l'autre. */
  const HAUT = new THREE.Vector3(0, 1, 0), qt = new THREE.Quaternion();
  function tige(a, b, r0, r1, m = ecorce, nf = 9) {
    const d = new THREE.Vector3().subVectors(b, a), L = d.length();
    lot.add(m, new THREE.CylinderGeometry(r1, r0, L, nf).translate(0, L / 2, 0).applyQuaternion(qt.setFromUnitVectors(HAUT, d.normalize())).translate(a.x, a.y, a.z));
  }
  const V = (x, yy, z) => new THREE.Vector3(x, yy, z);

  /** Tapis de plantes sur un disque de terre : fougères, buissons et fleurs. */
  function garnir(x, z, sol, ray, { dedans = 0, densite = 1 } = {}) {
    const surface = Math.PI * (ray * ray - dedans * dedans);
    const point = () => { const a = r() * TAU, d = Math.sqrt(lerp(dedans * dedans, ray * ray, r())); return [x + Math.cos(a) * d, z + Math.sin(a) * d]; };
    for (let i = 0; i < surface * 0.55 * densite; i++) { const [px, pz] = point(), s = 0.3 + r() * 0.35; plante('buisson', px, sol + s * 0.35, pz, s, s * 0.75, s); }
    for (let i = 0; i < surface * 0.4 * densite; i++) { const [px, pz] = point(), s = 0.45 + r() * 0.4; plante('fougere', px, sol, pz, s); }
    for (let i = 0; i < surface * 3.2 * densite; i++) { const [px, pz] = point(), ht = 0.1 + r() * 0.42; tige(V(px, sol, pz), V(px, sol + ht, pz), 0.009, 0.006, mousse, 3); fleurit(px, sol + ht, pz); }
  }

  /** Cuve ronde : margelle de pierre cerclée de laiton, terre, mousse. Renvoie la hauteur de la terre. */
  function cuve(x, z, ray, haut = 0.55) {
    lot.add(pierre, new THREE.CylinderGeometry(ray, ray + 0.08, haut, 40, 1, true).translate(x, y + haut / 2, z), 2);
    lot.add(pierre, new THREE.RingGeometry(ray - 0.24, ray + 0.06, 40).rotateX(-Math.PI / 2).translate(x, y + haut, z), 2);
    lot.add(terre, new THREE.CylinderGeometry(ray - 0.24, ray - 0.24, 0.14, 40, 1, true).translate(x, y + haut - 0.07, z));
    lot.add(mousse, disque(ray - 0.23, x, y + haut - 0.07, z, 40), 4);
    lot.add(M.laiton, anneau(ray + 0.06, 0.035, x, y + haut - 0.02, z, 48)); lot.add(M.laiton, anneau(ray + 0.09, 0.03, x, y + 0.07, z, 48));
    for (let i = 0, nb = Math.round(ray * 5); i < nb; i++) { const a = i / nb * TAU; lot.add(M.ambre, boite(0.06, haut * 0.4, 0.04, x + Math.sin(a) * (ray + 0.07), y + haut * 0.47, z + Math.cos(a) * (ray + 0.07), a)); }
    lot.add(mousse, disque(ray + 1.15, x, y + 0.016, z), 4);
    obstacles.push({ x, z, r: ray + 0.06, y1: y + 1.4, bas: true });
    return y + haut - 0.07;
  }

  /** Grand arbre : tronc noueux, racines, branches, et des bouquets de feuilles au bout de chacune. */
  function arbre(x, z, H, ray, teinte) {
    const sol = cuve(x, z, ray);
    const fut = V(x + (r() - 0.5) * 0.7, sol + H * 0.42, z + (r() - 0.5) * 0.7), pied = V(x, sol - 0.1, z), ep = H * 0.033;
    const milieu = V(x + (r() - 0.5) * 0.6, sol + H * 0.2, z + (r() - 0.5) * 0.6);
    tige(pied, milieu, ep * 1.25, ep * 0.9); tige(milieu, fut, ep * 0.92, ep * 0.72);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + r(); tige(V(x, sol + 0.75, z), V(x + Math.cos(a) * (ep * 3.6), sol - 0.05, z + Math.sin(a) * (ep * 3.6)), ep * 0.45, ep * 0.1); }
    const cime = V(fut.x, sol + H * 0.82, fut.z);
    tige(fut, cime, ep * 0.7, ep * 0.2);
    /** Ramène un bouquet de rayon s à l'intérieur des murs. */
    const dansLaSalle = (p, s) => {
      for (let k = 0; k < 8; k++) { const f = F(k), e = f.nx * p.x + f.nz * p.z - (f.d - s * 1.2 - 0.15); if (e > 0) { p.x -= e * f.nx; p.z -= e * f.nz; } }
      return p;
    };
    for (const [p, ray2] of [[milieu, ep * 0.92], [fut, ep * 0.72]]) lot.add(ecorce, new THREE.SphereGeometry(ray2, 9, 7).translate(p.x, p.y, p.z));   // les coudes du tronc
    const bouquet = (p, s) => plante('houppier', p.x, p.y, p.z, s, s * 0.8, s, teinte ?? VERTS[r() * VERTS.length | 0]);
    bouquet(cime, H * 0.15);
    const nb = Math.round(H * 0.6);
    for (let i = 0; i < nb; i++) {
      const a = i * 2.4 + r() * 0.5, t = i / nb, d = H * (0.17 + r() * 0.09) * (1 - t * 0.35);
      const bout = V(fut.x + Math.cos(a) * d, sol + H * (0.47 + t * 0.3) + r() * 0.6, fut.z + Math.sin(a) * d);
      const depart = V(fut.x, sol + H * (0.36 + t * 0.26), fut.z), taille = H * (0.1 + r() * 0.035);
      dansLaSalle(bout, taille);
      tige(depart, bout, ep * 0.4, ep * 0.1);
      bouquet(bout, taille);
      if (r() < 0.6) bouquet(V(lerp(fut.x, bout.x, 0.6), bout.y + H * 0.08, lerp(fut.z, bout.z, 0.6)), H * 0.095);
      for (let k = 0; k < 2; k++) if (r() < 0.45) {   // lianes pendues aux branches
        const t2 = 0.5 + r() * 0.4, px = lerp(depart.x, bout.x, t2), py = lerp(depart.y, bout.y, t2), pz = lerp(depart.z, bout.z, t2);
        const long = Math.min(1 + r() * 2.5, py - y - 3);
        if (long > 0.6) { tige(V(px, py, pz), V(px, py - long, pz), 0.018, 0.012, ecorce, 4); for (let d2 = 0.4; d2 < long; d2 += 0.45) plante('lierre', px, py - d2, pz, 0.28, 0.28, 0.28); }
      }
    }
    garnir(x, z, sol, ray - 0.35, { dedans: ep * 2.5 });
    obstacles.push({ x, z, r: ep * 1.5, y1: y + H * 0.45 });
  }

  /** Massif rond, avec au centre une gerbe haute. */
  function massif(x, z, ray) {
    const sol = cuve(x, z, ray, 0.5);
    garnir(x, z, sol, ray - 0.35, { densite: 1.5 });
    for (let i = 0; i < 7; i++) { const a = r() * TAU, d = r() * ray * 0.35, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, ht = 0.8 + r() * 1.1; tige(V(px, sol, pz), V(px, sol + ht, pz), 0.02, 0.012, ecorce, 4); fleurit(px, sol + ht, pz, 0.11 + r() * 0.05); }
  }

  // ------------------------------------------------------------ les grands arbres et les massifs
  arbre(-7, 17.5, 15, 2.8);
  arbre(-18, 12, 11, 2.2); arbre(-22.2, -4, 12, 2.2); arbre(-15, -17, 12.5, 2.3);
  arbre(14, -16, 12, 2.2); arbre(18, -7, 9.5, 2.0); arbre(18.5, 1.5, 9, 2.0, 0x8a9a3a);
  arbre(1.5, 20.5, 9.5, 2.0, 0x3a8468);
  for (const [x, z, ray] of [[-9, -2, 1.6], [8, -2, 1.5], [10, -14, 1.5], [-10, -14, 1.5], [9.2, -21.6, 1.4], [-9.2, -21.6, 1.4], [-2, 14.5, 1.4]]) massif(x, z, ray);

  // ------------------------------------------------------------ la fontaine
  const fx = -3.5, fz = 7, jets = [];
  lot.add(pierre, new THREE.CylinderGeometry(3.2, 3.32, 0.62, 56, 1, true).translate(fx, y + 0.31, fz), 2);
  lot.add(pierre, new THREE.RingGeometry(2.86, 3.22, 56).rotateX(-Math.PI / 2).translate(fx, y + 0.62, fz), 2);
  lot.add(M.bronze, new THREE.CylinderGeometry(2.87, 2.87, 0.24, 56, 1, true).scale(-1, 1, 1).translate(fx, y + 0.5, fz));
  lot.add(eau, disque(2.9, fx, y + 0.48, fz, 56), 3);
  lot.add(M.laiton, anneau(3.22, 0.05, fx, y + 0.62, fz, 72)); lot.add(M.laiton, anneau(3.34, 0.035, fx, y + 0.08, fz, 72));
  for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; lot.add(M.ajoure, new THREE.PlaneGeometry(0.55, 0.38).rotateY(a).translate(fx + Math.sin(a) * 3.29, y + 0.33, fz + Math.cos(a) * 3.29)); }
  lot.add(pierre, cyl(0.5, 0.75, 1.5, fx, y, fz, 12), 2);
  const vasque = (ray, alt) => {
    lot.add(M.laiton, new THREE.CylinderGeometry(ray, ray * 0.28, 0.34, 32, 1, true).translate(fx, y + alt, fz));
    lot.add(M.bronze, new THREE.CylinderGeometry(ray * 0.96, ray * 0.24, 0.3, 32, 1, true).scale(-1, 1, 1).translate(fx, y + alt + 0.01, fz));
    lot.add(M.laiton, anneau(ray, 0.045, fx, y + alt + 0.17, fz, 48)); lot.add(eau, disque(ray * 0.93, fx, y + alt + 0.12, fz, 40), 3);
  };
  vasque(1.25, 1.6); lot.add(M.laiton, cyl(0.16, 0.24, 1.2, fx, y + 1.65, fz, 12)); vasque(0.68, 2.9);
  lot.add(M.laiton, cyl(0.07, 0.11, 0.6, fx, y + 2.95, fz, 10)); lot.add(luciole, new THREE.OctahedronGeometry(0.17).scale(1, 2, 1).translate(fx, y + 3.85, fz));
  obstacles.push({ x: fx, z: fz, r: 3.34, y1: y + 1.4, bas: true }, { x: fx, z: fz, r: 0.75, y1: y + 4.2 });
  // les jets : tubes translucides dont les filets défilent
  const filets = toile(256, 32, (g, w, hh) => { g.fillStyle = '#123a3c'; g.fillRect(0, 0, w, hh); for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(210,255,245,${0.25 + r() * 0.6})`; g.fillRect(r() * w, r() * hh, 8 + r() * 30, 2 + r() * 3); } });
  const jet = new THREE.MeshBasicMaterial({ map: filets, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
  const arc = (de, sommet, vers, ep) => jets.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(de, sommet, vers), 20, ep, 5));
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU, P = (d, alt) => V(fx + Math.sin(a) * d, y + alt, fz + Math.cos(a) * d);
    arc(P(1.22, 1.76), P(1.9, 2.05), P(2.25, 0.48), 0.04);
    arc(P(0.66, 3.06), P(1.0, 3.25), P(1.05, 1.74), 0.028);
    if (i % 2) arc(P(2.85, 0.66), P(1.9, 2.4), P(1.35, 0.5), 0.022);
  }
  for (const g of jets) groupe.add(new THREE.Mesh(g, jet));

  // ------------------------------------------------------------ les bassins à nénuphars
  function bassin(x, z, lx, lz) {
    const bord = (w, d, px, pz) => { lot.add(pierre, boite(w, 0.46, d, px, y + 0.23, pz), 2); lot.add(M.laiton, boite(w + 0.04, 0.04, d + 0.04, px, y + 0.48, pz)); };
    bord(lx + 0.7, 0.35, x, z - lz / 2 - 0.17); bord(lx + 0.7, 0.35, x, z + lz / 2 + 0.17); bord(0.35, lz - 0.02, x - lx / 2 - 0.17, z); bord(0.35, lz - 0.02, x + lx / 2 + 0.17, z);
    lot.add(eau, new THREE.PlaneGeometry(lx, lz).rotateX(-Math.PI / 2).translate(x, y + 0.34, z), 3);
    lot.add(mousse, new THREE.PlaneGeometry(lx + 2.6, lz + 2.6).rotateX(-Math.PI / 2).translate(x, y + 0.016, z), 4);
    obstacles.push({ x, z, hx: lx / 2 + 0.35, hz: lz / 2 + 0.35, a: 0, y1: y + 1.4, bas: true });
    for (let i = 0; i < lx * lz * 0.35; i++) {
      const px = x + (r() - 0.5) * (lx - 0.8), pz = z + (r() - 0.5) * (lz - 0.8), s = 0.18 + r() * 0.24;
      lot.add(mousse, new THREE.CircleGeometry(s, 14, 0.3, TAU - 0.6).rotateX(-Math.PI / 2).rotateY(r() * 7).translate(px, y + 0.352 + r() * 0.004, pz), 1.2);
      if (r() < 0.28) fleurit(px, y + 0.36, pz, s * 0.7);
    }
    for (let i = 0; i < (lx + lz) * 1.6; i++) {   // joncs dans les angles
      const px = x + (r() < 0.5 ? -1 : 1) * (lx / 2 - 0.15 - r() * 0.7), pz = z + (r() < 0.5 ? -1 : 1) * (lz / 2 - 0.15 - r() * 0.9), ht = 0.5 + r() * 1.1;
      tige(V(px, y + 0.3, pz), V(px + (r() - 0.5) * 0.25, y + 0.34 + ht, pz + (r() - 0.5) * 0.25), 0.022, 0.006, mousse, 4);
    }
  }
  bassin(-15, 2, 4.4, 8.4);
  bassin(0, -21.6, 11.4, 3.4);
  // lanternes aux coins des bassins
  for (const [x, z] of [[-17.9, -2.9], [-12.1, -2.9], [-17.9, 6.9], [-12.1, 6.9], [-6.6, -19.2], [6.6, -19.2]]) {
    lot.add(M.bronze, cyl(0.09, 0.15, 0.95, x, y, z, 8)); lot.add(M.ambre, cyl(0.17, 0.13, 0.32, x, y + 0.95, z, 8)); lot.add(M.laiton, new THREE.ConeGeometry(0.26, 0.24, 8).translate(x, y + 1.39, z));
    obstacles.push({ x, z, r: 0.2, y1: y + 1.5, bas: true });
  }

  // ------------------------------------------------------------ le kiosque
  const kx = 11.5, kz = -5;
  lot.add(pierre, cyl(2.9, 3.0, 0.3, kx, y, kz, 48), 2); lot.add(M.dalles, disque(2.6, kx, y + 0.304, kz), 4);
  lot.add(M.laiton, anneau(2.9, 0.04, kx, y + 0.3, kz, 64)); lot.add(M.laiton, anneau(1.2, 0.025, kx, y + 0.31, kz, 48));
  disques.push({ x: kx, z: kz, r: 2.95, y: y + 0.3 });
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU, s = Math.sin(a), c = Math.cos(a), x = kx + s * 2.55, z = kz + c * 2.55;
    lot.add(M.bronze, cyl(0.22, 0.26, 0.4, x, y + 0.3, z, 10)); lot.add(M.laiton, cyl(0.1, 0.13, 3.5, x, y + 0.3, z, 10)); lot.add(M.bronze, cyl(0.22, 0.11, 0.3, x, y + 3.6, z, 10));
    for (const alt of [1.2, 2.9]) lot.add(M.laiton, cyl(0.17, 0.17, 0.08, x, y + alt, z, 10));
    lot.add(M.laiton, new THREE.TorusGeometry(2.55, 0.07, 6, 20, Math.PI / 2).scale(1, 0.72, 1).rotateY(a - Math.PI / 2).translate(kx, y + 3.9, kz));
    obstacles.push({ x, z, r: 0.24, y1: y + 4 });
    for (let k = 0; k < 4; k++) { const t = 0.2 + k * 0.28; plante('houppier', kx + s * 2.55 * Math.cos(t), y + 3.9 + 1.84 * Math.sin(t), kz + c * 2.55 * Math.cos(t), 0.3, 0.2, 0.3); }
    if (i % 2) for (let d = 0; d < 1.1; d += 0.32) plante('lierre', x, y + 3.55 - d, z, 0.26, 0.26, 0.26);
  }
  lot.add(M.laiton, anneau(2.55, 0.11, kx, y + 3.9, kz, 64)); lot.add(M.ambre, anneau(2.42, 0.025, kx, y + 3.82, kz, 64));
  lot.add(M.laiton, cyl(0.1, 0.3, 0.6, kx, y + 5.65, kz, 10)); lot.add(luciole, new THREE.OctahedronGeometry(0.2).scale(1, 1.8, 1).translate(kx, y + 6.6, kz));
  lot.add(M.laiton, cyl(0.02, 0.02, 1.35, kx, y + 4.35, kz, 6)); lot.add(M.ambre, new THREE.OctahedronGeometry(0.22).scale(1, 1.5, 1).translate(kx, y + 4.2, kz));
  // une petite table de pierre au centre
  lot.add(pierre, cyl(0.16, 0.3, 0.75, kx, y + 0.3, kz, 10), 2); lot.add(pierre, cyl(0.75, 0.7, 0.09, kx, y + 1.05, kz, 32), 2); lot.add(M.laiton, anneau(0.75, 0.022, kx, y + 1.11, kz));
  lot.add(M.bronze, cyl(0.16, 0.1, 0.18, kx, y + 1.14, kz, 12)); plante('fougere', kx, y + 1.3, kz, 0.38);
  obstacles.push({ x: kx, z: kz, r: 0.78, y1: y + 1.5, bas: true });

  // ------------------------------------------------------------ les bancs
  /** Banc de bois à piètement de laiton ; le dossier est du côté -z local, on s'assoit face à ry. */
  function banc(x, z, ry, l = 2.2) {
    const L = (m, g) => lot.add(m, g.rotateY(ry).translate(x, y, z));
    for (let i = 0; i < 4; i++) L(M.bois, new THREE.BoxGeometry(l, 0.06, 0.13).translate(0, 0.47, -0.22 + i * 0.15));
    for (let i = 0; i < 3; i++) L(M.bois, new THREE.BoxGeometry(l, 0.13, 0.05).translate(0, 0.64 + i * 0.17, -0.3 - i * 0.035));
    for (const s of [-1, 1]) {
      L(M.laiton, new THREE.TorusGeometry(0.22, 0.035, 6, 16, Math.PI).rotateY(Math.PI / 2).translate(s * (l / 2 - 0.12), 0.23, 0));
      L(M.bronze, new THREE.BoxGeometry(0.08, 0.46, 0.08).translate(s * (l / 2 - 0.12), 0.23, 0));
      L(M.laiton, new THREE.BoxGeometry(0.07, 0.75, 0.06).rotateX(-0.2).translate(s * (l / 2 - 0.04), 0.76, -0.31));
      L(M.laiton, new THREE.BoxGeometry(0.09, 0.06, 0.62).translate(s * (l / 2 - 0.03), 0.65, -0.04));
    }
    obstacles.push({ x, z, hx: l / 2, hz: 0.36, a: -ry, y1: y + 1.4, bas: true });
  }
  for (const a of [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4]) banc(fx + Math.sin(a) * 5.3, fz + Math.cos(a) * 5.3, a + Math.PI);

  // ------------------------------------------------------------ l'allée du vitrail : rien de haut, pour laisser tomber la couleur
  const W = F(1), mil = (W.u0 + W.u1) / 2;
  /** Point du sol à `d` mètres de l'axe vers le vitrail et `u` en travers. */
  const vers = (u, d) => [W.nx * d + W.tx * (mil + u), W.nz * d + W.tz * (mil + u)];
  for (let d = 8, i = 0; d < 23.5; d += 1.15, i++) {
    const [x, z] = vers(Math.sin(i * 0.7) * 0.5, d);
    lot.add(pierre, disque(0.52 + r() * 0.1, x, y + 0.034, z, 10), 1.5); lot.add(M.laiton, new THREE.RingGeometry(0.66, 0.7, 24).rotateX(-Math.PI / 2).translate(x, y + 0.03, z));
  }
  for (const s of [-1, 1]) {
    for (let d = 10; d < 22.5; d += 1.4) { const [x, z] = vers(s * (3.1 + Math.sin(d) * 0.3), d); lot.add(mousse, disque(1.5, x, y + 0.02, z, 20), 4); for (let k = 0; k < 14; k++) fleurit(x + (r() - 0.5) * 1.9, y + 0.025, z + (r() - 0.5) * 1.9, 0.05 + r() * 0.05); }
    const [bx, bz] = vers(s * 6.6, 16), [ax, az] = vers(0, 16);
    banc(bx, bz, Math.atan2(ax - bx, az - bz), 2.4);
  }
  {  // parvis au pied du vitrail : un grand cartouche de laiton
    const [x, z] = vers(0, 20.5);
    for (const ray of [2.1, 2.35, 3.4]) lot.add(M.laiton, new THREE.RingGeometry(ray, ray + 0.06, 72).rotateX(-Math.PI / 2).translate(x, y + 0.04, z));
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; lot.add(M.laiton, boite(0.05, 0.006, 0.95, x + Math.sin(a) * 2.88, y + 0.036, z + Math.cos(a) * 2.88, a)); }
  }

  // ------------------------------------------------------------ allées : liserés de laiton et pelouses
  for (const [x, z, ray] of [[fx, fz, 4.25], [fx, fz, 6.5], [NOYAU.x, NOYAU.z, 7.1], [NOYAU.x, NOYAU.z, 8.3]]) lot.add(M.laiton, new THREE.RingGeometry(ray, ray + 0.08, 128).rotateX(-Math.PI / 2).translate(x, y + 0.028, z));
  lot.add(mousse, new THREE.RingGeometry(3.3, 4.25, 72).rotateX(-Math.PI / 2).translate(fx, y + 0.018, fz), 4);
  for (const [x, z, ray] of [[-19, 4, 3.6], [-19, -11, 4], [-12, 12, 2.6], [16, -12, 3.4], [6, 18.5, 2.4], [-14, -6, 2.4], [20, -2, 2.8], [-5, 20, 2.6], [-12, -21, 3], [13, -20, 2.6], [-22, 7, 3]]) lot.add(mousse, disque(ray, x, y + 0.012, z), 4);

  // ------------------------------------------------------------ lampadaires de croissance : tubes d'ambre segmentés
  for (const [x, z] of [[-11, 7.6], [-11, -3.6], [5.4, -17.6], [-5.4, -17.6], [9.2, -9.6], [-9.2, -9.4], [5.5, 19.5], [-13, 17], [13.5, 2.5]]) {
    lot.add(M.bronze, cyl(0.26, 0.34, 0.35, x, y, z, 10)); lot.add(M.laiton, cyl(0.07, 0.07, 1.5, x, y + 0.35, z, 8));
    const t = new THREE.CylinderGeometry(0.16, 0.16, 1.9, 16, 1, true), u = t.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i), u.getY(i) * 0.5);
    lot.add(M.tube, t.translate(x, y + 2.8, z));
    for (const a of [1.85, 2.5, 3.1, 3.75]) { lot.add(M.noir, cyl(0.2, 0.2, 0.1, x, y + a - 0.05, z, 12)); lot.add(M.laiton, anneau(0.21, 0.016, x, y + a + 0.05, z, 16)); }
    lot.add(M.laiton, new THREE.ConeGeometry(0.42, 0.3, 10).translate(x, y + 3.97, z));
    obstacles.push({ x, z, r: 0.34, y1: y + 4.2 });
  }

  // ------------------------------------------------------------ piliers enlacés de lierre
  for (const [x, z] of [[-20, -12], [20, -12], [-11.4, 20.2], [-22, 7.2]]) {
    pilier(lot, monde, j, M, x, z, y, n.salle, 0.6);
    for (let i = 0; i < 60; i++) { const a = i * 0.75, alt = 1.1 + i * 0.27; plante('lierre', x + Math.sin(a) * 0.5, y + alt, z + Math.cos(a) * 0.5, 0.42, 0.34, 0.6, undefined, a); }
  }

  // ------------------------------------------------------------ autour du noyau : le lierre grimpe au-dessus des têtes
  for (let k = 0; k < 14; k++) {
    let a = k / 14 * TAU + r() * 0.2;
    const fin = 9 + r() * 22;
    for (let alt = 4.3 + r() * 1.5; alt < fin; alt += 0.7) {
      a += (r() - 0.5) * 0.16;
      const s = 0.5 + r() * 0.6 * (1 - (alt - 4) / 40);
      plante('lierre', NOYAU.x + Math.sin(a) * (NOYAU.rMur + 0.01), y + alt, NOYAU.z + Math.cos(a) * (NOYAU.rMur + 0.01), s, s, s, undefined, a);
      if (r() < 0.12) fleurit(NOYAU.x + Math.sin(a) * (NOYAU.rMur + 0.25), y + alt, NOYAU.z + Math.cos(a) * (NOYAU.rMur + 0.25), 0.16);
    }
  }
  // (à moins de 0,37 du mur, les houppiers perçaient dans la cage d'escalier)
  for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; plante('houppier', NOYAU.x + Math.sin(a) * (NOYAU.rMur + 0.37), y + 4.25 + Math.sin(i * 2.1) * 0.15, NOYAU.z + Math.cos(a) * (NOYAU.rMur + 0.37), 0.55, 0.36, 0.55); }
  lot.add(M.laiton, anneau(NOYAU.rMur + 0.06, 0.09, NOYAU.x, y + 4.0, NOYAU.z, 96));

  // (la fin du noyau est doublée un rien en retrait : interieur.js ne montre pas encore ce tronçon vu du sol)

  // ------------------------------------------------------------ les murs : jardinières, treilles, balcons plantés
  for (let k = 0; k < 8; k++) {
    const f = F(k), ry = Math.atan2(-f.nx, -f.nz), fenetre = k === 1, m2 = (f.u0 + f.u1) / 2;
    const P = (u, alt, prof) => f.point(u, alt, prof);
    // jardinière continue au pied du mur (pas sous le vitrail)
    if (!fenetre) {
      const a = f.u0 + 1.6, b = f.u1 - 1.6, um = (a + b) / 2, L = b - a, c = P(um, y, 0.5);
      lot.add(pierre, boite(L, 0.6, 1.0, c.x, y + 0.3, c.z, ry), 2); lot.add(M.laiton, boite(L + 0.06, 0.05, 1.06, c.x, y + 0.6, c.z, ry)); lot.add(terre, boite(L - 0.24, 0.04, 0.76, c.x, y + 0.625, c.z, ry));
      obstacles.push({ x: c.x, z: c.z, hx: L / 2 + 0.03, hz: 0.53, a: -ry, y1: y + 1.4, bas: true });
      for (let u = a + 0.3; u < b - 0.2; u += 0.42) {
        const p = P(u, y + 0.62, 0.35 + r() * 0.35), s = 0.3 + r() * 0.3;
        if (r() < 0.5) plante('fougere', p.x, p.y, p.z, s * 1.4); else plante('buisson', p.x, p.y + s * 0.3, p.z, s, s * 0.8, s);
        for (let i = 0; i < 2; i++) { const q = P(u + r() * 0.4, y + 0.75 + r() * 0.35, 0.4 + r() * 0.4); tige(V(q.x, y + 0.62, q.z), q, 0.009, 0.006, mousse, 3); fleurit(q.x, q.y, q.z); }
      }
    }
    // treilles de laiton et colonnes de lierre
    for (let u = f.u0 + 2.2, i = 0; u < f.u1 - 1.8; u += 4.1, i++) {
      if (fenetre && Math.abs(u - m2) < 7.2) continue;
      const fin = 7 + r() * 13 + (i % 2) * 6;
      for (const du of [-0.45, 0.45]) { const p = P(u + du, y, 0.05); lot.add(M.laiton, cyl(0.035, 0.035, fin, p.x, y + 0.6, p.z, 6)); }
      for (let alt = 1.2; alt < fin; alt += 1.1) { const p = P(u, y + alt, 0.05); lot.add(M.laiton, boite(0.98, 0.045, 0.045, p.x, p.y, p.z, ry)); }
      for (let alt = 1.0; alt < fin; alt += 0.75) {
        const s = 0.55 + r() * 0.65 * (1 - alt / 34), p = P(u + (r() - 0.5) * 0.9, y + alt, 0.04);
        plante('lierre', p.x, p.y, p.z, s, s, Math.min(s, 0.8), undefined, ry);
        if (r() < 0.16) { const q = P(u + (r() - 0.5), y + alt, 0.32); fleurit(q.x, q.y, q.z, 0.14); }
      }
    }
    // balcons plantés sur les corniches, avec leurs retombées
    for (const alt of fenetre ? [] : [12, 24]) {   // pas de corniche sur le pan du vitrail : rien à y poser
      for (let u = f.u0 + 1.4; u < f.u1 - 1.2; u += 1.05) {
        const p = P(u, y + alt + 0.45, 0.45), s = 0.35 + r() * 0.3;
        plante('buisson', p.x, p.y, p.z, s, s * 0.8, s);
        if (r() < 0.3) for (let d = 0.2, long = 1 + r() * 3.5; d < long; d += 0.5) { const q = P(u, y + alt - d, 0.45); plante('lierre', q.x, q.y, q.z, 0.32, 0.36, 0.32, undefined, ry); }
        if (r() < 0.2) fleurit(p.x, p.y + s, p.z, 0.2);
      }
    }
    // hautes baies ajourées entre les treilles : la serre s'éclaire jusqu'au sommet
    if (!fenetre) for (const du of [-4.15, 0, 4.15]) for (const [bas, haut] of [[14.5, 21.5], [26, 32.5]]) {
      const u = f.u0 + 4.25 + 4.1 * Math.round((m2 + du - f.u0 - 4.25) / 4.1), H = haut - bas;
      if (u < f.u0 + 2 || u > f.u1 - 2) continue;
      const p = P(u, y + bas + H / 2, 0.07);
      lot.add(M.ajoure, new THREE.PlaneGeometry(1.9, H).rotateY(ry).translate(p.x, p.y, p.z));
      for (const e of [-1, 1]) { const q = P(u + e * 1.02, y + bas + H / 2, 0.08); lot.add(M.laiton, boite(0.14, H + 0.2, 0.18, q.x, q.y, q.z, ry)); }
      for (const a2 of [bas - 0.08, haut + 0.08]) { const q = P(u, y + a2, 0.08); lot.add(M.laiton, boite(2.2, 0.16, 0.2, q.x, q.y, q.z, ry)); }
    }
  }

  // ------------------------------------------------------------ lianes pendues au plafond
  for (let i = 0; i < 46; i++) {
    const a = r() * TAU, d = 9 + r() * 13, x = Math.sin(a) * d, z = Math.cos(a) * d;
    const versVitrail = (x + z) / Math.SQRT2 > 10 && Math.abs(x - z) / Math.SQRT2 < 10;
    if (versVitrail || Math.hypot(x - NOYAU.x, z - NOYAU.z) < 7.5) continue;
    const long = 4 + r() * 11;
    tige(V(x, h, z), V(x, h - long, z), 0.03, 0.015, ecorce, 4);
    for (let d2 = 0.3; d2 < long; d2 += 0.55) { const s = 0.28 + r() * 0.32; plante('lierre', x, h - d2, z, s, s, s); }
    lot.add(luciole, new THREE.OctahedronGeometry(0.11).scale(1, 2, 1).translate(x, h - long - 0.2, z));
  }

  // ------------------------------------------------------------ pose du feuillage : un maillage instancié par forme
  const o = new THREE.Object3D(), c = new THREE.Color();
  for (const k in formes) {
    const l = lots[k];
    if (!l.length) continue;
    const m = new THREE.InstancedMesh(formes[k], feuillage, l.length);
    l.forEach((e, i) => { o.position.set(e.x, e.y, e.z); o.rotation.set(0, e.ry, 0); o.scale.set(e.sx, e.sy, e.sz); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(e.c).multiplyScalar(0.85 + r() * 0.3)); });
    m.computeBoundingSphere(); groupe.add(m);
  }

  return t => {
    rides.offset.set(Math.sin(t * 0.21) * 0.05 + t * 0.012, t * 0.02);
    filets.offset.x = -t * 1.4;
    luciole.emissiveIntensity = 1.35 + Math.sin(t * 1.7) * 0.25;
  };
}
