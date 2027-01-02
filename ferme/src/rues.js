// Décor des rues : véhicules accidentés, lampadaires, feux, panneaux, passages piétons, abribus, bancs et débris.
// Repère local de la ville (u vers l'est, v vers le sud). Un véhicule regarde vers +z avant sa pose, roues posées sur y = 0.
// La bande |v| < 2,2 de la grande rue reste libre : le pick-up la traverse d'un bout à l'autre.
import * as THREE from 'three';
import { equiper } from './matieres.js';
import { V, Lot, hasard, bruit, clamp, suite, teinte } from './outils.js';
import { VILLE, TROTTOIR, EAU, bordIlot } from './relief.js';
import { EPAVES } from './registre.js';

const PI = Math.PI, DEMI_PI = PI / 2;

// ---------------------------------------------------------------- planche des panneaux et des inscriptions
/** Zones de la planche 1024 × 1024 : [x, y, largeur, hauteur]. */
const ZONES = { stop: [0, 0, 256, 256], limite: [256, 0, 256, 256], pieton: [512, 0, 256, 256], interdit: [768, 0, 256, 256], danger: [0, 256, 256, 256], bus: [256, 256, 256, 256], affiche: [512, 256, 256, 384],
  police: [0, 512, 512, 128], ambulance: [0, 640, 512, 128], ligne: [0, 768, 512, 96], transports: [512, 640, 512, 128], direction: [0, 864, 512, 160], quarantaine: [512, 768, 512, 256], samu: [768, 256, 256, 128], rue: [768, 384, 256, 128] };
function planche() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  const fond = (z, f) => { g.fillStyle = f; g.fillRect(...ZONES[z]); }, rond = (x, y, R, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, R, 0, PI * 2); g.fill(); };
  const ecrit = (s, x, y, taille, encre, large = 480) => { let t = taille; do { g.font = `bold ${t}px Arial, "Liberation Sans", sans-serif`; t -= 2; } while (g.measureText(s).width > large && t > 12); g.fillStyle = encre; g.fillText(s, x, y); };
  const bloc = (z, f, s, encre, taille = 84, bord = encre) => { const [x, y, w, h] = ZONES[z]; fond(z, f); g.strokeStyle = bord; g.lineWidth = 6; g.strokeRect(x + 9, y + 9, w - 18, h - 18); ecrit(s, x + w / 2, y + h / 2 + 4, taille, encre, w - 50); };
  fond('stop', '#a5160f'); g.strokeStyle = '#ece6d8'; g.lineWidth = 9; g.beginPath(); for (let i = 0; i <= 8; i++) { const a = PI / 8 + i * PI / 4; g.lineTo(128 + Math.cos(a) * 118, 128 + Math.sin(a) * 118); } g.stroke(); ecrit('STOP', 128, 132, 84, '#f0ece0', 190);
  fond('limite', '#b01c14'); rond(384, 128, 98, '#ece8dc'); ecrit('30', 384, 134, 120, '#161412', 170);
  fond('pieton', '#1c4a8c'); g.fillStyle = '#ece8dc'; g.beginPath(); g.moveTo(640, 24); g.lineTo(752, 226); g.lineTo(528, 226); g.fill(); g.strokeStyle = '#141210'; g.fillStyle = '#141210'; g.lineCap = 'round'; g.lineWidth = 14; rond(648, 92, 13, '#141210'); for (const P of [[[644, 112], [634, 152]], [[634, 152], [660, 180], [664, 208]], [[634, 152], [622, 184], [600, 206]], [[644, 118], [668, 140], [688, 144]], [[642, 118], [618, 136], [612, 158]]]) { g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }
  fond('interdit', '#a5160f'); g.fillStyle = '#ece8dc'; g.fillRect(806, 106, 180, 46);
  fond('danger', '#b01c14'); g.fillStyle = '#ece8dc'; g.beginPath(); g.moveTo(128, 300); g.lineTo(222, 476); g.lineTo(34, 476); g.fill(); ecrit('!', 128, 424, 100, '#161412');
  fond('bus', '#d8d4c6'); rond(384, 360, 74, '#1c4a8c'); ecrit('BUS', 384, 364, 54, '#f0ece0', 130); ecrit('LA COUR · LIGNE 3', 384, 470, 30, '#1a1a18', 232);
  fond('affiche', '#c9b98e'); ecrit('AVEZ-VOUS VU', 640, 296, 40, '#3a1c14', 226); ecrit('CES GENS ?', 640, 344, 40, '#3a1c14', 226); for (let i = 0; i < 6; i++) { const x = 552 + (i % 3) * 88, y = 392 + Math.floor(i / 3) * 104; g.fillStyle = '#7d7260'; g.fillRect(x - 36, y - 16, 72, 88); rond(x, y + 20, 19, '#2c261e'); g.fillStyle = '#2c261e'; g.fillRect(x - 24, y + 42, 48, 30); } ecrit('ABRI : GYMNASE · 18 H', 640, 612, 26, '#8c1d18', 230);
  bloc('police', '#14264c', 'POLICE', '#e8e8e2', 96); bloc('ambulance', '#d8d6cc', 'AMBULANCE', '#a5160f', 78); bloc('ligne', '#0e0d0b', '3 · LA COUR — GARE', '#e8a428', 60, '#2a2620'); bloc('transports', '#c8c0aa', 'TRANSPORTS BERTIN', '#1e2c44', 56); bloc('samu', '#d8d6cc', 'SAMU 15', '#1c4a8c', 60); bloc('rue', '#1c3c68', 'GRANDE RUE', '#ece8dc', 38);
  fond('direction', '#d8d4c4'); ecrit('▲  CENTRE-VILLE', 256, 906, 46, '#141210'); ecrit('HÔPITAL · MUSÉUM  ►', 256, 962, 40, '#141210'); ecrit('LA COUR · 4 km derrière vous', 256, 1002, 28, '#8c1d18');
  bloc('quarantaine', '#c8961c', '', '#141210'); ecrit('ZONE INFECTÉE', 768, 832, 62, '#141210'); ecrit('DEMI-TOUR', 768, 916, 74, '#8c1d18'); ecrit('PRÉFECTURE · ARRÊTÉ 47', 768, 986, 30, '#141210');
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; return tx;
}

/** Peinture au sol usée : manques au bruit, effacée dans les ornières, noyée dans les flaques. */
const matierePeinture = () => equiper(new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), {
  nom: 'peinture-route', lampes: false, sommetDecl: 'attribute vec2 aP; varying vec2 vP;', sommet: 'vP = aP;', decl: 'varying vec2 vP;',
  surface: /* glsl */`{ if (cameraPosition.y < ${EAU.toFixed(3)}) discard; /* pas dans le reflet des flaques : le sol n'y est pas dessiné */
    vec2 p = vPw.xz; vec4 a = texture2D(gBruit, p * 0.23), b = texture2D(gBruit, p * 1.7), c = texture2D(gBruit, p * 6.0);
    float us = a.r * 0.46 + b.g * 0.34 + c.r * 0.20 + smoothstep(0.45, 0.85, vP.y) * 0.16; if (us > 0.64 || vP.x < ${(EAU + 0.004).toFixed(4)}) discard;
    diffuseColor.rgb = mix(vec3(0.46, 0.44, 0.38), vec3(0.14, 0.105, 0.070), smoothstep(0.40, 0.64, us)) * (0.8 + 0.4 * c.g); roughnessFactor = mix(0.55, 0.92, b.r); metalnessFactor = 0.0; }` });

