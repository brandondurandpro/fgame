// La coque de la base : planchers, baies vitrées, toits et dômes, sas coulissants, puits de lune, projecteurs et
// bandeaux lumineux sur les parois extérieures. Les mêmes polygones servent aux collisions (plan.js).
import * as THREE from 'three';
import { usure } from '../mondes/textures.js';
import { atelier } from '../matieres.js';
import { rng } from '../../../src/util.js';
import { PIECES, OUVERTURES, PUITS, ASCENSEUR, BEQUILLES, PORTE_H, EPAIS, piece, decouper } from './plan.js';
import { lot, boite, cyl, tige, dalle, retrait, enseigne, lueur, boule } from './outils.js';
import { SURFACE, DANS_NAVIRE } from './eau.js';

// ---------------------------------------------------------------- les sols peints
const N = 512;
function sols(aniso) {
  const r = rng(4), ton = ([R, V, B], e = 12) => { const k = (r() - 0.5) * e; return `rgb(${R + k | 0},${V + k | 0},${B + k | 0})`; };
  const dalles = () => {
    const p = atelier({ c: '#122a33', r: 0.35, m: 0.3 });
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) p.plaque(i * 256, j * 256, 256, 256, { c: ton([32, 66, 76]), r: 0.28, m: 0.35, joint: '#0a171c' }, 4);
    for (let i = 0; i < 260; i++) p.voile(r() * N, r() * N, 2 + r() * 30, 2 + r() * 20, r() < 0.5 ? 'rgba(0,0,0,.12)' : 'rgba(150,220,230,.06)');
    p.rect(0, 253, N, 3, { c: '#7fd8e8', e: '#0e5560', h: 120 });
    return p.finir(aniso);
  };
  const parquet = () => {
    const p = atelier({ c: '#3a2212', r: 0.5, m: 0 });
    for (let j = 0; j < 8; j++) for (let x = -r() * 200; x < N;) {
      const w = 150 + r() * 220;
      p.plaque(x, j * 64, w, 64, { c: ton([132, 82, 44], 38), r: 0.32 + r() * 0.15, m: 0, joint: '#2a170a' }, 2);
      for (let k = 0; k < 14; k++) p.voile(x + r() * w, j * 64 + 4 + r() * 56, 20 + r() * 90, 1 + r() * 1.6, r() < 0.6 ? 'rgba(40,16,2,.35)' : 'rgba(255,205,140,.18)');
      x += w;
    }
    return p.finir(aniso, 1.4);
  };
  const carrelage = () => {
    const p = atelier({ c: '#b9c9cc', r: 0.25, m: 0.05 });
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) p.plaque(i * 128, j * 128, 128, 128, { c: ton([150, 176, 182], 10), r: 0.22, m: 0.05, joint: '#4f6a70' }, 3);
    return p.finir(aniso, 1.2);
  };
  const caoutchouc = () => {
    const p = atelier({ c: '#1d2327', r: 0.85, m: 0.05 });
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) p.rond(i * 32 + 16 + (j % 2) * 16, j * 32 + 16, 8, { c: ton([48, 55, 60]), h: 200, r: 0.7 });
    p.rect(0, 0, N, 14, { c: '#d9701f', h: 150, r: 0.6 });
    return p.finir(aniso);
  };
  const tole = () => {
    const p = atelier({ c: '#3b454b', r: 0.45, m: 0.75 });
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      p.plaque(i * 256, j * 256, 256, 256, { c: ton([80, 92, 100], 14), r: 0.38, m: 0.8, joint: '#14191c' }, 3);
      for (const [u, v] of [[18, 18], [238, 18], [18, 238], [238, 238]]) p.rond(i * 256 + u, j * 256 + v, 7, { c: '#9aa8b0', h: 240, r: 0.3, m: 0.9 });
      for (let a = 0; a < 7; a++) for (let b = 0; b < 7; b++) { const h = (a + b) % 2; p.rect(i * 256 + 40 + a * 27 + (h ? 0 : 7), j * 256 + 40 + b * 27 + (h ? 7 : 0), h ? 18 : 5, h ? 5 : 18, { c: '#8795a0', h: 215, r: 0.32, m: 0.85 }); }
    }
    for (let i = 0; i < 200; i++) p.voile(r() * N, r() * N, 3 + r() * 50, 2 + r() * 30, 'rgba(0,0,0,.14)');
    return p.finir(aniso);
  };
  const chevrons = () => {
    const p = atelier({ c: '#e0ac1c', r: 0.55, m: 0.2 });
    for (let i = -8; i < 16; i += 2) for (let y = 0; y < N; y += 4) p.rect(((i * 64 + y) % (N * 2) + N * 2) % (N * 2) - 64, y, 64, 4, { c: '#15181a' });
    return p.finir(aniso, 1);
  };
  const marbre = () => {
    const p = atelier({ c: '#101c2e', r: 0.2, m: 0.3 });
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) p.plaque(i * 256, j * 256, 256, 256, { c: ton([22, 36, 58], 8), r: 0.14, m: 0.3, joint: '#5a4a28' }, 3);
    for (let v = 0; v < 70; v++) {
      let x = r() * N, y = r() * N, a = r() * 6.3;
      const teinte = r() < 0.8 ? 'rgba(170,200,230,.16)' : 'rgba(230,190,110,.35)';
      for (let k = 0; k < 40; k++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 4; y += Math.sin(a) * 4; p.voile(x, y, 2 + r() * 2, 1.5, teinte); }
    }
    return p.finir(aniso, 1);
  };
  return { marbre: marbre(), dalles: dalles(), parquet: parquet(), carrelage: carrelage(), caoutchouc: caoutchouc(), tole: tole(), chevrons: chevrons() };
}

