// La salle de contrôle : table des cartes et maquette holographique de la cité, consoles en arc face à la rosace,
// grands écrans dessinés, orrerie des marées, cadran au-dessus de la porte du noyau.
// decorer({ lot, monde, M, j, n, y, h, groupe, q }) : lot.add(matiere, geometrie, tuile) ; monde.obstacles[j] / monde.disques[j] ;
// y = sol, h = plafond ; peut renvoyer une fonction (secondes, position) appelée tant que le niveau est affiché.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EP, NOYAU, NIVEAUX, SOMMET, VITRAUX, BALCONS, pan } from '../tour.js';
import { balcons } from './balcons.js';
import { reunion } from './reunion.js';
import { BRAS, LIENS, PLATEFORMES, TERRASSES, dedans } from '../plan.js';
import { rng } from '../../../src/util.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, V = (x, y, z) => new THREE.Vector3(x, y, z), HAUT = V(0, 1, 0);
const boite = (w, h, d, x = 0, y = 0, z = 0, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z);
const cyl = (r0, r1, h, x = 0, y = 0, z = 0, n = 24, ouvert = false) => new THREE.CylinderGeometry(r0, r1, h, n, 1, ouvert).translate(x, y + h / 2, z);
const anneau = (r, e, x = 0, y = 0, z = 0, n = 48) => new THREE.TorusGeometry(r, e, 8, n).rotateX(Math.PI / 2).translate(x, y, z);
const fusion = l => mergeGeometries(l.map(g => g.index ? g.toNonIndexed() : g));
function tige(a, b, e, rond = 0) {
  const d = b.clone().sub(a), L = d.length();
  const g = rond ? new THREE.CylinderGeometry(e / 2, e / 2, L, rond) : new THREE.BoxGeometry(e, L, e);
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(HAUT, d.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
const geometrie = (pos, uv) => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv ?? new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); return g;
};
/** Profil [rayon, hauteur] (sens trigonométrique) balayé de l'azimut a0 à a1 autour de (cx, cz). */
function balayage(profil, a0, a1, cx, cy, cz) {
  const nb = Math.max(1, Math.ceil((a1 - a0) / 0.09)), pos = [], P = ([r, y], a) => [cx + r * Math.sin(a), cy + y, cz + r * Math.cos(a)];
  for (let i = 0; i < nb; i++) {
    const a = a0 + (a1 - a0) * i / nb, b = a0 + (a1 - a0) * (i + 1) / nb;
    profil.forEach((p, k) => { const s = profil[(k + 1) % profil.length]; pos.push(...P(p, a), ...P(p, b), ...P(s, b), ...P(p, a), ...P(s, b), ...P(s, a)); });
  }
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(profil.map(p => new THREE.Vector2(...p)), [])) {
    pos.push(...P(profil[i], a0), ...P(profil[j], a0), ...P(profil[k], a0), ...P(profil[i], a1), ...P(profil[k], a1), ...P(profil[j], a1));
  }
  return geometrie(pos);
}
const secteur = (r0, r1, y0, y1, a0, a1, cx, cy, cz) => balayage([[r0, y0], [r1, y0], [r1, y1], [r0, y1]], a0, a1, cx, cy, cz);
/** Bande courbe vue du centre : de (r0, y0) en bas à (r1, y1) en haut, avec sa zone de texture. */
function bande(r0, y0, r1, y1, a0, a1, cx, cy, cz, [u0, v0, u1, v1]) {
  const nb = Math.max(2, Math.ceil((a1 - a0) / 0.07)), pos = [], uv = [];
  const P = (r, y, a) => [cx + r * Math.sin(a), cy + y, cz + r * Math.cos(a)];
  for (let i = 0; i < nb; i++) {
    const a = a0 + (a1 - a0) * i / nb, b = a0 + (a1 - a0) * (i + 1) / nb, s = u0 + (u1 - u0) * (1 - i / nb), t = u0 + (u1 - u0) * (1 - (i + 1) / nb);
    pos.push(...P(r0, y0, a), ...P(r1, y1, a), ...P(r1, y1, b), ...P(r0, y0, a), ...P(r1, y1, b), ...P(r0, y0, b));
    uv.push(s, v0, s, v1, t, v1, s, v0, t, v1, t, v0);
  }
  return geometrie(pos, uv);
}
const toile = (w, h, peindre) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; peindre?.(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};

// ---------------------------------------------------------------- les écrans
const AQUA = '#6ff0e4', AMBRE = '#ffb24a', FONCE = '#04161a';
const plans = (g, ech, cx, cy, liste, fond, trait) => {
  for (const { poly } of liste) { g.beginPath(); poly.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](cx + x * ech, cy + z * ech)); g.closePath(); g.fillStyle = fond; g.fill(); g.strokeStyle = trait; g.stroke(); }
};
const tout = [...BRAS, ...LIENS, ...PLATEFORMES];

