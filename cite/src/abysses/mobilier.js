// Le gros mobilier, dans la même langue que la charpente : châssis chanfreinés, pieds, boulons, panneaux rainurés,
// arêtes usées. Chaque fonction pose ses pièces dans le kit ; les places et les collisions restent celles de salles.js.
// Repère d'un meuble : x à droite, y vers le haut, z vers l'avant (cap = rotation autour de la verticale).
import { bloc, rouleau, boulon, tube, transformer } from './navire/aretes.js';
import { Z } from './navire/modele.js';
import { T, RY, RZ, RX, oct, panneau } from './kit.js';

const place = (x, z, cap = 0, y = 0) => T(x, y, z).multiply(RY(cap));
/** Rainures horizontales découpées dans une plaque. */
const fentes = (x0, x1, y, n, pas) => Array.from({ length: n }, (_, k) => oct(x0, y + k * pas, x1, y + k * pas + 0.022, 0.008));

/** Banquette : pieds pleins, jupe rainurée, assises séparées ; dossier en option. */
export function banquette(ch, salle, x, z, cap, { long = 2.6, prof = 0.68, assise = Z.coussin, dossier = false, feu = Z.bandeau } = {}) {
  const p = ch.piece(`banq${long}${prof}${assise}${dossier}${feu}`, () => {
    const s = [], n = Math.max(1, Math.round(long / 0.85)), w = long / n, d = prof;
    for (const u of [-long / 2 + 0.08, ...(long > 2.4 ? [0] : []), long / 2 - 0.08]) {
      s.push([Z.peint, bloc(0.14, 0.38, d, u, 0.19, 0, 0.045)], [Z.noir, bloc(0.18, 0.05, d + 0.04, u, 0.025, 0, 0.012)]);
      s.push([Z.acier, boulon([u, 0.27, d / 2], [0, 0, 1], 0.02)], [Z.acier, boulon([u, 0.11, d / 2], [0, 0, 1], 0.02)]);
    }
    s.push([Z.sombre, bloc(long - 0.16, 0.2, d * 0.62, 0, 0.22, -0.04, 0.03)]);
    s.push([Z.plaque, panneau(oct(-long / 2 + 0.18, 0.13, long / 2 - 0.18, 0.33, 0.06), d * 0.27, 0.04, 0.01, fentes(-long * 0.22, long * 0.22, 0.18, 2, 0.06))]);
    s.push([Z.meca, bloc(long, 0.05, d, 0, 0.395, 0, 0.016)]);
    for (let k = 0; k < n; k++) s.push([assise, bloc(w - 0.035, 0.11, d - 0.08, -long / 2 + (k + 0.5) * w, 0.475, 0.01, 0.045)]);
    s.push([feu, bloc(long - 0.4, 0.016, 0.012, 0, 0.375, d / 2 + 0.002, 0.003)]);
    if (dossier) {
      for (const u of [-long / 2 + 0.06, long / 2 - 0.06]) s.push([Z.meca, bloc(0.09, 0.66, 0.08, u, 0.68, -d / 2 + 0.02, 0.022)]);
      s.push([Z.peint, bloc(long, 0.07, 0.09, 0, 1.0, -d / 2 + 0.02, 0.025)]);
      for (let k = 0; k < n; k++) s.push([assise, bloc(w - 0.05, 0.38, 0.13, -long / 2 + (k + 0.5) * w, 0.76, -d / 2 + 0.07, 0.055)]);
    }
    return s;
  });
  ch.poser(p, place(x, z, cap), salle);
}

