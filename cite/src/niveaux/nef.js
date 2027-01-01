// La nef des vitraux : colonnade, bancs, autel de lumière, orgue d'ambre ; les quatre verrières sont encadrées et fleuries de cierges.
// decorer({ lot, monde, M, j, n, y, h, groupe, q }) : lot.add(matiere, geometrie, tuile) ; monde.obstacles[j] / monde.disques[j] ;
// y = sol, h = plafond ; peut renvoyer une fonction (secondes, position) appelée tant que le niveau est affiché.
import * as THREE from 'three';
import { rng } from '../../../src/util.js';
import { EP, VITRAUX, pan } from '../tour.js';
import { repere, mural, toile, mat } from './quartiers.js';

const TAU = Math.PI * 2;

function matieres() {
  const r = rng(515);
  // pierre nocturne : grands blocs bleutés à veines dorées
  const appareil = toile(512, 512, (g, w, h) => {
    g.fillStyle = '#0e0d12'; g.fillRect(0, 0, w, h);
    for (let j = 0; j < 4; j++) for (let i = -1; i < 3; i++) {
      const x = i * 256 + (j % 2) * 128, y = j * 128, v = 44 + r() * 20;
      g.fillStyle = `rgb(${v | 0},${v * 0.98 | 0},${v * 1.22 | 0})`; g.fillRect(x + 3, y + 3, 250, 122);
    }
    for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.18)' : 'rgba(190,200,230,.08)'; g.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 3); }
    g.strokeStyle = 'rgba(200,160,90,.28)'; g.lineWidth = 1.5;
    for (let i = 0; i < 14; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += 10 + r() * 20; y += (r() - 0.5) * 34; g.lineTo(x, y); } g.stroke(); }
  });
  // marbre d'ivoire veiné
  const veines = toile(256, 256, (g, w, h) => {
    g.fillStyle = '#d9cfbd'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { let x = r() * w, y = r() * h; g.strokeStyle = `rgba(${r() < 0.3 ? '170,120,50' : '90,90,110'},${0.15 + r() * 0.3})`; g.lineWidth = 0.6 + r() * 2; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += 8 + r() * 16; y += (r() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); }
  });
  // allée de mosaïque : vagues d'or sur fond de mer profonde (une tuile par carré de l'allée)
  const vagues = toile(256, 256, (g, w, h) => {
    g.fillStyle = '#0c2233'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { g.fillStyle = `rgba(${40 + r() * 40},${110 + r() * 70},${140 + r() * 60},${0.18 + r() * 0.3})`; g.fillRect(x + 1, y + 1, 6, 6); }
    g.strokeStyle = '#d4a752'; g.lineWidth = 6;
    for (const y of [64, 192]) for (let x = 32; x < w; x += 64) { g.beginPath(); g.arc(x, y + 16, 32, Math.PI, TAU); g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(x, y + 16, 18, Math.PI, TAU); g.stroke(); g.lineWidth = 6; }
    for (const x of [10, w - 10]) { g.fillStyle = '#d4a752'; g.fillRect(x - 6, 0, 12, h); g.fillStyle = '#f0e3c2'; for (let y = 8; y < h; y += 32) g.fillRect(x - 3, y, 6, 14); }
  });
  return {
    pierre: new THREE.MeshStandardMaterial({ map: appareil, emissive: 0xffffff, emissiveMap: appareil, emissiveIntensity: 0.13, roughness: 0.75, metalness: 0.15 }),
    marbre: mat(0xffffff, { map: veines, roughness: 0.3, metalness: 0.05 }, 0.2),
    mosaique: mat(0xffffff, { map: vagues, roughness: 0.35, metalness: 0.25 }, 0.28),
    velours: mat(0x5c1426, { roughness: 1 }, 0.16), velours2: mat(0x16305c, { roughness: 1 }, 0.2),
    cire: mat(0xe8dcc0, { roughness: 0.6 }, 0.35),
    flamme: new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false }),
  };
}