function cadre(g, x, y, titre, sous) {
  g.save(); g.translate(x, y);
  g.fillStyle = FONCE; g.fillRect(0, 0, 1024, 512);
  g.strokeStyle = 'rgba(111,240,228,.13)'; g.lineWidth = 1;
  for (let i = 0; i <= 1024; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke(); }
  for (let i = 0; i <= 512; i += 32) { g.beginPath(); g.moveTo(0, i); g.lineTo(1024, i); g.stroke(); }
  g.strokeStyle = '#b8934f'; g.lineWidth = 8; g.strokeRect(6, 6, 1012, 500);
  g.fillStyle = AMBRE; g.font = '38px Georgia, serif'; g.textAlign = 'left'; g.fillText(titre, 32, 54);
  g.fillStyle = AQUA; g.font = '20px Georgia, serif'; g.textAlign = 'right'; g.fillText(sous, 992, 50);
  g.textAlign = 'left'; g.lineWidth = 2;
}
function atlas() {
  const r = rng(91);
  return toile(2048, 1024, g => {
    // les marées
    cadre(g, 0, 0, 'MARÉES', 'bassin central · 48 heures');
    for (let k = 0; k < 3; k++) {
      g.strokeStyle = [AQUA, AMBRE, '#3a8fb0'][k]; g.lineWidth = k ? 3 : 5; g.beginPath();
      for (let x = 40; x <= 984; x += 6) { const v = 270 + Math.sin(x / (74 + k * 9) + k * 2) * (100 - k * 22) + Math.sin(x / 23 + k) * 9; x === 40 ? g.moveTo(x, v) : g.lineTo(x, v); }
      g.stroke();
    }
    g.fillStyle = AQUA; g.font = '20px Georgia, serif';
    for (let i = 0; i <= 8; i++) g.fillText(`${i * 6} h`, 40 + i * 112, 470);
    g.strokeStyle = '#ff6a40'; g.setLineDash([12, 10]); g.beginPath(); g.moveTo(40, 150); g.lineTo(984, 150); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#ff8a60'; g.fillText('seuil des vannes', 820, 140);
    g.restore();
    // la flèche, d'après les niveaux réels
    cadre(g, 1024, 0, 'LA FLÈCHE', 'coupe des niveaux');
    const Y = m => 480 - (m - 30) * 1.4;
    NIVEAUX.forEach((n, i) => {
      const haut = NIVEAUX[i + 1]?.y ?? SOMMET, w = n.ap * 5, ici = n.id === 'controle';
      g.fillStyle = ici ? 'rgba(255,178,74,.4)' : 'rgba(111,240,228,.13)'; g.fillRect(260 - w, Y(haut), 2 * w, Y(n.y) - Y(haut));
      g.strokeStyle = ici ? AMBRE : AQUA; g.strokeRect(260 - w, Y(haut), 2 * w, Y(n.y) - Y(haut));
      // les étiquettes sont régulièrement espacées, reliées à leur étage
      const alt = 466 - i * 41;
      g.beginPath(); g.moveTo(260 + w, (Y(n.y) + Y(haut)) / 2); g.lineTo(470, alt - 7); g.stroke();
      g.fillStyle = ici ? AMBRE : '#cdfff9'; g.font = '21px Georgia, serif'; g.fillText(`${i} · ${n.nom}`, 484, alt);
      g.fillStyle = '#b8934f'; g.fillText(`${n.y - NIVEAUX[0].y} m`, 900, alt);
    });
    g.beginPath(); g.moveTo(230, Y(SOMMET)); g.lineTo(255, 70); g.lineTo(285, Y(SOMMET)); g.strokeStyle = AQUA; g.stroke();
    g.restore();
    // le plan des jetées
    cadre(g, 0, 512, 'PLAN DES JETÉES', 'six bras · cinq liaisons');
    plans(g, 0.27, 512, 280, tout, 'rgba(111,240,228,.16)', AQUA);
    plans(g, 0.27, 512, 280, TERRASSES, 'rgba(255,178,74,.25)', AMBRE);
    g.fillStyle = AMBRE; g.beginPath(); g.arc(512, 280, 9, 0, TAU); g.fill();
    g.font = '18px Georgia, serif'; g.fillStyle = '#cdfff9';
    ['Est', 'Proue', 'Lagune', 'Ouest', 'Brisants', 'Aurore'].forEach((nom, i) => { const a = (BRAS[i].a - 13) * RAD; g.textAlign = 'center'; g.fillText(`quai ${nom}`, 512 + Math.cos(a) * 240, 286 + Math.sin(a) * 205); });
    g.restore();
    // l'énergie
    cadre(g, 1024, 512, 'ÉNERGIE', 'cœur à marée · turbines');
    for (let i = 0; i < 14; i++) {
      const v = 0.3 + r() * 0.65, x = 50 + i * 40;
      for (let s = 0; s < 18; s++) { g.fillStyle = s / 18 < v ? (s > 14 ? '#ff6a40' : s > 10 ? AMBRE : AQUA) : 'rgba(111,240,228,.08)'; g.fillRect(x, 440 - s * 18, 28, 13); }
    }
    for (const [cx, cy, v, nom] of [[730, 180, 0.72, 'réacteur'], [900, 180, 0.55, 'turbine I'], [730, 360, 0.61, 'turbine II'], [900, 360, 0.4, 'vannes']]) {
      g.lineWidth = 16; g.strokeStyle = 'rgba(111,240,228,.15)'; g.beginPath(); g.arc(cx, cy, 62, 0, TAU); g.stroke();
      g.strokeStyle = AMBRE; g.beginPath(); g.arc(cx, cy, 62, -Math.PI / 2, -Math.PI / 2 + v * TAU); g.stroke();
      g.fillStyle = '#cdfff9'; g.textAlign = 'center'; g.font = '30px Georgia, serif'; g.fillText(`${v * 100 | 0} %`, cx, cy + 10); g.font = '18px Georgia, serif'; g.fillText(nom, cx, cy + 90);
    }
    g.restore();
  });
}
/** Écran vivant des consoles : radar à gauche, signaux à droite. */
function peindreVif(g, t) {
  g.fillStyle = FONCE; g.fillRect(0, 0, 512, 256);
  g.save(); g.translate(128, 128); g.strokeStyle = 'rgba(111,240,228,.55)'; g.lineWidth = 2;
  for (const R of [30, 60, 90, 118]) { g.beginPath(); g.arc(0, 0, R, 0, TAU); g.stroke(); }
  for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(i * TAU / 8) * 118, Math.sin(i * TAU / 8) * 118); g.stroke(); }
  const a = (t * 1.3) % TAU;
  for (let i = 0; i < 12; i++) { g.fillStyle = `rgba(111,240,228,${0.4 * (1 - i / 12)})`; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 118, a - (i + 1) * 0.07, a - i * 0.07); g.fill(); }
  g.fillStyle = AMBRE;
  for (let i = 0; i < 9; i++) { const b = i * 2.4, R = 25 + (i * 37) % 90, vu = ((a - b) % TAU + TAU) % TAU; g.globalAlpha = Math.max(0.15, 1 - vu / 4); g.beginPath(); g.arc(Math.cos(b) * R, Math.sin(b) * R, 5, 0, TAU); g.fill(); }
  g.restore(); g.globalAlpha = 1;
  for (let k = 0; k < 3; k++) {
    g.strokeStyle = [AQUA, AMBRE, '#5ab4ff'][k]; g.lineWidth = 3; g.beginPath();
    for (let x = 0; x <= 240; x += 5) { const v = 34 + k * 46 + Math.sin(x * (0.05 + k * 0.025) + t * (2 + k)) * 16 * Math.sin(x * 0.011 + t * 0.7 + k); x ? g.lineTo(264 + x, v) : g.moveTo(264, v); }
    g.stroke();
  }
  for (let i = 0; i < 16; i++) { const v = (0.5 + 0.5 * Math.sin(t * 1.7 + i * 1.9) * Math.sin(t * 0.6 + i)) * 74 + 6; g.fillStyle = v > 62 ? AMBRE : AQUA; g.fillRect(266 + i * 15, 246 - v, 10, v); }
}

