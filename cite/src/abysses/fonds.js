// Le fond de l'océan : relief, herbiers, forêts d'algues, coraux, rochers, les pilotis de la cité et le dessous de
// ses plateformes. Tout est semé par instances ; ce qui ondule le fait dans le nuanceur.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, fbm, smoothstep, clamp } from '../../../src/util.js';
import { pierre, usure, toile, texture } from '../mondes/textures.js';
import { terrain, grain, semer } from '../mondes/planetes/commun.js';
import { lot, boite, cyl, tore, tige, TAU } from './outils.js';
import { SURFACE, COURANT } from './eau.js';
import { PIECES, ecart, PUITS } from './plan.js';

export const RAYON_MONDE = 165;
export const CENTRE = { x: 0, z: -12 };
export const PILOTIS = [[-46, -24], [46, -28], [-44, 26], [48, 32], [-22, -76], [26, -80], [0, 66], [-80, -4], [82, 6]];

/** Aires aplanies pour les sites : [x, z, rayon, hauteur]. */
export const AIRES = [[85, -60, 24, -18.5], [-80, -85, 20, -23], [-92, 62, 26, -19.5], [68, 78, 22, -15.5]];

export function relief(x, z) {
  let y = -17 + (fbm(x * 0.018 + 4, z * 0.018 + 9, 4) - 0.5) * 13 + (fbm(x * 0.075, z * 0.075, 3) - 0.5) * 1.8;
  y += Math.sin(x * 0.55 + Math.sin(z * 0.21) * 2.2) * 0.09;                    // les rides du sable
  // sous la base : un fond calme, loin sous le puits
  const base = smoothstep(70, 42, Math.hypot(x, (z + 10) * 0.9));
  y += (-16.5 + (y + 17) * 0.18 - y) * base;
  for (const [ax, az, r, h] of AIRES) { const k = smoothstep(r, r * 0.45, Math.hypot(x - ax, z - az)); y += (h - y) * k; }
  // au large, des murailles referment la vallée
  const d = Math.hypot(x - CENTRE.x, z - CENTRE.z);
  if (d > 105) {
    const crete = 1 - Math.abs(fbm(x * 0.022 + 31, z * 0.022 + 5, 4) * 2 - 1);
    y += smoothstep(105, 185, d) * (crete * crete * 40 + fbm(x * 0.08, z * 0.08, 3) * 9 - 6);
  }
  return y;
}

