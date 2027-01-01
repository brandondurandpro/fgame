// La flèche : UN SEUL profil pour la coque vue de la ville et les murs vus du dedans. Vitraux compris.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../src/util.js';
import { profil, S } from './formes.js';

export const EP = 3;                       // épaisseur des murs
export const VERRE = 1.5;                  // retrait du verre derrière la façade
export const NOYAU = { x: 0, z: -10, rMur: 5.7, rEsc: 5.4, rMin: 2.6, rCage: 2.3, porte: 1.3, porteCab: 1.0 };
const ECART = [0, 0, 0, 1, 2, 1, 3, 0];    // chaque pan a son recul propre : la tour n'est pas symétrique

// y : plancher ; salle : hauteur sous plafond ; ap : distance de l'axe à la façade ; les niveaux tombent sur des multiples de 12 m
// `id` désigne le niveau partout ailleurs (décor, thème, vitraux) : on peut en intercaler sans renuméroter
export const NIVEAUX = [
  { id: 'hall', nom: 'Hall d’accueil', y: 47, salle: 10, ap: 31 },
  { id: 'anneau', nom: 'Salle de l’anneau', y: 59, salle: 11, ap: 31 },
  { id: 'machines', nom: 'Salle des machines', y: 71, salle: 23, ap: 31 },
  { id: 'bibliotheque', nom: 'Bibliothèque', y: 95, salle: 35, ap: 28 },
  { id: 'jardin', nom: 'Jardin intérieur', y: 131, salle: 35, ap: 28 },
  { id: 'quartiers', nom: 'Quartiers', y: 167, salle: 23, ap: 28 },
  { id: 'nef', nom: 'Nef des vitraux', y: 191, salle: 71, ap: 26 },
  { id: 'controle', nom: 'Salle de contrôle', y: 263, salle: 35, ap: 23 },
  { id: 'belvedere', nom: 'Belvédère', y: 299, salle: 12, ap: 24.5 },     // en encorbellement : on voit la cité à ses pieds
];
export const indice = id => NIVEAUX.findIndex(n => n.id === id);
export const SOMMET = 311;
export const hautDe = j => (NIVEAUX[j + 1]?.y ?? SOMMET);

// --- polygone : huit pans, le pan k regarde l'azimut k × 45° (0 : vers le spectateur) ---
export const NORMALE = Array.from({ length: 8 }, (_, k) => [Math.sin(k * Math.PI / 4), Math.cos(k * Math.PI / 4)]);
export const distances = (ap, retrait = 0) => ECART.map(e => ap + e - retrait);
export function polygone(ap, retrait = 0) {
  const d = distances(ap, retrait);
  return NORMALE.map(([ax, az], k) => {
    const [bx, bz] = NORMALE[(k + 1) % 8], det = ax * bz - az * bx;
    return [(d[k] * bz - az * d[(k + 1) % 8]) / det, (ax * d[(k + 1) % 8] - d[k] * bx) / det];   // sommet entre les pans k et k+1
  });
}
/** Repère du pan k : u court vers la droite pour qui regarde la façade de l'extérieur. */
export function pan(k, ap, retrait = 0) {
  const [nx, nz] = NORMALE[k], tx = nz, tz = -nx, d = distances(ap, retrait)[k], P = polygone(ap, retrait);
  const u = [P[(k + 7) % 8], P[k]].map(([x, z]) => x * tx + z * tz).sort((a, b) => a - b);
  return { nx, nz, tx, tz, d, u0: u[0], u1: u[1], point: (pu, y, prof = 0) => new THREE.Vector3(nx * (d - prof) + tx * pu, y, nz * (d - prof) + tz * pu) };
}

// --- vitraux : pan, centre en u, bas, haut, largeur, style ---
export const VITRAUX = [
  { face: 0, u: 0, y0: 194, y1: 252, w: 16.5, style: 'maree' },
  { face: 1, u: 0, y0: 198, y1: 240, w: 11, style: 'braise' },
  { face: 7, u: 0, y0: 194, y1: 228, w: 11, style: 'algue' },
  { face: 3, u: 0, y0: 200, y1: 236, w: 10, style: 'braise' },
  { face: 0, u: 0, y0: 270, y1: 292, w: 15, style: 'rose', forme: 'rose' },
  { face: 1, u: 0, y0: 137, y1: 161, w: 11, style: 'algue' },
  { face: 1, u: 0, y0: 48.2, y1: 56, w: 6, style: 'aube' },
  { face: 7, u: 0, y0: 48.2, y1: 56, w: 6, style: 'aube' },
];