export function matieres(eau, aniso) {
  const std = o => new THREE.MeshStandardMaterial(o), dedans = m => eau.mouiller(m, { interieur: true }), dehors = (m, o) => eau.mouiller(m, o);
  const peint = (t, o = {}) => dedans(std({ ...t, roughness: 1, metalness: 1, emissive: 0xffffff, emissiveIntensity: 1, envMapIntensity: 0.5, ...o }));
  const S = sols(aniso), u = usure(aniso);
  const metal = (color, roughness = 0.4, metalness = 0.75, extra = {}) => dedans(std({ color, roughness, metalness, ...u, ...extra }));
  const uni = (color, roughness = 0.7, metalness = 0.05, extra = {}) => dedans(std({ color, roughness, metalness, ...extra }));
  const feu = (c, k = 1.7) => dedans(lueur(c, k));
  return {
    sol: peint(S.dalles), marbre: peint(S.marbre), parquet: peint(S.parquet), carrelage: peint(S.carrelage), caoutchouc: peint(S.caoutchouc), tole: peint(S.tole), chevrons: peint(S.chevrons),
    coque: dehors(std({ color: 0xa9c4c8, roughness: 0.5, metalness: 0.55, ...usure(aniso) })),
    coqueSombre: dehors(std({ color: 0x35525c, roughness: 0.55, metalness: 0.6, ...usure(aniso) })),
    cadre: metal(0x2c5059, 0.38, 0.8), bronze: metal(0x9a6f3d, 0.35, 0.9), acier: metal(0x8b9aa2, 0.35, 0.85), noir: metal(0x14191d, 0.5, 0.6),
    plafond: uni(0x2b444c, 0.8, 0.2), plafondBois: uni(0x4a2c18, 0.7), plafondClair: uni(0x9fb4b8, 0.8), blanc: uni(0xdfe8e8, 0.5), bois: uni(0x7a4a28, 0.55), cuir: uni(0x8a3f2c, 0.62), tissu: uni(0x2f6d6a, 0.92), creme: uni(0xe6d8bc, 0.85),
    orange: uni(0xd96a1c, 0.55), jaune: metal(0xd8a622, 0.45, 0.4), rouge: uni(0xa8321f, 0.6), vert: uni(0x3f8a4c, 0.8, 0, { side: THREE.DoubleSide }),
    cyan: feu(0x4fe6ff), ambre: feu(0xffb456), blancFeu: feu(0xeafcff, 1.5), vertFeu: feu(0x6fffbe, 1.5), rougeFeu: feu(0xff5a3c, 1.6), lumiere: feu(0xfff1d6, 2.2),
    verre: eau.verre(), verrePorte: eau.verre(0x66d8ff, 0.16), verreCuve: eau.verre(0xaaffee, 0.06),
  };
}