/** Casier étanche : porte rainurée, poignée, gonds, hublot d'étiquette et voyant. */
export function casier(ch, salle, x, z, cap, { w = 0.9, h = 2.1, d = 0.5, zone = Z.peint } = {}) {
  const p = ch.piece(`casier${w}${h}${d}${zone}`, () => {
    const s = [
      [zone, bloc(w - 0.02, h, d, 0, h / 2, 0, 0.035)],
      [Z.meca, bloc(w, 0.12, d + 0.03, 0, 0.06, 0, 0.03)], [Z.meca, bloc(w, 0.09, d + 0.03, 0, h - 0.045, 0, 0.028)],
      [zone, panneau(oct(-w / 2 + 0.07, 0.17, w / 2 - 0.07, h - 0.14, 0.11), d / 2 - 0.004, 0.034, 0.01, [...fentes(-w * 0.22, w * 0.22, h - 0.46, 4, 0.052), ...fentes(-w * 0.22, w * 0.22, 0.3, 3, 0.052)])],
      [Z.noir, bloc(0.04, 0.34, 0.045, w / 2 - 0.16, h * 0.52, d / 2 + 0.055, 0.012)],
      [Z.noir, bloc(w * 0.34, 0.11, 0.012, -0.06, h * 0.68, d / 2 + 0.032, 0.004)],
      [Z.ambre, bloc(0.045, 0.02, 0.012, w / 2 - 0.17, h * 0.68, d / 2 + 0.034, 0.004)],
    ];
    for (const y of [h * 0.28, h * 0.74]) s.push([Z.acier, rouleau(0.022, 0.16, 8, 0.005, T(-w / 2 + 0.07, y, d / 2 + 0.035))]);
    for (const u of [-w / 2 + 0.13, w / 2 - 0.13]) for (const y of [0.23, h - 0.2]) s.push([Z.acier, boulon([u, y, d / 2 + 0.03], [0, 0, 1], 0.018)]);
    return s;
  });
  ch.poser(p, place(x, z, cap), salle);
}

/** Paillasse de laboratoire : plateau épais, caissons à portes des deux côtés, liseré. */
export function paillasse(ch, salle, x, z, { long = 7.4, prof = 1.15 } = {}) {
  const p = ch.piece(`paillasse${long}`, () => {
    const n = Math.round(long / 0.9), w = (long - 0.4) / n;
    const s = [
      [Z.laque, bloc(long, 0.075, prof, 0, 0.935, 0, 0.026)],
      [Z.meca, bloc(long - 0.12, 0.055, prof - 0.14, 0, 0.87, 0, 0.012)],
      [Z.sombre, bloc(long - 0.34, 0.72, prof - 0.36, 0, 0.47, 0, 0.03)],
      [Z.noir, bloc(long - 0.5, 0.11, prof - 0.45, 0, 0.055, 0, 0.02)],
    ];
    for (const u of [-long / 2 + 0.1, long / 2 - 0.1]) s.push([Z.peint, bloc(0.17, 0.88, prof - 0.18, u, 0.44, 0, 0.05)], [Z.noir, bloc(0.2, 0.06, prof - 0.14, u, 0.03, 0, 0.015)]);
    for (const face of [0, Math.PI]) {
      const m = RY(face), f = (zone, t) => s.push([zone, transformer(t, m)]);
      for (let k = 0; k < n; k++) {
        const a = -(long - 0.4) / 2 + k * w, b = a + w;
        f(Z.laque, panneau(oct(a + 0.035, 0.17, b - 0.035, 0.8, 0.07), prof / 2 - 0.186, 0.038, 0.01, fentes(a + 0.2, b - 0.2, 0.24, 2, 0.05)));
        f(Z.noir, bloc(w * 0.42, 0.028, 0.035, (a + b) / 2, 0.71, prof / 2 - 0.13, 0.01));
        for (const u of [a + 0.1, b - 0.1]) f(Z.acier, boulon([u, 0.22, prof / 2 - 0.148], [0, 0, 1], 0.015));
      }
      f(Z.cyan, bloc(long - 0.6, 0.014, 0.012, 0, 0.838, prof / 2 - 0.07, 0.003));
    }
    return s;
  });
  ch.poser(p, place(x, z), salle);
}