// les centres sont donnés par rapport au milieu du pan ; `niveau` est la salle où le vitrail commence
for (const v of VITRAUX) {
  v.niveau = NIVEAUX.reduce((j, n, i) => n.y <= v.y0 ? i : j, 0);
  const f = pan(v.face, NIVEAUX[v.niveau].ap); v.u += (f.u0 + f.u1) / 2;
}

// --- les balcons de la salle de contrôle : deux baies dans les pans qui encadrent la rosace ---
// w, haut, biais : la baie (coins hauts coupés) ; large, prof : le plateau en avant de la façade
export const BALCONS = [1, 7].map(face => {
  const { y, ap } = NIVEAUX[indice('controle')], f = pan(face, ap);
  return { face, y, ap, u: (f.u0 + f.u1) / 2, w: 9, haut: 6.4, biais: 1.4, large: 13, prof: 4.5 };
});
/** Contour de la baie dans le plan (u, y), de gauche à droite, pied compris. */
export const baie = b => [[-b.w / 2, 0], [-b.w / 2, b.haut - b.biais], [-b.w / 2 + b.biais, b.haut], [b.w / 2 - b.biais, b.haut], [b.w / 2, b.haut - b.biais], [b.w / 2, 0]].map(([u, y]) => [b.u + u, b.y + y]);

/** Contour d'un vitrail dans le plan (u, y) : lancette à arc brisé ou rosace. */
export function contour(v) {
  if (v.forme === 'rose') { const cy = (v.y0 + v.y1) / 2, R = v.w / 2, Ry = (v.y1 - v.y0) / 2; return Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2; return [v.u + Math.cos(a) * R, cy + Math.sin(a) * Ry]; }); }
  const a = v.u - v.w / 2, b = v.u + v.w / 2, naissance = v.y1 - v.w * 0.8, pts = [[a, v.y0], [b, v.y0]];
  const arc = (x0, x1, y0, y1, cx, cy) => { for (let i = 0; i <= 6; i++) { const t = i / 6, s = 1 - t; pts.push([s * s * x0 + 2 * s * t * cx + t * t * x1, s * s * y0 + 2 * s * t * cy + t * t * y1]); } };
  arc(b, v.u, naissance, v.y1, b, naissance + v.w * 0.52);
  pts.pop(); arc(v.u, a, v.y1, naissance, a, naissance + v.w * 0.52);
  return pts;
}