export function decorer({ lot, monde, M, j, n, y, h, groupe }) {
  const obstacles = monde.obstacles[j], r = rng(40), CX = NOYAU.x, CZ = NOYAU.z, TZ = 6;
  const bloc = (x, z, hx, hz, haut, a = 0, bas = false) => obstacles.push({ x, z, hx, hz, a, y1: y + haut, bas });
  const rond = (x, z, rayon, haut, bas = false) => obstacles.push({ x, z, r: rayon, y1: y + haut, bas });
  const paroi = k => {
    const f = pan(k, n.ap, EP), um = (f.u0 + f.u1) / 2;
    return { ry: Math.atan2(-f.nx, -f.nz), L: f.u1 - f.u0, au: (u, alt, p) => f.point(um + u, alt, p) };
  };
  const mobile = (geo, mat, x = 0, alt = 0, z = 0, parent = groupe) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, alt, z); parent.add(m); return m; };

  const texAtlas = atlas(), texVif = toile(512, 256), gVif = texVif.image.getContext('2d');
  peindreVif(gVif, 0);
  const ecran = (map, k = 0.9) => new THREE.MeshBasicMaterial({ map, color: new THREE.Color(k, k, k), fog: false });
  const E = {
    atlas: ecran(texAtlas), vif: ecran(texVif, 1),
    cuir: new THREE.MeshStandardMaterial({ color: 0x5c1a12, roughness: 0.55, metalness: 0.1 }),
    aqua: new THREE.MeshStandardMaterial({ color: 0x04191c, emissive: 0x4fd8ce, emissiveIntensity: 1.1 }),
  };

  const voyants = [];
  const voyant = (x, alt, z, couleur, taille = 0.06) => voyants.push({ x, y: alt, z, couleur, taille, f: 0.4 + r() * 2.4, ph: r() * 9 });
  const teinte = () => [0x58d6d0, 0x58d6d0, 0xffb040, 0xff5030, 0xfff0d4][r() * 5 | 0];

  // =============================================================== le sol : cercles de navigation
  for (const [R, e] of [[5.75, 0.07], [6.05, 0.04], [9.7, 0.08]]) lot.add(M.laiton, new THREE.RingGeometry(R, R + e, 128).rotateX(-Math.PI / 2).translate(0, y + 0.006, TZ));
  lot.add(E.aqua, new THREE.RingGeometry(9.9, 9.94, 128).rotateX(-Math.PI / 2).translate(0, y + 0.008, TZ));
  for (let i = 0; i < 32; i++) {
    const a = i / 32 * TAU; if (Math.cos(a) < -0.72) continue;       // rien vers le noyau
    const L = i % 4 ? 0.5 : 1.7, R = 10.05 + L / 2;
    lot.add(M.laiton, boite(0.06, 0.006, L, Math.sin(a) * R, y + 0.007, TZ + Math.cos(a) * R, a));
  }
  for (const s of [-1, 1]) { lot.add(M.laiton, boite(0.08, 0.008, 4.6, s * 1.15, y + 0.008, -1.75)); lot.add(E.aqua, boite(0.04, 0.009, 4.6, s * 1.3, y + 0.009, -1.75)); }

  // =============================================================== l'estrade et la table des cartes
  lot.add(M.bronze, cyl(5.4, 5.45, 0.18, 0, y, TZ, 72)); lot.add(M.dalles, cyl(4.3, 4.35, 0.18, 0, y + 0.18, TZ, 72), 4);
  lot.add(M.ambre, anneau(5.43, 0.022, 0, y + 0.1, TZ, 96)); lot.add(E.aqua, anneau(4.33, 0.02, 0, y + 0.28, TZ, 96));
  lot.add(M.laiton, anneau(5.38, 0.03, 0, y + 0.18, TZ, 96)); lot.add(M.laiton, anneau(4.28, 0.03, 0, y + 0.36, TZ, 96));
  monde.disques[j].push({ x: 0, z: TZ, r: 5.42, y: y + 0.18 }, { x: 0, z: TZ, r: 4.32, y: y + 0.36 });
  lot.add(M.bronze, cyl(1.7, 2.3, 0.3, 0, y + 0.36, TZ, 48)); lot.add(M.mur, cyl(1.6, 1.6, 0.4, 0, y + 0.66, TZ, 32, true), 2);
  lot.add(M.bronze, cyl(3.0, 1.7, 0.22, 0, y + 0.92, TZ, 72)); lot.add(M.bronze, cyl(3.1, 3.1, 0.14, 0, y + 1.14, TZ, 72));
  lot.add(M.laiton, anneau(3.1, 0.07, 0, y + 1.28, TZ, 96)); lot.add(M.ambre, anneau(3.06, 0.025, 0, y + 1.13, TZ, 96));
  for (let i = 0; i < 12; i++) {
    const a = (i + 0.5) / 12 * TAU, au = (R, alt) => V(Math.sin(a) * R, y + alt, TZ + Math.cos(a) * R);
    lot.add(M.laiton, tige(au(1.66, 0.64), au(2.86, 1.08), 0.11));
    lot.add(M.ajoure, new THREE.PlaneGeometry(0.62, 0.3).rotateY(a).translate(...au(1.615, 0.86).toArray()));
    voyant(Math.sin(a + 0.13) * 3.12, y + 1.21, TZ + Math.cos(a + 0.13) * 3.12, i % 3 ? 0x58d6d0 : 0xffb040, 0.05);
  }
  rond(0, TZ, 3.2, 2.4);
  // la carte gravée sur le plateau
  const ECH = 2.75 / 880;
  const carte = toile(1024, 1024, g => {
    g.fillStyle = '#03161d'; g.fillRect(0, 0, 1024, 1024);
    g.strokeStyle = 'rgba(111,240,228,.28)'; g.lineWidth = 2;
    for (let R = 80; R <= 500; R += 70) { g.beginPath(); g.arc(512, 512, R, 0, TAU); g.stroke(); }
    for (let i = 0; i < 24; i++) { g.beginPath(); g.moveTo(512, 512); g.lineTo(512 + Math.cos(i * TAU / 24) * 500, 512 + Math.sin(i * TAU / 24) * 500); g.stroke(); }
    const e = ECH / 2.98 * 512; g.lineWidth = 3;
    plans(g, e, 512, 512, tout, '#0d4650', AQUA); plans(g, e, 512, 512, TERRASSES, '#5a3c14', AMBRE);
  });
  mobile(new THREE.CircleGeometry(2.98, 96).rotateX(-Math.PI / 2), ecran(carte, 0.75), 0, y + 1.283, TZ);

  // =============================================================== la maquette holographique (les jetées sont les vraies)
  const holo = new THREE.Group(); holo.position.set(0, y + 1.34, TZ); groupe.add(holo);
  const HV = 2.5 / 452, volumes = [], ici = [];
  for (const p of [...tout, ...TERRASSES]) {
    const s = new THREE.Shape(p.poly.map(([x, z]) => new THREE.Vector2(x * ECH, -z * ECH)));
    volumes.push(new THREE.ExtrudeGeometry(s, { depth: p.h * HV, bevelEnabled: false }).rotateX(-Math.PI / 2));
  }
  const rt = rng(2042);
  for (let essai = 0, nb = 0; essai < 6000 && nb < 210; essai++) {
    const x = (rt() - 0.5) * 1650, z = (rt() - 0.5) * 1650, d = Math.hypot(x, z);
    if (d < 75) continue;
    const sur = tout.find(p => dedans(x, z, p.poly)) ?? (d < 220 ? TERRASSES[0] : null);
    if (!sur) continue;
    const haut = (25 + rt() ** 2 * 140 * Math.max(0.35, 1 - d / 900)) * HV, R = (7 + rt() * 13) * ECH;
    volumes.push(cyl(R * (0.3 + rt() * 0.5), R, haut, x * ECH, sur.h * HV, z * ECH, 4 + (rt() * 4 | 0))); nb++;
  }
  NIVEAUX.forEach((niv, i) => {
    const haut = NIVEAUX[i + 1]?.y ?? SOMMET, g = cyl(niv.ap * ECH * 1.5, niv.ap * ECH * 1.6, (haut - niv.y) * HV, 0, niv.y * HV, 0, 8);
    (niv.id === 'controle' ? ici : volumes).push(g);
  });
  volumes.push(cyl(0.01, 0.08, (452 - SOMMET) * HV, 0, SOMMET * HV, 0, 6));
  const clair = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const masse = fusion(volumes), matHolo = clair(0x1f9fb0, 0.11);
  mobile(masse, matHolo, 0, 0, 0, holo);
  const matTrait = new THREE.LineBasicMaterial({ color: 0x45d8cc, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
  holo.add(new THREE.LineSegments(new THREE.EdgesGeometry(masse, 25), matTrait));
  mobile(fusion(ici), clair(0xffa030, 0.85), 0, 0, 0, holo);
  const repere = mobile(fusion([new THREE.TorusGeometry(0.26, 0.012, 6, 32).rotateX(Math.PI / 2), new THREE.OctahedronGeometry(0.07).scale(1, 1.7, 1).translate(0.26, 0, 0)]), clair(0xffb040, 0.95), 0, 278 * HV, 0, holo);
  const balayeur = mobile(new THREE.CircleGeometry(2.9, 24, 0, 0.5).rotateX(-Math.PI / 2), clair(0x2fb8c4, 0.14), 0, y + 1.3, TZ);
  const onde = mobile(new THREE.TorusGeometry(2.86, 0.012, 6, 96).rotateX(Math.PI / 2), clair(0x8ffff0, 0.7), 0, y + 1.4, TZ);
  mobile(new THREE.CylinderGeometry(2.98, 2.98, 1.9, 72, 1, true), clair(0x1f8090, 0.05), 0, y + 2.25, TZ);

  // =============================================================== les consoles en arc et leurs sièges (face à la rosace)
  [-84, -54, -24, 24, 54, 84].forEach((deg, i) => {
    const a = deg * RAD, a0 = a - 14.8 * RAD, a1 = a + 14.8 * RAD;
    const arc = (mat, r0, r1, b, t, d0 = a0, d1 = a1, tuile) => lot.add(mat, secteur(r0, r1, b, t, d0, d1, 0, y, TZ), tuile);
    arc(M.noir, 7.98, 8.86, 0, 0.1);
    arc(M.mur, 8.1, 8.8, 0.1, 0.84, a0 + 0.012, a1 - 0.012, 3);
    lot.add(M.bronze, balayage([[7.75, 0.82], [8.9, 0.82], [8.9, 1.2], [8.76, 1.2], [7.75, 0.9]], a0, a1, 0, y, TZ));
    arc(M.laiton, 7.72, 7.8, 0.84, 0.94);
    lot.add(E.vif, bande(7.86, 0.916, 8.68, 1.16, a0 + 0.04, a1 - 0.04, 0, y, TZ, [i % 2 * 0.5, 0, i % 2 * 0.5 + 0.5, 1]));
    arc(M.laiton, 8.2, 8.9, 0.76, 0.82); arc(M.ambre, 8.82, 8.84, 0.7, 0.73, a0 + 0.03, a1 - 0.03);
    // capot à écran, tourné vers l'opérateur
    arc(M.bronze, 8.8, 8.9, 1.2, 1.86, a0 + 0.02, a1 - 0.02);
    lot.add(E.vif, bande(8.785, 1.3, 8.785, 1.78, a0 + 0.07, a1 - 0.07, 0, y, TZ, i % 2 ? [0, 0, 0.5, 0.5] : [0.5, 0.4, 1, 0.9]));
    arc(M.laiton, 8.74, 8.96, 1.86, 1.92, a0 + 0.015, a1 - 0.015);
    // dos des consoles : ouïes rétroéclairées et montants
    for (let k = -2; k <= 2; k++) {
      const b = a + k * 5.6 * RAD;
      lot.add(M.ajoure, new THREE.PlaneGeometry(0.6, 0.48).rotateY(b).translate(Math.sin(b) * 8.815, y + 0.42, TZ + Math.cos(b) * 8.815));
      for (const s of [-1, 1]) lot.add(M.laiton, boite(0.06, 0.62, 0.07, Math.sin(b + s * 2.4 * RAD) * 8.81, y + 0.43, TZ + Math.cos(b + s * 2.4 * RAD) * 8.81, b + s * 2.4 * RAD));
      lot.add(M.laiton, boite(0.07, 0.66, 0.05, Math.sin(b) * 8.91, y + 1.53, TZ + Math.cos(b) * 8.91, b));
    }
    for (let k = -8; k <= 8; k++) { const b = a + k * 1.55 * RAD; voyant(Math.sin(b) * 7.84, y + 0.945, TZ + Math.cos(b) * 7.84, teinte(), 0.035); }
    for (const s of [-1, 1]) { const b = a + s * 7.5 * RAD; bloc(Math.sin(b) * 8.33, TZ + Math.cos(b) * 8.33, 1.17, 0.62, 2, -b); }
    // le siège
    const sx = Math.sin(a) * 7.2, sz = TZ + Math.cos(a) * 7.2, local = g => g.rotateY(a).translate(sx, y, sz);   // +z local : vers la console
    lot.add(M.noir, cyl(0.38, 0.46, 0.08, sx, y, sz, 20)); lot.add(M.laiton, cyl(0.09, 0.13, 0.42, sx, y + 0.08, sz, 12));
    lot.add(M.bronze, cyl(0.4, 0.28, 0.1, sx, y + 0.48, sz, 20)); lot.add(E.cuir, cyl(0.38, 0.4, 0.1, sx, y + 0.58, sz, 20));
    lot.add(M.bronze, local(new THREE.BoxGeometry(0.72, 0.92, 0.1).translate(0, 1.12, -0.42)));
    lot.add(E.cuir, local(new THREE.BoxGeometry(0.56, 0.66, 0.08).translate(0, 1.16, -0.35)));
    lot.add(M.laiton, local(new THREE.TorusGeometry(0.36, 0.035, 6, 20, Math.PI).translate(0, 1.58, -0.42)));
    for (const s of [-1, 1]) { lot.add(M.laiton, local(new THREE.BoxGeometry(0.08, 0.07, 0.6).translate(s * 0.41, 0.86, -0.12))); lot.add(M.bronze, local(new THREE.BoxGeometry(0.06, 0.28, 0.07).translate(s * 0.41, 0.7, 0.14))); }
    rond(sx, sz, 0.52, 1.98);
  });

  // =============================================================== deux barres à roue de part et d'autre de l'allée
  const barres = [];
  for (const s of [-1, 1]) {
    const x = s * 4.7, z = -3.6, ry = s * 0.35, local = g => g.rotateY(ry).translate(x, y, z);
    lot.add(M.bronze, cyl(0.62, 0.7, 0.14, x, y, z, 24)); lot.add(M.laiton, anneau(0.64, 0.025, x, y + 0.15, z, 32));
    lot.add(M.mur, local(new THREE.BoxGeometry(0.7, 1.0, 0.44).translate(0, 0.62, 0)), 2);
    lot.add(M.laiton, local(new THREE.BoxGeometry(0.86, 0.06, 0.6).rotateX(-0.35).translate(0, 1.2, 0)));
    lot.add(E.vif, local(new THREE.PlaneGeometry(0.66, 0.38).rotateX(-Math.PI / 2 - 0.35).translate(0, 1.236, 0.0)));
    const roue = [new THREE.TorusGeometry(0.34, 0.035, 8, 32), new THREE.CylinderGeometry(0.08, 0.08, 0.12, 12).rotateX(Math.PI / 2)];
    for (let i = 0; i < 8; i++) roue.push(new THREE.CylinderGeometry(0.018, 0.026, 0.48, 6).translate(0, 0.24, 0).rotateZ(i / 8 * TAU));
    const g = new THREE.Group(); g.position.set(x, y + 0.72, z); g.rotation.y = ry; groupe.add(g);
    barres.push(mobile(fusion(roue), M.laiton, 0, 0, -0.33, g));
    lot.add(M.bronze, local(new THREE.CylinderGeometry(0.035, 0.035, 0.14, 8).rotateX(Math.PI / 2).translate(0, 0.72, -0.26)));
    rond(x, z, 0.72, 1.6, true);
  }

  // =============================================================== deux lunettes de veille sous la rosace
  const rose = VITRAUX.find(v => v.niveau === j), ux = rose.u;
  for (const s of [-1, 1]) {
    const x = ux + s * 3.2, z = 18.1, pied = V(x, y + 1.35, z), bout = V(x - s * 0.15, y + 1.95, z + 0.72), oeil = V(x + s * 0.1, y + 0.98, z - 0.46);
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; lot.add(M.bois, tige(V(x + Math.sin(a) * 0.42, y, z + Math.cos(a) * 0.42), pied, 0.07)); }
    lot.add(M.laiton, tige(oeil, bout, 0.17, 16)); lot.add(M.bronze, tige(oeil.clone().lerp(bout, 0.72), bout.clone().lerp(oeil, -0.06), 0.24, 16));
    lot.add(M.noir, tige(oeil.clone().lerp(bout, -0.08), oeil, 0.1, 10)); lot.add(M.laiton, new THREE.SphereGeometry(0.1, 12, 8).translate(x, y + 1.35, z));
    rond(x, z, 0.65, 2.2, true);
  }

  // =============================================================== les grands écrans et leurs armoires (pans 2, 3, 5)
  [[2, [0, 0.5, 0.5, 1]], [3, [0.5, 0.5, 1, 1]], [5, [0, 0, 0.5, 0.5]]].forEach(([k, [u0, v0, u1, v1]]) => {
    const m = paroi(k), w = Math.min(10.4, m.L - 3), hh = w / 2, bas = 3.7, milieu = bas + hh / 2;
    const pose = (mat, ww, h2, d, u, a, p, tuile) => { const q = m.au(u, y + a, p); lot.add(mat, boite(ww, h2, d, q.x, q.y, q.z, m.ry), tuile); };
    const g = new THREE.PlaneGeometry(w, hh), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i));
    const q = m.au(0, y + milieu, 0.14); lot.add(E.atlas, g.rotateY(m.ry).translate(q.x, q.y, q.z));
    pose(M.bronze, w + 0.5, hh + 0.5, 0.1, 0, milieu, 0.05);
    for (const s of [-1, 1]) {
      pose(M.laiton, 0.2, hh + 0.6, 0.2, s * (w / 2 + 0.14), milieu, 0.1);
      pose(M.laiton, w + 0.6, 0.18, 0.2, 0, milieu + s * (hh / 2 + 0.14), 0.1);
      // colonnes d'aqua encadrant l'écran
      const c = m.au(s * (w / 2 + 0.75), y + bas - 0.4, 0.14); lot.add(E.aqua, cyl(0.09, 0.09, hh + 0.8, c.x, c.y, c.z, 10));
      for (let a = 0; a <= 4; a++) { const b = m.au(s * (w / 2 + 0.75), y + bas - 0.4 + a * (hh + 0.8) / 4, 0.14); lot.add(M.laiton, cyl(0.14, 0.14, 0.16, b.x, b.y - 0.08, b.z, 10)); }
    }
    // armoires basses sous l'écran
    const nb = Math.floor(w / 1.7), pas = w / nb;
    for (let i = 0; i < nb; i++) {
      const u = -w / 2 + (i + 0.5) * pas;
      pose(M.mur, pas - 0.1, 0.94, 0.86, u, 0.57, 0.43, 2);
      const a = m.au(u, y + 0.55, 0.88); lot.add(M.ajoure, new THREE.PlaneGeometry(pas - 0.7, 0.5).rotateY(m.ry).translate(a.x, a.y, a.z));
      const t = m.au(u, y + 1.17, 0.48); lot.add(E.vif, new THREE.PlaneGeometry(pas - 0.5, 0.5).rotateX(-Math.PI / 2 + 0.22).rotateY(m.ry).translate(t.x, t.y, t.z));
      for (let l = -3; l <= 3; l++) { const b = m.au(u + l * 0.16, y + 0.95, 0.89); voyant(b.x, b.y, b.z, teinte(), 0.035); }
    }
    pose(M.noir, w + 0.2, 0.12, 0.96, 0, 0.06, 0.48); pose(M.laiton, w + 0.2, 0.07, 0.98, 0, 1.06, 0.49);
    const c = m.au(0, y, 0.5); bloc(c.x, c.z, (w + 0.2) / 2, 0.5, 1.9, -m.ry, true);
  });

  // =============================================================== les baies de calcul (pan 4, derrière le noyau)
  for (const k of [4]) {
    const m = paroi(k), nb = Math.floor((m.L - 4) / 1.55), pas = 1.55, w = nb * pas;
    const pose = (mat, ww, h2, d, u, a, p, tuile) => { const q = m.au(u, y + a, p); lot.add(mat, boite(ww, h2, d, q.x, q.y, q.z, m.ry), tuile); };
    for (let i = 0; i < nb; i++) {
      const u = -w / 2 + (i + 0.5) * pas;
      pose(M.mur, 1.36, 4.4, 0.8, u, 2.3, 0.4, 3);
      for (const s of [-1, 1]) pose(M.laiton, 0.07, 4.5, 0.08, u + s * 0.7, 2.3, 0.82);
      const a = m.au(u, y + 1.05, 0.82); lot.add(M.ajoure, new THREE.PlaneGeometry(1.0, 1.4).rotateY(m.ry).translate(a.x, a.y, a.z));
      for (let l = 0; l < 7; l++) {
        pose(M.noir, 1.12, 0.22, 0.03, u, 2.1 + l * 0.33, 0.815);
        for (let c = 0; c < 6; c++) { const b = m.au(u - 0.44 + c * 0.176, y + 2.1 + l * 0.33, 0.84); if (r() < 0.7) voyant(b.x, b.y, b.z, teinte(), 0.028); }
      }
      pose(E.aqua, 0.9, 0.05, 0.03, u, 4.43, 0.815);
    }
    pose(M.bronze, w + 0.3, 0.2, 0.94, 0, 4.6, 0.47); pose(M.noir, w + 0.2, 0.12, 0.9, 0, 0.06, 0.45);
    const c = m.au(0, y, 0.45); bloc(c.x, c.z, (w + 0.3) / 2, 0.47, 4.7, -m.ry);
  }

  // =============================================================== la hauteur : hautes baies ajourées et nervures
  for (const k of [1, 2, 3, 4, 5, 6, 7]) {
    const m = paroi(k);
    const pose = (mat, ww, h2, d, u, a, p) => { const q = m.au(u, y + a, p); lot.add(mat, boite(ww, h2, d, q.x, q.y, q.z, m.ry)); };
    for (const u of [-0.27 * m.L, 0, 0.27 * m.L]) {
      const q = m.au(u, y + 17.8, 0.08); lot.add(M.ajoure, new THREE.PlaneGeometry(1.8, 8.4).rotateY(m.ry).translate(q.x, q.y, q.z));
      for (const s of [-1, 1]) pose(M.laiton, 0.16, 8.8, 0.18, u + s * 0.98, 17.8, 0.09);
      pose(M.laiton, 2.3, 0.18, 0.2, u, 13.45, 0.1);
      const arc = m.au(u, y + 22, 0.1); lot.add(M.laiton, new THREE.TorusGeometry(0.98, 0.09, 8, 24, Math.PI).rotateY(m.ry).translate(arc.x, arc.y, arc.z));
    }
    for (const u of [-0.4 * m.L, -0.135 * m.L, 0.135 * m.L, 0.4 * m.L]) {
      pose(M.bronze, 0.4, 10, 0.24, u, 18, 0.12); pose(E.aqua, 0.06, 8.6, 0.05, u, 18, 0.25);
      pose(M.bronze, 0.4, h - y - 26, 0.24, u, (h - y + 24) / 2, 0.12); pose(M.ambre, 0.07, h - y - 28, 0.05, u, (h - y + 24) / 2, 0.25);
    }
  }

  // =============================================================== balcons, salle de réunion, tableaux de commande
  balcons({ lot, monde, M, j, y, groupe });
  const salleDeReunion = reunion({ lot, monde, M, j, y, groupe, E, vif: E.vif, voyant, teinte, mobile });
  // de part et d'autre de chaque baie : un synoptique étroit, son bandeau de voyants
  for (const b of BALCONS) {
    const f = pan(b.face, n.ap, EP), ry = Math.atan2(-f.nx, -f.nz);
    for (const s of [-1, 1]) {
      const u = b.u + s * (b.w / 2 + 2.1), au = (du, alt, p) => f.point(u + du, y + alt, p);
      const cadreP = au(0, 3.1, 0.08); lot.add(M.bronze, boite(2.5, 4.4, 0.14, cadreP.x, cadreP.y, cadreP.z, ry));
      const face = au(0, 3.5, 0.17), g = new THREE.PlaneGeometry(2.1, 3.2), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (s > 0 ? 0.5 : 0.08) + uv.getX(i) * 0.34, uv.getY(i) * 0.5);
      lot.add(E.atlas, g.rotateY(ry).translate(face.x, face.y, face.z));
      for (let l = 0; l < 3; l++) for (let c = 0; c < 9; c++) { const v = au(-0.88 + c * 0.22, 1.18 + l * 0.22, 0.18); voyant(v.x, v.y, v.z, teinte(), 0.04); }
      const p = au(0, 0, 0.1); bloc(p.x, p.z, 1.25, 0.12, 5.3, -ry, true);
    }
  }

  // =============================================================== colonnes d'ambre
  for (const [x, z] of [[-15.5, -9], [15.5, -9], [-8.4, 17.3], [8.4, 17.3]]) {
    const H = 4.9, t = cyl(0.3, 0.3, H, x, y + 0.8, z, 20, true), u = t.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 2, u.getY(i) * H / 4);
    lot.add(M.tube, t); lot.add(M.bronze, cyl(0.42, 0.52, 0.8, x, y, z, 16)); lot.add(M.bronze, cyl(0.5, 0.36, 0.45, x, y + 0.8 + H, z, 16));
    for (let a = 1.8; a < H; a += 1.1) { lot.add(M.noir, cyl(0.36, 0.36, 0.17, x, y + a, z, 16)); lot.add(M.laiton, anneau(0.37, 0.02, x, y + a + 0.17, z, 20)); }
    rond(x, z, 0.52, 6.3);
  }

  // =============================================================== le noyau : bandeau défilant, grand cadran des marées
  const ruban = toile(2048, 64, g => {
    g.fillStyle = FONCE; g.fillRect(0, 0, 2048, 64); g.font = '34px Georgia, serif'; g.textBaseline = 'middle';
    g.fillStyle = AQUA; g.fillText('NÉRÉIDE · SALLE DE CONTRÔLE  ◆  MARÉE 2,4 m  ◆  VENT NORD-OUEST 14 nœuds', 30, 34);
    g.fillStyle = AMBRE; g.fillText('◆  CŒUR 72 %  ◆  VANNES FERMÉES  ◆', 1420, 34);
    g.fillStyle = '#b8934f'; g.fillRect(0, 0, 2048, 4); g.fillRect(0, 60, 2048, 4);
  });
  ruban.wrapS = THREE.RepeatWrapping; ruban.repeat.x = 2;
  mobile(new THREE.CylinderGeometry(NOYAU.rMur + 0.05, NOYAU.rMur + 0.05, 0.75, 96, 1, true), ecran(ruban), CX, y + 4.85, CZ);
  for (const a of [4.42, 5.28]) lot.add(M.laiton, anneau(NOYAU.rMur + 0.08, 0.07, CX, y + a, CZ, 96));
  for (const a of [12, 18, 24, 30]) { lot.add(M.laiton, anneau(NOYAU.rMur + 0.1, 0.09, CX, y + a, CZ, 96)); lot.add(E.aqua, anneau(NOYAU.rMur + 0.06, 0.03, CX, y + a - 0.35, CZ, 96)); }
  for (const a of [-2.35, -1.57, -0.65, 0.65, 1.57, 2.35, Math.PI]) {
    lot.add(M.bronze, boite(0.34, h - y - 6.2, 0.08, CX + Math.sin(a) * (NOYAU.rMur + 0.04), y + (h - y + 5.4) / 2, CZ + Math.cos(a) * (NOYAU.rMur + 0.04), a));
    lot.add(M.ambre, boite(0.06, h - y - 8, 0.04, CX + Math.sin(a) * (NOYAU.rMur + 0.1), y + (h - y + 5.4) / 2, CZ + Math.cos(a) * (NOYAU.rMur + 0.1), a));
  }
  const ZC = CZ + NOYAU.rMur + 0.24, YC = y + 8.3;
  lot.add(M.bronze, secteur(NOYAU.rMur, NOYAU.rMur + 0.1, -2.3, 2.3, -0.36, 0.36, CX, YC, CZ));
  lot.add(M.bronze, new THREE.CylinderGeometry(1.86, 1.86, 0.1, 64).rotateX(Math.PI / 2).translate(CX, YC, ZC - 0.08));
  const face = toile(512, 512, g => {
    g.fillStyle = FONCE; g.beginPath(); g.arc(256, 256, 256, 0, TAU); g.fill();
    g.strokeStyle = AQUA; g.lineWidth = 3; for (const R of [238, 176, 96]) { g.beginPath(); g.arc(256, 256, R, 0, TAU); g.stroke(); }
    for (let i = 0; i < 72; i++) { const a = i / 72 * TAU; g.lineWidth = i % 6 ? 2 : 7; g.beginPath(); g.moveTo(256 + Math.cos(a) * (i % 6 ? 222 : 206), 256 + Math.sin(a) * (i % 6 ? 222 : 206)); g.lineTo(256 + Math.cos(a) * 238, 256 + Math.sin(a) * 238); g.stroke(); }
    g.fillStyle = AMBRE; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '36px Georgia, serif';
    ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((s, i) => { const a = i / 12 * TAU - Math.PI / 2; g.fillText(s, 256 + Math.cos(a) * 180, 256 + Math.sin(a) * 180); });
    g.fillStyle = AQUA; g.font = '26px Georgia, serif'; g.fillText('PLEINE MER', 256, 128); g.fillText('BASSE MER', 256, 390);
  });
  lot.add(ecran(face, 0.85), new THREE.CircleGeometry(1.68, 64).translate(CX, YC, ZC - 0.02));
  lot.add(M.laiton, new THREE.TorusGeometry(1.76, 0.13, 10, 72).translate(CX, YC, ZC - 0.04));
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; lot.add(M.laiton, new THREE.ConeGeometry(0.1, i % 2 ? 0.22 : 0.42, 4).translate(0, 2.0, 0).rotateZ(a).translate(CX, YC, ZC - 0.08)); }
  const aiguille = (L, w, mat, dz) => mobile(fusion([boite(w, L, 0.03, 0, L / 2 - 0.15, 0), new THREE.ConeGeometry(w * 1.4, 0.24, 4).translate(0, L - 0.08, 0)]), mat, CX, YC, ZC + dz);
  const petite = aiguille(1.0, 0.11, M.ambre, 0.04), grande = aiguille(1.5, 0.06, M.laiton, 0.08);
  lot.add(M.laiton, new THREE.SphereGeometry(0.13, 12, 8).translate(CX, YC, ZC + 0.08));

  // =============================================================== l'orrerie des marées, pendue au-dessus de la table
  const YO = y + 19;
  const globe = toile(512, 256, g => {
    const rg = rng(8); g.fillStyle = '#062630'; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 46; i++) { const x = rg() * 512, v = 40 + rg() * 176; g.fillStyle = rg() < 0.25 ? '#c98a3a' : '#2a9a96'; for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(x + (rg() - 0.5) * 30, v + (rg() - 0.5) * 20, 3 + rg() * 11, 2 + rg() * 6, rg() * 3, 0, TAU); g.fill(); } }
    g.strokeStyle = 'rgba(150,255,240,.6)'; g.lineWidth = 1.5;
    for (let x = 0; x <= 512; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
    for (let v = 32; v < 256; v += 32) { g.beginPath(); g.moveTo(0, v); g.lineTo(512, v); g.stroke(); }
  });
  const planete = mobile(new THREE.SphereGeometry(1.35, 40, 24), ecran(globe, 0.8), 0, YO, TZ);
  lot.add(M.laiton, anneau(1.5, 0.05, 0, YO, TZ, 64));
  lot.add(M.laiton, cyl(0.07, 0.07, 4.25, 0, YO + 1.3, TZ, 10)); lot.add(M.bronze, cyl(0.35, 0.18, 0.4, 0, YO + 1.25, TZ, 16));
  const orbites = [[2.4, 0.42, 0.22, 0.3, E.aqua], [3.25, -0.28, -0.15, 0.22, M.ambre], [4.15, 0.18, 0.09, 0.38, M.blanc]].map(([R, penche, v, lune, mat], k, liste) => {
    const g = new THREE.Group(); g.position.set(0, YO, TZ); groupe.add(g);
    const plan = new THREE.Group(); plan.rotation.x = penche; g.add(plan);
    const l = [new THREE.TorusGeometry(R, 0.07, 8, 96).rotateX(Math.PI / 2)];
    for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; l.push(boite(0.05, 0.2, 0.05, Math.sin(a) * R, 0, Math.cos(a) * R, a)); }
    const dedansR = k ? liste[k - 1][0] : 1.3;      // bras jusqu'à l'anneau précédent, dans l'axe de bascule
    for (const s of [-1, 1]) l.push(boite(R - dedansR, 0.06, 0.06, s * (R + dedansR) / 2, 0, 0));
    mobile(fusion(l), M.laiton, 0, 0, 0, plan);
    const porteur = new THREE.Group(); plan.add(porteur);
    mobile(new THREE.SphereGeometry(lune, 20, 12), mat, R, 0, 0, porteur);
    return { g, porteur, v };
  });
  const YK = y + 24.6;
  lot.add(M.bronze, anneau(4.8, 0.2, 0, YK, TZ, 96)); lot.add(M.laiton, anneau(4.8, 0.06, 0, YK + 0.22, TZ, 96)); lot.add(M.ambre, anneau(4.55, 0.04, 0, YK - 0.1, TZ, 96));
  lot.add(M.bronze, cyl(0.6, 0.4, 0.35, 0, YK - 0.2, TZ, 16));
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU, au = (R, alt) => V(Math.sin(a) * R, alt, TZ + Math.cos(a) * R);
    lot.add(M.bronze, tige(au(0.5, YK), au(4.8, YK), 0.16));
    lot.add(M.laiton, tige(au(4.8, YK), au(4.8, h), 0.09, 8));
    lot.add(M.blanc, new THREE.SphereGeometry(0.12, 10, 8).translate(...au(4.8, YK - 0.3).toArray()));
  }

  // =============================================================== animation
  const lampions = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), voyants.length);
  lampions.frustumCulled = false; groupe.add(lampions);
  const o = new THREE.Object3D(), couleur = new THREE.Color();
  voyants.forEach((v, i) => { o.position.set(v.x, v.y, v.z); o.scale.setScalar(v.taille); o.updateMatrix(); lampions.setMatrixAt(i, o.matrix); lampions.setColorAt(i, couleur.set(v.couleur)); });
  let clin = -1, image = -1;

  function animer(t) {
    salleDeReunion(t);
    holo.rotation.y = t * 0.06;
    balayeur.rotation.y = t * 0.9;
    const m = (t * 0.28) % 1; onde.position.y = y + 1.32 + m * 1.75; onde.material.opacity = 0.65 * (1 - m);
    matHolo.opacity = 0.105 + 0.018 * Math.sin(t * 5.3) * Math.sin(t * 1.7);
    repere.rotation.y = t * 1.6;
    planete.rotation.y = t * 0.12;
    for (const b of orbites) { b.g.rotation.y = t * 0.08; b.porteur.rotation.y = t * b.v * 2.4; }
    for (const [i, b] of barres.entries()) b.rotation.z = Math.sin(t * 0.33 + i * 2) * 0.7;
    petite.rotation.z = -t * 0.02 - 1.1; grande.rotation.z = -t * 0.24;
    ruban.offset.x = (t * 0.018) % 1;
    const im = Math.floor(t * 8);
    if (im !== image) { image = im; peindreVif(gVif, t); texVif.needsUpdate = true; }
    const tic = Math.floor(t * 4);
    if (tic !== clin) {
      clin = tic;
      voyants.forEach((v, i) => lampions.setColorAt(i, couleur.set(v.couleur).multiplyScalar(Math.sin(t * v.f + v.ph) > -0.25 ? 1.2 : 0.12)));
      lampions.instanceColor.needsUpdate = true;
    }
  }
  animer(0);
  return animer;
}