/** Scaphandre rigide sur son portant : plastron, articulations à bagues, casque à visière, recycleur et flexibles. */
export function scaphandre(ch, salle, x, z, cap, zone) {
  const p = ch.piece(`scaph${zone}`, () => {
    const s = [
      [Z.sombre, rouleau(0.52, 0.1, 8, 0.032, T(0, 0.05, 0))], [Z.meca, rouleau(0.42, 0.03, 8, 0.008, T(0, 0.112, 0))],
      [Z.meca, bloc(0.08, 1.9, 0.08, 0, 1.05, -0.32, 0.018)], [Z.meca, bloc(0.74, 0.07, 0.07, 0, 1.6, -0.3, 0.018)],
      [Z.meca, bloc(0.46, 0.15, 0.3, 0, 0.98, 0, 0.055)], [Z.noir, rouleau(0.2, 0.09, 12, 0.018, T(0, 1.09, 0))],
      [zone, bloc(0.6, 0.44, 0.38, 0, 1.35, 0, 0.11)],
      [Z.plaque, panneau(oct(-0.2, 1.2, 0.2, 1.5, 0.08), 0.165, 0.055, 0.014, fentes(-0.09, 0.09, 1.25, 3, 0.05))],
      [Z.cyan, bloc(0.13, 0.026, 0.012, 0, 1.44, 0.224, 0.004)],
      [Z.bronze, rouleau(0.25, 0.085, 16, 0.022, T(0, 1.615, 0))],
      [zone, rouleau(0.235, 0.3, 8, 0.1, place(0, 0, Math.PI / 8, 1.8))],
      [Z.meca, panneau(oct(-0.18, 1.71, 0.18, 1.93, 0.08), 0.17, 0.065, 0.012, [oct(-0.14, 1.745, 0.14, 1.9, 0.055)])],
      [Z.noir, panneau(oct(-0.145, 1.74, 0.145, 1.905, 0.058), 0.17, 0.052, 0.014)],
      [Z.meca, bloc(0.48, 0.6, 0.2, 0, 1.33, -0.27, 0.06)],
    ];
    for (const u of [-1, 1]) {
      s.push(
        [Z.noir, bloc(0.2, 0.13, 0.32, u * 0.17, 0.19, 0.05, 0.045)], [Z.meca, bloc(0.21, 0.05, 0.34, u * 0.17, 0.14, 0.05, 0.012)],
        [zone, bloc(0.18, 0.32, 0.21, u * 0.17, 0.43, 0, 0.055)], [Z.noir, rouleau(0.095, 0.08, 12, 0.018, T(u * 0.17, 0.61, 0))],
        [zone, bloc(0.2, 0.31, 0.23, u * 0.16, 0.795, 0, 0.065)],
        [Z.acier, rouleau(0.13, 0.15, 12, 0.035, T(u * 0.36, 1.48, 0).multiply(RZ(Math.PI / 2)))],
        [zone, bloc(0.15, 0.27, 0.17, u * 0.42, 1.3, 0, 0.055)], [Z.noir, rouleau(0.083, 0.07, 12, 0.015, T(u * 0.43, 1.13, 0.005))],
        [zone, bloc(0.14, 0.26, 0.16, u * 0.44, 0.97, 0.02, 0.05)], [Z.noir, bloc(0.12, 0.13, 0.14, u * 0.44, 0.775, 0.035, 0.042)],
        [Z.acier, rouleau(0.085, 0.5, 12, 0.04, T(u * 0.13, 1.3, -0.44))], [Z.bronze, rouleau(0.03, 0.06, 8, 0.008, T(u * 0.13, 1.58, -0.44))],
        [Z.noir, tube([[u * 0.13, 1.6, -0.44], [u * 0.24, 1.78, -0.36], [u * 0.27, 1.82, -0.1], [u * 0.2, 1.76, 0.1]], 0.022, 6, 14)],
        [Z.blanc, bloc(0.04, 0.05, 0.035, u * 0.215, 1.94, 0.11, 0.01)],
        [Z.acier, boulon([u * 0.23, 1.47, 0.19], [0, 0, 1], 0.018)], [Z.acier, boulon([u * 0.23, 1.23, 0.19], [0, 0, 1], 0.018)],
      );
    }
    return s;
  });
  ch.poser(p, place(x, z, cap), salle);
}

/** Bouteille de plongée : fond cerclé, ogive, robinet et volant. */
export function bouteille(ch, salle, x, z) {
  const p = ch.piece('bouteille', () => [
    [Z.noir, rouleau(0.172, 0.09, 14, 0.02, T(0, 0.17, 0))], [Z.jaune, rouleau(0.16, 1.22, 14, 0.08, T(0, 0.76, 0))],
    [Z.noir, rouleau(0.168, 0.045, 14, 0.01, T(0, 0.55, 0))], [Z.noir, rouleau(0.168, 0.045, 14, 0.01, T(0, 1.1, 0))],
    [Z.acier, rouleau(0.055, 0.12, 10, 0.014, T(0, 1.42, 0))], [Z.meca, bloc(0.13, 0.07, 0.08, 0, 1.51, 0, 0.018)],
    [Z.noir, rouleau(0.052, 0.035, 8, 0.008, T(0, 1.51, 0.075).multiply(RX(Math.PI / 2)))],
  ]);
  ch.poser(p, place(x, z), salle);
}