// --- dessin des vitraux (motifs originaux) : grandes plages de couleur cernées de plomb ---
function peindre(style, ratio, graine) {
  const W = 384, H = Math.min(1536, Math.round(W * ratio)), c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), r = rng(graine);
  const teinte = (h, s, l) => `hsl(${h + (r() - 0.5) * 14},${s}%,${l + (r() - 0.5) * 12}%)`;
  const plomb = (e = 6) => { g.strokeStyle = '#0d0a08'; g.lineWidth = e; g.lineJoin = 'round'; g.stroke(); };
  const forme = (trace, couleur, e) => { g.beginPath(); trace(); g.fillStyle = couleur; g.fill(); plomb(e); };
  const disque = (x, y, R, couleur, e) => forme(() => g.arc(x, y, R, 0, 7), couleur, e);
  /** Fond en carreaux irréguliers. */
  const fond = (h, s, l, nx = 4) => {
    const pas = W / nx, ny = Math.ceil(H / pas), P = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) P.push([i * pas + (i % nx ? (r() - 0.5) * pas * 0.6 : 0), j * pas + (j % ny ? (r() - 0.5) * pas * 0.6 : 0)]);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const q = [P[j * (nx + 1) + i], P[j * (nx + 1) + i + 1], P[(j + 1) * (nx + 1) + i + 1], P[(j + 1) * (nx + 1) + i]];
      forme(() => { q.forEach((p, k) => k ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); }, teinte(h, s, l), 5);
    }
  };
  if (style === 'maree') {               // la marée : houles empilées sous un grand astre d'ambre
    fond(212, 85, 44);
    for (let b = 0; b < 6; b++) { const y = H * (0.46 + b * 0.1); forme(() => { g.moveTo(-20, y); for (let x = -20; x <= W + 20; x += 8) g.lineTo(x, y + Math.sin(x / 47 + b * 1.7) * 30); g.lineTo(W + 20, H + 20); g.lineTo(-20, H + 20); }, teinte([188, 220, 176, 232, 196, 214][b], 80, [46, 34, 40, 30, 36, 24][b]), 8); }
    const cx = W / 2, cy = H * 0.24;
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; forme(() => { g.moveTo(cx + Math.cos(a - 0.13) * 92, cy + Math.sin(a - 0.13) * 92); g.lineTo(cx + Math.cos(a) * 186, cy + Math.sin(a) * 186); g.lineTo(cx + Math.cos(a + 0.13) * 92, cy + Math.sin(a + 0.13) * 92); }, teinte(i % 2 ? 36 : 18, 92, 52), 6); }
    disque(cx, cy, 104, teinte(42, 96, 58), 9); disque(cx, cy, 58, teinte(50, 100, 72), 7);
    for (let i = 0; i < 3; i++) { const x = W * (0.25 + i * 0.25), y = H * (0.44 - (i === 1 ? 0.04 : 0)); forme(() => { g.moveTo(x, y - 46); g.bezierCurveTo(x + 36, y, x + 26, y + 28, x, y + 28); g.bezierCurveTo(x - 26, y + 28, x - 36, y, x, y - 46); }, teinte(192, 90, 70), 6); }
  } else if (style === 'braise') {       // chaîne de losanges incandescents
    fond(352, 78, 34, 3);
    for (let i = 0, y = 90; y < H; i++, y += 210) {
      for (const [k, h, l] of [[1, 286, 38], [0.7, 8, 50], [0.4, 40, 60]]) forme(() => { g.moveTo(W / 2, y - 125 * k); g.lineTo(W / 2 + 170 * k, y); g.lineTo(W / 2, y + 125 * k); g.lineTo(W / 2 - 170 * k, y); g.closePath(); }, teinte(h, 85, l), 7);
      disque(38, y + 105, 30, teinte(28, 95, 55)); disque(W - 38, y + 105, 30, teinte(28, 95, 55));
    }
  } else if (style === 'algue') {        // longues feuilles montantes et bulles d'or
    fond(168, 70, 30, 3);
    for (let i = 0; i < 9; i++) {
      const x = W * (0.12 + r() * 0.76), y = H - (i / 9) * H * 0.82 + 40, s = r() < 0.5 ? -1 : 1, l = 220 + r() * 150;
      forme(() => { g.moveTo(x, y); g.bezierCurveTo(x + s * 130, y - l * 0.3, x - s * 20, y - l * 0.65, x + s * 40, y - l); g.bezierCurveTo(x - s * 90, y - l * 0.6, x + s * 40, y - l * 0.3, x, y); }, teinte([96, 140, 74][i % 3], 72, 44), 8);
    }
    for (let i = 0; i < 14; i++) disque(30 + r() * (W - 60), 40 + r() * (H - 80), 12 + r() * 26, teinte(44, 95, 58));
  } else if (style === 'rose') {         // rosace à douze pétales
    fond(226, 80, 30, 5);
    const cx = W / 2, cy = H / 2, R = W / 2 - 8;
    disque(cx, cy, R, teinte(228, 82, 34), 10);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; forme(() => { g.moveTo(cx, cy); g.quadraticCurveTo(cx + Math.cos(a - 0.36) * R * 0.9, cy + Math.sin(a - 0.36) * R * 0.9, cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.95); g.quadraticCurveTo(cx + Math.cos(a + 0.36) * R * 0.9, cy + Math.sin(a + 0.36) * R * 0.9, cx, cy); }, teinte(i % 2 ? 44 : 350, 90, i % 2 ? 56 : 44), 7); }
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2; disque(cx + Math.cos(a) * R * 0.76, cy + Math.sin(a) * R * 0.76, 19, teinte(186, 85, 55), 5); }
    disque(cx, cy, R * 0.34, teinte(40, 96, 58), 9); disque(cx, cy, R * 0.15, teinte(192, 90, 70), 7);
  } else {                               // aube : éventail d'ambre et de vert d'eau
    fond(180, 55, 30, 3);
    for (let k = 7; k > 0; k--) forme(() => { g.moveTo(W / 2, H); g.arc(W / 2, H, k * H / 7.6, Math.PI, Math.PI * 2); g.closePath(); }, teinte(k % 2 ? 38 : 172, 82, k % 2 ? 54 : 38), 8);
    for (let i = 1; i < 7; i++) { const a = Math.PI + i / 7 * Math.PI; g.beginPath(); g.moveTo(W / 2, H); g.lineTo(W / 2 + Math.cos(a) * H, H + Math.sin(a) * H); plomb(6); }
  }
  g.strokeStyle = '#0d0a08'; g.lineWidth = 14; g.strokeRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** Les textures des vitraux, partagées par les deux scènes. */
export function texturesVitraux() {
  return VITRAUX.map((v, i) => peindre(v.style, v.forme === 'rose' ? 1 : (v.y1 - v.y0) / v.w, 400 + i));
}

// ---------------------------------------------------------------- géométrie
const ligne = (pos, uv, a, b, c, ua, ub, uc) => { pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); uv?.push(...ua, ...ub, ...uc); };
function geometrie(pos, uv) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals(); return g;
}
const aire = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);