export function batirCoque({ scene, eau, M }) {
  const groupe = new THREE.Group(); scene.add(groupe);
  const L = lot(), V = lot();           // opaque / vitrages (dessinés après)
  const solDe = { observatoire: M.marbre, salon: M.parquet, laboratoire: M.carrelage, plongee: M.caoutchouc, hangar: M.tole };

  // ------------------------------------------------------------ les parois
  const STRUCTURES = { sas: [M.acier, M.jaune], observatoire: [M.bronze, M.bronze], salon: [M.bois, M.bronze], laboratoire: [M.blanc, M.acier], plongee: [M.orange, M.noir], hangar: [M.acier, M.jaune] };
  function paroi(A, B, type, h, [cadre, filet] = [M.cadre, M.bronze]) {
    const { pleins, trous, ux, uz, a } = decouper(A, B), ry = -a;
    const en = t => [A[0] + ux * t, A[1] + uz * t];
    const bloc = (mat, t0, t1, y0, y1, ep = EPAIS, tuile = 2) => { const [x, z] = en((t0 + t1) / 2); L.add(mat, boite(t1 - t0, y1 - y0, ep, x, (y0 + y1) / 2, z, ry), tuile); };
    const vitre = (t0, t1, y0, y1) => { const [x, z] = en((t0 + t1) / 2); V.add(M.verre, new THREE.PlaneGeometry(t1 - t0, y1 - y0).rotateY(ry).translate(x, (y0 + y1) / 2, z)); };
    for (const [t0, t1] of pleins) {
      if (type === 'mur') { bloc(cadre, t0, t1, 0, h); continue; }
      const haut = h - 0.4;
      bloc(cadre, t0, t1, 0, 0.32); bloc(filet, t0, t1, 0.32, 0.4, EPAIS + 0.06);
      bloc(cadre, t0, t1, haut, h);
      vitre(t0, t1, 0.4, haut);
      const n = Math.max(1, Math.round((t1 - t0) / 3.2));
      for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n; if (t1 - t0 > 0.7) bloc(cadre, t - 0.05, t + 0.05, 0.4, haut, EPAIS * 0.85); }
      if (h > 6.5) bloc(filet, t0, t1, h * 0.52, h * 0.52 + 0.12, EPAIS * 0.85);
    }
    for (const [t0, t1] of trous) if (h > PORTE_H + 0.05) {     // au-dessus d'une ouverture : imposte vitrée ou pleine
      bloc(cadre, t0, t1, PORTE_H, Math.min(h, PORTE_H + 0.7));
      if (h > PORTE_H + 0.7) { vitre(t0, t1, PORTE_H + 0.7, h - 0.4); bloc(cadre, t0, t1, h - 0.4, h); }
    }
  }

  // ------------------------------------------------------------ planchers, toits, ventres
  const plaqueSol = (p, trous = []) => {
    const mat = solDe[p.id] ?? M.sol;
    L.add(mat, dalle(p.poly, 0, true, trous), p.id === 'plongee' ? 3 : p.id === 'salon' ? 3.2 : 4);
    for (const t of trous) if (p.id !== 'hangar') {          // hublots de sol : on voit le fond sous ses pieds
      V.add(M.verre, dalle(t, -0.01));
      t.forEach((q, i) => { const s = t[(i + 1) % t.length]; L.add(M.cyan, tige([q[0], 0.012, q[1]], [s[0], 0.012, s[1]], 0.025, 5)); L.add(M.cadre, tige([q[0], -0.68, q[1]], [s[0], -0.68, s[1]], 0.06, 5)); });
    }
    if (p.id !== 'hangar') L.add(M.coqueSombre, dalle(p.poly, -0.7, false, trous), 4);
  };
  const jupe = (poly, y0, y1, mat, bords) => poly.forEach((A, i) => {
    if (bords?.[i] === 'vide') return;
    const B = poly[(i + 1) % poly.length], l = Math.hypot(B[0] - A[0], B[1] - A[1]);
    L.add(mat, boite(l + 0.12, y1 - y0, 0.2, (A[0] + B[0]) / 2, (y0 + y1) / 2, (A[1] + B[1]) / 2, -Math.atan2(B[1] - A[1], B[0] - A[0])), 3);
  });
  function toit(p, trous = []) {
    L.add({ salon: M.plafondBois, laboratoire: M.plafondClair }[p.id] ?? M.plafond, dalle(p.poly, p.h, false, trous), 3);
    L.add(M.coque, dalle(retrait(p.poly, -0.2), p.h + 0.4, true, trous), 5);
    jupe(retrait(p.poly, -0.12), p.h - 0.02, p.h + 0.42, M.coque, p.bords);
    for (const t of trous) {
      V.add(M.verre, dalle(t, p.h + 0.2));
      jupe(t, p.h - 0.06, p.h + 0.46, M.bronze);
    }
  }
  const rectangle = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const rond = (cx, cz, r, n = 24) => Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * Math.PI * 2) * r, cz + Math.sin(i / n * Math.PI * 2) * r]);

  const puits = rectangle(PUITS.x0, PUITS.z0, PUITS.x1, PUITS.z1);
  const HUBLOTS = {
    galerie: [rectangle(-1.6, 11.4, -0.9, 27.2), rectangle(0.9, 11.4, 1.6, 27.2)],
    salon: [rectangle(-30.8, -3.4, -27.6, 3.4)],
    hangar: [puits],
  };
  const TOITS = {
    sas: [rond(0, 33, 2.6)],
    salon: [rectangle(-29.5, -6, -18, 6)],
    laboratoire: [rectangle(17, -7.5, 30, -4.5), rectangle(17, 4.5, 30, 7.5)],
    plongee: [rond(0, -21, 3.2)],
    hangar: [rectangle(-10.5, -53, -7.5, -35), rectangle(7.5, -53, 10.5, -35)],
  };
  for (const p of PIECES) {
    p.poly.forEach((A, i) => { const type = p.bords?.[i] ?? p.bord; if (type !== 'vide') paroi(A, p.poly[(i + 1) % p.poly.length], type, p.h, STRUCTURES[p.id]); });
    plaqueSol(p, HUBLOTS[p.id] ?? []);
    if (p.id !== 'hangar') jupe(retrait(p.poly, -0.12), -0.72, 0.02, M.coque, p.bords);
    if (p.couloir) {            // couloirs : plafond entièrement vitré sur arceaux
      V.add(M.verre, dalle(p.poly, p.h));
      const [[x0, z0], , [x1, z1]] = p.poly, enX = x1 - x0 > z1 - z0;
      for (let t = 0; t <= 5.01; t += 1.25) L.add(M.cadre, enX ? boite(0.16, 0.14, z1 - z0 + 0.3, x0 + t, p.h + 0.05, (z0 + z1) / 2) : boite(x1 - x0 + 0.3, 0.14, 0.16, (x0 + x1) / 2, p.h + 0.05, z0 + t));
      for (const s of [0, 1]) L.add(M.cyan, enX ? boite(x1 - x0, 0.04, 0.06, (x0 + x1) / 2, 0.42, s ? z1 - 0.2 : z0 + 0.2) : boite(0.06, 0.04, z1 - z0, s ? x1 - 0.2 : x0 + 0.2, 0.42, (z0 + z1) / 2));
    } else if (p.id !== 'galerie' && p.id !== 'observatoire') toit(p, TOITS[p.id] ?? []);
  }

  // la voûte de la galerie : une demi-ellipse de verre sur arceaux
  {
    const g = piece('galerie'), z0 = g.poly[0][1], z1 = g.poly[2][1], long = z1 - z0, A = 2.2, B = g.voute - g.h;
    const arc = new THREE.CylinderGeometry(1, 1, long, 20, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(A, B, 1);
    V.add(M.verre, arc.translate(0, g.h, (z0 + z1) / 2));
    const n = 8;
    for (let i = 0; i <= n; i++) {
      const z = z0 + 0.15 + (long - 0.3) * i / n, pts = Array.from({ length: 13 }, (_, k) => new THREE.Vector3(Math.cos(k / 12 * Math.PI) * A, g.h + Math.sin(k / 12 * Math.PI) * B, z));
      L.add(M.cadre, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.09, 6));
      L.add(M.cyan, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(v => new THREE.Vector3(v.x * 0.955, g.h + (v.y - g.h) * 0.9 - 0.02, z))), 24, 0.022, 5));
    }
    L.add(M.bronze, tige([0, g.voute, z0], [0, g.voute, z1], 0.07));
    for (const x of [-A, A]) L.add(M.bronze, tige([x, g.h, z0], [x, g.h, z1], 0.1));
  }

  // le dôme de l'observatoire : huit pans de verre qui montent vers la clé
  {
    const o = piece('observatoire'), n = 7, H = o.dome - o.h, cx = 0, cz = 0;
    const pt = (i, k) => { const t = k / n * Math.PI / 2 * 0.93, [x, z] = o.poly[i % 8]; return [cx + (x - cx) * Math.cos(t), o.h + Math.sin(t) * H, cz + (z - cz) * Math.cos(t)]; };
    const pos = [];
    for (let i = 0; i < 8; i++) for (let k = 0; k < n; k++) { const a = pt(i, k), b = pt(i + 1, k), c = pt(i + 1, k + 1), d = pt(i, k + 1); pos.push(...a, ...b, ...c, ...a, ...c, ...d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    V.add(M.verre, g);
    for (let i = 0; i < 8; i++) for (let k = 0; k < n; k++) L.add(M.bronze, tige(pt(i, k), pt(i, k + 1), 0.11));
    for (const k of [0, 2, 4, n]) for (let i = 0; i < 8; i++) L.add(M.cadre, tige(pt(i, k), pt(i + 1, k), k ? 0.06 : 0.17));
    for (let i = 0; i < 8; i++) L.add(M.cyan, tige(pt(i, 0), pt(i + 1, 0), 0.03, 5));
    const cle = pt(0, n), r = Math.hypot(cle[0], cle[2]);
    L.add(M.bronze, cyl(r * 0.4, r + 0.1, 0.35, 0, cle[1] + 0.1, 0, 8));
    L.add(M.blancFeu, cyl(r * 0.35, r * 0.35, 0.06, 0, cle[1] - 0.08, 0, 24));
    jupe(retrait(o.poly, -0.12), o.h - 0.2, o.h + 0.18, M.coque);
  }

  // ------------------------------------------------------------ ventres techniques et béquilles jusqu'au fond
  for (const id of ['sas', 'observatoire', 'laboratoire', 'plongee']) {
    const p = piece(id), q = retrait(p.poly, 1.6);
    jupe(q, -2.5, -0.7, M.coqueSombre); L.add(M.coqueSombre, dalle(q, -2.5, false), 4);
    q.forEach((a, i) => { const b = q[(i + 1) % q.length]; L.add(M.cyan, tige([a[0], -1.6, a[1]], [b[0], -1.6, b[1]], 0.05, 5)); });
  }
  for (const [x, z] of BEQUILLES) {
    L.add(M.coqueSombre, cyl(0.34, 0.5, 22, x, -11.7 - (z < -30 ? 2 : 0), z, 10), 3);
    L.add(M.coque, cyl(0.6, 0.6, 0.4, x, -9, z, 12), 2);
    L.add(M.cyan, cyl(0.47, 0.47, 0.07, x, -8.6, z, 12));
  }

  // ------------------------------------------------------------ le puits de lune et la carène du hangar
  {
    const h = piece('hangar'), ext = retrait(h.poly, -0.2), { x0, x1, z0, z1, fond } = PUITS;
    jupe(ext, fond, 0.02, M.coque);
    L.add(M.coqueSombre, dalle(ext, fond, false, [puits]), 4);
    L.add(M.coqueSombre, dalle(ext, fond + 0.05, true, [puits]), 4);
    const parois = [[[x0, z0], [x1, z0]], [[x1, z0], [x1, z1]], [[x1, z1], [x0, z1]], [[x0, z1], [x0, z0]]];
    for (const [a, b] of parois) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = -Math.atan2(b[1] - a[1], b[0] - a[0]), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      // faces tournées vers l'intérieur du puits
      L.add(M.cadre, new THREE.PlaneGeometry(l, -fond).rotateY(ry).translate(mx, fond / 2, mz), 2);
      L.add(M.cyan, boite(l, 0.07, 0.07, mx, -1.5, mz, ry));
      L.add(M.cyan, boite(l, 0.09, 0.09, mx, fond + 0.12, mz, ry));
      for (let t = 0.12; t < 1; t += 0.25) L.add(M.bronze, boite(0.16, -fond, 0.16, a[0] + (b[0] - a[0]) * t, fond / 2, a[1] + (b[1] - a[1]) * t, ry), 2);
    }
    // l'anneau de lumière sous la carène : le repère pour rentrer
    for (const R of [7.6, 8.4]) L.add(M.cyan, new THREE.TorusGeometry(R, 0.12, 8, 72).rotateX(Math.PI / 2).translate((x0 + x1) / 2, fond - 0.14, (z0 + z1) / 2));
    // margelle à chevrons
    const m = 0.75;
    for (const [w, d, x, z] of [[x1 - x0 + 2 * m, m, (x0 + x1) / 2, z0 - m / 2], [x1 - x0 + 2 * m, m, (x0 + x1) / 2, z1 + m / 2], [m, z1 - z0, x0 - m / 2, (z0 + z1) / 2], [m, z1 - z0, x1 + m / 2, (z0 + z1) / 2]])
      L.add(M.chevrons, boite(w, 0.04, d, x, 0.022, z), 1.5);
  }

  // ------------------------------------------------------------ enseignes et portiques
  const portes = [];
  const pancarte = (texte, sous, x, y, z, ry, w = 1.9) => {
    const mat = eau.mouiller(new THREE.MeshBasicMaterial({ map: enseigne(sous ? [texte, sous] : [texte], { w: 512, h: 96 }) }), { interieur: true });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 96 / 512), mat); m.position.set(x, y, z); m.rotation.y = ry; groupe.add(m);
  };
  for (const o of OUVERTURES.filter(o => o.porte)) {
    const enX = o.axe === 'x', ry = enX ? 0 : Math.PI / 2, n = enX ? [0, o.face] : [o.face, 0];
    const le = (du, y, dv = 0) => enX ? [o.x + du, y, o.z + dv] : [o.x + dv, y, o.z + du];
    const b = (mat, du, y, w, hh, d, dv = 0) => L.add(mat, boite(w, hh, d, ...le(du, y, dv), ry), 1.5);
    for (const s of [-1, 1]) { b(M.bronze, s * (o.w / 2 - 0.09), PORTE_H / 2, 0.18, PORTE_H, 0.55); b(M.cyan, s * (o.w / 2 - 0.2), PORTE_H / 2, 0.035, PORTE_H - 0.2, 0.5); }
    b(M.bronze, 0, PORTE_H - 0.06, o.w, 0.2, 0.55); b(M.cyan, 0, PORTE_H - 0.18, o.w - 0.4, 0.035, 0.5);
    b(M.bronze, 0, 0.012, o.w, 0.024, 0.6);
    const yaw = Math.atan2(n[0], n[1]);
    pancarte(o.nom, null, ...le(0, 2.86, o.face * 0.34), yaw);
    pancarte(o.retour, null, ...le(0, 2.86, -o.face * 0.34), yaw + Math.PI);

    // les deux vantaux, télescopiques : ils se replient dans les montants
    const demi = (o.w - 0.36) / 2, vantaux = [-1, 1].map(s => {
      const g = new THREE.Group(), l = lot(), haut = PORTE_H - 0.16;
      l.add(M.cadre, boite(0.09, haut, 0.14, -demi / 2 + 0.045, haut / 2, 0)); l.add(M.cadre, boite(0.09, haut, 0.14, demi / 2 - 0.045, haut / 2, 0));
      for (const y of [0.08, haut * 0.42, haut - 0.08]) l.add(M.cadre, boite(demi, 0.14, 0.14, 0, y, 0));
      for (const y of [haut * 0.5, haut * 0.34]) l.add(M.cyan, boite(demi * 0.8, 0.035, 0.16, 0, y, 0));
      l.add(M.cyan, boite(0.035, haut * 0.9, 0.16, -s * (demi / 2 - 0.1), haut / 2, 0));
      l.add(M.verrePorte, new THREE.PlaneGeometry(demi, haut).translate(0, haut / 2, 0));
      l.poser(g); g.position.set(...le(s * demi / 2, 0)); g.rotation.y = ry; groupe.add(g);
      return { g, s };
    });
    portes.push({ o, vantaux, demi, le });
  }

  // ------------------------------------------------------------ lumière sur les parois, projecteurs vers le large
  for (const p of PIECES) if (!p.couloir) p.poly.forEach((A, i) => {
    if ((p.bords?.[i] ?? p.bord) === 'vide') return;
    const B = p.poly[(i + 1) % p.poly.length], mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2;
    const cx = p.poly.reduce((s, q) => s + q[0], 0) / p.poly.length, cz = p.poly.reduce((s, q) => s + q[1], 0) / p.poly.length;
    const l = Math.hypot(B[0] - A[0], B[1] - A[1]), a = Math.atan2(B[1] - A[1], B[0] - A[0]);
    let nx = Math.sin(a), nz = -Math.cos(a); if ((mx - cx) * nx + (mz - cz) * nz < 0) { nx = -nx; nz = -nz; }
    for (const y of p.id === 'galerie' ? [-0.4] : [-0.42, p.h + 0.22]) L.add(M.blancFeu, boite(l * 0.8, 0.07, 0.07, mx + nx * 0.26, y, mz + nz * 0.26, -a));
  });
  const PROJ = [
    [[0, 6.4, 40], [0, -16, 60]], [[-5.8, 6.2, 35], [-24, -16, 43]], [[5.8, 6.2, 35], [24, -16, 43]],
    [[-33.6, 5.4, 0], [-53, -16, 0]], [[-24, 5.4, 10.6], [-30, -16, 29]], [[-24, 5.4, -10.6], [-30, -16, -29]],
    [[32.6, 5.4, 0], [52, -16, 0]], [[24, 5.4, 10.6], [29, -16, 29]], [[24, 5.4, -10.6], [29, -16, -31]],
    [[-13.7, 8.6, -44], [-32, -16, -46]], [[13.7, 8.6, -44], [32, -16, -46]], [[0, 8.6, -56.7], [0, -16, -78]],
  ];
  const Y = new THREE.Vector3(0, -1, 0);
  PROJ.forEach(([a, b], i) => {
    const P = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(P).normalize();
    eau.projecteur(i, P, d, new THREE.Color(0xbff6ff).multiplyScalar(2.6), 46, 0.5);
    L.add(M.acier, cyl(0.22, 0.34, 0.6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d)).translate(P.x, P.y, P.z));
    L.add(M.blancFeu, boule(0.24, P.x + d.x * 0.3, P.y + d.y * 0.3, P.z + d.z * 0.3, 12));
    const f = eau.faisceau(30, 0.34, 0xa8f4ff, 0.115);
    f.position.copy(P).addScaledVector(d, 0.35); f.quaternion.setFromUnitVectors(Y, d); groupe.add(f);
  });
  // le puits et les alentours du hangar sont éclairés par-dessous
  eau.projecteur(12, new THREE.Vector3(0, -4.8, -44.5), new THREE.Vector3(0, -1, 0), new THREE.Color(0x8ff0ff).multiplyScalar(1.8), 30, 0.75);
  const balise = eau.faisceau(12, 0.42, 0x8ff0ff, 0.12); balise.position.set(0, -4.7, -45); groupe.add(balise);

  L.poser(groupe); V.poser(groupe, 6);

  // ------------------------------------------------------------ l'eau du bassin
  const bassin = new THREE.Mesh(new THREE.PlaneGeometry(PUITS.x1 - PUITS.x0, PUITS.z1 - PUITS.z0, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: eau.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vMonde; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vMonde = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uT; uniform sampler2D uCaust; varying vec3 vMonde; ${DANS_NAVIRE}
      void main() {
        if (dansNavire(vMonde)) discard;
        vec2 p = vMonde.xz;
        vec2 g = vec2(cos(p.x * 2.1 + uT * 1.4) + cos((p.x + p.y) * 3.3 - uT * 1.9), cos(p.y * 2.6 - uT * 1.2) + cos((p.x - p.y) * 2.9 + uT * 1.6)) * 0.07;
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y)), v = normalize(cameraPosition - vMonde);
        float f = pow(1.0 - abs(dot(n, v)), 3.0);
        float c = texture2D(uCaust, p * 0.16 + g * 0.3 + vec2(uT * 0.02, uT * 0.013)).r;
        vec3 col = mix(vec3(0.02, 0.3, 0.36), vec3(0.45, 0.85, 0.9), f) + vec3(0.3, 0.8, 0.8) * c * 0.35;
        col += vec3(1.0) * pow(max(dot(reflect(-v, n), normalize(vec3(0.1, 1.0, 0.2))), 0.0), 120.0);
        gl_FragColor = vec4(col, 0.27 + f * 0.5 + c * 0.22);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  bassin.position.set((PUITS.x0 + PUITS.x1) / 2, PUITS.eau, (PUITS.z0 + PUITS.z1) / 2); bassin.renderOrder = 7; groupe.add(bassin);

  // le tube de l'ascenseur monte jusqu'à la surface
  {
    const l = lot(), v = lot(), { x, z, r } = ASCENSEUR;
    v.add(M.verre, cyl(r, r, SURFACE - 6, x, (SURFACE + 6) / 2, z, 24, true));
    v.add(M.verre, new THREE.CylinderGeometry(r, r, 6, 24, 1, true, Math.PI + 0.75, Math.PI * 2 - 1.5).translate(x, 3, z));
    for (let y = 0.1; y < SURFACE; y += 3) { l.add(M.bronze, new THREE.TorusGeometry(r, 0.09, 6, 28).rotateX(Math.PI / 2).translate(x, y, z)); if (y > 3) l.add(M.cyan, new THREE.TorusGeometry(r + 0.06, 0.025, 5, 28).rotateX(Math.PI / 2).translate(x, y + 0.14, z)); }
    for (const a of [0.6, 2.54, 3.74, 5.68]) l.add(M.bronze, tige([x + Math.sin(a) * r, 0, z + Math.cos(a) * r], [x + Math.sin(a) * r, SURFACE, z + Math.cos(a) * r], 0.07));
    l.add(M.sol, cyl(r, r, 0.08, x, 0.04, z, 28), 2); l.add(M.lumiere, new THREE.TorusGeometry(r * 0.75, 0.035, 5, 28).rotateX(Math.PI / 2).translate(x, 0.09, z));
    l.add(M.blancFeu, cyl(r * 0.7, r * 0.7, 0.05, x, 3.35, z, 24)); l.add(M.bronze, cyl(r, r, 0.14, x, 3.44, z, 24));
    l.poser(groupe); v.poser(groupe, 6);
  }

  // les volumes où l'eau n'entre pas
  for (const p of PIECES) {
    const xs = p.poly.map(q => q[0]), zs = p.poly.map(q => q[1]);
    eau.boiteSeche(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), p.id === 'hangar' ? -0.4 : -0.6, (p.dome ?? p.voute ?? p.h) + 0.2);
  }
  eau.boiteSeche(ASCENSEUR.x - 1.2, ASCENSEUR.z - 1.2, ASCENSEUR.x + 1.2, ASCENSEUR.z + 1.2, 0, SURFACE);

  return {
    groupe, pancarte,
    actualiser() {
      for (const { plan, vantaux, demi, le } of portes) {
        const k = plan ? plan.ouvert : 0, e = k * k * (3 - 2 * k), w = 1 - e * 0.9;
        for (const { g, s } of vantaux) { g.scale.x = w; g.position.set(...le(s * (demi - demi * w / 2), 0)); }
      }
    },
    lier(listePortes) { for (const p of portes) p.plan = listePortes.find(q => q.x === p.o.x && q.z === p.o.z); },
  };
}
