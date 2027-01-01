// Le belvédère : pont de bois à l'air libre, longues-vues, bancs, table d'orientation, sphère des vents et mât-fanal.
// decorer({ lot, monde, M, j, n, y, h, groupe, q }) : lot.add(matiere, geometrie, tuile) ; monde.obstacles[j] / monde.disques[j] ;
// y = sol, h = plafond ; peut renvoyer une fonction (secondes, position) appelée tant que le niveau est affiché.
import * as THREE from 'three';
import { rng } from '../../../src/util.js';
import { NOYAU, pan, polygone, distances } from '../tour.js';
import { repere, mural, toile, mat, plante } from './quartiers.js';

const TAU = Math.PI * 2;

function matieres() {
  const r = rng(808);
  const planches = toile(512, 512, (g, w, h) => {
    for (let i = 0; i < 12; i++) {
      const x = i * w / 12, v = r();
      g.fillStyle = `rgb(${112 + v * 34 | 0},${84 + v * 24 | 0},${62 + v * 18 | 0})`; g.fillRect(x, 0, w / 12 + 1, h);
      for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(50,25,8,${0.08 + r() * 0.16})`; g.fillRect(x + r() * w / 12, r() * h, 1 + r(), 20 + r() * 90); }
      g.fillStyle = '#1e130a'; g.fillRect(x, 0, 2.5, h); g.fillRect(x, r() * h, w / 12, 3);
    }
  });
  // rose des vents incrustée
  const rose = toile(512, 512, (g, w) => {
    const c = w / 2, cercle = (R, f) => { g.beginPath(); g.arc(c, c, R, 0, TAU); g.fillStyle = f; g.fill(); };
    cercle(254, '#b8934f'); cercle(240, '#11222c'); cercle(196, '#b8934f'); cercle(190, '#1b3540');
    for (const [nb, R, l, dec, c1, c2] of [[8, 182, 34, Math.PI / 8, '#8a6a36', '#5a431f'], [4, 196, 44, Math.PI / 4, '#c9a85e', '#7c5f2c'], [4, 236, 58, 0, '#f0d69a', '#a4813e']]) {
      for (let i = 0; i < nb; i++) {
        const a = i / nb * TAU + dec, p = (aa, d) => [c + Math.sin(aa) * d, c - Math.cos(aa) * d];
        for (const [s, col] of [[-1, c1], [1, c2]]) { g.beginPath(); g.moveTo(c, c); g.lineTo(...p(a + s * Math.PI / (nb > 4 ? 12 : 5), l)); g.lineTo(...p(a, R)); g.fillStyle = col; g.fill(); }
      }
    }
    cercle(26, '#f0d69a'); cercle(14, '#1b3540');
    g.strokeStyle = '#f0d69a'; g.lineWidth = 3; for (let i = 0; i < 72; i++) { const a = i / 72 * TAU; g.beginPath(); g.moveTo(c + Math.sin(a) * 208, c - Math.cos(a) * 208); g.lineTo(c + Math.sin(a) * (i % 6 ? 220 : 234), c - Math.cos(a) * (i % 6 ? 220 : 234)); g.stroke(); }
  });
  // carte gravée de la table d'orientation
  const carte = toile(512, 512, (g, w) => {
    const c = w / 2; g.fillStyle = '#c9a662'; g.fillRect(0, 0, w, w); g.strokeStyle = '#3b2a12';
    for (const R of [60, 120, 180, 244]) { g.lineWidth = 2; g.beginPath(); g.arc(c, c, R, 0, TAU); g.stroke(); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; g.lineWidth = i % 4 ? 1 : 3; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(a) * 244, c + Math.sin(a) * 244); g.stroke(); }
    g.fillStyle = '#3b2a12'; for (let i = 0; i < 130; i++) { const a = r() * TAU, d = 40 + r() * 190, t = 4 + r() * 11; g.fillRect(c + Math.cos(a) * d - t / 2, c + Math.sin(a) * d - t / 2, t, t * (0.6 + r())); }
    g.fillStyle = '#1d5c66'; g.beginPath(); g.arc(c, c, 34, 0, TAU); g.fill();
  });
  return {
    pont: mat(0xd8d4d0, { map: planches, roughness: 0.62 }, 0.05),
    terre: mat(0x8a4a2a, { roughness: 0.75 }), feuille: mat(0x3e7a34, { side: THREE.DoubleSide }, 0.3),
    rose: mat(0xffffff, { map: rose, roughness: 0.35, metalness: 0.4, transparent: true, alphaTest: 0.5 }, 0.22),
    carte: mat(0xffffff, { map: carte, roughness: 0.35, metalness: 0.5 }, 0.2),
    toileBleue: mat(0x1f5f72, { side: THREE.DoubleSide, roughness: 0.95 }, 0.28),
    toileRouge: mat(0x9c3b22, { side: THREE.DoubleSide, roughness: 0.95 }, 0.28),
    lentille: mat(0x7fd4e8, { roughness: 0.08, metalness: 0.4 }, 0.5),
  };
}

/** Longue-vue sur pied, pointée vers le large (v croît vers la salle, le verre vise v décroissant). */
function longueVue(R, M, T) {
  R.fut(M.bronze, 0.3, 0.38, 0.08, 0, 0, 0, 12); R.fut(M.laiton, 0.06, 0.1, 1.25, 0, 0.08, 0, 10);
  R.tore(M.laiton, 0.12, 0.025, 0, 0.75, 0, 16);
  for (const s of [-0.13, 0.13]) R.bloc(M.laiton, 0.04, 0.26, 0.08, s, 1.4, 0);
  const tube = (m, r0, r1, l, v) => R.add(m, new THREE.CylinderGeometry(r0, r1, l, 16).rotateX(-Math.PI / 2).translate(0, 1.47, v));
  tube(M.laiton, 0.13, 0.11, 0.75, -0.28); tube(M.bronze, 0.1, 0.09, 0.55, 0.34); tube(M.laiton, 0.15, 0.15, 0.12, -0.7); tube(M.noir, 0.05, 0.06, 0.14, 0.68);
  for (const v of [-0.5, -0.1, 0.2]) tube(M.noir, 0.135, 0.135, 0.04, v);
  R.add(T.lentille, new THREE.CircleGeometry(0.13, 20).rotateY(Math.PI).translate(0, 1.47, -0.762));
  R.add(M.laiton, new THREE.TorusGeometry(0.08, 0.015, 6, 16).rotateY(Math.PI / 2).translate(0.2, 1.38, 0.05));
  R.rond(0, 0, 0.36, 1.65, true);
}

/** Banc tourné vers le large (le dossier est côté salle, v > 0). */
function banc(R, M, T, couleur) {
  for (let i = 0; i < 4; i++) R.bloc(M.bois, 3, 0.05, 0.12, 0, 0.47, -0.22 + i * 0.145);
  R.bloc(couleur, 2.8, 0.06, 0.5, 0, 0.525, -0.01, 1);
  for (let i = 0; i < 3; i++) R.add(M.bois, new THREE.BoxGeometry(3, 0.11, 0.05).rotateX(0.16).translate(0, 0.68 + i * 0.14, 0.31 + i * 0.022));
  for (const u of [-1.45, 0, 1.45]) {
    R.bloc(M.bronze, 0.09, 0.47, 0.56, u, 0.235, 0.02); R.add(M.bronze, new THREE.BoxGeometry(0.08, 0.62, 0.08).rotateX(0.16).translate(u, 0.74, 0.31));
    if (u) { R.add(M.laiton, new THREE.TorusGeometry(0.2, 0.028, 6, 20, Math.PI).rotateY(Math.PI / 2).translate(u, 0.5, -0.02)); R.boule(M.laiton, 0.07, u, 1.07, 0.36); }
  }
  R.solide(0, 0.04, 3.1, 0.75, 1.4, true);
}

export function decorer({ lot, monde, M, j, n, y, groupe }) {
  const r = rng(2901), T = matieres(), toit = n.salle;

  // ------------------------------------------------ le pont de teck, ourlé de laiton
  const forme = new THREE.Shape(polygone(n.ap, 0.8).map(([x, z]) => new THREE.Vector2(x, -z))), trou = new THREE.Path();
  trou.absarc(NOYAU.x, -NOYAU.z, NOYAU.rMur + 0.25, 0, TAU, true); forme.holes.push(trou);
  lot.add(T.pont, new THREE.ShapeGeometry(forme, 48).rotateX(-Math.PI / 2).translate(0, y + 0.006, 0), 3);
  for (const rr of [NOYAU.rMur + 0.25, 9.5]) lot.add(M.laiton, new THREE.RingGeometry(rr, rr + 0.1, 72).rotateX(-Math.PI / 2).translate(NOYAU.x, y + 0.012, NOYAU.z));
  for (let k = 0; k < 8; k++) { const f = pan(k, n.ap, 0.8), a = f.point(f.u0, y, 0), b = f.point(f.u1, y, 0); lot.add(M.laiton, new THREE.BoxGeometry(f.u1 - f.u0, 0.012, 0.12).rotateY(Math.atan2(f.nx, f.nz)).translate((a.x + b.x) / 2, y + 0.008, (a.z + b.z) / 2)); }
  lot.add(T.rose, new THREE.CircleGeometry(4.2, 72).rotateX(-Math.PI / 2).translate(0, y + 0.016, 9));

  // ------------------------------------------------ longues-vues et bancs le long du garde-corps
  // repère posé à `recul` mètres de la rambarde : -v regarde le large, +v la salle
  const bord = (k, u, recul) => { const R = mural(lot, monde, j, y, n.ap, k, 0.55), [x, z] = R.ici(u, recul); return repere(lot, monde, j, x, y, z, R.ry); };
  for (const [k, u] of [[0, -5.5], [0, 5.5], [1, 0], [7, 0], [2, -4], [6, 4], [3, 3], [5, -3], [4, 0]]) longueVue(bord(k, u, 1.45), M, T);
  let i = 0;
  for (const [k, u] of [[1, -5], [1, 5], [7, -5], [7, 5], [2, 2.5], [6, -2.5], [3, -3], [5, 3]]) banc(bord(k, u, 2.5), M, T, i++ % 2 ? T.toileRouge : T.toileBleue);

  // ------------------------------------------------ la table d'orientation, face au large
  const d0 = distances(n.ap, 0.55)[0], O = repere(lot, monde, j, 0, y, d0 - 2.3);
  O.fut(M.bronze, 0.5, 0.62, 0.1, 0, 0, 0, 8); O.fut(M.laiton, 0.14, 0.24, 0.8, 0, 0.1, 0, 10); O.fut(M.bronze, 0.82, 0.3, 0.12, 0, 0.86, 0, 32);
  O.add(T.carte, new THREE.CircleGeometry(0.78, 48).rotateX(-Math.PI / 2).translate(0, 0.985, 0)); O.tore(M.laiton, 0.8, 0.035, 0, 0.985, 0, 48);
  O.add(M.laiton, new THREE.BoxGeometry(1.4, 0.02, 0.07).rotateY(0.6).translate(0, 1.0, 0)); O.fut(M.laiton, 0.03, 0.05, 0.1, 0, 0.99, 0, 8);
  O.rond(0, 0, 0.85, 1.4, true);

  // ------------------------------------------------ le mât-fanal, à l'écart de l'axe de la porte
  const F = repere(lot, monde, j, 9, y, 7.5);
  F.fut(T.pont, 0.9, 1.0, 0.24, 0, 0, 0, 8, 2); F.fut(M.bronze, 0.45, 0.6, 0.4, 0, 0.24, 0, 8); F.tore(M.laiton, 0.9, 0.04, 0, 0.24, 0, 32);
  F.fut(M.bois, 0.11, 0.17, 5.1, 0, 0.6, 0, 12);
  for (const a of [1.1, 2.4, 4.4]) F.tore(M.laiton, 0.17, 0.035, 0, a, 0, 16);
  // la lanterne octogonale : montants de laiton, cœur lumineux, coiffe
  F.fut(M.laiton, 0.62, 0.16, 0.35, 0, 5.7, 0, 8); F.tore(M.laiton, 0.75, 0.035, 0, 6.15, 0, 32);
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; F.fut(M.laiton, 0.028, 0.028, 1.5, Math.sin(a) * 0.52, 6.05, Math.cos(a) * 0.52, 6); F.bloc(M.bronze, 0.03, 0.03, 0.26, Math.sin(a) * 0.65, 6.15, Math.cos(a) * 0.65); }
  F.fut(M.blanc, 0.18, 0.18, 0.9, 0, 6.35, 0, 12); F.fut(M.ambre, 0.24, 0.24, 0.1, 0, 6.25, 0, 12); F.fut(M.ambre, 0.24, 0.24, 0.1, 0, 7.25, 0, 12);
  F.fut(M.bronze, 0.6, 0.62, 0.14, 0, 7.55, 0, 8); F.fut(M.bronze, 0.1, 0.6, 0.55, 0, 7.69, 0, 8);
  F.fut(M.laiton, 0.06, 0.06, toit - 8.2, 0, 8.2, 0, 8); F.fut(M.laiton, 0.3, 0.12, 0.2, 0, toit - 0.2, 0, 12);
  // vergue et haubans
  F.add(M.bois, new THREE.CylinderGeometry(0.05, 0.05, 3.6, 8).rotateZ(Math.PI / 2).translate(0, 5.2, 0));
  F.rond(0, 0, 1.0, toit);

  // les fanions de la vergue et un phare qui tourne
  const fanions = [-1.55, -0.95, 0.95, 1.55].map((u, k) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.24, 0, 0, 0.24, 0, 0, 0, -0.95, 0], 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, k % 3 ? T.toileRouge : T.toileBleue); m.position.set(9 + u, y + 5.17, 7.5); groupe.add(m); return m;
  });
  const feu = new THREE.Group(); feu.position.set(9, y + 6.8, 7.5); groupe.add(feu);
  const fondu = toile(4, 128, g => { const d = g.createLinearGradient(0, 0, 0, 128); d.addColorStop(0, '#fff'); d.addColorStop(1, '#000'); g.fillStyle = d; g.fillRect(0, 0, 4, 128); });
  const pinceau = new THREE.MeshBasicMaterial({ color: 0xffd9a0, map: fondu, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const s of [-1, 1]) feu.add(new THREE.Mesh(new THREE.ConeGeometry(0.45, 3, 16, 1, true).rotateZ(s * Math.PI / 2).translate(s * 1.75, 0, 0), pinceau));

  // ------------------------------------------------ bacs de verdure et banc en arc derrière le noyau
  for (const [x, z] of [[-6.5, 17.5], [6.5, 17.5], [-16, -3], [16, -3], [-11, -16], [11, -16]]) {
    const B = repere(lot, monde, j, x, y, z);
    B.fut(M.bronze, 0.85, 0.7, 0.55, 0, 0, 0, 8); B.tore(M.laiton, 0.85, 0.045, 0, 0.55, 0, 8);
    for (const [u, v, k] of [[-0.3, 0.15, 1], [0.35, -0.1, 0.85], [0, -0.35, 0.7]]) plante(B, M, T, r, u, 0.28, v, k);
    B.rond(0, 0, 0.9, 1.4, true);
  }
  for (let k = -3; k <= 3; k++) {
    const a = Math.PI + k * 0.34, R = repere(lot, monde, j, NOYAU.x + Math.sin(a) * 7.6, y, NOYAU.z + Math.cos(a) * 7.6, a);
    R.bloc(M.bois, 2.5, 0.09, 0.6, 0, 0.47, 0); R.bloc(k % 2 ? T.toileRouge : T.toileBleue, 2.3, 0.06, 0.5, 0, 0.545, 0.02, 1);
    R.bloc(M.bronze, 0.12, 0.44, 0.5, -1.05, 0.22, 0); R.bloc(M.bronze, 0.12, 0.44, 0.5, 1.05, 0.22, 0);
    R.solide(0, 0, 2.5, 0.62, 1.4, true);
  }

  // ------------------------------------------------ la sphère armillaire
  const S = repere(lot, monde, j, -9.5, y, 7.5);
  S.fut(M.bronze, 0.75, 0.9, 0.16, 0, 0, 0, 8); S.fut(M.bronze, 0.28, 0.48, 0.74, 0, 0.16, 0, 8); S.fut(M.laiton, 0.46, 0.32, 0.12, 0, 0.9, 0, 12);
  S.fut(M.laiton, 0.05, 0.07, 0.3, 0, 1.02, 0, 8); S.fut(M.laiton, 0.018, 0.018, 1.7, 0, 1.3, 0, 6);
  S.rond(0, 0, 0.95, 3.1);
  const astres = new THREE.Group(); astres.position.set(-9.5, y + 2.15, 7.5); groupe.add(astres);
  const orbes = [[0.85, 0, 0], [0.76, Math.PI / 2, 0.4], [0.66, 1.1, -0.5]].map(([rr, ax, az]) => {
    const g = new THREE.Group(), m = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.022, 6, 48), M.laiton); m.rotation.set(ax, 0, az); g.add(m); astres.add(g); return g;
  });
  astres.add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), T.lentille));

  // ------------------------------------------------ lanternes aux poteaux d'angle et carillons sous le toit
  for (const [x, z] of polygone(n.ap, 0)) {
    const R = repere(lot, monde, j, x * 0.915, y, z * 0.915, Math.atan2(-x, -z));
    R.bloc(M.laiton, 0.09, 0.09, 0.75, 0, 3.75, -0.4); R.fut(M.noir, 0.015, 0.015, 0.35, 0, 3.4, 0, 5);
    R.fut(M.laiton, 0.06, 0.28, 0.24, 0, 3.18, 0, 8); R.fut(M.ambre, 0.21, 0.17, 0.5, 0, 2.68, 0, 8); R.fut(M.bronze, 0.22, 0.1, 0.16, 0, 2.52, 0, 8);
  }
  const H = repere(lot, monde, j, 0, y, 0);
  for (const [x, z] of [[-15, 10], [15, 10], [-14, -16], [14, -16], [0, -23]]) {
    H.fut(M.noir, 0.012, 0.012, 2.2, x, toit - 2.2, z, 5); H.tore(M.laiton, 0.34, 0.025, x, toit - 2.2, z, 20); H.bloc(M.laiton, 0.68, 0.02, 0.02, x, toit - 2.2, z); H.bloc(M.laiton, 0.02, 0.02, 0.68, x, toit - 2.2, z);
    for (let k = 0; k < 7; k++) { const a = k / 7 * TAU, l = 0.6 + r() * 0.8; H.fut(M.laiton, 0.03, 0.03, l, x + Math.sin(a) * 0.3, toit - 2.25 - l, z + Math.cos(a) * 0.3, 6); }
  }

  // ------------------------------------------------ le noyau : cadrans du temps, cloche de quart et ceintures de laiton
  for (const alt of [4.4, 8.2, toit - 0.25]) { lot.add(M.laiton, new THREE.TorusGeometry(NOYAU.rMur + 0.04, 0.09, 6, 72).rotateX(Math.PI / 2).translate(NOYAU.x, y + alt, NOYAU.z)); }
  lot.add(M.ambre, new THREE.TorusGeometry(NOYAU.rMur + 0.05, 0.03, 6, 72).rotateX(Math.PI / 2).translate(NOYAU.x, y + 4.15, NOYAU.z));
  const surNoyau = a => repere(lot, monde, j, NOYAU.x + Math.sin(a) * NOYAU.rMur, y, NOYAU.z + Math.cos(a) * NOYAU.rMur, a);
  for (const a of [-0.48, 0.48]) {
    const R = surNoyau(a);
    R.add(M.laiton, new THREE.TorusGeometry(0.42, 0.06, 8, 32).translate(0, 2.2, 0.1)); R.add(T.carte, new THREE.CircleGeometry(0.4, 32).translate(0, 2.2, 0.09));
    R.add(M.noir, new THREE.BoxGeometry(0.035, 0.32, 0.015).translate(0, 0.13, 0).rotateZ(a * 2.6).translate(0, 2.2, 0.12));
  }
  const C = surNoyau(0.8);
  C.bloc(M.bronze, 0.1, 0.1, 0.55, 0, 2.75, 0.24); C.fut(M.laiton, 0.09, 0.26, 0.38, 0, 2.28, 0.45, 16); C.tore(M.laiton, 0.26, 0.03, 0, 2.28, 0.45, 20); C.boule(M.noir, 0.05, 0, 2.22, 0.45);
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.39; const R = surNoyau(a); R.bloc(M.bronze, 0.5, toit - 4.6, 0.14, 0, (toit + 4.4) / 2, 0.05); R.bloc(M.ambre, 0.05, toit - 5.6, 0.03, 0, (toit + 4.4) / 2, 0.13); }

  return s => {
    feu.rotation.y = s * 0.8;
    fanions.forEach((m, k) => { m.rotation.x = -0.25 + Math.sin(s * 2.4 + k * 1.3) * 0.22; });
    orbes[0].rotation.y = s * 0.3; orbes[1].rotation.y = -s * 0.22; orbes[2].rotation.y = s * 0.45;
  };
}