/** Surface plane d'un pan entre y0 et y1, percée des contours donnés ; `dedans` retourne la face. */
function paroi(pos, f, y0, y1, trous, dedans, portes = []) {
  // les baies ouvertes jusqu'au sol entaillent le bord du bas (ce ne sont pas des trous)
  const bord = [[f.u0, y0], ...portes.flat(), [f.u1, y0], [f.u1, y1], [f.u0, y1]].map(([u, y]) => new THREE.Vector2(u, y));
  const T = trous.map(t => t.map(([u, y]) => new THREE.Vector2(u, y))), tout = [...bord, ...T.flat()];
  for (const tri of THREE.ShapeUtils.triangulateShape(bord.slice(), T.map(t => t.slice()))) {
    let [i, j, k] = tri;
    if ((aire(tout[i], tout[j], tout[k]) > 0) === !!dedans) [j, k] = [k, j];
    ligne(pos, null, ...[i, j, k].map(n => f.point(tout[n].x, tout[n].y)));
  }
}

/** Les murs d'une tranche (y0..y1) vus de dehors, ou de dedans (en retrait de l'épaisseur). */
export function murs(y0, y1, ap, dedans, trous = VITRAUX) {
  const pos = [];
  for (let k = 0; k < 8; k++) paroi(pos, pan(k, ap, dedans ? EP : 0), y0, y1, trous.filter(v => v.face === k && v.y0 >= y0 && v.y1 <= y1).map(contour), dedans,
    BALCONS.filter(b => b.face === k && b.y === y0 && b.ap === ap).map(baie));
  return geometrie(pos);
}

/** Embrasures : de la façade au verre, et du verre au mur intérieur. */
export function embrasures(v, dedans) {
  const pos = [], niv = NIVEAUX[v.niveau], f = pan(v.face, niv.ap), pts = contour(v);
  const [d0, d1] = dedans ? [VERRE, EP] : [0, VERRE];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length], a = f.point(p[0], p[1], d0), b = f.point(q[0], q[1], d0), c = f.point(q[0], q[1], d1), d = f.point(p[0], p[1], d1);
    ligne(pos, null, a, b, c); ligne(pos, null, a, c, d);
  });
  return geometrie(pos);
}