// ------------------------------------------------------------------ géométries de la flore
/** Caillou : icosaèdre bosselé. */
export function roc(graine, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3(), vus = new Map(), r = rng(graine);
  const axes = Array.from({ length: 5 }, () => new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(2 + r() * 3));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const cle = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    let k = vus.get(cle);
    if (k === undefined) vus.set(cle, k = 1 + axes.reduce((s, a, n) => s + Math.sin(v.dot(a) + n * 2.1) * 0.065, 0) + (r() - 0.5) * 0.09);
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}
const ruban = (segments, largeur, hauteur = 1) => {
  const g = new THREE.PlaneGeometry(1, 1, 1, segments).translate(0, 0.5, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const h = p.getY(i); p.setXYZ(i, p.getX(i) * largeur(h), h * hauteur, 0); }
  return g;
};
/** Une grande algue : tige et feuilles, haute de 1 (l'instance l'étire). */
function algue(graine) {
  const r = rng(graine), l = [ruban(12, h => 0.12 * (1 - h * 0.6))];
  for (let i = 1; i < 16; i++) {
    const h = i / 16, a = i * 2.4 + r(), long = 0.45 + r() * 0.5;
    const f = ruban(4, t => Math.sin(Math.min(1, t * 1.1) * Math.PI) * 0.22 + 0.015, 1).scale(1, long, 1).rotateZ(-1.15).scale(1, 0.14, 1).rotateY(a);
    l.push(f.translate(0, h, 0));
  }
  const g = mergeGeometries(l); l.forEach(x => x.dispose()); g.computeVertexNormals();
  return g;
}
/** Touffe d'herbe marine. */
function touffe(graine) {
  const r = rng(graine), l = [];
  for (let i = 0; i < 9; i++) l.push(ruban(4, h => 0.07 * (1 - h * h) + 0.008, 0.55 + r() * 0.45).rotateY(r() * 3).translate((r() - 0.5) * 0.7, 0, (r() - 0.5) * 0.7));
  const g = mergeGeometries(l); l.forEach(x => x.dispose()); g.computeVertexNormals();
  return g;
}
function corailBranchu(graine) {
  const r = rng(graine), l = [];
  const pousse = (a, dir, long, ep, n) => {
    const b = a.clone().addScaledVector(dir, long);
    l.push(tige(a.toArray(), b.toArray(), ep, 5));
    if (!n) { l.push(new THREE.IcosahedronGeometry(ep * 1.5, 0).translate(b.x, b.y, b.z)); return; }
    for (let i = 0; i < 2 + (r() < 0.4); i++) pousse(b, dir.clone().add(new THREE.Vector3(r() - 0.5, r() * 0.35, r() - 0.5).multiplyScalar(1.5)).normalize(), long * (0.68 + r() * 0.2), ep * 0.72, n - 1);
  };
  pousse(new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0, 1, 0), 0.42, 0.09, 3);
  const plats = l.map(g => { const h = g.index ? g.toNonIndexed() : g; h.deleteAttribute('uv'); return h; });
  const g = mergeGeometries(plats); plats.forEach(x => x.dispose());
  return g;
}
function cerveau() {
  const g = new THREE.SphereGeometry(1, 20, 10, 0, TAU, 0, Math.PI * 0.55), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + 0.07 * Math.sin(v.x * 11 + Math.sin(v.z * 9) * 2.4) * Math.sin(v.z * 10 + Math.sin(v.y * 8) * 2);
    p.setXYZ(i, v.x * k, v.y * k * 0.75, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}
function tubes(graine) {
  const r = rng(graine), l = [];
  for (let i = 0; i < 8; i++) {
    const h = 0.35 + r() * 0.85, e = 0.07 + r() * 0.08, x = (r() - 0.5) * 0.7, z = (r() - 0.5) * 0.7, rz = (r() - 0.5) * 0.35, rx = (r() - 0.5) * 0.35;
    const t = new THREE.CylinderGeometry(e, e * 0.7, h, 7, 1, true).translate(0, h / 2, 0), c = new THREE.TorusGeometry(e, e * 0.22, 4, 8).rotateX(Math.PI / 2).translate(0, h, 0);
    for (const g of [t, c]) { g.rotateZ(rz).rotateX(rx).translate(x, -0.05, z); l.push(g.toNonIndexed()); g.dispose(); }
  }
  const g = mergeGeometries(l); l.forEach(x => x.dispose());
  return g;
}
/** Gorgone : un éventail de rameaux dans un plan. */
function eventail(graine) {
  const r = rng(graine), l = [];
  const pousse = (x, y, a, long, n) => {
    const bx = x + Math.sin(a) * long, by = y + Math.cos(a) * long;
    l.push(tige([x, y, 0], [bx, by, (r() - 0.5) * 0.05], 0.012 + n * 0.008, 4));
    if (n) for (const d of [-0.5, 0.05, 0.55]) pousse(bx, by, a + d + (r() - 0.5) * 0.3, long * 0.74, n - 1);
  };
  pousse(0, -0.05, 0, 0.45, 4);
  const plats = l.map(g => { const h = g.toNonIndexed(); g.dispose(); h.deleteAttribute('uv'); return h; });
  const g = mergeGeometries(plats); plats.forEach(x => x.dispose());
  return g;
}

export function batirFonds({ scene, eau, q, aniso }) {
  const groupe = new THREE.Group(); scene.add(groupe);
  const r = rng(77), std = o => new THREE.MeshStandardMaterial(o), solides = [];
  const fin = q === 'low' ? 0.5 : q === 'med' ? 0.75 : 1;

  // ------------------------------------------------------------ le sol
  const sable = new THREE.Color(0xbfae86), clair = new THREE.Color(0xd8ceac), roche = new THREE.Color(0x58656a), mousse = new THREE.Color(0x3d7a62), rose = new THREE.Color(0x8c6a78);
  const t = terrain({
    hauteur: relief, taille: 440, pas: q === 'low' ? 2.6 : 1.7, tuile: 4,
    matiere: std({ roughness: 0.92, metalness: 0, normalMap: grain(aniso, { freq: 10, oct: 5, force: 3.5, graine: 19 }), normalScale: new THREE.Vector2(0.65, 0.65) }),
    teinte: (x, z, y, pente, c) => {
      const n = fbm(x * 0.06 + 2, z * 0.06, 4), m = fbm(x * 0.021 + 13, z * 0.021 + 7, 3);
      c.copy(sable).lerp(clair, smoothstep(0.45, 0.72, n));
      c.lerp(mousse, smoothstep(0.52, 0.66, m) * 0.75).lerp(rose, smoothstep(0.62, 0.72, fbm(x * 0.05 + 41, z * 0.05, 3)) * 0.4);
      c.lerp(roche, smoothstep(0.45, 1.0, pente));
      c.multiplyScalar(0.8 + fbm(x * 0.3, z * 0.3, 2) * 0.4);
    },
  });
  eau.mouiller(t.mesh.material, { caustiques: 0.72 }); t.mesh.receiveShadow = false; groupe.add(t.mesh);
  const sol = t.sol;
  /** Semis découpé en neuf quartiers : three écarte d'un bloc ceux qui sortent du champ. */
  const semis_ = [], oeilVu = new THREE.Vector3(1e9, 0, 0);
  /** Au-delà de sa portée (m), un plant n'est qu'un point noyé dans l'eau : on ne l'envoie pas à la carte. */
  const trier = oeil => {
    if (Math.hypot(oeil.x - oeilVu.x, oeil.z - oeilVu.z) < 4) return;
    oeilVu.copy(oeil);
    for (const { mesh, m, c, n, portee } of semis_) {
      const p2 = portee * portee, sm = mesh.instanceMatrix.array, sc = mesh.instanceColor?.array;
      let k = 0;
      for (let i = 0; i < n; i++) {
        const dx = m[i * 16 + 12] - oeil.x, dz = m[i * 16 + 14] - oeil.z;
        if (dx * dx + dz * dz > p2) continue;
        for (let j = 0; j < 16; j++) sm[k * 16 + j] = m[i * 16 + j];
        if (sc) for (let j = 0; j < 3; j++) sc[k * 3 + j] = c[i * 3 + j];
        k++;
      }
      mesh.count = k; mesh.visible = k > 0;
      mesh.instanceMatrix.needsUpdate = true; if (sc) mesh.instanceColor.needsUpdate = true;
    }
  };
  const semerParQuartiers = (geometrie, matiere, placements, portee = 90) => {
    const quartiers = new Map(), rang = v => v < -45 ? 0 : v > 45 ? 2 : 1;
    for (const p of placements) { const k = rang(p.x - CENTRE.x) * 3 + rang(p.z - CENTRE.z); (quartiers.get(k) ?? quartiers.set(k, []).get(k)).push(p); }
    for (const l of quartiers.values()) {
      const mesh = semer(geometrie, matiere, l, { ombre: false }); groupe.add(mesh);
      if (portee === Infinity) continue;
      mesh.computeBoundingSphere();                 // sur le semis complet, une fois pour toutes
      semis_.push({ mesh, m: mesh.instanceMatrix.array.slice(), c: mesh.instanceColor?.array.slice(), n: mesh.count, portee });
    }
  };

  /** Vrai s'il faut laisser la place libre : la base, son puits, les aires des sites. */
  const pris = (x, z, marge = 2) => (Math.abs(x) < 10 && z > -57 && z < -32) || PIECES.some(p => ecart(p.poly, x, z) < marge) || AIRES.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar * 0.62);
  /** Semis en bouquets : n points autour de foyers. */
  function bouquets(n, foyers, etale, marge = 1.5) {
    const l = [];
    for (let i = 0; l.length < n && i < n * 6; i++) {
      const [fx, fz] = foyers[r() * foyers.length | 0], a = r() * TAU, d = Math.abs(r() + r() - 1) * etale;
      const x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d;
      if (!pris(x, z, marge)) l.push({ x, z });
    }
    return l;
  }
  const foyersAlea = (n, r0, r1) => Array.from({ length: n }, () => { const a = r() * TAU, d = r0 + r() * (r1 - r0); return [CENTRE.x + Math.cos(a) * d, CENTRE.z + Math.sin(a) * d]; });
  const coul = (h, s, l) => new THREE.Color().setHSL(h, s, l);

  // ------------------------------------------------------------ algues et herbes, portées par le courant
  const houle = (ampli, vite) => `
    float pl = h * h;
    float s = sin(uT * ${vite.toFixed(2)} + ph + h * 2.6);
    d = vec3(${COURANT.x.toFixed(3)}, 0.0, ${COURANT.z.toFixed(3)}) * (0.75 + 0.55 * s + 0.25 * sin(uT * ${(vite * 2.3).toFixed(2)} + ph * 3.0 + h * 7.0)) * pl * ${ampli.toFixed(2)};
    d.z += sin(uT * ${(vite * 1.4).toFixed(2)} + ph * 2.0 + h * 4.0) * h * ${(ampli * 0.22).toFixed(2)};
    d.y -= pl * ${(ampli * 0.18).toFixed(2)};`;
  const vegetal = (couleur, emis, ampli, vite) => eau.mouiller(std({ color: couleur, emissive: emis, roughness: 0.72, side: THREE.DoubleSide }), { caustiques: 0.6, balancement: houle(ampli, vite) });

  const forets = [[34, 44], [-46, -40], [44, -46], [-34, 48], [104, 22], [-120, -14], [12, -96], [-52, 6], [56, 4], [-6, 84], ...foyersAlea(8, 55, 130)];
  const algues = bouquets(1300 * fin | 0, forets, 13, 4).map(p => ({ x: p.x, y: sol(p.x, p.z) - 0.15, z: p.z, s: 0.8 + r() * 0.5, sy: 2.5 + r() ** 1.6 * 8, ry: r() * TAU, couleur: coul(0.26 + r() * 0.12, 0.55, 0.42 + r() * 0.22) }));
  const m1 = algue(3), matAlgue = vegetal(0xbfe08a, 0x10240a, 2.4, 0.75);
  semerParQuartiers(m1, matAlgue, algues);

  const herbiers = [...forets, [0, 52], [-22, 22], [22, 20], [-18, -34], [20, -40], [-40, -4], [40, -8], [0, -66], ...foyersAlea(34, 12, 110)];
  const herbes = bouquets(5200 * fin | 0, herbiers, 10, 0.6).map(p => ({ x: p.x, y: sol(p.x, p.z) - 0.05, z: p.z, s: 0.8 + r() * 0.7, sy: 0.6 + r() * 1.2, ry: r() * TAU, couleur: coul(0.24 + r() * 0.16, 0.6, 0.45 + r() * 0.25) }));
  semerParQuartiers(touffe(5), vegetal(0xa8d878, 0x0a1c08, 0.42, 1.25), herbes, 62);

  // ------------------------------------------------------------ coraux
  const recifs = [[-26, 30], [28, 34], [-42, 2], [42, 12], [-24, -36], [26, -46], [-8, -72], [16, 62], [-58, 36], [62, -20], ...foyersAlea(24, 40, 120), [68, 78], [76, 70]];
  const semis = (geo, mat, n, echelle, teintes, marge = 1.5, enfonce = 0.08) => {
    const l = bouquets(n * fin | 0, recifs, 8, marge).map(p => {
      const s = echelle[0] + r() ** 2 * (echelle[1] - echelle[0]);
      return { x: p.x, y: sol(p.x, p.z) - enfonce * s, z: p.z, s, ry: r() * TAU, rx: (r() - 0.5) * 0.25, rz: (r() - 0.5) * 0.25, couleur: new THREE.Color(teintes[r() * teintes.length | 0]) };
    });
    semerParQuartiers(geo, mat, l);
  };
  const corail = (o = {}) => eau.mouiller(std({ color: 0xffffff, roughness: 0.65, ...o }));
  const vifs = [0xff6a4a, 0xff9a3c, 0xe0407a, 0xffd45a, 0xb060e0, 0xff7fa8];
  semis(corailBranchu(1), corail(), 260, [0.6, 2.2], vifs);
  semis(corailBranchu(9), corail(), 200, [0.5, 1.6], vifs);
  semis(cerveau(), corail({ roughness: 0.85 }), 240, [0.25, 1.5], [0xd8a860, 0x9ac07a, 0xc08098, 0x8fb0c8], 1.5, 0.15);
  semis(tubes(4), corail({ emissive: 0x220818, side: THREE.DoubleSide }), 200, [0.5, 1.7], [0xff8ad0, 0x8a7aff, 0x5ae0c0, 0xffb060]);
  semis(eventail(6), corail({ side: THREE.DoubleSide }), 150, [0.7, 2.1], [0xff4a5a, 0xff8a2a, 0xc050d0, 0xffc040]);
  // anémones : des couronnes de tentacules qui respirent
  const tentacules = mergeGeometries(Array.from({ length: 18 }, (_, i) => ruban(5, h => 0.07 * (1 - h) + 0.018, 0.7).rotateY(i).rotateZ(0.55).rotateY(i / 18 * TAU)));
  tentacules.computeVertexNormals();
  semis(tentacules, vegetal(0xffffff, 0x301018, 0.18, 2.1), 170, [0.35, 0.9], [0xff7ab0, 0x7affd8, 0xffd27a, 0xc59cff], 1, 0);

  // ------------------------------------------------------------ rochers
  const matRoc = eau.mouiller(std({ color: 0x8a9a98, ...pierre(aniso, false), roughness: 0.9 }));
  const rocs = bouquets(420 * fin | 0, [...recifs, ...foyersAlea(40, 30, 150)], 12, 2.5).map(p => {
    const s = 0.25 + r() ** 3 * 3.2;
    if (s > 1.1) solides.push({ t: 'sphere', x: p.x, y: sol(p.x, p.z) + s * 0.1, z: p.z, r: s * 0.85 });
    return { x: p.x, y: sol(p.x, p.z) + s * 0.1, z: p.z, s, ry: r() * TAU, sy: s * (0.55 + r() * 0.6), couleur: coul(0.45 + r() * 0.12, 0.08 + r() * 0.15, 0.55 + r() * 0.3) };
  });
  semerParQuartiers(roc(2), matRoc, rocs, Infinity);

  // ------------------------------------------------------------ les pilotis de la cité, et ses plateformes vues d'en dessous
  {
    const L = lot();
    const u = usure(aniso);
    const pile = eau.mouiller(std({ color: 0x9fbcc0, roughness: 0.6, metalness: 0.4, ...pierre(aniso) }));
    const fer = eau.mouiller(std({ color: 0x4a6a74, roughness: 0.5, metalness: 0.7, ...u }));
    const feu = eau.mouiller(new THREE.MeshBasicMaterial({ color: new THREE.Color(0x66f0ff).multiplyScalar(1.8) }));
    for (const [x, z] of PILOTIS) {
      const y0 = sol(x, z) - 2, h = SURFACE - y0 + 1.5;
      L.add(pile, cyl(2.1, 2.6, h, x, y0 + h / 2, z, 20, true), 4);
      L.add(pile, cyl(3.3, 4.4, 2.6, x, y0 + 2.4, z, 16), 3);
      for (let y = y0 + 8; y < SURFACE - 2; y += 9) { L.add(fer, cyl(2.75, 2.75, 0.8, x, y, z, 24), 2); L.add(feu, tore(2.8, 0.07, x, y + 0.5, z, 40)); }
      for (let a = 0; a < 4; a++) L.add(fer, cyl(0.14, 0.14, h, x + Math.cos(a * Math.PI / 2 + 0.4) * 2.55, y0 + h / 2, z + Math.sin(a * Math.PI / 2 + 0.4) * 2.55, 6, true));
      L.add(fer, cyl(13, 9, 1.6, x, SURFACE + 0.35, z, 24), 5);                 // la plateforme affleure la surface
      for (let a = 0; a < 6; a++) { const an = a * TAU / 6; L.add(fer, tige([x, SURFACE - 9, z], [x + Math.cos(an) * 10, SURFACE - 0.5, z + Math.sin(an) * 10], 0.28)); }
      for (let a = 0; a < 8; a++) { const an = a * TAU / 8; L.add(feu, boite(0.5, 0.1, 0.5, x + Math.cos(an) * 8, SURFACE - 0.5, z + Math.sin(an) * 8)); }
      solides.push({ t: 'cyl', x, z, r: 3, y0: y0 - 5, y1: SURFACE }, { t: 'cyl', x, z, r: 4.4, y0: y0 - 5, y1: y0 + 3.8 });
    }
    // de grandes poutres relient les pilotis, haut au-dessus de la base
    for (const [a, b] of [[0, 2], [1, 3], [4, 5], [0, 4], [1, 5], [2, 6], [3, 6], [0, 7], [1, 8]]) {
      const p = [PILOTIS[a][0], 27, PILOTIS[a][1]], s = [PILOTIS[b][0], 27, PILOTIS[b][1]];
      L.add(fer, tige(p, s, 0.55, 10));
      solides.push(...Array.from({ length: 30 }, (_, i) => ({ t: 'sphere', x: p[0] + (s[0] - p[0]) * i / 29, y: 27, z: p[2] + (s[2] - p[2]) * i / 29, r: 0.8 })));
    }
    L.poser(groupe);
  }

  return { groupe, sol, relief, solides, pris, roc, rocMat: matRoc, trier };
}