/** Un cierge et sa flamme. */
function cierge(R, T, M, u, alt, v, hh) {
  R.fut(T.cire, 0.045, 0.055, hh, u, alt, v, 8);
  R.add(T.flamme, new THREE.OctahedronGeometry(0.035).scale(1, 2.4, 1).translate(u, alt + hh + 0.085, v));
}

/** Poutre droite de a à b (repère du monde). */
function poutre(lot, m, a, b, e) {
  const d = b.clone().sub(a), g = new THREE.BoxGeometry(e, e, d.length()), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
  lot.add(m, g.applyQuaternion(q).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2));
}

/** Arc brisé entre deux têtes de colonnes, de naissance y0 et de flèche f. */
function arc(lot, M, x0, z0, x1, z1, y0, f) {
  const P = (t, k) => new THREE.Vector3(x0 + (x1 - x0) * t, y0 + k, z0 + (z1 - z0) * t);
  for (const [m, dy, e] of [[M.laiton, 0, 0.22], [M.bronze, 0.55, 0.34], [M.ambre, -0.22, 0.05]]) {
    for (const [a, c, b] of [[0, 0.06, 0.5], [1, 0.94, 0.5]]) {
      const courbe = new THREE.QuadraticBezierCurve3(P(a, dy), P(c, dy + f * 0.85), P(b, dy + f));
      lot.add(m, new THREE.TubeGeometry(courbe, 14, e, 6));
    }
  }
}

const HAUT_ARC = 19;
// les colonnes d'un côté : trois vers l'autel, deux derrière le noyau (écartées pour dégager les verrières)
const POS = [[12.6, -4], [13, 5], [8.4, 16], [13, -13], [9.5, -21.5]];

/** Colonne fasciculée : socle, faisceau jusqu'aux chapiteaux, puis un fût lumineux jusqu'à la voûte. */
function colonne(lot, monde, j, M, T, x, z, y, toit) {
  const R = repere(lot, monde, j, x, y, z);
  R.fut(M.bronze, 0.95, 1.05, 0.35, 0, 0, 0, 8); R.fut(T.marbre, 0.78, 0.86, 0.35, 0, 0.35, 0, 8); R.tore(M.ambre, 0.8, 0.025, 0, 0.42, 0);
  R.fut(T.pierre, 0.5, 0.56, HAUT_ARC - 0.7, 0, 0.7, 0, 16, 4);
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 4; R.fut(M.laiton, 0.09, 0.09, HAUT_ARC - 0.7, Math.sin(a) * 0.58, 0.7, Math.cos(a) * 0.58, 8); }
  for (const a of [1.1, 5, 9.5, 14, HAUT_ARC - 1.4]) { R.fut(M.bronze, 0.72, 0.72, 0.2, 0, a, 0, 16); R.tore(M.laiton, 0.72, 0.04, 0, a + 0.2, 0); R.tore(M.ambre, 0.62, 0.03, 0, a - 0.06, 0); }
  R.fut(M.laiton, 1.05, 0.6, 1.1, 0, HAUT_ARC - 1.1, 0, 8); R.fut(M.bronze, 1.15, 1.15, 0.22, 0, HAUT_ARC, 0, 8);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; R.add(M.laiton, new THREE.ConeGeometry(0.16, 0.7, 4).translate(Math.sin(a) * 0.92, HAUT_ARC + 0.55, Math.cos(a) * 0.92)); }
  // le fût haut, qui file dans la pénombre
  R.fut(T.pierre, 0.24, 0.34, toit - HAUT_ARC - 0.2, 0, HAUT_ARC + 0.2, 0, 10, 4);
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; R.fut(M.ambre, 0.025, 0.025, toit - HAUT_ARC - 6, Math.sin(a) * 0.33, HAUT_ARC + 3, Math.cos(a) * 0.33, 5); }
  for (let a = HAUT_ARC + 7; a < toit - 2; a += 9) { R.fut(M.laiton, 0.5, 0.5, 0.18, 0, a, 0, 12); R.tore(M.blanc, 0.52, 0.035, 0, a - 0.07, 0, 20); }
  R.rond(0, 0, 1.05, toit);
}