/** Un balcon en pièces détachées, le même vu du dedans et de la ville : plateau, tableaux de la baie, encadrement, garde-corps. */
export function balcon(b) {
  const f = pan(b.face, b.ap), ry = Math.atan2(f.nx, f.nz);
  // prof compte vers l'intérieur à partir de la façade
  const bloc = (u0, u1, y0, y1, p0, p1) => { const c = f.point(b.u + (u0 + u1) / 2, b.y + (y0 + y1) / 2, (p0 + p1) / 2); return new THREE.BoxGeometry(u1 - u0, y1 - y0, Math.abs(p1 - p0)).rotateY(ry).translate(c.x, c.y, c.z); };
  const L = b.large / 2, W = b.w / 2;
  const plateau = [bloc(-W, W, -0.4, 0, 0, EP), bloc(-L, L, -0.5, 0, -b.prof, 0)];
  const consoles = [-L + 0.6, -W / 2, W / 2, L - 0.6].map(u => bloc(u - 0.25, u + 0.25, -1.3, -0.5, -b.prof * 0.75, 0));
  // tableaux et voussure de la baie, à travers l'épaisseur du mur
  const pos = [], pts = baie(b);
  pts.slice(0, -1).forEach((p, i) => {
    const q = pts[i + 1], A = f.point(p[0], p[1], 0), B = f.point(q[0], q[1], 0), C = f.point(q[0], q[1], EP), D = f.point(p[0], p[1], EP);
    ligne(pos, null, A, B, C); ligne(pos, null, A, C, D);
  });
  const tableaux = geometrie(pos);
  const forme = new THREE.Shape([...pts.map(([u, y]) => [u - b.u, y - b.y]), [L, 0], [L, b.haut + 1.2], [-L, b.haut + 1.2], [-L, 0]].map(p => new THREE.Vector2(...p)));
  const o = f.point(b.u, b.y, 0);
  const encadrement = new THREE.ExtrudeGeometry(forme, { depth: 0.12, bevelEnabled: false }).rotateY(ry).translate(o.x, o.y, o.z);
  const liseres = pts.slice(0, -1).map((p, i) => {
    const q = pts[i + 1], du = q[0] - p[0], dy = q[1] - p[1], m = f.point((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, -0.14);
    return new THREE.BoxGeometry(Math.hypot(du, dy), 0.08, 0.06).rotateZ(Math.atan2(dy, du)).rotateY(ry).translate(m.x, m.y, m.z);
  });
  // garde-corps sur les trois bords libres : montants, main courante et panneaux de verre
  const montants = [], rampes = [], verres = [], bord = -b.prof + 0.15, cote = L - 0.15;
  for (const [a, c] of [[[-cote, -0.15], [-cote, bord]], [[-cote, bord], [cote, bord]], [[cote, bord], [cote, -0.15]]]) {
    const long = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.round(long / 1.5), travers = a[1] === c[1];
    for (let i = 0; i <= n; i++) { const u = a[0] + (c[0] - a[0]) * i / n, p = a[1] + (c[1] - a[1]) * i / n; montants.push(bloc(u - 0.05, u + 0.05, 0, 1.15, p - 0.05, p + 0.05)); }
    const u0 = Math.min(a[0], c[0]), u1 = Math.max(a[0], c[0]), p0 = Math.min(a[1], c[1]), p1 = Math.max(a[1], c[1]), e = travers ? [0, 0.045] : [0.045, 0];
    rampes.push(bloc(u0 - e[0], u1 + e[0], 1.1, 1.16, p0 - e[1], p1 + e[1]), bloc(u0 - e[0] / 2, u1 + e[0] / 2, 0.08, 0.14, p0 - e[1] / 2, p1 + e[1] / 2));
    verres.push(travers ? bloc(u0, u1, 0.16, 1.08, p0, p0 + 0.02) : bloc(u0, u0 + 0.02, 0.16, 1.08, p0, p1));
  }
  const m = l => mergeGeometries(l.map(g => g.index ? g.toNonIndexed() : g));
  // fond sombre de la baie : vu en survol seulement, pour ne pas voir à travers la tour
  const fond = bloc(-W, W, 0, b.haut, EP + 0.05, EP + 0.15);
  return { plateau: m(plateau), consoles: m(consoles), tableaux, encadrement, liseres: m(liseres), montants: m(montants), rampes: m(rampes), verre: m(verres), fond, bloc, ry, point: (u, y, prof) => f.point(b.u + u, b.y + y, prof) };
}

/** Le verre d'un vitrail (un seul plan, vu des deux côtés) et ses meneaux de pierre et de bronze. */
export function verre(v) {
  const niv = NIVEAUX[v.niveau], f = pan(v.face, niv.ap), pts = contour(v).map(([u, y]) => new THREE.Vector2(u, y)), pos = [], uv = [];
  const u0 = v.u - v.w / 2, coord = p => [(p.x - u0) / v.w, (p.y - v.y0) / (v.y1 - v.y0)];
  for (const tri of THREE.ShapeUtils.triangulateShape(pts.slice(), [])) {
    let [i, j, k] = tri; if (aire(pts[i], pts[j], pts[k]) < 0) [j, k] = [k, j];
    ligne(pos, uv, ...[i, j, k].map(n => f.point(pts[n].x, pts[n].y, VERRE)), ...[i, j, k].map(n => coord(pts[n])));
  }
  return geometrie(pos, uv);
}
export function meneaux(v, profondeur = 0) {
  const niv = NIVEAUX[v.niveau], f = pan(v.face, niv.ap), out = [], ry = Math.atan2(f.nx, f.nz);
  const barre = (u, y, w, h) => { const p = f.point(u, y, VERRE); out.push(new THREE.BoxGeometry(w, h, 0.5).rotateY(ry).translate(p.x, p.y, p.z)); };
  const e = v.w > 8 ? 0.34 : 0.2;
  if (v.forme === 'rose') { for (const a of [0, Math.PI / 2]) { const p = f.point(v.u, (v.y0 + v.y1) / 2, VERRE); out.push(new THREE.BoxGeometry(v.w, e, 0.5).rotateZ(a + Math.PI / 4).rotateY(ry).translate(p.x, p.y, p.z)); } }
  else {
    const naissance = v.y1 - v.w * 0.8;
    for (const u of v.w > 14 ? [-v.w / 6, v.w / 6] : [0]) barre(v.u + u, (v.y0 + naissance) / 2, e, naissance - v.y0);
    for (let y = v.y0 + (v.w > 8 ? 9 : 2.6); y <= naissance + 0.1; y += v.w > 8 ? 9 : 2.6) barre(v.u, y, v.w, e);
  }
  // cadre : il suit le contour
  const pts = contour(v);
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], du = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(du, dy); const m = f.point((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, profondeur); out.push(new THREE.BoxGeometry(L + 0.5, e * 2.4, 0.9).rotateZ(Math.atan2(dy, du)).rotateY(ry).translate(m.x, m.y, m.z)); });
  return mergeGeometries(out);
}