/** Caisson de décompression : brides boulonnées, hublots, berceaux et tuyauterie (posé en (x, z), axe selon x). */
export function caisson(ch, salle, x, z) {
  const s = [], couche = (y, u) => T(u, y, 0).multiply(RZ(Math.PI / 2));
  s.push([Z.laque, rouleau(1.03, 3.2, 28, 0.06, couche(1.2, 0))]);
  for (const u of [-1.6, -0.62, 0.62, 1.6]) {
    s.push([Z.peint, rouleau(1.1, 0.13, 28, 0.028, couche(1.2, u))]);
    for (let k = -3; k <= 3; k++) { const a = k * 0.34; s.push([Z.acier, boulon([u + 0.068, 1.2 + Math.sin(a) * 1.04, Math.cos(a) * 1.04], [1, 0, 0], 0.028)]); }
  }
  for (const u of [-1.76, 1.76]) s.push([Z.meca, rouleau(0.86, 0.22, 16, 0.07, couche(1.2, u))], [Z.noir, rouleau(0.42, 0.34, 8, 0.07, couche(1.2, u))]);
  for (const u of [-0.5, 0.5]) {
    s.push([Z.bronze, rouleau(0.3, 0.14, 16, 0.03, T(u, 1.35, 1.01).multiply(RX(Math.PI / 2)))], [Z.ambre, rouleau(0.2, 0.02, 16, 0.004, T(u, 1.35, 1.085).multiply(RX(Math.PI / 2)))]);
    for (let k = 0; k < 8; k++) s.push([Z.acier, boulon([u + Math.cos(k * Math.PI / 4) * 0.25, 1.35 + Math.sin(k * Math.PI / 4) * 0.25, 1.08], [0, 0, 1], 0.02)]);
  }
  for (const u of [-1.1, 1.1]) s.push([Z.sombre, bloc(0.28, 0.46, 1.5, u, 0.23, 0, 0.06)], [Z.noir, bloc(0.34, 0.05, 1.62, u, 0.025, 0, 0.012)]);
  s.push([Z.noir, tube([[-1.3, 1.9, 0.86], [-0.5, 2.28, 0.4], [0.5, 2.28, 0.4], [1.3, 1.9, 0.86]], 0.045, 7, 26)], [Z.bronze, tube([[-1.4, 0.5, 0.86], [0, 0.42, 1.0], [1.4, 0.5, 0.86]], 0.03, 6, 20)]);
  ch.unique(s, salle, { m: T(x, 0, z) });
}

/** Comptoir du bar : façade à panneaux de bois dans un châssis, plateau débordant, repose-pieds. */
export function comptoir(ch, salle, x, z, cap) {
  const p = ch.piece('comptoir', () => {
    const s = [
      [Z.sombre, bloc(3.8, 0.96, 0.62, 0, 0.55, -0.02, 0.035)], [Z.noir, bloc(3.7, 0.08, 0.6, 0, 0.04, -0.04, 0.02)],
      [Z.noir, bloc(4.05, 0.075, 0.92, 0, 1.092, 0.02, 0.028)], [Z.bronze, bloc(3.96, 0.03, 0.84, 0, 1.042, 0.02, 0.008)],
      [Z.bronze, rouleau(0.03, 3.6, 10, 0.008, T(0, 0.23, 0.46).multiply(RZ(Math.PI / 2)))], [Z.ambre, bloc(3.6, 0.018, 0.012, 0, 0.11, 0.3, 0.004)],
    ];
    for (let k = 0; k < 4; k++) {
      const a = -1.88 + k * 0.94;
      s.push([Z.bois, panneau(oct(a + 0.07, 0.17, a + 0.87, 0.94, 0.11), 0.27, 0.05, 0.014, fentes(a + 0.27, a + 0.67, 0.5, 2, 0.08))]);
      for (const u of [a + 0.14, a + 0.8]) for (const y of [0.24, 0.87]) s.push([Z.acier, boulon([u, y, 0.32], [0, 0, 1], 0.017)]);
    }
    for (let k = 0; k <= 4; k++) s.push([Z.bronze, bloc(0.07, 0.94, 0.07, -1.88 + k * 0.94, 0.53, 0.29, 0.02)], [Z.meca, bloc(0.05, 0.05, 0.2, -1.88 + k * 0.94, 0.23, 0.38, 0.012)]);
    return s;
  });
  ch.poser(p, place(x, z, cap), salle);
}
/** Tabouret de bar sur son pied. */
export function tabouret(ch, salle, x, z) {
  const p = ch.piece('tabouret', () => [
    [Z.meca, rouleau(0.22, 0.05, 8, 0.014, T(0, 0.025, 0))], [Z.acier, rouleau(0.04, 0.62, 10, 0.01, T(0, 0.35, 0))],
    [Z.bronze, rouleau(0.15, 0.03, 12, 0.008, T(0, 0.27, 0))], [Z.sombre, rouleau(0.22, 0.07, 8, 0.02, T(0, 0.685, 0))],
    [Z.cuir, rouleau(0.235, 0.09, 16, 0.04, T(0, 0.755, 0))],
  ]);
  ch.poser(p, place(x, z), salle);
}

