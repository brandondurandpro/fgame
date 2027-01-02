// La coque de la base : planchers, baies vitrées, toits et dômes, sas coulissants, puits de lune, projecteurs et
// bandeaux lumineux sur les parois extérieures. Les mêmes polygones servent aux collisions (plan.js).
import * as THREE from 'three';
import { usure } from '../mondes/textures.js';
import { atelier } from '../matieres.js';
import { rng } from '../../../src/util.js';
import { PIECES, OUVERTURES, PUITS, ASCENSEUR, BEQUILLES, PORTE_H, EPAIS, piece, decouper } from './plan.js';
import { lot, boite, cyl, tige, dalle, retrait, enseigne, lueur, boule } from './outils.js';
import { pan, arche, vantail, caillebotis, plafond, arceau, blindage, entre, panneau, oct, T } from './kit.js';
import { Z } from './navire/modele.js';
import { bloc as pave, rouleau, boulon, tube } from './navire/aretes.js';
import { SURFACE, DANS_NAVIRE, LAMPES } from './eau.js';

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
    const p = atelier({ c: '#4a2c18', r: 0.5, m: 0 });
    for (let j = 0; j < 8; j++) for (let x = -r() * 200; x < N;) {
      const w = 150 + r() * 220;
      p.plaque(x, j * 64, w, 64, { c: ton([104, 64, 36], 18), r: 0.24 + r() * 0.24, m: 0, joint: '#4e2f1a' }, 1);
      for (let k = 0; k < 22; k++) p.voile(x + r() * w, j * 64 + 3 + r() * 58, 20 + r() * 90, 0.6 + r() * 1.1, r() < 0.65 ? 'rgba(36,14,2,.28)' : 'rgba(255,200,135,.1)');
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
    const p = atelier({ c: '#141611', r: 0.2, m: 0.3 });
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) p.plaque(i * 256, j * 256, 256, 256, { c: ton([38, 40, 31], 8), r: 0.14, m: 0.3, joint: '#6e5428' }, 3);
    for (let v = 0; v < 70; v++) {
      let x = r() * N, y = r() * N, a = r() * 6.3;
      const teinte = r() < 0.8 ? 'rgba(190,196,160,.14)' : 'rgba(230,180,100,.35)';
      for (let k = 0; k < 40; k++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 4; y += Math.sin(a) * 4; p.voile(x, y, 2 + r() * 2, 1.5, teinte); }
    }
    return p.finir(aniso, 1);
  };
  // le pont du hangar : grandes tôles de 2 m, picots fins, joints profonds, rigoles à grille
  const pont = () => {
    const p = atelier({ c: '#2b2e2c', r: 0.55, m: 0.55 });
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      p.plaque(i * 256, j * 256, 256, 256, { c: ton([58, 62, 58], 10), r: 0.52, m: 0.55, joint: '#090a0a' }, 4);
      for (let a = 0; a < 15; a++) for (let b = 0; b < 15; b++) p.rect(i * 256 + 14 + a * 16 + (b % 2) * 6, j * 256 + 14 + b * 16, 5, 5, { c: '#6a6f68', h: 190, r: 0.42, m: 0.7 });
      for (const [u, v] of [[9, 9], [247, 9], [9, 247], [247, 247]]) p.rond(i * 256 + u, j * 256 + v, 4, { c: '#8a8f88', h: 230, r: 0.35, m: 0.8 });
    }
    for (let x = 4; x < N; x += 9) p.rect(x, 250, 4, 12, { c: '#050606', h: 20, r: 0.4 });
    for (let i = 0; i < 260; i++) p.voile(r() * N, r() * N, 2 + r() * 34, 1 + r() * 12, r() < 0.7 ? 'rgba(0,0,0,.2)' : 'rgba(190,180,150,.08)');
    return p.finir(aniso);
  };
  return { marbre: marbre(), dalles: dalles(), parquet: parquet(), carrelage: carrelage(), caoutchouc: caoutchouc(), tole: tole(), chevrons: chevrons(), pont: pont() };
}

