// La cité : jetées extrudées, tours instanciées, flèche centrale, ailerons ; puis passerelles et jardins.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, lerp } from '../../src/util.js';
import { BRAS, LIENS, PLATEFORMES, TERRASSES, TOUR, pol, decale, dedans, bord } from './plan.js';
import { creerMatieres } from './matieres.js';
import { profil, S, archetypes, PORTEUSES } from './formes.js';
import { coque, dansLaFleche, surUnVitrail } from './tour.js';
import { batirPonts, sousPont, verifier } from './ponts.js';
import { batirJardins } from './jardins.js';
import { surLeHangar } from './hangar.js';

const RAD = Math.PI / 180;
const FAMILLES = ['panneaux', 'nervures', 'bandeaux', 'coque', 'sombre'];
const POIDS = [0.27, 0.24, 0.21, 0.13, 0.15];
const TEINTES = [0xf2f6fa, 0xc4d0dc, 0x96a4b6, 0xe8e0d2, 0xa8c0d6, 0xd8e2ec, 0x7c8898];

// jardins : [bras (degrés), distance, écart, rayon, tour au centre {h, type, fam}]
const JARDINS = [
  [94, 588, -62, 30, { h: 112, type: 2, fam: 'coque' }], [94, 612, 34, 27, { h: 88, type: 6, fam: 'bandeaux' }], [94, 524, 40, 22, { h: 70, type: 2, fam: 'panneaux' }],
  [29, 545, 68, 31, { h: 96, type: 2, fam: 'bandeaux' }], [29, 575, -62, 36], [29, 690, 5, 27, { h: 66, type: 7, fam: 'coque' }],
  [153, 565, 0, 38], [153, 705, -20, 32, { h: 74, type: 2, fam: 'nervures' }],
  [204, 430, -92, 30, { h: 92, type: 6, fam: 'coque' }], [204, 640, 20, 30],
  [94, 196, -10, 30], [158, 192, 0, 28], [34, 190, 0, 28],
  [320, 680, 5, 32], [262, 585, 0, 34, { h: 70, type: 2, fam: 'panneaux' }],
];