/** Canapé courbe face à la baie : modules sur un arc de centre (cx, cz), assise, dossier, coque et accoudoirs. */
export function canape(ch, salle, cx, cz, a0 = -0.55, a1 = 0.55, n = 5) {
  const da = (a1 - a0) / n, w = 2.72 * da;
  const module = ch.piece(`canape${n}`, () => [
    [Z.meca, bloc(0.66, 0.2, w * 0.96, 2.76, 0.16, 0, 0.035)], [Z.noir, bloc(0.4, 0.06, 0.1, 2.8, 0.03, 0, 0.012)],
    [Z.cuir, bloc(0.54, 0.22, w - 0.02, 2.69, 0.37, 0, 0.085)],
    [Z.cuir, bloc(0.2, 0.5, w - 0.02, 3.02, 0.73, 0, 0.085)],
    [Z.bronze, bloc(0.07, 0.72, w * 1.1, 3.15, 0.56, 0, 0.022)],
    [Z.bandeau, bloc(0.012, 0.018, w * 0.72, 2.43, 0.17, 0, 0.004)],
    [Z.acier, boulon([3.19, 0.8, 0], [1, 0, 0], 0.022)], [Z.acier, boulon([3.19, 0.32, 0], [1, 0, 0], 0.022)],
  ]);
  const bras = ch.piece('accoudoir', () => [
    [Z.peint, bloc(0.82, 0.56, 0.14, 2.8, 0.34, 0, 0.055)], [Z.cuir, bloc(0.7, 0.09, 0.17, 2.75, 0.65, 0, 0.038)],
    [Z.acier, boulon([2.52, 0.47, 0.072], [0, 0, 1], 0.018)], [Z.acier, boulon([3.06, 0.47, 0.072], [0, 0, 1], 0.018)],
  ]);
  const tourne = a => T(cx, 0, cz).multiply(RY(-a));
  for (let k = 0; k < n; k++) ch.poser(module, tourne(a0 + (k + 0.5) * da), salle);
  for (const a of [a0 - 0.028, a1 + 0.028]) ch.poser(bras, tourne(a), salle);
}

/** Lampadaire : pied boulonné et lanterne octogonale à montants. */
export function lanterne(ch, salle, x, z) {
  const p = ch.piece('lanterne', () => {
    const s = [
      [Z.sombre, rouleau(0.25, 0.07, 8, 0.022, T(0, 0.035, 0))], [Z.meca, rouleau(0.05, 1.62, 8, 0.012, T(0, 0.86, 0))],
      [Z.bronze, rouleau(0.085, 0.09, 8, 0.022, T(0, 0.9, 0))], [Z.bronze, rouleau(0.19, 0.07, 8, 0.022, T(0, 1.7, 0))],
      [Z.bandeau, rouleau(0.125, 0.4, 8, 0.03, T(0, 1.93, 0))], [Z.bronze, rouleau(0.2, 0.08, 8, 0.028, T(0, 2.17, 0))], [Z.meca, rouleau(0.09, 0.06, 8, 0.016, T(0, 2.23, 0))],
    ];
    for (let k = 0; k < 4; k++) s.push([Z.meca, transformer(bloc(0.035, 0.46, 0.03, 0, 1.93, 0.15, 0.008), RY(k * Math.PI / 2 + Math.PI / 4))]);
    return s;
  });
  ch.poser(p, place(x, z), salle);
}