/** Tranches extérieures : les niveaux de même emprise sont fusionnés. */
export const TRANCHES = NIVEAUX.reduce((l, n, j) => {
  const dernier = l.at(-1);
  if (dernier && dernier.ap === n.ap) dernier.y1 = hautDe(j); else l.push({ y0: j ? n.y : 46, y1: hautDe(j), ap: n.ap });
  return l;
}, []);

const prisme = (ap, y0, y1, retrait = 0, sommet = ap, glisse = [0, 0]) => {
  const pos = [], A = polygone(ap, retrait), B = polygone(sommet, retrait).map(([x, z]) => [x + glisse[0], z + glisse[1]]), V = (p, y) => new THREE.Vector3(p[0], y, p[1]);
  for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; ligne(pos, null, V(A[i], y0), V(A[j], y0), V(B[j], y1)); ligne(pos, null, V(A[i], y0), V(B[j], y1), V(B[i], y1)); }
  for (let i = 1; i < 7; i++) { ligne(pos, null, V(B[0], y1), V(B[i], y1), V(B[i + 1], y1)); ligne(pos, null, V(A[0], y0), V(A[i + 1], y0), V(A[i], y0)); }
  return geometrie(pos);
};

/** Volumes accolés : ils font la silhouette asymétrique et restent hors des murs habités. */
function annexes() {
  const plein = [], sombre = [], clair = [];
  // à l'ouest, une seconde tour trapue qui porte un grand pavillon rond en porte-à-faux
  plein.push(profil([S(46, 28, { d: 24, x: -50, z: -6 }), S(150, 23, { d: 20, x: -49, z: -6 })]), profil([S(150, 18, { d: 16, x: -47, z: -6 }), S(232, 13, { d: 12, x: -46, z: -6 })]));
  clair.push(profil([S(148, 27, { d: 23, x: -49, z: -6 }), S(153, 27, { d: 23, x: -49, z: -6 })]));
  const P = (y, w) => S(y, w, { x: -49, z: -6, n: 16 });
  plein.push(profil([P(224, 6), P(246, 36), P(270, 36), P(276, 27)])); sombre.push(profil([P(276, 27), P(296, 11), P(346, 0.6)]));
  clair.push(profil([P(244, 39), P(248, 39)]), profil([P(268, 39), P(272, 39)]));
  // à l'est, une tourelle basse à collerettes…
  const T = (y, w) => S(y, w, { x: 39, z: 3, n: 16 });
  plein.push(profil([T(46, 17), T(140, 14), T(158, 10)]), profil([T(158, 6), T(178, 1.5)]));
  clair.push(profil([T(98, 20), T(101, 20)]), profil([T(138, 18), T(142, 18)]));
  // … et une longue voile arrière qui s'évase vers le haut et dépasse le toit
  sombre.push(profil([S(46, 14, { d: 22, x: 39, z: -24 }), S(190, 12, { d: 18, x: 38, z: -22 }), S(300, 9, { d: 11, x: 46, z: -20 }), S(384, 0.6, { x: 55, z: -18 })]));
  return { plein, sombre, clair };
}