export function matieres(eau, aniso) {
  const std = o => new THREE.MeshStandardMaterial(o), dedans = m => eau.mouiller(m, { interieur: true }), dehors = (m, o) => eau.mouiller(m, o);
  const peint = (t, o = {}) => dedans(std({ ...t, roughness: 1, metalness: 1, emissive: 0xffffff, emissiveIntensity: 1, envMapIntensity: 0.5, ...o }));
  const S = sols(aniso), u = usure(aniso);
  const metal = (color, roughness = 0.4, metalness = 0.75, extra = {}) => dedans(std({ color, roughness, metalness, ...u, ...extra }));
  const uni = (color, roughness = 0.7, metalness = 0.05, extra = {}) => dedans(std({ color, roughness, metalness, ...extra }));
  const feu = (c, k = 1.7) => dedans(lueur(c, k));
  const sol = (t, o = {}) => eau.mouiller(std({ ...t, roughness: 1, metalness: 1, emissive: 0xffffff, emissiveIntensity: 1, envMapIntensity: 0.5, ...o }), { interieur: true, sol: true });
  return {
    sol: peint(S.dalles), marbre: peint(S.marbre), parquet: peint(S.parquet), carrelage: peint(S.carrelage, { color: 0xe6eadc }), caoutchouc: peint(S.caoutchouc), tole: peint(S.tole), chevrons: peint(S.chevrons),
    halPont: sol(S.pont), halChevrons: sol(S.chevrons),
    coque: dehors(std({ color: 0x5f6150, roughness: 0.62, metalness: 0.35, ...usure(aniso) })),
    coqueSombre: dehors(std({ color: 0x2b2d26, roughness: 0.68, metalness: 0.4, ...usure(aniso) })),
    cadre: metal(0x46483c, 0.62, 0.3), bronze: metal(0x7d5c34, 0.45, 0.75), acier: metal(0x666a62, 0.48, 0.65), noir: metal(0x131415, 0.55, 0.5),
    plafond: uni(0x282a23, 0.8, 0.2), plafondBois: uni(0x3a2212, 0.7), plafondClair: uni(0x8a8d80, 0.8), blanc: uni(0xb8bbae, 0.6), bois: uni(0x6a3f22, 0.55), cuir: uni(0x7c3426, 0.6), tissu: uni(0x2c544c, 0.92), creme: uni(0xcabb98, 0.85),
    orange: uni(0xa9501a, 0.6), jaune: metal(0x93741b, 0.55, 0.3), rouge: uni(0x84281a, 0.6), vert: uni(0x37743f, 0.8, 0, { side: THREE.DoubleSide }),
    cyan: feu(0xd4ecf0, 1.15), ambre: feu(0xffa43a, 1.6), blancFeu: feu(0xeef8ff, 2.3), vertFeu: feu(0x6fffbe, 1.2), rougeFeu: feu(0xff5a3c, 1.6), lumiere: feu(0xfff1d6, 2.2),
    verre: eau.verre(), verrePorte: eau.verre(0x66d8ff, 0.16), verreCuve: eau.verre(0xaaffee, 0.06),
  };
}