/** Vasque de corail : bac octogonal cerclé, fond lumineux, branches qui se divisent. */
export function vasque(ch, salle, x, z, cap, feu = Z.cyan) {
  const p = ch.piece(`vasque${feu}`, () => {
    const s = [
      [Z.noir, rouleau(0.21, 0.07, 8, 0.02, T(0, 0.035, 0))], [Z.sombre, rouleau(0.18, 0.42, 8, 0.05, T(0, 0.27, 0))],
      [Z.meca, rouleau(0.25, 0.08, 8, 0.024, T(0, 0.5, 0))], [Z.bronze, rouleau(0.19, 0.025, 8, 0.006, T(0, 0.14, 0))],
      [feu, rouleau(0.17, 0.012, 8, 0.003, T(0, 0.544, 0))], [Z.noir, rouleau(0.1, 0.03, 8, 0.008, T(0, 0.555, 0))],
    ];
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4, e = 0.05 + (k % 3) * 0.05, h = 0.22 + ((k * 5) % 7) * 0.045, zone = k % 3 ? Z.orange : Z.rougeC;
      const pied = [Math.cos(a) * 0.04, 0.55, Math.sin(a) * 0.04], coude = [Math.cos(a) * e, 0.55 + h * 0.55, Math.sin(a) * e];
      s.push([zone, tube([pied, coude, [Math.cos(a) * e * 2.1, 0.55 + h, Math.sin(a) * e * 2.1]], 0.017, 5, 6)]);
      s.push([zone, tube([coude, [Math.cos(a + 0.9) * e * 1.5, 0.55 + h * 0.8, Math.sin(a + 0.9) * e * 1.5], [Math.cos(a + 1.3) * e * 1.6, 0.55 + h * 0.98, Math.sin(a + 1.3) * e * 1.6]], 0.01, 5, 5)]);
    }
    for (let k = 0; k < 4; k++) s.push([Z.acier, transformer(boulon([0, 0.5, 0.235], [0, 0, 1], 0.018), RY(k * Math.PI / 2))]);
    return s;
  });
  ch.poser(p, place(x, z, cap), salle);
}

/** Jarre de plantes marines : bac boulonné ; les tiges et les feuilles sont posées par salles.js. */
export function jarre(ch, salle, x, z) {
  const p = ch.piece('jarre', () => {
    const s = [
      [Z.noir, rouleau(0.36, 0.08, 8, 0.024, T(0, 0.04, 0))], [Z.peint, rouleau(0.38, 0.54, 8, 0.09, T(0, 0.35, 0))],
      [Z.bronze, rouleau(0.395, 0.04, 8, 0.01, T(0, 0.23, 0))], [Z.meca, rouleau(0.45, 0.11, 8, 0.032, T(0, 0.66, 0))],
      [Z.noir, rouleau(0.34, 0.02, 8, 0.005, T(0, 0.72, 0))],
    ];
    for (let k = 0; k < 8; k++) s.push([Z.acier, transformer(boulon([0, 0.66, 0.425], [0, 0, 1], 0.02), RY(k * Math.PI / 4))]);
    for (let k = 0; k < 4; k++) s.push([Z.ambre, transformer(bloc(0.1, 0.025, 0.012, 0, 0.45, 0.358, 0.004), RY(k * Math.PI / 2))]);
    return s;
  });
  ch.poser(p, place(x, z), salle);
}

/** Socle et chapeau d'une cuve à spécimens : octogones boulonnés, nervures et voyants. */
export function cuve(ch, salle, x, z) {
  const p = ch.piece('cuve', () => {
    const s = [
      [Z.sombre, rouleau(0.92, 0.38, 8, 0.07, T(0, 0.19, 0))], [Z.meca, rouleau(0.84, 0.13, 24, 0.025, T(0, 0.445, 0))],
      [Z.meca, rouleau(0.84, 0.13, 24, 0.025, T(0, 3.275, 0))], [Z.peint, rouleau(0.86, 0.22, 8, 0.07, T(0, 3.45, 0))],
      [Z.noir, rouleau(0.14, 1.1, 10, 0.02, T(0, 4.1, 0))], [Z.meca, rouleau(0.26, 0.1, 8, 0.025, T(0, 4.52, 0))],
    ];
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, m = RY(a);
      s.push([Z.meca, transformer(bloc(0.07, 2.82, 0.07, 0, 1.86, 0.765, 0.018), m)]);
      s.push([Z.plaque, transformer(bloc(0.3, 0.22, 0.04, 0, 0.19, 0.855, 0.012), m)]);
      s.push([k % 2 ? Z.cyan : Z.ambre, transformer(bloc(0.09, 0.022, 0.012, 0, 0.19, 0.88, 0.004), m)]);
      s.push([Z.acier, boulon([Math.sin(a) * 0.74, 0.51, Math.cos(a) * 0.74], [0, 1, 0], 0.022)]);
    }
    return s;
  });
  ch.poser(p, place(x, z), salle);
}