export function creerRues({ M, g, solide, H, sol, entrees = [] }) {
  const r = hasard(9091), butin = [], ombres = [];
  const tole = new Lot(), noir = new Lot(), aff = new Lot(), lu = new Lot(), bois = new Lot(), LOTS = [tole, noir, aff, lu, bois]; for (const l of LOTS) l.r = r;
  const dans = (P, f) => { for (const l of LOTS) l.entrer(...P); f(); for (const l of LOTS) l.sortir(); };
  /** Hauteur du sol vu : trottoir sur les îlots, boue de la rue ailleurs. */
  const Y = (u, v) => bordIlot(u, v) < 0 ? TROTTOIR : Math.max(H(u, v), EAU - 0.004);
  const portes = entrees.map(e => [e.x - VILLE.x, e.z - VILLE.z, (e.l || 2) / 2 + 1.2]);
  const devantPorte = (u, v) => portes.some(([a, b, l]) => Math.hypot(u - a, Math.max(0, Math.abs(v - b) - 3)) < l);

  // ---- styles (tôle : usure, creux, hasard ; métallisé, rugosité, boue)
  /** Caisse calcinée : suie noire, plaques de rouille. */
  const suie = (cs = ['#17120f', '#221813', '#131212']) => ({ c: teinte(r.choix(cs)), u: [r.entre(0.18, 0.34), 0.5, r(), 0], l: [0.3, 0.9, 0.35, 0] });
  const peint = (c, rouille = 0.1, rug = 0.45, met = 0.15, boue = 0.5) => ({ c: teinte(c), u: [rouille, 0.05, r(), 0], l: [met, rug, boue, 0] });
  const net = (c, rug = 0.5, met = 0) => ({ c: teinte(c), u: [-1, 0, r(), 0], l: [met, rug, 0.25, 0] });
  const VERRE = { c: [0.016, 0.022, 0.024], u: [-1, 0, 0.4, 0], l: [0.55, 0.10, 0.22, 0] }, GOMME = { c: [0.020, 0.019, 0.018], u: [-1, 0, 0.3, 0], l: [0, 0.9, 0.9, 0] }, CHASSIS = { c: [0.045, 0.036, 0.030], u: [0.32, 0.3, 0.5, 0], l: [0.4, 0.7, 0.8, 0] };
  const boite = (s, w, h, d, x, y, z, o = {}) => tole.style(s).boite(w, h, d, { x, y, z, ch: 0, ...o });
  const tige = (s, a, b, r0, r1 = r0, seg = 8) => tole.style(s).cylindre(V(...a), V(...b), r0, r1, seg, { ch: 0 });
  /** Quadrilatère plan, normale donnée. */
  const quad = (lot, P, n, uv) => { const N = V(...n).normalize(), i = P.map((p, k) => lot.sommet(V(...p), N, uv ? uv[k][0] : p[0], uv ? uv[k][1] : p[1])); for (let k = 1; k < i.length - 1; k++) lot.tri(i[0], i[k], i[k + 1]); };
  /** Panneau plat découpé dans la planche ; forme : points [x, y] dans [-1, 1], face vers +z. */
  const decal = (zone, forme, w, h, x, y, z, ry = 0, sale = 0.45) => {
    const [zx, zy, zw, zh] = ZONES[zone], N = V(0, 0, 1); aff.style({ c: [1, 1, 1], u: [0, sale, r(), 0.04], l: [0, 0, 0, 0] }).entrer(x, y, z, ry);
    const i = forme.map(([a, b]) => aff.sommet(V(a * w / 2, b * h / 2, 0), N, (zx + (a + 1) / 2 * zw) / 1024, 1 - (zy + (1 - b) / 2 * zh) / 1024)); for (let k = 1; k < i.length - 1; k++) aff.tri(i[0], i[k], i[k + 1]); aff.sortir();
  };
  const CARRE = [[-1, -1], [1, -1], [1, 1], [-1, 1]], OCTO = Array.from({ length: 8 }, (_, i) => { const a = PI / 8 + i * PI / 4; return [Math.cos(a) * 0.98, Math.sin(a) * 0.98]; }), ROND = Array.from({ length: 20 }, (_, i) => [Math.cos(i * PI / 10) * 0.92, Math.sin(i * PI / 10) * 0.92]), TRI = [[-0.92, -0.72], [0.92, -0.72], [0, 0.93]];

  // ---------------------------------------------------------------- carrosseries
  /** Silhouette [[z, y]] extrudée sur la largeur, arêtes abattues, tôle cabossée. demi(y) : demi-largeur. */
  function prisme(pts, demi, b = 0.07) {
    let P = pts; if (P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) < 0) P = [...P].reverse();
    const n = P.length, E = P.map((p, i) => { const q = P[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; });
    const I = P.map((p, i) => { const a = E[(i + n - 1) % n], c = E[i], d = Math.max(0.45, 1 + a[0] * c[0] + a[1] * c[1]); return [p[0] + (a[0] + c[0]) / d * b, p[1] + (a[1] + c[1]) / d * b]; });
    const g0 = r() * 40, X = (s, p, k) => V(s * (demi(p[1]) - k) + (bruit(p[0] * 2.3 + g0, p[1] * 2.7, s) - 0.5) * 0.05, p[1], p[0]);
    const face = (pos, nor) => { const id = pos.map((p, k) => tole.sommet(p, nor, p.z, p.y)); for (let k = 1; k < id.length - 1; k++) tole.tri(id[0], id[k], id[k + 1]); };
    const F = THREE.ShapeUtils.triangulateShape(I.map(p => new THREE.Vector2(p[0], p[1])), []);
    for (const s of [-1, 1]) {
      const N = V(s, 0, 0), id = I.map(p => tole.sommet(X(s, p, 0), N, p[0], p[1])); for (const [a, c, d] of F) tole.tri(id[a], id[c], id[d]);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, e = E[i]; face([X(s, P[i], b), X(s, P[j], b), X(s, I[j], 0), X(s, I[i], 0)], V(s, -e[1], -e[0]).normalize()); }
    }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, e = E[i]; face([X(-1, P[i], b), X(1, P[i], b), X(1, P[j], b), X(-1, P[j], b)], V(0, -e[1], -e[0])); }
  }
  /** Bas de caisse, de l'arrière vers l'avant, avec les passages de roue [z, rayon]. */
  const dessous = (z0, z1, y, roues) => [[z0, y], ...roues.flatMap(([z, R]) => [[z - R, y], ...[0.8, 0.5, 0.2].map(k => [z - R * Math.cos((1 - k) * PI), y + R * Math.sin((1 - k) * PI)]).reverse(), [z, y + R], ...[0.2, 0.5, 0.8].map(k => [z + R * Math.sin(k * DEMI_PI), y + R * Math.cos(k * DEMI_PI)]), [z + R, y]]), [z1, y]];
  /** Vitre d'un flanc (points [z, y]) ou d'un bout (deux points [z, y] du profil) : intacte, ou béante sur le noir. */
  const vitres = (casse) => {
    const pose = (P, n) => { if (r() < casse) quad(noir, P, n); else { tole.style(VERRE); quad(tole, P, n); } };
    return {
      flanc: (pts, demi) => { for (const s of [-1, 1]) pose(pts.map(([z, y]) => [s * (demi(y) + 0.028), y, z]), [s, 0, 0]); },
      bout: (a, b, demi, sens, t0 = 0.1, t1 = 0.9, marge = 0.1) => { const dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy), nz = sens * Math.abs(dy) / l, ny = Math.abs(dz) / l, p = t => [a[0] + dz * t + nz * 0.02, a[1] + dy * t + ny * 0.02]; const [z0, y0] = p(t0), [z1, y1] = p(t1), w0 = demi(y0) - marge, w1 = demi(y1) - marge; pose([[-w0, y0, z0], [w0, y0, z0], [w1, y1, z1], [-w1, y1, z1]], [0, ny, nz]); },
    };
  };
  /** Roue couchée sur son essieu. brulee : jante nue. */
  function roue(x, z, R, l, { brulee = false, braque = 0, y = R } = {}) {
    tole.entrer(x, y, z, braque, 0, DEMI_PI);
    if (!brulee) tole.style(GOMME).tour([[R * 0.6, -l / 2], [R * 0.9, -l / 2], [R, -l * 0.28], [R, l * 0.28], [R * 0.9, l / 2], [R * 0.6, l / 2]], 16);
    tole.style(brulee ? { c: teinte('#2a1a12'), u: [0.55, 0.3, r(), 0], l: [0.4, 0.8, 0.3, 0] } : peint('#8f8d86', 0.22, 0.4, 0.75, 0.6)).tour([[0, -l * 0.3], [R * 0.6, -l * 0.42], [R * 0.6, l * 0.42], [R * 0.42, l * 0.3], [R * 0.16, l * 0.4], [0, l * 0.4]], 12).tour([[0, -l * 0.4], [R * 0.16, -l * 0.4], [R * 0.42, -l * 0.3], [R * 0.6, -l * 0.42]], 12);
    tole.sortir();
  }
  const pharesAt = (z, y, x, s, k = 0.16) => { for (const a of [-x, x]) boite(s, k * 1.6, k, 0.05, a, y, z); };
  const essieux = (zs, w, y) => { for (const z of zs) { tige(CHASSIS, [-w, y, z], [w, y, z], 0.05); boite(CHASSIS, 0.3, 0.24, 0.3, 0, y, z); } };
  /** Tuyaux et longerons : visibles quand la caisse est renversée. */
  const chassis = (w, z0, z1, y) => { for (const s of [-1, 1]) boite(CHASSIS, 0.1, 0.1, z1 - z0, s * w * 0.55, y, (z0 + z1) / 2); for (let z = z0 + 0.4; z < z1; z += (z1 - z0) / 4) boite(CHASSIS, w * 1.3, 0.06, 0.1, 0, y, z); tige(CHASSIS, [w * 0.3, y - 0.05, z0 - 0.1], [w * 0.25, y - 0.05, (z0 + z1) / 2], 0.035); boite(CHASSIS, 0.22, 0.12, 0.6, w * 0.25, y - 0.05, (z0 + z1) / 2, { ch: 0.04 }); boite(CHASSIS, 0.5, 0.3, 0.7, 0, y + 0.02, (z0 + z1) / 2 + 0.9); };

  // ---- chaque modèle renvoie sa coque : points extrêmes [x, y, z] pour l'asseoir et borner ses collisions
  const coque = L => L.flatMap(([w, y, z0, z1]) => [[-w, y, z0], [w, y, z0], [-w, y, z1], [w, y, z1]]);
  /** Berline ou break ; livree : 'police'. */
  function auto({ c, brulee = false, break_ = false, livree = null, casse = 0.45, ecrase = 1 }) {
    const w = 0.88, body = brulee ? suie() : peint(c, r.entre(0.06, 0.24)), demi = () => w, toit = y => 0.83 - (y - 0.96) * 0.30, V_ = vitres(brulee ? 1 : casse);
    tole.style(body); prisme([...dessous(-2.2, 2.17, 0.3, [[-1.38, 0.41], [1.4, 0.41]]), [2.23, 0.5], [2.22, 0.66], [2.1, 0.8], [0.9, 0.97], [-1.5, 1.0], [-2.12, 0.95], [-2.22, 0.76]], demi, 0.09);
    const H_ = y => 0.96 + (y - 0.96) * ecrase, serre = (break_ ? [[0.95, 0.96], [0.22, 1.45], [-1.82, 1.46], [-2.14, 0.96]] : [[0.95, 0.96], [0.2, 1.45], [-0.95, 1.46], [-1.62, 0.98]]).map(([z, y]) => [z, H_(y)]);
    tole.style(livree ? peint('#d9d7cf', 0.08) : body); prisme(serre, toit, 0.06);
    V_.bout(serre[0], serre[1], toit, 1, 0.1, 0.9); V_.bout(serre[3], serre[2], toit, -1, 0.15, 0.9);
    const flanc = pts => V_.flanc(pts.map(([z, y]) => [z, H_(y)]), toit); flanc([[0.74, 1.04], [0.18, 1.39], [-0.28, 1.40], [-0.28, 1.04]]);
    flanc(break_ ? [[-0.38, 1.04], [-0.38, 1.40], [-1.75, 1.40], [-1.96, 1.04]] : [[-0.38, 1.04], [-0.38, 1.40], [-0.9, 1.40], [-1.4, 1.04]]);
    for (const s of [-1, 1]) {
      for (const z of [0.82, -0.33, -1.35]) quad(noir, [[s * 0.908, 0.36, z - 0.008], [s * 0.908, 0.36, z + 0.008], [s * 0.908, 0.96, z + 0.008], [s * 0.908, 0.96, z - 0.008]], [s, 0, 0]);
      for (const z of [-0.12, -1.15]) boite(peint('#3a3835', 0.15, 0.4, 0.6), 0.03, 0.03, 0.14, s * 0.915, 0.82, z);
      boite(body, 0.18, 0.11, 0.1, s * 0.96, 1.05, 0.78, { ch: 0.03 });
    }
    const chrome = brulee ? CHASSIS : peint('#6d6b66', 0.25, 0.35, 0.8);
    boite(chrome, 1.72, 0.17, 0.13, 0, 0.44, 2.2, { ch: 0.04 }); boite(chrome, 1.72, 0.17, 0.13, 0, 0.46, -2.2, { ch: 0.04 }); quad(noir, [[-0.4, 0.55, 2.242], [0.4, 0.55, 2.242], [0.4, 0.70, 2.205], [-0.4, 0.70, 2.205]], [0, 0.2, 1]);
    pharesAt(2.18, 0.68, 0.62, brulee ? CHASSIS : net('#cfc8ac', 0.15, 0.5), 0.13); pharesAt(-2.23, 0.76, 0.66, brulee ? CHASSIS : net('#6a0c08', 0.25), 0.12);
    essieux([1.4, -1.38], 0.72, 0.33); chassis(w, -1.9, 1.9, 0.3); for (const s of [-1, 1]) for (const z of [1.4, -1.38]) roue(s * 0.78, z, 0.34, 0.23, { brulee, braque: z > 0 ? r.pm(0.35) : 0 });
    if (livree === 'police') {
      for (const s of [-1, 1]) { boite(peint('#d9d7cf', 0.1), 0.012, 0.44, 1.08, s * 0.9, 0.7, 0.24); boite(peint('#d9d7cf', 0.1), 0.012, 0.44, 0.96, s * 0.9, 0.7, -0.84); decal('police', CARRE, 1.1, 0.27, s * 0.914, 0.74, -0.2, s * DEMI_PI); }
      decal('police', CARRE, 0.9, 0.22, 0, 1.0, -1.9, PI);
      boite(net('#1c1b19'), 1.16, 0.05, 0.26, 0, 1.49, -0.25); boite(net('#5a0c0a', 0.2), 0.5, 0.11, 0.2, -0.3, 1.56, -0.25, { ch: 0.03 }); lu.style({ c: teinte('#2858ff'), u: [3.5, 1, r(), 0] }).boite(0.5, 0.11, 0.2, { x: 0.3, y: 1.56, z: -0.25, ch: 0.03 });
    }
    return { pts: [...coque([[w, 0.32, -2.22, 2.22], [w, 0.98, -2.15, 1.0], [0.68, H_(1.47), break_ ? -1.82 : -0.95, 0.2]]), [-0.86, 0, 1.4], [0.86, 0, 1.4], [-0.86, 0, -1.38], [0.86, 0, -1.38]] };
  }
  /** Fourgon ; livree : 'ambulance'. */
  function fourgon({ c, brulee = false, livree = null, casse = 0.4, porte = false }) {
    const w = 1.0, body = brulee ? suie() : peint(c, r.entre(0.05, 0.2)), demi = y => y > 1.3 ? w - (y - 1.3) * 0.07 : w, V_ = vitres(brulee ? 1 : casse);
    const prof = [...dessous(-2.6, 2.55, 0.38, [[-1.6, 0.47], [1.72, 0.47]]), [2.64, 0.6], [2.62, 0.95], [2.42, 1.16], [1.88, 1.28], [1.3, 2.2], [0.98, 2.37], [-2.52, 2.37], [-2.62, 2.22]];
    tole.style(body); prisme(prof, demi, 0.11);
    V_.bout([1.88, 1.28], [1.3, 2.2], demi, 1, 0.08, 0.93, 0.14); V_.flanc([[1.68, 1.38], [1.22, 2.1], [0.72, 2.1], [0.72, 1.38]], demi);
    for (const s of [-1, 1]) {
      for (const z of [0.58, -0.85]) quad(noir, [[s * (demi(0.45) + 0.03), 0.48, z - 0.01], [s * (demi(0.45) + 0.03), 0.48, z + 0.01], [s * (demi(2.15) + 0.03), 2.15, z + 0.01], [s * (demi(2.15) + 0.03), 2.15, z - 0.01]], [s, 0, 0]);
      boite(CHASSIS, 0.09, 0.28, 0.16, s * 1.13, 1.45, 1.75, { ch: 0.02 }); boite(CHASSIS, 0.18, 0.04, 0.04, s * 1.05, 1.4, 1.75);
    }
    quad(noir, [[-0.008, 0.55, -2.64], [0.008, 0.55, -2.64], [0.008, 2.2, -2.64], [-0.008, 2.2, -2.64]], [0, 0, -1]);
    V_.bout([-2.6, 1.4], [-2.6, 2.05], demi, -1, 0, 1, 0.22);
    if (porte) { quad(noir, [[-demi(0.5) - 0.032, 0.5, -0.82], [-demi(0.5) - 0.032, 0.5, 0.52], [-demi(2.1) - 0.032, 2.1, 0.52], [-demi(2.1) - 0.032, 2.1, -0.82]], [-1, 0, 0]); boite(body, 0.06, 1.66, 1.3, -1.06, 1.28, -1.55, { ch: 0.02 }); }
    const chrome = CHASSIS; boite(chrome, 1.98, 0.24, 0.16, 0, 0.52, 2.62, { ch: 0.05 }); boite(chrome, 1.98, 0.18, 0.16, 0, 0.5, -2.64, { ch: 0.04 }); quad(noir, [[-0.45, 0.72, 2.665], [0.45, 0.72, 2.665], [0.45, 0.93, 2.66], [-0.45, 0.93, 2.66]], [0, 0, 1]);
    pharesAt(2.6, 0.95, 0.72, brulee ? CHASSIS : net('#cfc8ac', 0.15, 0.5), 0.15); pharesAt(-2.64, 0.95, 0.82, brulee ? CHASSIS : net('#6a0c08', 0.25), 0.14);
    essieux([1.72, -1.6], 0.82, 0.38); chassis(w, -2.3, 2.3, 0.36); for (const s of [-1, 1]) for (const z of [1.72, -1.6]) roue(s * 0.9, z, 0.39, 0.26, { brulee, braque: z > 0 ? r.pm(0.3) : 0 });
    if (livree === 'ambulance') {
      for (const s of [-1, 1]) { const x = s * (demi(1.2) + 0.031); boite(peint('#b0160f', 0.05), 0.012, 0.16, 4.5, x, 1.18, -0.2); boite(peint('#d4a818', 0.05), 0.012, 0.09, 4.5, x, 1.02, -0.2); decal('ambulance', CARRE, 1.8, 0.45, s * (demi(1.75) + 0.045), 1.72, -1.5, s * DEMI_PI); decal('samu', CARRE, 0.6, 0.3, s * (demi(1.55) + 0.045), 1.55, 0.08, s * DEMI_PI); }
      decal('ambulance', CARRE, 1.3, 0.32, 0, 1.2, -2.66, PI); for (const [a, h] of [[0.42, 0.13], [0.13, 0.42]]) boite(peint('#b0160f', 0.05), a, h, 0.012, -0.5, 1.75, -2.665);
      boite(net('#1c1b19'), 1.4, 0.06, 0.3, 0, 2.43, 0.7); boite(net('#1a3a8a', 0.2), 0.4, 0.12, 0.22, 0.45, 2.52, 0.7, { ch: 0.03 }); lu.style({ c: teinte('#2858ff'), u: [3.5, 1, r(), 0] }).boite(0.4, 0.12, 0.22, { x: -0.45, y: 2.52, z: 0.7, ch: 0.03 });
    }
    return { pts: [...coque([[w, 0.4, -2.65, 2.65], [w, 1.3, -2.65, 2.4], [0.93, 2.37, -2.6, 1.0]]), [-1, 0, 1.72], [1, 0, 1.72], [-1, 0, -1.6], [1, 0, -1.6]] };
  }
  function bus({ c, bande = '#b8b0a0', brulee = false, casse = 0.55 }) {
    const w = 1.25, body = brulee ? suie() : peint(c, r.entre(0.1, 0.22)), demi = () => w, V_ = vitres(brulee ? 1 : casse);
    tole.style(body); prisme([...dessous(-5.5, 5.45, 0.42, [[-3.3, 0.62], [3.7, 0.62]]), [5.55, 0.65], [5.55, 2.55], [5.3, 3.02], [-5.2, 3.05], [-5.5, 2.78]], demi, 0.16);
    for (let z = -5.05; z < 3.9; z += 1.14) V_.flanc([[z, 1.55], [z + 1.0, 1.55], [z + 1.0, 2.55], [z, 2.55]], demi);
    V_.flanc([[4.2, 1.55], [5.2, 1.55], [5.2, 2.55], [4.2, 2.55]], demi); V_.bout([5.55, 1.3], [5.55, 2.6], demi, 1, 0, 1, 0.16); V_.bout([-5.5, 1.7], [-5.5, 2.6], demi, -1, 0, 1, 0.2);
    quad(noir, [[-0.012, 1.32, 5.578], [0.012, 1.32, 5.578], [0.012, 2.58, 5.578], [-0.012, 2.58, 5.578]], [0, 0, 1]);
    boite(body, 0.09, 1.36, 0.05, 0, 1.95, 5.575); boite(body, 2.4, 0.07, 0.05, 0, 1.33, 5.575); boite(body, 0.09, 0.95, 0.05, 0, 2.15, -5.525);
    for (const s of [-1, 1]) { const x = s * (w + 0.03); boite(brulee ? body : peint(bande, 0.16), 0.012, 0.3, 9.6, x, 1.28, -0.1); boite(CHASSIS, 0.02, 0.07, 10.2, x, 2.68, -0.1); boite(CHASSIS, 0.05, 0.34, 0.16, s * 1.36, 2.1, 5.35); }
    for (const z of [4.55, -0.6]) { quad(noir, [[w + 0.034, 0.5, z - 0.6], [w + 0.034, 0.5, z + 0.6], [w + 0.034, 2.5, z + 0.6], [w + 0.034, 2.5, z - 0.6]], [1, 0, 0]); for (const a of [-0.62, 0, 0.62]) boite(body, 0.05, 2.05, 0.06, w + 0.045, 1.5, z + a); }
    decal('ligne', CARRE, 1.7, 0.32, 0, 2.8, 5.505, 0);
    for (let i = 0; i < 4; i++) boite(body, 1.4, 0.16, 1.1, r.pm(0.2), 3.1, -3.4 + i * 2.2, { ch: 0.05 });
    boite(CHASSIS, 2.46, 0.3, 0.18, 0, 0.6, 5.52, { ch: 0.06 }); boite(CHASSIS, 2.46, 0.3, 0.18, 0, 0.6, -5.5, { ch: 0.06 }); pharesAt(5.6, 0.92, 0.85, brulee ? CHASSIS : net('#cfc8ac', 0.15, 0.5), 0.17); pharesAt(-5.53, 1.05, 0.95, brulee ? CHASSIS : net('#6a0c08', 0.25), 0.15);
    essieux([3.7, -3.3], 1.0, 0.5); chassis(w, -5.0, 5.0, 0.42); for (const s of [-1, 1]) for (const z of [3.7, -3.3]) roue(s * 1.12, z, 0.52, 0.32, { brulee });
    return { pts: [...coque([[w, 0.45, -5.5, 5.55], [w, 3.03, -5.4, 5.3]]), [-1.25, 0, 3.7], [1.25, 0, 3.7], [-1.25, 0, -3.3], [1.25, 0, -3.3]] };
  }
  function camion({ c, caisse = '#a8a294', brulee = false, ouvert = true }) {
    const body = brulee ? suie() : peint(c, 0.16), V_ = vitres(brulee ? 1 : 0.6), demi = y => y > 1.9 ? 1.17 - (y - 1.9) * 0.08 : 1.17;
    tole.style(body); prisme([...dessous(1.55, 3.6, 0.62, [[2.65, 0.65]]), [3.72, 0.85], [3.7, 1.65], [3.4, 2.7], [3.1, 2.92], [1.62, 2.95], [1.52, 2.8]], demi, 0.12);
    V_.bout([3.7, 1.65], [3.4, 2.7], demi, 1, 0.08, 0.9, 0.13); V_.flanc([[3.25, 1.75], [3.04, 2.55], [2.25, 2.55], [2.25, 1.75]], demi);
    for (const s of [-1, 1]) { for (const z of [2.0, 3.3]) quad(noir, [[s * 1.19, 0.9, z - 0.01], [s * 1.19, 0.9, z + 0.01], [s * 1.19, 1.65, z + 0.01], [s * 1.19, 1.65, z - 0.01]], [s, 0, 0]); boite(CHASSIS, 0.07, 0.5, 0.16, s * 1.36, 1.95, 3.35); boite(CHASSIS, 0.22, 0.04, 0.04, s * 1.26, 2.1, 3.35); boite(CHASSIS, 0.14, 0.24, 5.7, s * 0.55, 0.86, -0.7); }
    const K = brulee ? body : peint(caisse, 0.14, 0.6, 0.1);
    for (const s of [-1, 1]) { boite(K, 0.07, 2.15, 5.0, s * 1.22, 2.18, -1.25, { ch: 0.02 }); for (let z = -3.5; z < 1.2; z += 0.58) boite(K, 0.035, 2.05, 0.06, s * 1.27, 2.18, z); if (!brulee) decal('transports', CARRE, 3.2, 0.8, s * 1.292, 2.35, -1.25, s * DEMI_PI); }
    boite(K, 2.5, 0.07, 5.0, 0, 3.28, -1.25); boite(CHASSIS, 2.5, 0.12, 5.0, 0, 1.1, -1.25); boite(K, 2.5, 2.15, 0.07, 0, 2.18, 1.22);
    if (ouvert) { quad(noir, [[-1.18, 1.17, -3.3], [1.18, 1.17, -3.3], [1.18, 3.24, -3.3], [-1.18, 3.24, -3.3]], [0, 0, -1]); for (const s of [-1, 1]) boite(K, 0.06, 2.1, 1.18, s * 1.5, 2.18, -4.22, { ry: -s * 0.42 }); for (let i = 0; i < 5; i++) boite(peint('#6a5034', -0.6, 0.9, 0), r.entre(0.4, 0.7), r.entre(0.35, 0.6), r.entre(0.4, 0.6), r.pm(0.7), 1.4 + r.pm(0.08), -3.5 - r() * 0.2, { ry: r.pm(0.5), ch: 0.02 }); } else boite(K, 2.4, 2.1, 0.07, 0, 2.18, -3.72);
    boite(CHASSIS, 2.36, 0.3, 0.2, 0, 0.75, 3.7, { ch: 0.05 }); boite(CHASSIS, 2.3, 0.14, 0.14, 0, 0.62, -3.65); quad(noir, [[-0.6, 1.0, 3.735], [0.6, 1.0, 3.735], [0.6, 1.5, 3.72], [-0.6, 1.5, 3.72]], [0, 0, 1]);
    pharesAt(3.72, 0.98, 0.85, brulee ? CHASSIS : net('#cfc8ac', 0.15, 0.5), 0.17); pharesAt(-3.76, 0.85, 0.9, net('#6a0c08', 0.25), 0.14);
    essieux([2.65, -1.9, -3.0], 1.0, 0.52); tige(CHASSIS, [0.9, 0.85, 0.2], [0.9, 0.85, 1.25], 0.28, 0.28, 10);
    for (const s of [-1, 1]) { roue(s * 1.06, 2.65, 0.52, 0.34, { brulee }); for (const z of [-1.9, -3.0]) roue(s * 1.04, z, 0.52, 0.42, { brulee }); }
    return { pts: [...coque([[1.17, 0.65, -3.75, 3.72], [1.25, 3.3, -3.75, 1.25], [1.1, 2.95, 1.6, 3.1]]), [-1.2, 0, 2.65], [1.2, 0, 2.65], [-1.2, 0, -3.0], [1.2, 0, -3.0]] };
  }

  // ---- pose d'une épave : assise sur le sol réel, collisions découpées en petits volumes qui suivent son cap
  /** position : 'roues', 'cote' (couchée sur un flanc) ou 'toit'. */
  function epave(modele, o, u, v, ry, position = 'roues', sens = 1) {
    const rz = position === 'cote' ? sens * DEMI_PI : position === 'toit' ? PI + r.pm(0.04) : r.pm(0.035), rx = position === 'roues' ? r.pm(0.012) : position === 'toit' ? 0.08 : 0;
    // la coque n'est connue qu'après construction : on bâtit à plat, puis on transforme les sommets ajoutés
    const debut = LOTS.map(l => l.p.n), debutN = LOTS.map(l => l.n.n), { pts } = modele(o);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz, 'YXZ')), P = pts.map(p => V(...p).applyQuaternion(q)), x0 = Math.min(...P.map(p => p.x)), x1 = Math.max(...P.map(p => p.x)), z0 = Math.min(...P.map(p => p.z)), z1 = Math.max(...P.map(p => p.z)), bas = Math.min(...P.map(p => p.y)), haut = Math.max(...P.map(p => p.y));
    // centrée sur son emprise au sol
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, c = Math.cos(ry), s = Math.sin(ry), monde = (a, b) => [u + a * c + b * s, v - a * s + b * c];
    // sur ses roues ou son flanc, aucun appui ne doit rester en l'air ; sur le toit, le pavillon s'écrase dans la boue
    const ecarts = P.filter(p => p.y < bas + (position === 'toit' ? 0.16 : 0.08)).map(p => Y(...monde(p.x - cx, p.z - cz)) - p.y), y = position === 'toit' ? ecarts.reduce((t, e) => t + e, 0) / ecarts.length - 0.12 : Math.min(...ecarts) - 0.035;
    const [ox, oz] = monde(-cx, -cz), M4 = new THREE.Matrix4().compose(V(ox, y, oz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(1, 1, 1)), N3 = new THREE.Matrix3().getNormalMatrix(M4), a = V();
    LOTS.forEach((l, k) => { for (let i = debut[k]; i < l.p.n; i += 3) a.fromArray(l.p.a, i).applyMatrix4(M4).toArray(l.p.a, i); for (let i = debutN[k]; i < l.n.n; i += 3) a.fromArray(l.n.a, i).applyMatrix3(N3).normalize().toArray(l.n.a, i); });
    // collisions : le pourtour en cases de 70 cm
    const W = x1 - x0, D = z1 - z0, droit = Math.abs(Math.sin(2 * ry)) < 0.07, nx = droit ? 1 : Math.ceil(W / 0.7), nz = droit ? 1 : Math.ceil(D / 0.7), ac = Math.abs(c), as = Math.abs(s), hw = W / nx / 2, hd = D / nz / 2, sommet = y + haut;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { if (i > 0 && i < nx - 1 && j > 0 && j < nz - 1) continue; const [px, pz] = monde(-W / 2 + (i + 0.5) * W / nx, -D / 2 + (j + 0.5) * D / nz), ex = hw * ac + hd * as - 0.04, ez = hw * as + hd * ac - 0.04; solide(px - ex, px + ex, pz - ez, pz + ez, sommet); }
    ombres.push([u, v, ry, W / 2 + 0.5, D / 2 + 0.5]); EPAVES.push([u + VILLE.x, v + VILLE.z, W / 2, D / 2, ry]);
    // éclats de verre, bouts de tôle et de plastique autour
    const R = Math.hypot(W, D) / 2;
    for (let i = 0; i < 26; i++) { const an = r() * PI * 2, d = R * r.entre(0.45, 1.15), px = u + Math.cos(an) * d, pz = v + Math.sin(an) * d * 0.8; if (Math.abs(pz) < 2.3 || Math.abs(pz) > 6.9 && position !== 'roues') continue; const q2 = r(); boite(q2 < 0.45 ? VERRE : q2 < 0.8 ? peint(o.c || '#3a2a20', 0.35) : net('#141312', 0.6), r.entre(0.03, q2 < 0.45 ? 0.08 : 0.28), 0.008 + (q2 > 0.9 ? 0.06 : 0), r.entre(0.02, q2 < 0.45 ? 0.07 : 0.16), px, Y(px, pz) + 0.006, pz, { ry: r() * 6, rz: r.pm(0.15) }); }
  }

  // ---------------------------------------------------------------- les épaves de la grande rue et de la rue transversale
  const E = DEMI_PI, O = -DEMI_PI;
  epave(fourgon, { brulee: true }, -57.5, -4.7, E + 0.14);
  epave(auto, { c: '#16223e', livree: 'police', casse: 0.35 }, -55, 4.5, E + 0.30);
  epave(fourgon, { c: '#dcdad0', livree: 'ambulance', casse: 0.3, porte: true }, -38.5, 4.6, O + 0.12);
  epave(auto, { c: '#6a1c16', ecrase: 0.55 }, -17, -4.6, E - 0.22, 'toit');
  epave(auto, { brulee: true }, -16.5, 4.7, O - 0.2);
  epave(bus, { c: '#2f5a50', bande: '#c9bd9c', casse: 0.75 }, 14.5, -4.65, E + 0.07, 'cote', -1);
  epave(fourgon, { c: '#8a8c88', casse: 0.6 }, 31, 4.6, E + 0.16, 'cote', 1);
  epave(camion, { c: '#28456a' }, 47.5, -4.6, O - 0.12);
  epave(auto, { brulee: true, break_: true }, 58.5, -4.3, E + 0.4);
  epave(auto, { c: '#c09020', break_: true, ecrase: 0.6 }, 73, -4.6, O + 0.25, 'toit');
  epave(bus, { c: '#8a6a24', brulee: true }, 77.5, 4.7, E - 0.09);
  epave(auto, { c: '#16223e', livree: 'police', casse: 0.8 }, 89.5, -4.8, 0.35);
  epave(auto, { c: '#3a4a34', break_: true, casse: 0.7 }, 87.5, 4.6, E - 0.35, 'cote', -1);
  epave(auto, { c: '#5a5e66' }, 107, 3.9, O + 0.5);
  epave(camion, { c: '#7a2418', caisse: '#8a8478', ouvert: false }, 122, -3.9, E + 0.3, 'cote', 1);
  epave(fourgon, { brulee: true }, 141, 3.6, O - 0.4);
  epave(fourgon, { c: '#a8541c', casse: 0.6 }, -6.6, 33.5, 0.08, 'cote', 1);
  epave(auto, { brulee: true }, 1.9, 52, PI + 0.5);

  // ---------------------------------------------------------------- lampadaires le long de toute la rue
  const POTEAU = () => peint('#4a4e4a', 0.3, 0.55, 0.4, 0.5);
  /** sens : côté de la chaussée (+1 vers le sud). etat : penche (rad) ou 'tombe'. */
  function lampadaire(u, v, sens, etat = 0) {
    const y = Y(u, v), s = POTEAU();
    if (etat === 'tombe') { tole.entrer(u, y, v); boite(s, 0.34, 0.5, 0.34, 0, 0.16, 0, { rz: 0.5 }); tige(s, [0.2, 0.42, 0], [6.3, 0.1, -sens * 0.5], 0.1, 0.065); boite(s, 0.62, 0.14, 0.26, 6.6, 0.09, -sens * 0.53, { ry: 0.3, ch: 0.04 }); tole.sortir(); solide(u - 0.25, u + 0.25, v - 0.25, v + 0.25, y + 0.5); return; }
    tole.entrer(u, y - 0.04, v, 0, etat * sens, etat * 0.4); boite(s, 0.3, 0.55, 0.3, 0, 0.27, 0, { ch: 0.03 }); tige(s, [0, 0.3, 0], [0, 6.4, 0], 0.095, 0.062);
    tole.style(s).tube([V(0, 6.35, 0), V(0, 6.9, sens * 0.35), V(0, 7.05, sens * 1.2), V(0, 7.0, sens * 1.75)], 0.036, { seg: 6, pas: 0.3 });
    boite(s, 0.28, 0.15, 0.66, 0, 6.97, sens * 2.0, { ch: 0.05 }); boite(net('#b9b49c', 0.2, 0.3), 0.18, 0.05, 0.4, 0, 6.88, sens * 2.05);
    tole.sortir(); solide(u - 0.15, u + 0.15, v - 0.15, v + 0.15, 7);
  }
  for (const [u, e] of [[-93, 0], [-71, 0], [-51, 0.06], [-36, 0], [-17.5, 0], [12, 'tombe'], [52, 0], [66, 0], [84, -0.09], [101, 0], [123, 0], [146, 0.14]]) lampadaire(u, -7.45, 1, e);
  for (const [u, e] of [[-82, 0], [-60.5, 0], [-39.5, -0.05], [-16, 0.18], [15, 0], [30, 0], [56, 'tombe'], [70, 0], [92.5, 0], [112, -0.12], [134, 0]]) lampadaire(u, 7.45, -1, e);

  // ---------------------------------------------------------------- feux tricolores au carrefour
  function feu(u, v, ry, { penche = 0, orange = false } = {}) {
    const y = Y(u, v), s = POTEAU(); dans([u, y - 0.03, v, ry, penche], () => {
      tige(s, [0, 0, 0], [0, 3.5, 0], 0.075, 0.062); boite(net('#1c1d1a', 0.55, 0.3), 0.32, 0.9, 0.26, 0, 3.25, 0.14, { ch: 0.05 });
      ['#4a0806', '#5a3a04', '#06300e'].forEach((c, i) => { const h = 3.53 - i * 0.28; if (orange && i === 1) lu.style({ c: teinte('#ffa018'), u: [5, 1, r(), 0] }).entrer(0, h, 0.275, 0, DEMI_PI).cylindre(V(), V(0, 0.015, 0), 0.085, 0.085, 12).sortir(); else tige(net(c, 0.15, 0.4), [0, h, 0.26], [0, h, 0.285], 0.085, 0.085, 12); boite(net('#141512'), 0.22, 0.03, 0.14, 0, h + 0.11, 0.33); });
    }); solide(u - 0.12, u + 0.12, v - 0.12, v + 0.12, 3.5);
  }
  feu(-10.7, -7.4, O, { orange: true }); feu(6, 7.4, E, { penche: 0.16 }); feu(6, -7.5, O + 0.3); feu(-10.6, 7.5, 0, { penche: -0.07, orange: true });

  // ---------------------------------------------------------------- panneaux
  /** Panneau sur poteau ; ry : direction vers laquelle il est tourné. */
  function panneau(zone, u, v, ry, { h = 2.35, w = 0.72, ht = w, forme = CARRE, penche = 0, roul = 0, deux = false } = {}) {
    if (devantPorte(u, v)) return; const y = Y(u, v);
    dans([u, y - 0.04, v, ry, penche, roul], () => {
      for (const x of deux ? [-w * 0.35, w * 0.35] : [0]) tige(peint('#8d918c', 0.25, 0.4, 0.7), [x, 0, -0.04], [x, h + ht / 2 - 0.08, -0.04], 0.035, 0.035, 7);
      tole.style(peint('#77776f', 0.35, 0.55, 0.6)); quad(tole, forme.map(([a, b]) => [a * w / 2, h + b * ht / 2, -0.004]), [0, 0, -1]); decal(zone, forme, w, ht, 0, h, 0.006);
    }); solide(u - 0.07, u + 0.07, v - 0.07, v + 0.07, h);
  }
  panneau('quarantaine', -88, -7.9, O, { w: 2.2, ht: 1.1, h: 1.9, deux: true, roul: 0.04 }); panneau('direction', -72.8, 7.9, O, { w: 2.4, ht: 0.75, h: 2.5, deux: true });
  panneau('limite', -80, -7.6, O, { forme: ROND, penche: 0.08 }); panneau('limite', 98, 7.6, E, { forme: ROND, roul: 0.12 });
  for (const [u, v, ry, o] of [[-44, -7.5, O, {}], [-49.8, 7.5, E, {}], [-14.6, -7.6, O, { roul: -0.22 }], [9.6, 7.6, E, {}], [68.5, -7.6, O, {}], [63.8, 7.5, E, { penche: -0.25 }]]) panneau('pieton', u, v, ry, { w: 0.62, ...o });
  panneau('stop', -10.6, 11.6, 0, { forme: OCTO, w: 0.78 }); panneau('stop', 5.8, 13.5, 0, { forme: OCTO, w: 0.78, roul: 0.1 });
  panneau('interdit', 5.6, 17, PI, { forme: ROND }); panneau('danger', 44, -7.6, O, { forme: TRI, w: 0.9, penche: 0.14 }); panneau('danger', -66, 7.6, E, { forme: TRI, w: 0.9 });
  panneau('rue', -11, -8.4, 0, { w: 1.1, ht: 0.55, h: 2.7 }); panneau('rue', 91, 8.2, 0, { w: 1.1, ht: 0.55, h: 2.7, roul: -0.08 });

  // ---------------------------------------------------------------- abribus, bancs, poubelles, cônes
  function abribus(u, v, ry) {
    const y = Y(u, v), s = peint('#2f4a44', 0.22, 0.5, 0.4); dans([u, y, v, ry], () => {
      for (const x of [-1.55, 0, 1.55]) { boite(s, 0.08, 2.4, 0.08, x, 1.2, -0.6); if (x) { boite(s, 0.07, 2.3, 0.07, x, 1.15, 0.6); } }
      boite(s, 3.4, 0.09, 1.6, 0, 2.43, 0, { rx: 0.06, ch: 0.02 }); for (const h of [0.35, 2.15]) boite(s, 3.1, 0.06, 0.05, 0, h, -0.6);
      tole.style(VERRE); quad(tole, [[0.06, 0.4, -0.6], [1.5, 0.4, -0.6], [1.5, 2.1, -0.6], [0.06, 2.1, -0.6]], [0, 0, 1]); for (let i = 0; i < 9; i++) boite(VERRE, r.entre(0.06, 0.2), 0.008, r.entre(0.05, 0.16), r.entre(-1.5, 0.1), 0.006, r.pm(0.7), { ry: r() * 6 });
      boite(s, 0.08, 1.75, 1.0, -1.55, 1.25, -0.08); decal('affiche', CARRE, 0.9, 1.35, -1.505, 1.3, -0.08, DEMI_PI); decal('affiche', CARRE, 0.9, 1.35, -1.595, 1.3, -0.08, -DEMI_PI); decal('bus', CARRE, 0.55, 0.55, 1.55, 2.0, 0.65);
      bois.style({ c: [1, 1, 1], u: [0, 0.2, 0.3, 0.6], l: [0, 0, 0, 0] }); for (const z of [-0.42, -0.22]) bois.barre(V(-0.2, 0.47, z), V(1.35, 0.47, z), 0.17, 0.045, { haut: V(0, 0, 1) }); for (const x of [0, 1.15]) boite(s, 0.06, 0.46, 0.36, x, 0.23, -0.32);
    });
    const c = Math.cos(ry), sn = Math.sin(ry), dur = (a, b, w, d, h) => { const x = u + a * c + b * sn, z = v - a * sn + b * c, ex = Math.abs(w * c) / 2 + Math.abs(d * sn) / 2, ez = Math.abs(w * sn) / 2 + Math.abs(d * c) / 2; solide(x - ex, x + ex, z - ez, z + ez, y + h); };
    dur(0, -0.6, 3.15, 0.1, 2.4); dur(-1.55, -0.08, 0.1, 1.0, 2.1); dur(0.6, -0.32, 1.6, 0.4, 0.55);
  }
  abribus(-68, 9.2, PI); abribus(60, 9.0, PI); abribus(57, -9.2, 0);
  function banc(u, v, ry, renverse = false) {
    if (devantPorte(u, v)) return; const y = Y(u, v); dans([u, y + (renverse ? 0.5 : 0), v, ry, renverse ? -1.9 : 0], () => {
      bois.style({ c: teinte('#5c6a48'), u: [0.6, 0.15, r(), 0.4], l: [0, 0, 0, 0] }); for (const [h, z] of [[0.45, -0.12], [0.45, 0.04], [0.45, 0.2], [0.66, -0.24], [0.84, -0.28]]) bois.barre(V(-0.9, h, z), V(0.9, h, z), 0.13, 0.035, { haut: V(0, h > 0.5 ? 1 : 0, h > 0.5 ? 0 : 1) });
      for (const x of [-0.75, 0.75]) { boite(CHASSIS, 0.06, 0.44, 0.48, x, 0.22, 0); boite(CHASSIS, 0.06, 0.52, 0.06, x, 0.68, -0.29, { rx: -0.14 }); }
    }); const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)); solide(u - 0.9 * c - 0.3 * s, u + 0.9 * c + 0.3 * s, v - 0.9 * s - 0.3 * c, v + 0.9 * s + 0.3 * c, y + 0.9);
  }
  banc(-90, 9.6, PI); banc(-78, -9.4, 0.06); banc(-58.5, 9.6, PI + 0.1, true); banc(25.5, 8.4, PI); banc(46.5, 9.0, PI - 0.08); banc(62.3, -9.4, 0); banc(85.6, -9.5, 0.2, true);
  function poubelle(u, v, couchee = false) {
    if (devantPorte(u, v)) return; const y = Y(u, v), s = peint('#3c5a40', 0.2, 0.55, 0.3), a = r() * 6; tole.entrer(u, y + (couchee ? 0.26 : 0), v, a, couchee ? DEMI_PI : 0);
    tole.style(s).tour([[0, 0.02], [0.23, 0.02], [0.28, 0.82], [0.31, 0.84], [0.31, 0.9], [0.22, 0.88], [0.2, 0.2], [0, 0.2]], 14); tole.sortir();
    if (couchee) for (let i = 0; i < 12; i++) { const px = u + Math.sin(a) * r.entre(0.8, 1.9) + r.pm(0.4), pz = v + Math.cos(a) * r.entre(0.8, 1.9) + r.pm(0.4); boite(net(r.choix(['#bdb8a6', '#8c2a20', '#3a5a7a', '#6a5a3c']), 0.8), r.entre(0.06, 0.22), 0.012, r.entre(0.06, 0.16), px, Y(px, pz) + 0.008, pz, { ry: r() * 6 }); }
    else solide(u - 0.28, u + 0.28, v - 0.28, v + 0.28, y + 0.9);
  }
  for (const [u, v, k] of [[-85, -8.1], [-66, -8.2, 1], [-52, 8.0], [-18.5, 8.2, 1], [25, -8.2], [61, -8.0, 1], [65, 8.1], [90, 8.0], [-70.5, 8.1]]) poubelle(u, v, !!k);
  const cone = (u, v, couche = false) => { const y = Y(u, v); tole.entrer(u, y + (couche ? 0.16 : 0), v, r() * 6, 0, couche ? 1.76 : 0); boite(net('#a03c0c', 0.7), 0.36, 0.035, 0.36, 0, 0.018, 0); tole.style(net('#c84a0e', 0.6)).tour([[0.14, 0.035], [0.095, 0.25]], 10).style(net('#d8d4c8', 0.5)).tour([[0.095, 0.25], [0.068, 0.38]], 10).style(net('#c84a0e', 0.6)).tour([[0.068, 0.38], [0.025, 0.6], [0, 0.6]], 10); tole.sortir(); };
  for (const [u, v, k] of [[-51.2, 3.0], [-51.6, 5.0], [-51.0, 6.4, 1], [-34.6, 2.8], [-34.2, 6.0, 1], [8.0, -3.0, 1], [21.6, -2.6], [43.0, -3.1], [43.3, -5.6, 1], [69.8, 2.7], [85.2, -2.7], [85.6, -4.4, 1], [93, -2.6], [35, 5.9, 1]]) cone(u, v, !!k);
  // pneus perdus, pare-chocs, palettes et papiers le long des caniveaux
  for (const [u, v] of [[-42.5, -6.3], [-12.8, -5.6], [9.5, -6.2], [25.6, 5.8], [55, -6.4], [82.6, -5.8], [-2.6, 31], [99, 4.8]]) { tole.entrer(u, Y(u, v) + 0.1, v, r() * 6, r.pm(0.12)).style(GOMME).tour([[0.2, -0.1], [0.3, -0.11], [0.34, -0.06], [0.34, 0.06], [0.3, 0.11], [0.2, 0.1], [0.2, -0.1]], 16).sortir(); }
  for (const [u, v] of [[-30, 5.9], [24, -6.1], [52, -2.9], [70, 5.9], [-49, 2.9], [84, 3.2]]) boite(peint('#5a5c58', 0.35, 0.4, 0.6), 1.5, 0.07, 0.12, u, Y(u, v) + 0.04, v, { ry: r() * 6, ch: 0.02 });
  for (let i = 0; i < 520; i++) { const u = r.entre(-96, 120), bord = r() < 0.5 ? -1 : 1, v = bord * (7 + (r() < 0.6 ? -r() * r() * 2.6 : r() * r() * 2.4)); if (devantPorte(u, v)) continue; const q = r(); boite(q < 0.5 ? net(r.choix(['#c4bfae', '#a89e84', '#8a8272']), 0.9) : q < 0.75 ? VERRE : net(r.choix(['#4a3a2a', '#6a2a1c', '#2a3a4a']), 0.7), r.entre(0.04, q < 0.5 ? 0.24 : 0.1), 0.006 + (q > 0.93 ? 0.07 : 0), r.entre(0.03, 0.16), u, Y(u, v) + 0.005, v, { ry: r() * 6 }); }

  // ---------------------------------------------------------------- peinture au sol : découpée dans les triangles mêmes du sol
  {
    const ge = sol.geometry, pos = ge.attributes.position, S = ge.attributes.aS, idx = ge.index.array, T = [], P = [], N = [], AP = [], I = [];
    const ZONE = [-102, 102, -8, 14];
    for (let i = 0; i < idx.length; i += 3) {
      const t = [idx[i], idx[i + 1], idx[i + 2]].map(k => [pos.getX(k) - VILLE.x, pos.getY(k), pos.getZ(k) - VILLE.z, S.getX(k), S.getY(k)]), us = t.map(p => p[0]), vs = t.map(p => p[2]);
      const b = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)]; if (b[1] > ZONE[0] && b[0] < ZONE[1] && b[3] > ZONE[2] && b[2] < ZONE[3]) T.push([t, b]);
    }
    // ombres de contact sous les épaves : mêmes triangles, recoupés dans le repère de chaque véhicule (le ciel couvert ne les assoit pas)
    const coupe = (pts, k, lim, s) => { const out = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], da = (a[k] - lim) * s, db = (b[k] - lim) * s; if (da >= 0) out.push(a); if (da * db < 0) { const t = da / (da - db); out.push(a.map((x, j) => x + (b[j] - x) * t)); } } return out; };
    const bande = (u0, u1, v0, v1) => {
      for (const [t, b] of T) {
        if (b[1] <= u0 || b[0] >= u1 || b[3] <= v0 || b[2] >= v1) continue; const q = coupe(coupe(coupe(coupe(t, 0, u0, 1), 0, u1, -1), 2, v0, 1), 2, v1, -1); if (q.length < 3) continue;
        const base = P.length / 3; for (const p of q) { P.push(p[0], p[1] + 0.007, p[2]); N.push(0, 1, 0); AP.push(p[3], p[4]); } for (let k = 1; k < q.length - 1; k++) I.push(base, base + k, base + k + 1);
      }
    };
    // passages piétons : bandes dans le sens de la marche des voitures, et ligne d'arrêt de chaque côté
    for (const u of [-75, -46, -12.6, 7.4, 66]) { for (let v = -6.3; v < 6.1; v += 1.05) bande(u - 1.6, u + 1.6, v, v + 0.52); bande(u - 2.9, u - 2.55, 0.25, 6.5); bande(u + 2.55, u + 2.9, -6.5, -0.25); }
    for (let u = -9.4; u < 4.4; u += 1.05) bande(u, u + 0.52, 8.2, 11.2); bande(-9.4, -2.8, 12.2, 12.55);
    // axe en pointillés, presque effacé
    for (let u = -98; u < 100; u += 6) if (![-75, -46, -12.6, 7.4, 66].some(p => Math.abs(u + 1.4 - p) < 5)) bande(u, u + 2.8, -0.07, 0.07);
    {
      const p2 = [], l2 = [], i2 = [];
      for (const [u, v, ry, a, d] of ombres) {
        const c = Math.cos(ry), sn = Math.sin(ry), R = Math.hypot(a, d);
        for (let i = 0; i < idx.length; i += 3) {
          const x = pos.getX(idx[i]) - VILLE.x, z = pos.getZ(idx[i]) - VILLE.z; if (Math.abs(x - u) > R + 4 || Math.abs(z - v) > R + 4) continue;
          let t = [idx[i], idx[i + 1], idx[i + 2]].map(k => { const dx = pos.getX(k) - VILLE.x - u, dz = pos.getZ(k) - VILLE.z - v; return [dx + u, pos.getY(k), dz + v, (dx * c - dz * sn) / a, (dx * sn + dz * c) / d]; });
          for (const [k, sg] of [[3, 1], [3, -1], [4, 1], [4, -1]]) if (t.length) t = coupe(t, k, -sg, sg); if (t.length < 3) continue;
          const base = p2.length / 3; for (const p of t) { p2.push(p[0], p[1] + 0.005, p[2]); l2.push(p[3], p[4]); } for (let k = 1; k < t.length - 1; k++) i2.push(base, base + k, base + k + 1);
        }
      }
      const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3)); o.setAttribute('aL', new THREE.Float32BufferAttribute(l2, 2)); o.setIndex(i2); o.computeBoundingSphere();
      const mo = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); // l'alpha de l'image sert au rendu : on n'y touche pas
      mo.onBeforeCompile = sh => { sh.vertexShader = 'attribute vec2 aL; varying vec2 vL;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vL = aL;'); sh.fragmentShader = 'varying vec2 vL;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n if (cameraPosition.y < 0.0) discard; vec2 q = vL * vL; diffuseColor.a = 0.82 * (1.0 - smoothstep(0.52, 1.0, sqrt(sqrt(q.x * q.x + q.y * q.y))));'); };
      const m = new THREE.Mesh(o, mo); m.name = 'rues-ombres'; g.add(m);
    }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); q.setAttribute('aP', new THREE.Float32BufferAttribute(AP, 2)); q.setIndex(I); q.computeBoundingSphere();
    const m = new THREE.Mesh(q, matierePeinture()); m.receiveShadow = true; m.name = 'rues-peinture'; g.add(m);
  }

  // ---------------------------------------------------------------- à ramasser près des véhicules
  for (const [u, v, objet, n] of [[-34.9, 4.3, 'bandage', 2], [-52.4, 4.1, 'munitions', 18], [52.6, -2.8, 'conserve', 3], [21.8, -3.6, 'eau', 2], [92.6, -4.6, 'munitions', 12], [25.8, 4.2, 'essence', 1], [-14.2, -3.4, 'argent', 35]]) butin.push({ x: u + VILLE.x, y: Y(u, v) + 0.01, z: v + VILLE.z, objet, n });

  for (const [l, m, nom] of [[tole, M.tole, 'rues-toles'], [bois, M.bois, 'rues-bois'], [noir, M.noir, 'rues-creux'], [aff, M.affiche(planche()), 'rues-panneaux'], [lu, M.lueur, 'rues-feux']]) if (l.nb) { const q = l.maillage(m, nom); if (l === aff || l === lu || l === noir) q.castShadow = false; g.add(q); }
  return { butin };
}