/** La coque vue de la ville. Renvoie les meshes, la lueur des vitraux et un volume plein témoin. */
export function coque(M, textures) {
  const groupe = new THREE.Group(); groupe.name = 'fleche';
  const ajoute = (geo, mat, ombre = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = ombre; m.receiveShadow = ombre; groupe.add(m); return m; };
  const F = M.facades.fleche, clair = F.clone(); clair.color.set(0xc6d2de); clair.onBeforeCompile = F.onBeforeCompile; clair.customProgramCacheKey = F.customProgramCacheKey;
  const sombre = clair.clone(); sombre.color.set(0x7a889a); sombre.onBeforeCompile = F.onBeforeCompile; sombre.customProgramCacheKey = F.customProgramCacheKey;
  const parois = [], bandeaux = [], temoins = [];
  for (const t of TRANCHES) {
    // le belvédère est une loggia ouverte : ni murs ni vitres, seulement les poteaux d'angle
    if (t.y1 !== SOMMET) parois.push(murs(t.y0, t.y1, t.ap, false));
    if (t.y1 !== NIVEAUX.at(-1).y && t.y1 !== SOMMET) parois.push(couvercle(t.ap, t.y1));   // le belvédère a son plancher, la couronne son fond
    const depasse = t.y1 === NIVEAUX.at(-1).y ? 0 : 1.6;   // rien ne doit percer le plancher du belvédère
    for (const [x, z] of polygone(t.ap)) bandeaux.push(new THREE.BoxGeometry(1.5, t.y1 - t.y0 + depasse, 1.5).rotateY(Math.atan2(x, z)).translate(x, (t.y0 + t.y1 + depasse) / 2, z));
    temoins.push(prisme(t.ap, t.y0, t.y1));
  }
  ajoute(mergeGeometries(parois), F);
  ajoute(mergeGeometries(bandeaux), sombre);
  // corniches aux retraits, sans jamais couper un vitrail
  const corniches = [];
  for (const t of TRANCHES.slice(0, -2)) for (let k = 0; k < 8; k++) {
    if (BALCONS.some(b => b.face === k && b.y === t.y1)) continue;   // elle dépasserait au milieu du balcon
    const f = pan(k, t.ap), p = f.point((f.u0 + f.u1) / 2, t.y1 + 0.4, -0.4); corniches.push(new THREE.BoxGeometry(f.u1 - f.u0 + 0.8, 1.6, 1.6).rotateY(Math.atan2(f.nx, f.nz)).translate(p.x, p.y, p.z));
  }
  ajoute(mergeGeometries(corniches), clair);
  const A = annexes();
  ajoute(mergeGeometries(A.plein), F); ajoute(mergeGeometries(A.sombre), sombre); ajoute(mergeGeometries(A.clair), clair);

  // couronne décalée, cornes inégales, antenne hors d'axe
  ajoute(prisme(25.5, SOMMET, SOMMET + 4, 0, 23), clair);
  ajoute(prisme(17, SOMMET + 4, SOMMET + 30, 0, 5, [-5, 3]), sombre);
  ajoute(mergeGeometries([
    profil([S(311, 7, { d: 5, x: 19, z: 10 }), S(356, 3, { d: 3, x: 23, z: 12 }), S(372, 0.4, { x: 24, z: 12 })]),
    profil([S(311, 8, { d: 6, x: -21, z: 8 }), S(372, 3, { d: 3, x: -25, z: 9 }), S(404, 0.4, { x: -26, z: 9 })]),
    profil([S(311, 5, { d: 4, x: 3, z: -21 }), S(344, 0.4, { x: 4, z: -24 })]),
    profil([S(336, 9, { x: -5, z: 3 }), S(362, 5, { x: -6, z: 4 }), S(366, 8, { x: -6, z: 4 }), S(372, 2, { x: -6, z: 4 })]),
    profil([S(372, 2.6, { x: -6, z: 4 }), S(452, 0.5, { x: -6, z: 4 })]),
  ]), clair);
  const feu = new THREE.MeshStandardMaterial({ color: 0x15232c, emissive: 0x9fe4ff, emissiveIntensity: 1.6 });
  const halo = new THREE.TorusGeometry(11, 0.5, 6, 32).rotateX(Math.PI / 2).rotateZ(0.16).translate(-6, 356, 4).toNonIndexed(); halo.deleteAttribute('uv');
  ajoute(mergeGeometries([profil([S(362.5, 8.6, { x: -6, z: 4 }), S(365.5, 8.6, { x: -6, z: 4 })]), halo]), feu, false);

  // le plancher du belvédère et le noyau qui le traverse
  const n7 = NIVEAUX.at(-1);
  ajoute(couvercle(n7.ap, n7.y), new THREE.MeshStandardMaterial({ color: 0x4a3826, roughness: 0.4, metalness: 0.6, side: THREE.DoubleSide }), false);
  const noyau = new THREE.CylinderGeometry(NOYAU.rMur, NOYAU.rMur, SOMMET - n7.y, 24, 1, true).translate(NOYAU.x, (SOMMET + n7.y) / 2, NOYAU.z);
  ajoute(noyau, new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 0.5, metalness: 0.6 }), false);
  // bandeau de toiture au-dessus de la loggia
  const linteaux = [];
  for (let k = 0; k < 8; k++) for (const [alt, hh] of [[SOMMET - 0.9, 1.8], [n7.y - 0.75, 1.4]]) { const f = pan(k, n7.ap), p = f.point((f.u0 + f.u1) / 2, alt, 0.3); linteaux.push(new THREE.BoxGeometry(f.u1 - f.u0, hh, 0.8).rotateY(Math.atan2(f.nx, f.nz)).translate(p.x, p.y, p.z)); }
  ajoute(mergeGeometries(linteaux), sombre);
  // garde-corps vu de la ville ; calque 2 : à pied c'est celui de l'intérieur qu'on voit
  const rambarde = [];
  for (let k = 0; k < 8; k++) {
    const f = pan(k, n7.ap, 0.55), ry = Math.atan2(f.nx, f.nz), L = f.u1 - f.u0, nb = Math.round(L / 1.5);
    const a = (u, y, w, h) => { const p = f.point(u, y, 0); rambarde.push(new THREE.BoxGeometry(w, h, 0.2).rotateY(ry).translate(p.x, p.y, p.z)); };
    a((f.u0 + f.u1) / 2, n7.y + 1.08, L, 0.18);
    for (let i = 0; i <= nb; i++) a(f.u0 + L * i / nb, n7.y + 0.55, 0.18, 1.1);
  }
  ajoute(mergeGeometries(rambarde), clair, false).layers.set(2);

  // les balcons vus de la ville ; calque 3 : en survol et depuis le belvédère (à la salle de contrôle, c'est l'intérieur
  // qui les dessine)
  const acier = new THREE.MeshStandardMaterial({ color: 0x93a6b8, roughness: 0.35, metalness: 0.8, side: THREE.DoubleSide });
  const ombreBaie = new THREE.MeshStandardMaterial({ color: 0x101820, emissive: 0x2a6a88, emissiveIntensity: 0.5, roughness: 0.6 });
  const lueurBaie = new THREE.MeshStandardMaterial({ color: 0x0a1418, emissive: 0x58d6ff, emissiveIntensity: 1.6 });
  const vitre = new THREE.MeshStandardMaterial({ color: 0x9fd0e8, transparent: true, opacity: 0.28, roughness: 0.08, metalness: 0.4, depthWrite: false });
  for (const b of BALCONS) {
    const p = balcon(b); p.plateau.translate(0, 0.02, 0);   // juste au-dessus du toit de la nef
    for (const [geo, mat] of [[p.plateau, acier], [p.consoles, sombre], [p.tableaux, acier], [p.encadrement, acier], [p.liseres, lueurBaie], [p.montants, acier], [p.rampes, acier], [p.verre, vitre], [p.fond, ombreBaie]]) ajoute(geo, mat, false).layers.set(3);
  }

  // vitraux : le verre éclairé de l'intérieur, ses embrasures et ses meneaux
  VITRAUX.forEach((v, i) => ajoute(verre(v), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.3, metalness: 0.1, emissive: 0xffffff, emissiveMap: textures[i], emissiveIntensity: 1.5, side: THREE.DoubleSide }), false));
  ajoute(mergeGeometries(VITRAUX.map(v => embrasures(v, false))), new THREE.MeshStandardMaterial({ color: 0x4a3c28, roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide }), false);
  ajoute(mergeGeometries(VITRAUX.map(meneaux)), new THREE.MeshStandardMaterial({ color: 0xb99a62, roughness: 0.4, metalness: 0.75 }));

  // volume plein témoin, fermé : les passerelles s'y ancrent et se contrôlent dessus
  const geo = mergeGeometries([...temoins, ...A.plein.map(g => g.clone()), ...A.sombre.map(g => g.clone())].map(g => g.index ? g.toNonIndexed() : g).map(g => { const n = g.clone(); for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k); return n; }));
  const temoin = new THREE.Mesh(geo); temoin.updateMatrixWorld();
  return { groupe, temoin };
}
const couvercle = (ap, y) => {
  const pos = [], P = polygone(ap).map(([x, z]) => new THREE.Vector3(x, y, z));
  for (let i = 1; i < 7; i++) ligne(pos, null, P[0], P[i], P[i + 1]);
  return geometrie(pos);
};
/** Vrai si la passerelle p, ancrée sur la flèche (bout A), masquerait un vitrail. */
export function surUnVitrail(p) {
  const x = p.milieu.x - p.dir.x * p.a.pres, z = p.milieu.z - p.dir.z * p.a.pres, d = distances(NIVEAUX[0].ap);
  const k = NORMALE.reduce((b, [nx, nz], i) => nx * x + nz * z - d[i] > NORMALE[b][0] * x + NORMALE[b][1] * z - d[b] ? i : b, 0);
  const u = x * NORMALE[k][1] - z * NORMALE[k][0];
  return VITRAUX.some(v => v.face === k && Math.abs(u - v.u) < v.w / 2 + p.w / 2 + 1.5 && p.y + 7 > v.y0 && p.y - 7 < v.y1);
}

/** Vrai si l'emprise (x, z, rayon) mord sur la flèche ou ses annexes. */
export function dansLaFleche(x, z, r) {
  return distances(NIVEAUX[0].ap).every((d, k) => NORMALE[k][0] * x + NORMALE[k][1] * z < d + r) || Math.hypot(x + 50, z + 6) < 20 + r || Math.hypot(x - 39, z - 3) < 11 + r || Math.hypot(x - 39, z + 24) < 13 + r;
}