/** Encadrement d'une verrière : colonnettes, voussures, appui chargé de cierges. */
function verriere(lot, monde, j, M, T, r, n, y, v) {
  const R = mural(lot, monde, j, y, n.ap, v.face), u = R.um - v.u, demi = v.w / 2;
  const bas = v.y0 - y, cime = v.y1 - y, naissance = cime - v.w * 0.8;
  for (const s of [-1, 1]) {
    const x = u + s * (demi + 0.78);
    R.fut(M.bronze, 0.4, 0.46, 0.5, x, 0, 0.38, 8); R.fut(T.pierre, 0.24, 0.24, naissance - 0.5, x, 0.5, 0.38, 10, 4);
    R.fut(M.laiton, 0.05, 0.05, naissance - 0.5, x - s * 0.24, 0.5, 0.52, 6);
    for (let a = 2.4; a < naissance - 1; a += 6.5) { R.fut(M.laiton, 0.33, 0.33, 0.16, x, a, 0.38, 12); R.tore(M.ambre, 0.31, 0.025, x, a - 0.06, 0.38, 16); }
    R.fut(M.laiton, 0.48, 0.25, 0.7, x, naissance - 0.5, 0.38, 8); R.boule(M.blanc, 0.14, x, naissance + 0.36, 0.38);
    R.rond(x, 0.38, 0.46, naissance);
  }
  // les voussures épousent l'arc brisé, sans jamais mordre sur le verre
  const cote = s => {
    const a = new THREE.Vector2(s * demi, naissance), c = new THREE.Vector2(s * demi, naissance + v.w * 0.52), b = new THREE.Vector2(0, cime);
    return new THREE.QuadraticBezierCurve(a, c, b).getPoints(14);
  };
  for (const [off, e, m, prof] of [[0.72, 0.13, M.laiton, 0.45], [1.0, 0.05, M.ambre, 0.4], [1.3, 0.2, M.bronze, 0.3]]) {
    for (const s of [-1, 1]) {
      const pts = cote(s).map(p => new THREE.Vector3(u + p.x * (demi + off) / demi, naissance + (p.y - naissance) * (cime - naissance + off * 1.35) / (cime - naissance), prof));
      for (let i = 0; i + 1 < pts.length; i++) {
        const d = pts[i + 1].clone().sub(pts[i]), g = new THREE.BoxGeometry(d.length() + e, e * 2, e * 1.6).rotateZ(Math.atan2(d.y, d.x));
        R.add(m, g.translate((pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2, prof));
      }
    }
  }
  const sommet = cime + 1.8;
  R.add(M.laiton, new THREE.TorusGeometry(0.55, 0.09, 6, 24).translate(u, sommet + 0.5, 0.35));
  R.add(M.blanc, new THREE.OctahedronGeometry(0.28).scale(1, 1.6, 1).translate(u, sommet + 0.5, 0.35));
  // l'appui sous la verrière : tablette de marbre, consoles et herse de cierges
  const large = v.w + 0.7;
  R.bloc(T.marbre, large, 0.16, 0.62, u, bas - 0.62, 0.34, 2); R.bloc(M.laiton, large, 0.06, 0.06, u, bas - 0.55, 0.65); R.bloc(M.ambre, large - 0.4, 0.04, 0.04, u, bas - 0.74, 0.58);
  for (let x = -demi + 0.5; x <= demi - 0.4; x += (v.w - 1) / Math.round(v.w / 2.4)) R.add(M.bronze, new THREE.ConeGeometry(0.2, 0.7, 4).rotateX(Math.PI).translate(u + x, bas - 1.05, 0.28));
  for (let x = -demi + 0.35; x <= demi - 0.3; x += 0.34) if (r() < 0.82) cierge(R, T, M, u + x, bas - 0.54, 0.25 + r() * 0.28, 0.14 + r() * 0.3);
  // sous l'appui : claire-voie rétroéclairée quand il y a la hauteur, sinon draperie et second banc de cierges
  if (bas > 5) {
    for (let k = -1; k <= 1; k++) {
      const x = u + k * v.w * 0.3;
      R.add(M.ajoure, new THREE.PlaneGeometry(2.1, bas - 2.6).translate(x, (bas - 2.6) / 2 + 1.2, 0.08));
      for (const s of [-1, 1]) R.bloc(M.laiton, 0.14, bas - 2.4, 0.18, x + s * 1.12, (bas - 2.4) / 2 + 1.1, 0.1);
      R.bloc(M.laiton, 2.4, 0.14, 0.18, x, bas - 1.35, 0.1); R.add(M.bronze, new THREE.CylinderGeometry(1.2, 1.2, 0.14, 20, 1, false, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(x, bas - 1.35, 0.08));
    }
    R.bloc(M.bronze, v.w, 1.1, 0.5, u, 0.55, 0.3); R.bloc(M.laiton, v.w, 0.08, 0.6, u, 1.14, 0.33);
    R.solide(u, 0.33, v.w, 0.66, 1.4, true);
  } else {
    R.bloc(T.velours2, v.w - 1.4, 1.5, 0.06, u, 1.35, 0.09, 2); R.bloc(M.laiton, v.w - 1.2, 0.07, 0.1, u, 2.12, 0.12);
    for (let x = -demi + 1; x <= demi - 0.9; x += 1.3) R.add(M.laiton, new THREE.OctahedronGeometry(0.22).scale(1, 1.6, 0.2).translate(u + x, 1.35, 0.14));
    R.bloc(T.marbre, v.w - 1, 0.12, 0.56, u, 0.5, 0.34, 2); R.bloc(M.bronze, v.w - 1.2, 0.46, 0.4, u, 0.23, 0.28);
    for (let x = -demi + 0.8; x <= demi - 0.7; x += 0.3) if (r() < 0.7) cierge(R, T, M, u + x, 0.56, 0.22 + r() * 0.3, 0.1 + r() * 0.35);
    R.solide(u, 0.33, v.w - 1, 0.66, 1.4, true);
  }
}

/** Orgue d'ambre : tuyaux lumineux sur un buffet de bronze. */
function orgue(lot, monde, j, M, T, n, y, k) {
  const R = mural(lot, monde, j, y, n.ap, k);
  R.bloc(M.bronze, 12.4, 2.4, 1.3, 0, 1.2, 0.68); R.bloc(M.laiton, 12.8, 0.14, 1.45, 0, 2.47, 0.72); R.bloc(M.ambre, 12, 0.06, 0.06, 0, 2.25, 1.35);
  for (let i = -5; i <= 5; i++) { R.add(M.grille, new THREE.PlaneGeometry(0.82, 1.3).translate(i * 1.08, 1.15, 1.34)); R.bloc(M.laiton, 0.1, 2.3, 0.12, i * 1.08 + 0.54, 1.15, 1.35); }
  for (let i = -8; i <= 8; i++) {
    const a = Math.abs(i), long = 7 + 13 * Math.abs(Math.cos(a * 0.52)) - a * 0.35, gros = a % 3 ? 0.24 : 0.33, x = i * 0.7;
    const g = new THREE.CylinderGeometry(gros, gros, long, 14, 1, true), uv = g.attributes.uv;
    for (let q = 0; q < uv.count; q++) uv.setXY(q, uv.getX(q) * 2, uv.getY(q) * long / 4);
    R.add(M.tube, g.translate(x, 2.5 + long / 2, 0.55 + (a % 2) * 0.22));
    R.fut(M.laiton, gros * 1.25, gros * 0.8, 0.5, x, 2.5, 0.55 + (a % 2) * 0.22, 12);
    R.fut(M.laiton, gros * 1.15, gros * 1.15, 0.2, x, 2.5 + long, 0.55 + (a % 2) * 0.22, 12);
    R.add(M.bronze, new THREE.ConeGeometry(gros * 1.1, 0.9, 10).translate(x, 3.15 + long, 0.55 + (a % 2) * 0.22));
  }
  for (const a of [6.5, 11.5]) R.bloc(M.bronze, 11.8, 0.26, 0.3, 0, a, 0.16);
  // le pupitre du chantre
  R.bloc(M.bois, 2.6, 0.12, 0.7, 0, 1.15, 1.75); R.bloc(M.noir, 2.4, 0.06, 0.34, 0, 1.24, 1.9);
  for (let i = -7; i <= 7; i++) R.bloc(T.marbre, 0.14, 0.04, 0.26, i * 0.155, 1.29, 1.9, 1);
  R.solide(0, 0.9, 12.8, 1.85, 2.6);
  R.bloc(T.velours, 2.4, 0.16, 0.5, 0, 0.55, 2.75, 1); R.bloc(M.bois, 2.4, 0.47, 0.44, 0, 0.235, 2.75); R.solide(0, 2.75, 2.5, 0.55, 1.4, true);
}

/** Arcatures aveugles superposées sur les pans sans verrière. */
function arcatures(lot, monde, j, M, T, n, y, k, des) {
  const R = mural(lot, monde, j, y, n.ap, k);
  for (const [alt, hh] of des) for (const u of [-5, 0, 5]) {
    const ht = u ? hh : hh + 3;
    R.bloc(T.pierre, 3.3, ht, 0.1, u, alt + ht / 2, 0.06, 4);
    for (const s of [-1, 1]) {
      R.bloc(M.bronze, 0.34, ht, 0.4, u + s * 1.8, alt + ht / 2, 0.2); R.bloc(M.ambre, 0.05, ht - 1.5, 0.05, u + s * 1.5, alt + ht / 2, 0.16);
      const courbe = new THREE.QuadraticBezierCurve3(new THREE.Vector3(u + s * 1.8, alt + ht, 0.25), new THREE.Vector3(u + s * 1.8, alt + ht + 2, 0.25), new THREE.Vector3(u, alt + ht + 2.7, 0.25));
      R.add(M.laiton, new THREE.TubeGeometry(courbe, 10, 0.16, 6));
    }
    R.bloc(M.laiton, 4.2, 0.24, 0.6, u, alt, 0.3);
    R.add(M.blanc, new THREE.OctahedronGeometry(0.22).scale(1, 2, 1).translate(u, alt + ht * 0.72, 0.28));
    R.add(M.laiton, new THREE.TorusGeometry(0.62, 0.07, 6, 24).translate(u, alt + ht * 0.72, 0.16));
  }
}

export function decorer({ lot, monde, M, j, n, y, groupe }) {
  const r = rng(1202), T = matieres(), toit = n.salle;

  // ------------------------------------------------ les verrières, l'orgue, les arcatures
  for (const v of VITRAUX) if (v.niveau === j) verriere(lot, monde, j, M, T, r, n, y, v);
  for (const k of [2, 6]) { orgue(lot, monde, j, M, T, n, y, k); arcatures(lot, monde, j, M, T, n, y, k, [[27, 7], [42, 9], [57, 7]]); }
  for (const k of [4, 5]) arcatures(lot, monde, j, M, T, n, y, k, [[9, 8], [27, 9], [43, 9], [58, 6]]);
  arcatures(lot, monde, j, M, T, n, y, 3, [[49, 10]]); arcatures(lot, monde, j, M, T, n, y, 1, [[53, 9]]); arcatures(lot, monde, j, M, T, n, y, 7, [[41, 8], [56, 7]]);

  // le mémorial, derrière le noyau : résilles et table aux cierges
  const D = mural(lot, monde, j, y, n.ap, 4);
  for (const u of [-4, 0, 4]) {
    D.add(M.ajoure, new THREE.PlaneGeometry(2.4, 5).translate(u, 4, 0.14));
    for (const s of [-1, 1]) D.bloc(M.laiton, 0.16, 5.3, 0.2, u + s * 1.28, 4, 0.16);
    for (const a of [1.42, 6.58]) D.bloc(M.laiton, 2.72, 0.16, 0.2, u, a, 0.16);
  }
  D.bloc(T.marbre, 12, 0.14, 0.9, 0, 1.0, 0.5, 2); D.bloc(T.velours, 11, 0.7, 0.06, 0, 0.6, 0.93, 2); D.bloc(M.bronze, 11.4, 0.94, 0.7, 0, 0.47, 0.44);
  for (let u = -5.6; u <= 5.7; u += 0.32) if (r() < 0.8) cierge(D, T, M, u, 1.07, 0.3 + r() * 0.5, 0.12 + r() * 0.4);
  D.solide(0, 0.5, 12.1, 1.05, 1.4, true);

  // ------------------------------------------------ la colonnade et ses arcades
  for (const s of [-1, 1]) {
    const F = POS.slice(0, 3).map(([x, z]) => [s * x, z]), B = POS.slice(3).map(([x, z]) => [s * x, z]);
    for (const [x, z] of [...F, ...B]) colonne(lot, monde, j, M, T, x, z, y, toit);
    const chaine = [B[1], B[0], F[0], F[1], F[2]];
    for (let i = 0; i + 1 < chaine.length; i++) {
      const [x0, z0] = chaine[i], [x1, z1] = chaine[i + 1], L = Math.hypot(x1 - x0, z1 - z0);
      arc(lot, M, x0, z0, x1, z1, y + HAUT_ARC + 0.2, L * 0.5);
      // sous chaque arc, une lampe à sa chaîne (sauf près de l'autel : elle passerait devant les verrières)
      if (i === 3) continue;
      const R = repere(lot, monde, j, (x0 + x1) / 2, y, (z0 + z1) / 2), pend = HAUT_ARC + 0.2 + L * 0.5;
      R.fut(M.noir, 0.03, 0.03, pend - 9, 0, 9, 0, 5); R.fut(M.laiton, 0.08, 0.34, 0.4, 0, 8.6, 0, 8);
      R.fut(M.ambre, 0.3, 0.3, 0.75, 0, 7.85, 0, 8); R.fut(M.laiton, 0.36, 0.08, 0.35, 0, 7.5, 0, 8);
      for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; R.bloc(M.bronze, 0.05, 0.85, 0.05, Math.sin(a) * 0.31, 8.22, Math.cos(a) * 0.31); }
    }
  }
  // voûte : nervures qui rejoignent les fûts au sommet
  const cle = new THREE.Vector3(0, y + toit - 0.3, 0);
  for (const [x, z] of POS.slice(0, 4)) for (const s of [-1, 1]) {   // la dernière paire est derrière le noyau : pas de nervure à travers
    const p = new THREE.Vector3(s * x, y + toit - 3.5, z);
    poutre(lot, M.laiton, p, cle, 0.22); poutre(lot, M.ambre, p.clone().setY(p.y - 0.2), cle.clone().setY(cle.y - 0.2), 0.05);
  }
  lot.add(M.bronze, new THREE.TorusGeometry(3, 0.35, 8, 48).rotateX(Math.PI / 2).translate(cle.x, cle.y, cle.z));
  lot.add(M.blanc, new THREE.TorusGeometry(2.4, 0.08, 6, 48).rotateX(Math.PI / 2).translate(cle.x, cle.y - 0.2, cle.z));

  // ------------------------------------------------ le sol : allée de mosaïque et incrustations
  const S = repere(lot, monde, j, 0, y, 0);
  for (let z = -2.4; z < 12.5; z += 3) { const g = new THREE.PlaneGeometry(3.2, 3).rotateX(-Math.PI / 2).translate(0, 0.006, z + 0.2); S.add(T.mosaique, g); }
  for (const s of [-1, 1]) { S.bloc(M.laiton, 0.09, 0.008, 15.2, s * 1.66, 0.004, 4.9); S.bloc(M.laiton, 0.05, 0.008, 15.2, s * 1.9, 0.004, 4.9); }
  for (const rr of [4.6, 5.0]) S.add(M.laiton, new THREE.RingGeometry(rr, rr + 0.09, 72).rotateX(-Math.PI / 2).translate(0, 0.007, 17.5));
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; S.add(M.laiton, new THREE.BoxGeometry(0.06, 0.008, 0.7).translate(0, 0.005, 5.5).rotateY(a).translate(0, 0, 17.5)); }

  // ------------------------------------------------ les bancs, tournés vers l'autel
  for (const s of [-1, 1]) for (const z of [0.6, 3.2, 5.8, 8.4, 11]) {
    const R = repere(lot, monde, j, s * 4.9, y, z);
    R.bloc(M.bois, 4.4, 0.09, 0.52, 0, 0.47, 0.05); R.bloc(T.velours, 4.25, 0.07, 0.44, 0, 0.545, 0.07, 1.5);
    R.add(M.bois, new THREE.BoxGeometry(4.4, 0.34, 0.07).rotateX(-0.12).translate(0, 0.92, -0.26)); R.add(M.laiton, new THREE.CylinderGeometry(0.035, 0.035, 4.4, 8).rotateZ(Math.PI / 2).translate(0, 1.11, -0.29));
    for (const u of [-2.18, 0, 2.18]) {
      R.bloc(M.bronze, 0.1, 0.62, 0.58, u, 0.31, 0.02); R.bloc(M.bronze, 0.09, 0.6, 0.09, u, 0.82, -0.26);
      if (u) { R.tore(M.laiton, 0.09, 0.025, u, 0.66, 0.24, 12); R.boule(M.laiton, 0.08, u, 1.18, -0.3); }
    }
    R.solide(0, -0.02, 4.5, 0.75, 1.4, true);
  }

  // ------------------------------------------------ l'autel de lumière, sur son estrade ronde
  const A = repere(lot, monde, j, 0, y, 17.5);
  A.fut(T.pierre, 4.2, 4.25, 0.18, 0, 0, 0, 48, 4); A.fut(T.marbre, 3.1, 3.15, 0.18, 0, 0.18, 0, 48, 2);
  A.tore(M.ambre, 4.22, 0.025, 0, 0.09, 0, 72); A.tore(M.laiton, 4.18, 0.03, 0, 0.18, 0, 72); A.tore(M.laiton, 3.1, 0.035, 0, 0.36, 0, 64);
  monde.disques[j].push({ x: 0, z: 17.5, r: 4.2, y: y + 0.18 }, { x: 0, z: 17.5, r: 3.1, y: y + 0.36 });
  A.fut(M.bronze, 0.95, 1.15, 0.16, 0, 0.36, 0, 8); A.fut(T.marbre, 0.62, 0.8, 0.72, 0, 0.52, 0, 8); A.fut(M.laiton, 1.15, 0.7, 0.16, 0, 1.24, 0, 8);
  A.tore(M.ambre, 0.78, 0.03, 0, 0.62, 0); A.fut(T.marbre, 1.05, 1.05, 0.07, 0, 1.4, 0, 8);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + Math.PI / 8; A.add(M.blanc, new THREE.OctahedronGeometry(0.07).scale(1, 2.2, 0.6).rotateY(a).translate(Math.sin(a) * 0.7, 0.94, Math.cos(a) * 0.7)); }
  A.fut(M.laiton, 0.05, 0.14, 0.42, 0, 1.47, 0, 10); A.fut(M.laiton, 0.17, 0.05, 0.12, 0, 1.83, 0, 10);
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; cierge(A, T, M, Math.sin(a) * 0.8, 1.47, Math.cos(a) * 0.8, 0.25); }
  A.rond(0, 0, 1.25, 3.3);
  for (const [u, v] of [[-2.35, -1.2], [2.35, -1.2], [-2.35, 1.4], [2.35, 1.4]]) {
    A.fut(M.bronze, 0.28, 0.36, 0.14, u, 0.36, v, 8); A.fut(M.laiton, 0.05, 0.07, 1.5, u, 0.5, v, 8); A.tore(M.laiton, 0.34, 0.03, u, 2.0, v, 20);
    A.bloc(M.laiton, 0.7, 0.03, 0.04, u, 2.0, v); A.bloc(M.laiton, 0.04, 0.03, 0.7, u, 2.0, v);
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; cierge(A, T, M, u + Math.sin(a) * 0.34, 2.02, v + Math.cos(a) * 0.34, 0.2); }
    cierge(A, T, M, u, 2.0, v, 0.42); A.rond(u, v, 0.38, 2.5);
  }

  // le cristal, ses deux cercles qui tournent sur le même axe, la colonne de clarté et les poussières dans la lumière
  const foyer = new THREE.Group(); foyer.position.set(0, y + 2.4, 17.5); groupe.add(foyer);
  const cristal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42).scale(1, 1.55, 1), new THREE.MeshBasicMaterial({ color: 0xcdf3ff, toneMapped: false }));
  const gangue = new THREE.Mesh(new THREE.OctahedronGeometry(0.43).scale(1, 1.55, 1), new THREE.MeshBasicMaterial({ color: 0x3aa8c8, wireframe: true }));
  const cercles = [0.72, 0.86].map(rr => { const m = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.022, 6, 56), M.laiton); foyer.add(m); return m; });
  const lueur = toile(128, 128, g => { const d = g.createRadialGradient(64, 64, 0, 64, 64, 64); d.addColorStop(0, 'rgba(225,245,255,1)'); d.addColorStop(0.25, 'rgba(130,200,255,.35)'); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(0, 0, 128, 128); });
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: lueur, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); aura.scale.setScalar(3.4);
  foyer.add(cristal, gangue, aura);
  const fondu = toile(4, 256, g => { const d = g.createLinearGradient(0, 256, 0, 0); d.addColorStop(0, '#fff'); d.addColorStop(0.4, '#555'); d.addColorStop(1, '#000'); g.fillStyle = d; g.fillRect(0, 0, 4, 256); });
  for (const [rr, o] of [[0.35, 0.07], [0.9, 0.035]]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rr * 1.6, rr, 30, 24, 1, true).translate(0, 15, 0), new THREE.MeshBasicMaterial({ color: 0xbfe6ff, map: fondu, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    foyer.add(m);
  }
  const NB = 260, pts = new Float32Array(NB * 3), graines = Array.from({ length: NB }, () => [(r() - 0.5) * 16, r() * 22, 7 + r() * 14, r() * TAU]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  const poussiere = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffe6bd, size: 0.045, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
  poussiere.frustumCulled = false; groupe.add(poussiere);

  return s => {
    cristal.rotation.y = gangue.rotation.y = s * 0.5; aura.scale.setScalar(3.2 + Math.sin(s * 1.7) * 0.35);
    cercles[0].rotation.y = s * 0.7; cercles[1].rotation.y = -s * 0.45;
    graines.forEach(([x, h0, z, p], i) => { pts[i * 3] = x + Math.sin(s * 0.21 + p) * 0.7; pts[i * 3 + 1] = y + 0.5 + (h0 + s * 0.16) % 22; pts[i * 3 + 2] = z + Math.cos(s * 0.17 + p) * 0.6; });
    geo.attributes.position.needsUpdate = true;
  };
}