export function batirCite(scene, q, aniso, vitraux) {
  const r = rng(2042), rf = rng(71), rd = rng(5), groupe = new THREE.Group(); scene.add(groupe);
  const M = creerMatieres(q, aniso);
  const ajoute = (geo, mat, calque = 0) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.layers.set(calque); groupe.add(m); return m; };

  // --- jetées : quai bas, coque, liseré épais et gradin ---
  const lots = new Map(), lot = mat => lots.get(mat) ?? lots.set(mat, []).get(mat);
  const forme = poly => new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
  function prisme(poly, y0, y1, dessus, cote, trou) {
    const shape = forme(poly); if (trou) shape.holes.push(new THREE.Path(trou.map(([x, z]) => new THREE.Vector2(x, -z))));
    const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
    for (const { start, count, materialIndex } of g.groups) {
      const part = new THREE.BufferGeometry();
      for (const n of ['position', 'normal', 'uv']) { const a = g.attributes[n]; part.setAttribute(n, new THREE.BufferAttribute(a.array.slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize)); }
      lot(materialIndex ? cote : dessus).push(part);
    }
  }
  const jetees = [...BRAS, ...LIENS, ...PLATEFORMES], quai = M.facades.quai;
  const { dalles, grille, toles } = M.sols, solsBras = [dalles, toles, dalles, grille, toles, dalles];
  const sols = [];
  const sol = (x, z) => sols.reduce((h, s) => s.h > h && dedans(x, z, s.poly) ? s.h : h, -1);
  jetees.forEach((j, i) => {
    const bas = 2.4 + i * 0.22, dessus = i < BRAS.length ? solsBras[i] : i < BRAS.length + LIENS.length ? grille : i === BRAS.length + LIENS.length ? dalles : toles;
    const gradin = dessus === dalles ? toles : dalles;
    prisme(decale(j.poly, -13), -8, bas, grille, quai);
    prisme(j.poly, -6 - i * 0.05, j.h, dessus, quai);
    prisme(j.poly, j.h, j.h + 2.6, M.lisere, M.lisere, decale(j.poly, 7));
    const haut = decale(j.poly, Math.min(23, j.h + 6));
    prisme(haut, j.h, j.h + 3.4, gradin, quai);
    sols.push({ poly: j.poly, h: j.h }, { poly: haut, h: j.h + 3.4 });
  });
  TERRASSES.forEach((t, i) => {
    prisme(t.poly, 20, t.h, i ? toles : dalles, quai);
    prisme(t.poly, t.h, t.h + 2.2, M.lisere, M.lisere, decale(t.poly, 6));
    sols.push({ poly: t.poly, h: t.h });
  });

  // --- emplacement des jardins : au même niveau partout, à distance des bords ; on cherche autour du point voulu ---
  const jardins = [];
  const tient = (x, z, R) => {
    const y = sol(x, z); if (y < 0) return null;
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      if ([0.4, 0.75, 1].some(k => Math.abs(sol(x + c * R * k, z + s * R * k) - y) > 0.1)) return null;
      if (sol(x + c * (R + 9), z + s * (R + 9)) < 0) return null;
    }
    return jardins.some(j => Math.hypot(j.x - x, j.z - z) < j.R + R + 4) ? null : y;
  };
  for (const [a, rr, s, R, tour] of JARDINS) {
    let trouve = null;
    for (const Rr of [R, R - 5, R - 9]) {
      for (let d = 0; d <= 56 && !trouve; d += 7) for (let k = 0; k < (d ? 12 : 1) && !trouve; k++) {
        const [x, z] = pol(a, rr + Math.cos(k / 12 * 7) * d, s + Math.sin(k / 12 * 7) * d), y = tient(x, z, Rr);
        if (y !== null) trouve = { x, z, y, R: Rr, a, spec: tour };
      }
      if (trouve) break;
    }
    if (trouve) jardins.push(trouve);
  }
  const auJardin = (x, z, marge) => jardins.some(j => Math.hypot(j.x - x, j.z - z) < j.R + marge);

  // tranchées le long des bras, et marquages peints
  for (const b of BRAS) for (const [rr, s, long, large] of [[420, 18, 130, 12], [420, -22, 130, 7], [610, -45, 70, 34], [255, 0, 90, 16]]) {
    const pts = [[rr - long / 2, s - large / 2], [rr + long / 2, s - large / 2], [rr + long / 2, s + large / 2], [rr - long / 2, s + large / 2]].map(([u, v]) => pol(b.a, u, v));
    if (!pts.every(([x, z]) => dedans(x, z, b.poly) && sol(x, z) < 24 && !auJardin(x, z, 22))) continue;
    const y = Math.max(...pts.map(([x, z]) => sol(x, z))); prisme(pts, y - 2, y + 0.35, M.sombre, M.sombre);
  }
  const traits = { peinture: [], blanc: [] };
  const trait = (couleur, x, z, angle, long, large) => {
    const c = Math.cos(angle), s = Math.sin(angle), y = sol(x, z);
    if (y < 0 || surLeHangar(x, z, long / 2) || auJardin(x, z, 2) || [-1, 1].some(k => Math.abs(sol(x + c * long / 2 * k, z - s * long / 2 * k) - y) > 0.1)) return;
    traits[couleur].push(new THREE.BoxGeometry(long, 0.5, large).rotateY(angle).translate(x, y + 0.3, z));
  };
  for (const l of LIENS) {
    const moitie = l.poly.length / 2;
    const axe = l.poly.slice(0, moitie).map((p, i) => { const o = l.poly[l.poly.length - 1 - i]; return [(p[0] + o[0]) / 2, (p[1] + o[1]) / 2]; });
    for (let i = 0; i + 1 < axe.length; i++) {
      const [ax, az] = axe[i], [bx, bz] = axe[i + 1], L = Math.hypot(bx - ax, bz - az), angle = Math.atan2(-(bz - az), bx - ax);
      for (let d = 10; d < L - 5; d += 14) {
        const x = lerp(ax, bx, d / L), z = lerp(az, bz, d / L);
        trait('peinture', x, z, angle, 8, 1.6);
        for (const k of [-19, 19]) trait('blanc', x + Math.sin(angle) * k * 0.65, z + Math.cos(angle) * k * 0.65, angle, 12, 0.9);
      }
    }
  }
  for (const b of BRAS) for (let rr = 250; rr < 800; rr += 16) for (const s of [-30, 30]) trait(s > 0 ? 'blanc' : 'peinture', ...pol(b.a, rr, s), -(b.a + TOUR) * RAD, 9, 1.3);
  ajoute(mergeGeometries(traits.peinture), M.peinture); ajoute(mergeGeometries(traits.blanc), M.blanc);
  for (const [mat, l] of lots) ajoute(mergeGeometries(l), mat);

  // --- tours : celles des jardins d'abord, puis l'amas central et les amas des bras ---
  const formes = archetypes(), tours = [];
  const famille = () => { let k = rf(); for (let i = 0; i < 5; i++) if ((k -= POIDS[i]) < 0) return FAMILLES[i]; return FAMILLES[0]; };
  function tour(x, y, z, h, w, type, ry, fam) {
    const t = { x, y, z, h, w, type, ry, fam, porte: PORTEUSES.has(type), teinte: TEINTES[rf() * TEINTES.length | 0] };
    tours.push(t); return t;
  }
  for (const j of jardins) if (j.spec) { const { h, type, fam } = j.spec; j.tour = tour(j.x, j.y - 0.5, j.z, h, h * (type === 6 ? 0.22 : 0.19), type, -(j.a + TOUR) * RAD, fam); }

  function amas(cx, cz, rayon, nb, hMax, hMin, { creux = 0, axe = null, etire = 1 } = {}) {
    for (let essai = 0, n = 0; essai < nb * 30 && n < nb; essai++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rayon;
      let u = Math.cos(a) * d, v = Math.sin(a) * d;
      if (axe !== null) { const p = pol(axe, u * etire, v); u = p[0]; v = p[1]; }
      const x = cx + u, z = cz + v;
      const h = lerp(hMax, hMin, Math.pow(d / rayon, 0.7)) * (0.55 + r() * 0.55);
      const w = Math.max(9, h * (0.1 + r() * 0.09));
      if (Math.hypot(x, z) < creux || auJardin(x, z, w * 0.75 + 2)) continue;
      if (tours.some(p => Math.hypot(p.x - x, p.z - z) < (p.w + w) * 0.66)) continue;
      const y = Math.min(...[[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([i, k]) => sol(x + i * w * 0.65, z + k * w * 0.65)));
      if (y < 0) continue;
      const k = r(), type = k < 0.17 ? 0 : k < 0.27 ? 1 : k < 0.45 ? 2 : k < 0.54 ? 3 : k < 0.63 ? 4 : k < 0.7 ? 5 : k < 0.82 ? 6 : k < 0.91 ? 7 : 8;
      tour(x, y - 0.5, z, h, type === 6 || type === 8 ? w * 1.2 : w, type, Math.floor(r() * 4) * Math.PI / 4 + (axe === null ? 0 : axe + TOUR) * -RAD, famille());
      n++;
    }
  }
  amas(0, 0, 110, 38, 245, 150, { creux: 68 });
  amas(0, -5, 232, 104, 165, 45, { creux: 100 });
  amas(...pol(204, 460), 110, 38, 150, 45, { axe: 204, etire: 1.25 });
  amas(...pol(94, 355), 80, 24, 135, 40, { axe: 94, etire: 1.5 });
  amas(...pol(29, 520), 100, 28, 125, 35, { axe: 29, etire: 1.4 });
  amas(...pol(320, 470), 110, 28, 140, 45, { axe: 320, etire: 1.3 });
  amas(...pol(262, 500), 100, 22, 130, 50, { axe: 262 });
  amas(...pol(153, 690), 70, 8, 62, 25, { axe: 153 });

  // rien ne doit mordre sur la flèche, plus large qu'avant
  for (let i = tours.length - 1; i >= 0; i--) if (dansLaFleche(tours[i].x, tours[i].z, tours[i].w * 0.62)) tours.splice(i, 1);

  // un maillage instancié par couple silhouette × matière ; un maillage témoin par tour pour les lancers de rayons
  const o = new THREE.Object3D(), couleur = new THREE.Color();
  const temoin = (geo, t) => { const m = new THREE.Mesh(geo); m.matrixAutoUpdate = false; m.matrixWorld.copy(t.matrice); return m; };
  for (const t of tours) {
    o.position.set(t.x, t.y, t.z); o.rotation.set(0, t.ry, 0); o.scale.set(t.w, t.h, t.w); o.updateMatrix(); t.matrice = o.matrix.clone();
    t.mesh = temoin(formes[t.type], t);
  }
  formes.forEach((g, type) => FAMILLES.forEach(fam => {
    const l = tours.filter(t => t.type === type && t.fam === fam); if (!l.length) return;
    const m = new THREE.InstancedMesh(g, M.facades[fam], l.length);
    l.forEach((t, i) => { m.setMatrixAt(i, t.matrice); m.setColorAt(i, couleur.set(t.teinte)); });
    m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); groupe.add(m);
  }));

  const inst = (geo, mat, list, calque = 0, ombre = true) => {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((e, i) => {
      o.position.set(e.x, e.y, e.z); o.rotation.set(0, e.ry, 0); o.scale.set(e.sx, e.sy, e.sz); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      if (e.t !== undefined) m.setColorAt(i, couleur.setScalar(e.t));
    });
    m.castShadow = ombre; m.receiveShadow = true; m.layers.set(calque); m.computeBoundingSphere(); groupe.add(m);
    return m;
  };

  // --- petit bâti : caissons, conduites et socles qui donnent l'échelle ---
  const caissons = [[], [], []], cuves = [];
  for (const j of [...jetees, TERRASSES[0]]) {
    const xs = j.poly.map(p => p[0]), zs = j.poly.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const axe = j.a !== undefined ? -(j.a + TOUR) * RAD : 0;
    const nb = Math.round((x1 - x0) * (z1 - z0) / 640);
    for (let i = 0; i < nb; i++) {
      const x = lerp(x0, x1, r()), z = lerp(z0, z1, r());
      if (!dedans(x, z, j.poly) || bord(x, z, j.poly) < 13) continue;
      const long = r() < 0.18, w = long ? 24 + r() * 40 : 4 + r() * 13, d = long ? 2.5 + r() * 3 : 4 + r() * 13, h = long ? 1.5 + r() * 2 : 1.5 + r() ** 3 * 15;
      const ry = axe + (r() < 0.5 ? 0 : Math.PI / 2), c = Math.cos(ry), s = Math.sin(ry);
      const y = sol(x, z);
      if (auJardin(x, z, Math.max(w, d) / 2 + 3)) continue;
      if ([[w, d], [w, -d], [-w, d], [-w, -d]].some(([a, b]) => Math.abs(sol(x + (a * c + b * s) / 2, z + (-a * s + b * c) / 2) - y) > 0.1)) continue;
      const e = { x, y: y - 0.3, z, ry, sx: w, sy: h, sz: d, t: 0.6 + r() * 0.7 };
      if (r() < 0.9 || long) caissons[rd() * 3 | 0].push(e); else cuves.push(e);
    }
  }
  const boite = profil([S(0, 1, { c: 0.08 }), S(0.8, 1, { c: 0.08 }), S(1, 0.86, { c: 0.08 })]);
  // --- relief des quais : contreforts, conduite courant le long de la coque et feux sur le liseré ---
  const contreforts = [], conduites = [], feux = { ambre: [], cyan: [] };
  jetees.forEach((j, i) => {
    const interieur = decale(j.poly, 3.5), couleurFeu = i < BRAS.length ? 'ambre' : 'cyan';
    j.poly.forEach((a, k) => {
      const b = j.poly[(k + 1) % j.poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
      let nx = -tz, nz = tx; if (dedans((a[0] + b[0]) / 2 + nx * 2, (a[1] + b[1]) / 2 + nz * 2, j.poly)) { nx = -nx; nz = -nz; }
      const ry = Math.atan2(-tz, tx), dehors = (x, z) => sol(x + nx * 5, z + nz * 5) < j.h - 0.5;
      for (let d = 13; d < L - 8; d += 27) {
        const x = a[0] + tx * d, z = a[1] + tz * d;
        if (dehors(x, z)) contreforts.push({ x: x + nx * 1.2, y: -4, z: z + nz * 1.2, ry, sx: 4.6, sy: j.h + 5.4 + (k % 2) * 0.3, sz: 4.6, t: 0.9 + rd() * 0.4 });
      }
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      if (L > 30 && dehors(mx, mz)) conduites.push({ x: mx + nx * 1.1, y: j.h * 0.62, z: mz + nz * 1.1, ry, sx: L - 4, sy: 1, sz: 1 });
      const p = interieur[k], s = interieur[(k + 1) % j.poly.length], l = Math.hypot(s[0] - p[0], s[1] - p[1]);
      for (let d = 2; d < l - 2; d += 21) {
        const x = lerp(p[0], s[0], d / l), z = lerp(p[1], s[1], d / l);
        if (sol(x, z) < j.h + 2.7) feux[couleurFeu].push({ x, y: j.h + 2.9, z, ry, sx: 1.8, sy: 0.8, sz: 1.8 });
      }
    });
  });
  const cube = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  inst(boite, M.facades.quai, contreforts);
  inst(new THREE.CylinderGeometry(0.9, 0.9, 1, 8).rotateZ(Math.PI / 2), M.metal, conduites, 0, false);
  inst(cube, M.ambre, feux.ambre, 0, false); inst(cube, M.cyan, feux.cyan, 0, false);
  // balises rouges et ambrées au sommet de quelques tours
  const balises = { rouge: [], ambre: [] };
  for (const t of tours) {
    const haut = [1, 1, 1, 1, null, 1, 1, null, 1][t.type];
    if (haut === null || t.h < 75 || rd() > 0.4) continue;
    const dec = t.type === 1 ? [-0.15 * t.w, 0] : t.type === 8 ? [0, 0.2 * t.w] : [0, 0], c = Math.cos(t.ry), s = Math.sin(t.ry);
    balises[rd() < 0.6 ? 'rouge' : 'ambre'].push({ x: t.x + dec[0] * c + dec[1] * s, y: t.y + t.h - 0.6, z: t.z - dec[0] * s + dec[1] * c, ry: t.ry, sx: 1.2, sy: 1.6, sz: 1.2 });
  }
  const feu = new THREE.OctahedronGeometry(0.6).translate(0, 0.6, 0);
  inst(feu, M.rouge, balises.rouge, 1, false); inst(feu, M.ambre, balises.ambre, 1, false);

  // --- ailerons : grandes lames dressées près des bords avant ---
  const lame = (() => {
    const s = new THREE.Shape([[-0.5, 0], [0.5, 0], [0.42, 0.62], [0.12, 1], [-0.16, 0.93], [-0.3, 0.45]].map(p => new THREE.Vector2(...p)));
    return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
  })();
  lame.clearGroups();
  const ailerons = [[], []], obstacles = [];
  const aileron = (a, rr, s, h, large, ep) => {
    const [x, z] = pol(a, rr, s), y = sol(x, z);
    if (y < 0 || auJardin(x, z, large / 2)) return;
    const t = { x, y: y - 1, z, ry: -(a + TOUR) * RAD + 0.25, sx: large, sy: h, sz: ep, t: 1, h, w: large };
    ailerons[ailerons[0].length > ailerons[1].length ? 1 : 0].push(t);
    o.position.set(t.x, t.y, t.z); o.rotation.set(0, t.ry, 0); o.scale.set(large, h, ep); o.updateMatrix(); t.matrice = o.matrix.clone(); t.mesh = temoin(lame, t); obstacles.push(t);
  };
  aileron(29, 775, 28, 118, 34, 11); aileron(29, 735, -48, 96, 30, 10); aileron(29, 660, 62, 74, 26, 9);
  aileron(94, 735, -35, 92, 24, 9); aileron(94, 690, 95, 66, 22, 8);
  aileron(153, 790, 5, 52, 22, 8); aileron(320, 765, 25, 80, 24, 9);
  inst(lame, M.facades.sombre, ailerons[0]); inst(lame, M.facades.panneaux, ailerons[1]);

  // la flèche : même profil que l'intérieur (tour.js)
  const fleche = coque(M, vitraux); groupe.add(fleche.groupe);
  obstacles.push({ x: 0, y: 46, z: 0, h: 265, w: 66, mesh: fleche.temoin, fleche: true, refus: surUnVitrail });

  // héliports et bassins techniques : anneaux posés sur les plateformes
  const anneau = (a, rr, R, h, mat) => { const [x, z] = pol(a, rr), y = sol(x, z); const m = ajoute(new THREE.TorusGeometry(R, h, 6, 40), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.6, z); };
  anneau(181, 606, 38, 5, M.lisere);      // l'héliport de la branche 131 porte le hangar anneau(181, 606, 20, 2, M.cyan);

  // --- passerelles et jardins ---
  const deFront = jardins.filter(j => j.a === 94 && j.tour);
  const imposees = [...(deFront.length > 1 ? [[deFront[0].tour, deFront[1].tour]] : []), ...(deFront.length > 2 ? [[deFront[0].tour, deFront[2].tour]] : [])];
  const ponts = batirPonts(groupe, tours, obstacles, imposees, M);
  // --- petit bâti : posé maintenant, raccourci ou retiré là où passe un pont ---
  const degager = e => {
    if (surLeHangar(e.x, e.z, Math.hypot(e.sx, e.sz) / 2)) return false;
    if (dansLaFleche(e.x, e.z, Math.hypot(e.sx, e.sz) / 2 + 1)) return false;
    const ray = Math.hypot(e.sx, e.sz) / 2;
    for (const p of ponts) if (sousPont([p], e.x, e.z, e.y, e.y + e.sy, ray)) e.sy = Math.min(e.sy, p.y - 6.4 - e.y);
    return e.sy > 0.8;
  };
  const decor = m => { if (m) m.userData.decor = true; };
  const gros = caissons.map(l => l.filter(degager));
  ['panneaux', 'coque', 'sombre'].forEach((f, i) => decor(inst(boite, M.facades[f], gros[i])));
  const basses = cuves.filter(degager), cuve = profil([S(0, 1, { n: 16 }), S(0.86, 1, { n: 16 }), S(1, 0.7, { n: 16 })]);
  decor(inst(cuve, M.facades.panneaux, basses));
  decor(inst(new THREE.TorusGeometry(0.5, 0.035, 5, 16).rotateX(Math.PI / 2), M.clair, basses.flatMap(e => [0.3, 0.84].map(k => ({ ...e, y: e.y + e.sy * k, sy: e.sx, t: undefined }))), 1));
  const vegetation = batirJardins(groupe, M, jardins, tours, q, ponts);

  // gros plan : le premier pont imposé, vu de biais depuis le bout de la jetée
  const p = ponts[0], cote = new THREE.Vector3(-p.dir.z, 0, p.dir.x); if (cote.z < 0) cote.negate();
  const vise = p.milieu.clone(); vise.y -= 6;
  const oeil = vise.clone().addScaledVector(cote, 150).addScaledVector(p.dir, -55); oeil.y += 62;
  return {
    /** Ce contre quoi un vaisseau peut se cogner (envol.js) : les volumes témoins, les quais et le petit bâti. */
    volumes: {
      quais: jetees.map((j, i) => ({ poly: decale(j.poly, -13), h: 2.4 + i * 0.22 })), sols,
      lisieres: [...jetees.map(j => ({ poly: j.poly, trou: decale(j.poly, 7), h: j.h + 2.6 })), ...TERRASSES.map(t => ({ poly: t.poly, trou: decale(t.poly, 6), h: t.h + 2.2 }))],
      temoins: [...tours, ...obstacles], ponts, bati: [...gros.flat(), ...basses, ...contreforts],
    },
    verifier: () => verifier(ponts, [...tours, ...obstacles], groupe),
    stats: { tours: tours.length, ponts: ponts.length, ...vegetation },
    pres: { cam: oeil.toArray().map(Math.round), vers: vise.toArray().map(Math.round) },
    ponts: ponts.map(b => ({ m: b.milieu.toArray().map(Math.round), dir: [+b.dir.x.toFixed(2), +b.dir.z.toFixed(2)], l: Math.round(b.a.loin + b.b.loin), fleche: !!b.A.fleche })),
    jardins: jardins.map(j => [Math.round(j.x), Math.round(j.y), Math.round(j.z), j.R, j.a, j.tour ? j.tour.type : -1]),
  };
}