export function batirCoque({ scene, eau, M, ch, matieres: PIECE }) {
  const groupe = new THREE.Group(); scene.add(groupe);
  const L = lot(), V = lot();           // opaque / vitrages (dessinés après)
  const solDe = { observatoire: M.marbre, salon: M.parquet, laboratoire: M.carrelage, hangar: M.halPont };   // ailleurs : caillebotis

  // ------------------------------------------------------------ les parois
  function paroi(A, B, type, h, salle) {
    const { pleins, trous, ux, uz, a } = decouper(A, B), ry = -a;
    const en = t => [A[0] + ux * t, A[1] + uz * t];
    const vitre = (t0, t1, y0, y1) => { const [x, z] = en((t0 + t1) / 2); V.add(M.verre, new THREE.PlaneGeometry(t1 - t0, y1 - y0).rotateY(ry).translate(x, (y0 + y1) / 2, z)); };
    // le parement intérieur (z local négatif) doit regarder vers la pièce
    const poly = piece(salle).poly, cx = poly.reduce((s, q) => s + q[0], 0) / poly.length, cz = poly.reduce((s, q) => s + q[1], 0) / poly.length;
    const envers = -uz * ((A[0] + B[0]) / 2 - cx) + ux * ((A[1] + B[1]) / 2 - cz) < 0;
    const habiller = (t0, t1) => pan(ch, salle, en(envers ? t1 : t0), envers ? [-ux, -uz] : [ux, uz], t1 - t0, h);
    for (const [t0, t1] of pleins) { habiller(t0, t1); vitre(t0, t1, 0.4, h - 0.4); }
    for (const [t0, t1] of trous) if (h > PORTE_H + 0.05) {     // au-dessus d'une ouverture : imposte vitrée ou pleine
      const [x, z] = en((t0 + t1) / 2), haut = Math.min(h, PORTE_H + 0.75);
      ch.unique([[Z.sombre, pave(t1 - t0, haut - PORTE_H - 0.2, 0.3, 0, (PORTE_H + 0.2 + haut) / 2, 0, 0.03)], [Z.plaque, panneau(oct(-(t1 - t0) / 2 + 0.2, PORTE_H + 0.32, (t1 - t0) / 2 - 0.2, haut - 0.08, 0.1), -0.19, 0.38, 0.015)]], salle, { m: new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z) });
      if (h > PORTE_H + 0.75) { vitre(t0, t1, haut, h - 0.4); ch.unique([[Z.sombre, pave(t1 - t0, 0.45, 0.32, 0, h - 0.225, 0, 0.03)], [Z.meca, pave(t1 - t0 - 0.2, 0.07, 0.38, 0, h - 0.47, 0, 0.02)]], salle, { m: new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z) }); }
    }
  }

  // ------------------------------------------------------------ planchers, toits, ventres
  const plaqueSol = (p, trous = []) => {
    const mat = solDe[p.id];
    if (mat) L.add(mat, dalle(p.poly, 0, true, trous), p.id === 'salon' ? 3.2 : 4);
    if (p.id !== 'hangar') caillebotis(ch, p.id, p.poly, trous, { bords: p.bords, grille: !mat });
    for (const t of trous) if (p.id !== 'hangar') {          // hublots de sol : on voit le fond sous ses pieds
      V.add(M.verre, dalle(t, -0.01));
      t.forEach((q, i) => {
        const s = t[(i + 1) % t.length];
        ch.unique([[Z.meca, entre([q[0], 0.004, q[1]], [s[0], 0.004, s[1]], 0.14, 0.03, 0.01, 0.1)], [Z.bandeau, entre([q[0], 0.022, q[1]], [s[0], 0.022, s[1]], 0.018, 0.012, 0.004)]], p.id);
        L.add(M.cadre, tige([q[0], -0.68, q[1]], [s[0], -0.68, s[1]], 0.06, 5));
      });
    }
    if (p.id !== 'hangar') L.add(M.coqueSombre, dalle(p.poly, -0.7, false, trous), 4);
  };
  const jupe = (poly, y0, y1, mat, bords) => poly.forEach((A, i) => {
    if (bords?.[i] === 'vide') return;
    const B = poly[(i + 1) % poly.length], l = Math.hypot(B[0] - A[0], B[1] - A[1]);
    L.add(mat, boite(l + 0.12, y1 - y0, 0.2, (A[0] + B[0]) / 2, (y0 + y1) / 2, (A[1] + B[1]) / 2, -Math.atan2(B[1] - A[1], B[0] - A[0])), 3);
  });
  const PLAFONDS = { salon: { fond: M.plafondBois, caissons: false }, laboratoire: { zone: Z.cabine } };
  function toit(p, trous = []) {
    const o = PLAFONDS[p.id] ?? {};
    if (o.fond) L.add(o.fond, dalle(p.poly, p.h, false, trous), 3);
    plafond(ch, p.id, p.poly, p.h, trous, o);
    L.add(M.coque, dalle(retrait(p.poly, -0.2), p.h + 0.4, true, trous), 5);
    jupe(retrait(p.poly, -0.12), p.h - 0.02, p.h + 0.42, M.coque, p.bords);
    blindage(ch, p.id, p.poly, p.h - 0.02, p.h + 0.42, { bords: p.bords, ecart: 0.22 });
    for (const t of trous) {
      V.add(M.verre, dalle(t, p.h + 0.2));
      jupe(t, p.h + 0.02, p.h + 0.46, M.cadre);
      // le col de la verrière : un arceau qui la borde, côté pièce
      ch.unique(t.map((q, i) => { const s = t[(i + 1) % t.length]; return [Z.peint, entre([q[0], p.h - 0.06, q[1]], [s[0], p.h - 0.06, s[1]], 0.2, 0.18, 0.045, 0.16)]; }), p.id);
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
    p.poly.forEach((A, i) => { const type = p.bords?.[i] ?? p.bord; if (type !== 'vide') paroi(A, p.poly[(i + 1) % p.poly.length], type, p.h, p.id); });
    plaqueSol(p, HUBLOTS[p.id] ?? []);
    if (p.id !== 'hangar') { jupe(retrait(p.poly, -0.12), -0.72, 0.02, M.coque, p.bords); blindage(ch, p.id, p.poly, -0.72, 0.02, { bords: p.bords, ecart: 0.22 }); }
    if (p.couloir) {            // couloirs : plafond vitré sur des arceaux octogonaux
      V.add(M.verre, dalle(p.poly, p.h));
      const [[x0, z0], , [x1, z1]] = p.poly, enX = x1 - x0 > z1 - z0, long = enX ? x1 - x0 : z1 - z0;
      // repère du couloir : u le long, v en travers
      const P = (u, y, v) => enX ? [x0 + u, y, (z0 + z1) / 2 + v] : [(x0 + x1) / 2 + v, y, z0 + u];
      const n = Math.round(long / 1.6);
      for (let i = 0; i <= n; i++) {
        const u = 0.16 + (long - 0.32) * i / n;
        const pts = [[-1.88, 0], [-1.88, p.h - 0.74], [-1.3, p.h - 0.16], [1.3, p.h - 0.16], [1.88, p.h - 0.74], [1.88, 0]].map(([v, y]) => P(u, y, v));
        ch.unique(arceau(pts, { large: 0.16, prof: 0.2 }), p.id);
      }
      const cables = [];
      for (const s of [-1, 1]) {
        for (const [v, y, r] of [[1.6, p.h - 0.34, 0.035], [1.7, p.h - 0.46, 0.022]]) cables.push([Z.noir, tube([P(0, y, s * v), P(long / 2, y - 0.03, s * v), P(long, y, s * v)], r, 6, 16)]);
        cables.push([Z.bandeau, entre(P(0.1, 0.43, s * 1.79), P(long - 0.1, 0.43, s * 1.79), 0.015, 0.03, 0.004)]);
      }
      cables.push([Z.meca, entre(P(0, p.h - 0.1, 0), P(long, p.h - 0.1, 0), 0.22, 0.1, 0.025)]);
      ch.unique(cables, p.id);
    } else if (p.id !== 'galerie' && p.id !== 'observatoire') toit(p, TOITS[p.id] ?? []);
  }

  // la voûte de la galerie : une demi-ellipse de verre sur arceaux à pans
  {
    const g = piece('galerie'), z0 = g.poly[0][1], z1 = g.poly[2][1], long = z1 - z0, A = 2.2, B = g.voute - g.h;
    const arc = new THREE.CylinderGeometry(1, 1, long, 20, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(A, B, 1);
    V.add(M.verre, arc.translate(0, g.h, (z0 + z1) / 2));
    const n = 8;
    for (let i = 0; i <= n; i++) {
      const z = z0 + 0.15 + (long - 0.3) * i / n;
      const pts = [[-1.96, 0, z], ...Array.from({ length: 7 }, (_, k) => { const t = Math.PI - k / 6 * Math.PI; return [Math.cos(t) * A * 0.95, g.h - 0.04 + Math.sin(t) * B * 0.93, z]; }), [1.96, 0, z]];
      ch.unique(arceau(pts, { large: 0.15, prof: 0.24 }), 'galerie');
    }
    const longerons = [[Z.meca, entre([0, g.voute - 0.07, z0], [0, g.voute - 0.07, z1], 0.24, 0.1, 0.025)]];
    for (const s of [-1, 1]) {
      longerons.push([Z.sombre, entre([s * 2.06, g.h, z0], [s * 2.06, g.h, z1], 0.24, 0.24, 0.05)]);
      for (const [x, y, r] of [[1.86, g.h - 0.2, 0.04], [1.92, g.h - 0.34, 0.022]]) longerons.push([Z.noir, tube([[s * x, y, z0], [s * x, y - 0.02, (z0 + z1) / 2], [s * x, y, z1]], r, 6, 40)]);
    }
    ch.unique(longerons, 'galerie');
  }

  // le dôme de l'observatoire : huit pans de verre qui montent vers la clé
  {
    const o = piece('observatoire'), n = 7, H = o.dome - o.h, cx = 0, cz = 0;
    const pt = (i, k) => { const t = k / n * Math.PI / 2 * 0.93, [x, z] = o.poly[i % 8]; return [cx + (x - cx) * Math.cos(t), o.h + Math.sin(t) * H, cz + (z - cz) * Math.cos(t)]; };
    const pos = [];
    for (let i = 0; i < 8; i++) for (let k = 0; k < n; k++) { const a = pt(i, k), b = pt(i + 1, k), c = pt(i + 1, k + 1), d = pt(i, k + 1); pos.push(...a, ...b, ...c, ...a, ...c, ...d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    V.add(M.verre, g);
    // huit membrures épaisses et quatre ceintures : le dôme est une charpente, pas un fil de fer
    const membrures = [];
    for (let i = 0; i < 8; i++) for (let k = 0; k < n; k++) membrures.push([Z.peint, entre(pt(i, k), pt(i, k + 1), 0.2, 0.22, 0.045, 0.08)]);
    for (const k of [0, 2, 4, n]) for (let i = 0; i < 8; i++) {
      membrures.push([k ? Z.meca : Z.sombre, entre(pt(i, k), pt(i + 1, k), k ? 0.11 : 0.4, k ? 0.11 : 0.34, k ? 0.025 : 0.08, 0.1)]);
      const [x, y, z] = pt(i, k);
      membrures.push([Z.bronze, pave(0.3, 0.3, 0.3, x, y, z, 0.1)]);
    }
    for (let i = 0; i < 8; i++) { const a = pt(i, 0), b = pt(i + 1, 0); membrures.push([Z.bandeau, entre([a[0] * 0.975, a[1] - 0.22, a[2] * 0.975], [b[0] * 0.975, b[1] - 0.22, b[2] * 0.975], 0.03, 0.02, 0.005)]); }
    ch.unique(membrures, 'observatoire');
    const cle = pt(0, n), r = Math.hypot(cle[0], cle[2]);
    L.add(M.bronze, cyl(r * 0.4, r + 0.1, 0.35, 0, cle[1] + 0.1, 0, 8));
    L.add(M.blancFeu, cyl(r * 0.35, r * 0.35, 0.06, 0, cle[1] - 0.08, 0, 24));
    jupe(retrait(o.poly, -0.12), o.h - 0.2, o.h + 0.18, M.coque);
  }

  // ------------------------------------------------------------ ventres techniques et béquilles jusqu'au fond
  for (const id of ['sas', 'observatoire', 'laboratoire', 'plongee']) {
    const p = piece(id), q = retrait(p.poly, 1.6);
    jupe(q, -2.5, -0.7, M.coqueSombre); L.add(M.coqueSombre, dalle(q, -2.5, false), 4);
    blindage(ch, id, q, -2.3, -0.9, { ecart: 0.1 });
  }
  for (const [x, z] of BEQUILLES) {
    const y0 = -22.7 - (z < -30 ? 2 : 0), h = -0.7 - y0;
    const g = ch.piece(`pile${Math.round(h)}`, () => {
      const s = [[Z.sombre, rouleau(0.4, h, 8, 0.05, T(0, h / 2, 0))]];
      for (let y = 2.2; y < h; y += 4.4) s.push([Z.peint, rouleau(0.56, 0.5, 8, 0.1, T(0, y, 0))], [Z.meca, rouleau(0.47, 0.8, 8, 0.05, T(0, y, 0))]);
      s.push([Z.peint, rouleau(0.68, 0.6, 8, 0.14, T(0, h - 8.3, 0))], [Z.blanc, rouleau(0.69, 0.09, 8, 0.02, T(0, h - 8.3, 0))]);
      for (let k = 0; k < 3; k++) s.push([Z.noir, tube([[Math.cos(k * 2.1) * 0.46, 0, Math.sin(k * 2.1) * 0.46], [Math.cos(k * 2.1) * 0.5, h / 2, Math.sin(k * 2.1) * 0.5], [Math.cos(k * 2.1) * 0.46, h, Math.sin(k * 2.1) * 0.46]], 0.07, 5, 10)]);
      return s;
    });
    ch.poser(g, T(x, y0, z), 'fondations', 'exterieur');
  }

  // ------------------------------------------------------------ le puits de lune et la carène du hangar
  {
    const h = piece('hangar'), ext = retrait(h.poly, -0.2), { x0, x1, z0, z1, fond } = PUITS;
    jupe(ext, fond, 0.02, M.coque);
    // la carène du hangar : trois virures de blindage et des membrures sous le fond
    for (const [y0, y1] of [[fond, fond + 1.5], [fond + 1.55, fond + 3.05], [fond + 3.1, 0.02]]) blindage(ch, 'hangar', h.poly, y0, y1, { ecart: 0.26, feux: y0 === fond + 1.55 });
    {
      const X = h.poly.map(q => q[0]), Zs = h.poly.map(q => q[1]), ax = Math.min(...X), bx = Math.max(...X), az = Math.min(...Zs), bz = Math.max(...Zs);
      const barre = (a, b) => ch.unique([[Z.sombre, entre(a, b, 0.4, 0.3, 0.07)]], 'hangar', { mode: 'exterieur' });
      const y = fond - 0.14;
      for (let i = 0; i <= 6; i++) { const x = ax + 0.1 + (bx - ax - 0.2) * i / 6; if (x > x0 - 0.3 && x < x1 + 0.3) { barre([x, y, az], [x, y, z0 - 0.3]); barre([x, y, z1 + 0.3], [x, y, bz]); } else barre([x, y, az], [x, y, bz]); }
      for (const z of [az + 0.15, (az + z0) / 2, z0 - 0.3, z1 + 0.3, (bz + z1) / 2, bz - 0.15]) barre([ax, y - 0.02, z], [bx, y - 0.02, z]);
    }
    L.add(M.coqueSombre, dalle(ext, fond, false, [puits]), 4);
    L.add(M.coqueSombre, dalle(ext, fond + 0.05, true, [puits]), 4);
    const parois = [[[x0, z0], [x1, z0]], [[x1, z0], [x1, z1]], [[x1, z1], [x0, z1]], [[x0, z1], [x0, z0]]];
    for (const [a, b] of parois) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = -Math.atan2(b[1] - a[1], b[0] - a[0]), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      // faces tournées vers l'intérieur du puits
      L.add(M.cadre, new THREE.PlaneGeometry(l, -fond).rotateY(ry).translate(mx, fond / 2, mz), 2);
      L.add(M.blancFeu, boite(l - 0.6, 0.05, 0.05, mx, -1.5, mz, ry));
      L.add(M.cyan, boite(l, 0.09, 0.09, mx, fond + 0.12, mz, ry));
      for (let t = 0.125; t < 1; t += 0.25) { L.add(M.noir, boite(0.34, -fond, 0.24, a[0] + (b[0] - a[0]) * t, fond / 2, a[1] + (b[1] - a[1]) * t, ry), 2); L.add(M.acier, boite(0.12, -fond, 0.34, a[0] + (b[0] - a[0]) * t, fond / 2, a[1] + (b[1] - a[1]) * t, ry), 2); }
    }
    // l'anneau de lumière sous la carène : le repère pour rentrer
    for (const R of [7.6, 8.4]) L.add(M.cyan, new THREE.TorusGeometry(R, 0.12, 8, 72).rotateX(Math.PI / 2).translate((x0 + x1) / 2, fond - 0.42, (z0 + z1) / 2));     // sous les membrures
    // margelle à chevrons
    const m = 0.75;
    for (const [w, d, x, z] of [[x1 - x0 + 2 * m, m, (x0 + x1) / 2, z0 - m / 2], [x1 - x0 + 2 * m, m, (x0 + x1) / 2, z1 + m / 2], [m, z1 - z0, x0 - m / 2, (z0 + z1) / 2], [m, z1 - z0, x1 + m / 2, (z0 + z1) / 2]])
      L.add(M.halChevrons, boite(w, 0.04, d, x, 0.022, z), 1.5);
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
    const salle = piece('observatoire') && (Math.abs(o.z) < 1 ? (o.x < 0 ? 'couloirO' : 'couloirE') : o.z === -15 ? 'plongee' : o.z === -32 ? 'couloirH' : 'galerie');
    arche(ch, salle, o.x, o.z, ry, o.w);
    const yaw = Math.atan2(n[0], n[1]);
    pancarte(o.nom, null, ...le(0, 2.86, o.face * 0.37), yaw);
    pancarte(o.retour, null, ...le(0, 2.86, -o.face * 0.37), yaw + Math.PI);

    // les deux vantaux, télescopiques : ils se replient dans les montants
    const demi = (o.w - 0.36) / 2, vantaux = [-1, 1].map(s => {
      const g = new THREE.Group(), haut = PORTE_H - 0.16;
      const v = vantail(ch, demi, haut);
      for (const geo of [v.gros, v.fin]) if (geo) g.add(new THREE.Mesh(geo.clone(), PIECE.interieur));
      const vitre = new THREE.Mesh(new THREE.PlaneGeometry(demi * 0.58, 1.06).translate(0, 1.82, 0), M.verrePorte); vitre.renderOrder = 6; g.add(vitre);
      g.position.set(...le(s * demi / 2, 0)); g.rotation.y = ry; groupe.add(g);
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
    if (p.id === 'hangar') for (const y of [-0.42, p.h + 0.22]) L.add(M.blancFeu, boite(l * 0.8, 0.07, 0.07, mx + nx * 0.26, y, mz + nz * 0.26, -a));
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
  // le miroir du bassin : on voit au travers à la verticale, le hangar et ses lampes s'y reflètent en rasant
  const bassin = new THREE.Mesh(new THREE.PlaneGeometry(PUITS.x1 - PUITS.x0, PUITS.z1 - PUITS.z0, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: eau.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vMonde; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vMonde = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uT, uSondeOn, uQuai; uniform sampler2D uCaust; uniform samplerCube uSonde; varying vec3 vMonde; ${DANS_NAVIRE} ${LAMPES}
      void main() {
        if (dansNavire(vMonde)) discard;
        vec2 p = vMonde.xz, g = vec2(0.0);
        float f = 1.3;
        for (int i = 0; i < 7; i++) {           // clapot : les parois renvoient les vagues dans tous les sens
          float a = float(i) * 2.4; vec2 k = vec2(cos(a), sin(a));
          g += k * cos(dot(k, p) * f + uT * sqrt(9.8 * f) * 0.5 + float(i) * 1.7) * 0.022;
          f *= 1.37;
        }
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y)), v = normalize(cameraPosition - vMonde);
        if (!gl_FrontFacing) {                  // vu de dessous : la clarté du hangar à travers les rides
          float c = clamp(dot(-v, n), 0.0, 1.0);
          gl_FragColor = vec4(mix(vec3(0.02, 0.16, 0.2), vec3(0.32, 0.56, 0.6), smoothstep(0.5, 0.85, c)), 0.62);
        } else {
          float F = 0.02 + 0.98 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0);
          vec3 r = reflect(-v, n); r.y = abs(r.y) + 1e-3;
          vec3 t = (mix(vec3(-13.0, -0.6, -56.0), vec3(13.0, 10.0, -32.0), step(0.0, r)) - vMonde) / r;
          vec3 d = vMonde + r * min(min(t.x, t.y), t.z) - vec3(0.0, 3.0, -44.0);
          vec3 reflet = textureLod(uSonde, d, 0.6).rgb * uSondeOn, e = vec3(0.0), sp = vec3(0.0);
          lampes(vMonde, n, v, 260.0, e, sp);
          // sous le vaisseau à quai : le reflet s'éteint, l'eau s'assombrit
          vec2 q = vec2(abs(p.x), p.y + 44.0);
          float ombre = max(smoothstep(0.9, -0.5, length(max(q - vec2(1.7, 4.4), 0.0))), smoothstep(0.7, -0.4, length(max(vec2(abs(q.x - 2.9) - 0.7, abs(q.y - 1.7) - 1.3), 0.0)))) * uQuai;
          vec3 col = reflet * (1.0 - ombre * 0.8) + sp * 0.9 * (1.0 - ombre) + vec3(0.004, 0.035, 0.045) * (1.0 - F);
          float alpha = clamp(F + 0.14 + ombre * 0.34 + dot(sp, vec3(0.5)), 0.0, 1.0);
          gl_FragColor = vec4(col * mix(F + 0.06, 1.0, F) / max(alpha, 0.2), alpha);
        }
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
    actualiser(oeil) {
      if (oeil) ch.trier(oeil);
      for (const { plan, vantaux, demi, le } of portes) {
        const k = plan ? plan.ouvert : 0, e = k * k * (3 - 2 * k), w = 1 - e * 0.9;
        for (const { g, s } of vantaux) { g.scale.x = w; g.position.set(...le(s * (demi - demi * w / 2), 0)); }
      }
    },
    lier(listePortes) { for (const p of portes) p.plan = listePortes.find(q => q.x === p.o.x && q.z === p.o.z); },
  };
}
