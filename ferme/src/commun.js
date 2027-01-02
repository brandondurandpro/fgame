// Mobilier et éléments communs aux immeubles bâtis à l'approche. Repère local de l'immeuble ; un meuble regarde vers +z avant rotation.
import * as THREE from 'three';
import { V, teinte, suite, bruit, lerp } from './outils.js';
import { sty, ACIER, PEINTURE, BOIS } from './immeuble.js';
import { PI, deco, bx, rampe, rideau, plante, tele, colonne } from './etages.js';

export { V, teinte, suite, bruit, lerp, sty, ACIER, PEINTURE, BOIS, PI, deco, bx, rampe, rideau, plante, tele, colonne };
export const BRUT = { c: [1, 1, 1], u: [0, 0, 0, 0], l: [0, 0, 0, 0] };
export const peint = (K, c, u = 0.25, rug = 0.5, met = 0.1) => K.lot('tole').style(PEINTURE(K.r, c, u, rug, met));
export const acier = (K, u = 0.3, c) => K.lot('tole').style(ACIER(K.r, u, c));
export const bois = (K, c = null, u, b) => K.lot('bois').style(BOIS(K.r, c, u, b));
export const tissu = (K, c) => K.lot('tissu').style({ ...BRUT, c: teinte(c) });
export const lueur = (K, c, k = 5, cli = 0) => K.lot('lueur').style({ c: teinte(c), u: [k, cli, K.r(), 0] });
export const verre = K => K.lot('vitre').style(BRUT);
export const noir = K => K.lot('noir').style(BRUT);
/** Boîte posée au sol dans le repère tourné (x, z, ry) : largeur w, profondeur d, de y0 à y1. Renvoie son emprise droite. */
export function emprise(x, z, w, d, ry = 0) { const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), a = (w * c + d * s) / 2, b = (w * s + d * c) / 2; return [x - a, x + a, z - b, z + b]; }
/** Collision et ombre d'un meuble tourné, haut de h à partir du sol. */
export function dur(K, x, z, w, d, h, ry = 0, { y = K.F, y0 = 0, alb = [0.22, 0.18, 0.14] } = {}) { const [a, b, c, e] = emprise(x, z, w, d, ry); return K.meuble(a, b, y + y0, y + h, c, e, alb); }
/** Lampe ronde ou boule lumineuse. */
export function boule(K, x, y, z, R, c, k = 8, cli = 0) { lueur(K, c, k, cli).entrer(x, y, z, 0, 0, 0, [R, R, R]).geo(new THREE.SphereGeometry(1, 14, 10)).sortir(); return K; }
/** Suspension : fil, abat-jour, ampoule et sa lumière. */
export function suspension(K, x, z, { y = K.H - 1.0, c = '#ffc47a', abat = '#3a4a3c', k = 2.6, cli = 0, R = 0.24 } = {}) { acier(K, 0.2, '#2f2a24').cylindre(V(x, y + 0.2, z), V(x, K.H, z), 0.008, 0.008, 6); peint(K, abat, 0.2).entrer(x, y, z).tour([[R, 0], [R * 0.83, 0.09], [R * 0.25, 0.2], [0.02, 0.24]], 20).sortir(); boule(K, x, y + 0.01, z, 0.05, c, 10, cli); K.lampe(x, y - 0.1, z, c, k, 0.06); return K; }
/** Cloison pleine hauteur, percée de portes [début, fin] et de baies [début, fin, bas, haut] (hauteurs au-dessus du sol). axe : direction de l'épaisseur. */
export function mur(K, axe, c, a0, a1, s, portes = [], baies = [], e = 0.12, y1 = K.H) { const F = K.F; return K.cloison(axe, c - e / 2, c + e / 2, a0, a1, F, y1, [...portes.map(([p, q]) => [p, q, F, F + 2.3]), ...baies.map(([p, q, u, v]) => [p, q, F + u, F + v])], s); }
/** Huisserie et vantail entrouvert d'une porte percée dans une cloison. */
export function porte(K, axe, c, a0, a1, ouvert = 1.2, coul = '#7d8c80', { hublot = false } = {}) { const F = K.F, w = a1 - a0, ry = axe === 'x' ? -PI / 2 : 0, P = (a, d = 0) => axe === 'x' ? [c + d, F, a] : [a, F, c + d];
  for (const a of [a0, a1]) peint(K, coul, 0.35).dans([...P(a), ry], l => l.boite(0.07, 2.34, 0.18, { y: 1.17, ch: 0.008 })); peint(K, coul, 0.35).dans([...P((a0 + a1) / 2), ry], l => l.boite(w + 0.1, 0.08, 0.18, { y: 2.34, ch: 0.008 }));
  if (ouvert === null) return; const [x, , z] = P(a0 + 0.04), rv = ry + ouvert; peint(K, coul, 0.3, 0.45).dans([x, F, z, rv], l => { l.boite(w - 0.1, 2.24, 0.045, { x: (w - 0.1) / 2, y: 1.14, ch: 0.008 }); }); acier(K, 0.15, '#b8b4a8').dans([x, F, z, rv], l => { for (const s of [1, -1]) l.boite(0.14, 0.03, 0.05, { x: w - 0.25, y: 1.05, z: s * 0.05 }); }); if (hublot) noir(K).dans([x, F, z, rv], l => l.entrer((w - 0.1) / 2, 1.62, 0, 0, PI / 2).cylindre(V(0, -0.027, 0), V(0, 0.027, 0), 0.16, 0.16, 20).sortir()); }
/** Comptoir de x0 à x1, z0 à z1, plateau débordant. */
export function comptoir(K, x0, x1, z0, z1, { h = 1.05, corps = '#5b4a3a', dessus = '#2e2620', metal = false } = {}) { const F = K.F; bx(metal ? peint(K, corps, 0.3, 0.45, 0.3) : bois(K, corps, 0.55), x0, x1, F, F + h - 0.05, z0, z1); bx(metal ? acier(K, 0.2, dessus) : bois(K, dessus, 0.35), x0 - 0.06, x1 + 0.06, F + h - 0.05, F + h, z0 - 0.06, z1 + 0.06); return K.meuble(x0, x1, F, F + h, z0, z1); }
/** Table à quatre pieds. */
export function table(K, x, z, w, d, { h = 0.76, ry = 0, plateau = '#6a4a32', pied = '#3a3029', metal = false, renversee = false } = {}) { const F = K.F, pose = renversee ? [x, F + d / 2, z, ry, PI / 2] : [x, F, z, ry]; (metal ? acier(K, 0.2, plateau) : bois(K, plateau, 0.4)).dans(pose, l => l.boite(w, 0.05, d, { y: renversee ? 0 : h - 0.025, ch: 0.008 })); acier(K, 0.4, pied).dans(pose, l => { for (const a of [1, -1]) for (const b of [1, -1]) l.boite(0.05, h - 0.05, 0.05, { x: a * (w / 2 - 0.08), y: renversee ? -(h - 0.05) / 2 : (h - 0.05) / 2, z: b * (d / 2 - 0.08) }); }); return dur(K, x, z, w, renversee ? h : d, renversee ? d : h, ry); }
/** Étagère murale à plusieurs planches ; contenu(x, y, z) est appelé à intervalles. */
export function etagere(K, x, z, w, ry, { n = 4, h = 2.0, d = 0.34, coul = '#b9bcb2', contenu = null, plein = 0.6, pas = [0.14, 0.3] } = {}) { const F = K.F, r = K.r, cs = Math.cos(ry), sn = Math.sin(ry); peint(K, coul, 0.3).dans([x, F, z, ry], l => { for (const s of [1, -1]) l.boite(0.03, h, d, { x: s * w / 2, y: h / 2 }); l.boite(w, h, 0.015, { y: h / 2, z: -d / 2 }); for (let i = 0; i <= n; i++) l.boite(w, 0.025, d, { y: 0.08 + i * (h - 0.1) / n, ch: 0.004 }); });
  if (contenu) for (let i = 0; i < n; i++) for (let a = -w / 2 + 0.12; a < w / 2 - 0.08; a += r.entre(...pas)) if (r() < plein) { const q = r.pm(d * 0.18); contenu(x + a * cs + q * sn, F + 0.095 + i * (h - 0.1) / n, z - a * sn + q * cs); }
  return dur(K, x, z, w, d, h, ry); }
/** Flacon ou bocal sur une étagère ; lum : liquide qui luit. */
export function flacon(K, x, y, z, { c, h, lum = 0 } = {}) { const r = K.r; c ??= r.choix(['#7a4a1f', '#d8d4c6', '#3d6a7a', '#5a7a3a', '#8a2a24']); h ??= r.entre(0.08, 0.17); const R = h * r.entre(0.2, 0.3); (lum ? lueur(K, c, lum) : peint(K, c, 0.02, 0.2)).entrer(x, y, z).tour([[0, 0], [R, 0], [R * 1.05, h * 0.6], [R * 0.45, h * 0.78], [R * 0.5, h], [0, h + 0.005]], 10).sortir(); return K; }
/** Terrasse d'un toit : étanchéité autour de l'édicule et acrotère infranchissable. */
export function terrasse(K, { sol = '#807a70', mur: couleur = '#a8a294', h = 0.95 } = {}) {
  const { F, C } = K, { L, P, cage } = K.bat, PL = sty('enduit', couleur, { sale: 0.95, e: 0.35 });
  for (const [a, b, c, d] of [[0.3, L - 0.3, 0.3, cage.pal], [cage.x1, L - 0.3, cage.pal, P - 0.3]]) { const l = deco(K, 'terre', sol, { e: 0.35, sale: 0.5, rug: 0.95, teint: 0.8, hum: 0.3 }), id = [[a, c], [b, c], [b, d], [a, d]].map(([x, z]) => l.sommet(V(x, F, z), V(0, 1, 0), x, z)); l.tri(id[0], id[1], id[2]); l.tri(id[0], id[2], id[3]); C.plein(a, b, F - 0.02, F, c, d, [0.28, 0.26, 0.23], false); C.sol(a, b, c, d, F); }
  for (const [a, b, c, d] of [[0, L, 0, 0.3], [0, L, P - 0.3, P], [0, 0.3, 0.3, P - 0.3], [L - 0.3, L, 0.3, P - 0.3]]) { C.bloc(a, b, F, F + h, c, d, { ...PL, ch: 0 }); bx(deco(K, 'enduit', '#9c937f', { e: 0.3, sale: 1 }), a - 0.05, b + 0.05, F + h, F + h + 0.08, c - 0.05, d + 0.05); K.bute(a, b, F, F + 2.4, c, d); }
  K.panneau('n5', cage.x1 + 0.212, F + 1.72, P - 5.25, PI / 2, 0.62, { sale: 0.7, ecaille: 0.4 });
}
// ---------------------------------------------------------------- hôpital, chambres et salles
/** Lit médical : cadre tubulaire, matelas, oreiller, couverture froissée. */
export function lit(K, x, z, ry, { drap = '#b9b6a4', couverture = '#6f8c86', defait = 0.5, barres = true } = {}) { const F = K.F, r = K.r, P = [x, F, z, ry];
  acier(K, 0.35, '#b8b6ac').dans(P, l => { for (const s of [1, -1]) { for (const q of [-0.98, 0.98]) l.cylindre(V(s * 0.43, 0.05, q), V(s * 0.43, q < 0 ? 1.05 : 0.8, q), 0.022, 0.022, 8); l.boite(0.05, 0.07, 1.96, { x: s * 0.43, y: 0.45 }); if (barres && s > 0 && r() < 0.8) l.tube([V(s * 0.47, 0.55, -0.55), V(s * 0.47, 0.88, -0.5), V(s * 0.47, 0.88, 0.25), V(s * 0.47, 0.55, 0.3)], 0.014, { seg: 6, pas: 0.12 }); } for (const [q, h] of [[-0.98, 1.02], [-0.98, 0.72], [0.98, 0.78]]) l.cylindre(V(-0.43, h, q), V(0.43, h, q), 0.018, 0.018, 8); });
  noir(K).dans(P, l => { for (const s of [1, -1]) for (const q of [-0.98, 0.98]) l.boite(0.07, 0.09, 0.09, { x: s * 0.43, y: 0.045, z: q }); });
  tissu(K, drap).dans(P, l => { l.boite(0.84, 0.16, 1.9, { y: 0.56, ch: 0.05 }); l.boite(0.55, 0.10, 0.34, { x: r.pm(0.06), y: 0.69, z: -0.72, ry: r.pm(0.2), ch: 0.045 }); });
  const g = r() * 40, d = r() < defait; tissu(K, couverture).dans(P, l => l.nappe(suite(-0.5, 0.5, 14), suite(0, 1, 18), (u, v) => { const q = lerp(d ? 0.05 : -0.35, 0.97, v), bord = Math.max(0, Math.abs(u) - 0.40); return V(u + (d ? 0.18 * v : 0), 0.66 - bord * 3.2 + (bruit(u * 5 + g, v * 6) - 0.5) * (d ? 0.14 : 0.035) + (d && v < 0.25 ? 0.07 * (1 - v * 4) : 0), q + (d ? (bruit(u * 4 + g) - 0.5) * 0.25 : 0)); }));
  return dur(K, x, z, 0.92, 2.04, 0.92, ry); }
/** Chariot-brancard. */
export function brancard(K, x, z, ry, { drap = '#a8a596', corps = false } = {}) { const F = K.F, P = [x, F, z, ry];
  acier(K, 0.35, '#a6a49a').dans(P, l => { for (const s of [1, -1]) { l.boite(0.04, 0.05, 1.9, { x: s * 0.33, y: 0.72 }); for (const q of [-0.75, 0.75]) l.cylindre(V(s * 0.28, 0.12, q), V(s * 0.28, 0.72, q), 0.02, 0.02, 8); l.cylindre(V(s * 0.28, 0.2, -0.75), V(s * 0.28, 0.6, 0.75), 0.014, 0.014, 7); } for (const q of [-0.95, 0.95]) l.cylindre(V(-0.33, 0.8, q), V(0.33, 0.8, q), 0.017, 0.017, 7); });
  noir(K).dans(P, l => { for (const s of [1, -1]) for (const q of [-0.75, 0.75]) l.entrer(s * 0.28, 0.08, q, 0, 0, PI / 2).cylindre(V(0, -0.03, 0), V(0, 0.03, 0), 0.08, 0.08, 14).sortir(); });
  tissu(K, drap).dans(P, l => l.boite(0.62, 0.09, 1.86, { y: 0.80, ch: 0.04 }));
  if (corps) { const g = K.r() * 30; tissu(K, '#bdb7a4').dans(P, l => l.nappe(suite(-0.42, 0.42, 16), suite(-0.92, 0.92, 34), (u, v) => { const t = (v + 0.92) / 1.84, forme = t < 0.16 ? 0.19 * Math.sin(t / 0.16 * PI) + 0.05 : t < 0.55 ? 0.20 : t < 0.9 ? 0.14 : 0.2, a = Math.max(0, 1 - (u / 0.3) ** 2); return V(u, 0.855 + forme * Math.sqrt(a) - Math.max(0, Math.abs(u) - 0.31) * 3 + (bruit(u * 9 + g, v * 7) - 0.5) * 0.03, v); })); }
  return dur(K, x, z, 0.72, 2.0, 0.95, ry); }
/** Potence à perfusion. */
export function perfusion(K, x, z, { tombe = false } = {}) { const F = K.F, P = tombe ? [x, F + 0.04, z, K.r() * 6, 0, PI / 2] : [x, F, z, K.r() * 6]; acier(K, 0.15, '#b9b7ae').dans(P, l => { l.cylindre(V(0, 0.05, 0), V(0, 1.85, 0), 0.013, 0.013, 8); for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * PI; l.cylindre(V(0, 0.09, 0), V(Math.cos(a) * 0.22, 0.02, Math.sin(a) * 0.22), 0.012, 0.012, 6); } l.cylindre(V(-0.14, 1.83, 0), V(0.14, 1.83, 0), 0.008, 0.008, 6); }); peint(K, K.r() < 0.4 ? '#8a3a34' : '#c9d2c4', 0.02, 0.15).dans(P, l => l.boite(0.11, 0.18, 0.045, { x: 0.12, y: 1.68, ch: 0.02 })); noir(K).dans(P, l => l.tube([V(0.12, 1.6, 0), V(0.16, 1.1, 0.04), V(0.24, 0.75, 0.16)], 0.004, { seg: 4, pas: 0.12 })); if (!tombe) K.bute(x - 0.1, x + 0.1, F, F + 1.8, z - 0.1, z + 0.1); }
/** Rangée de sièges d'attente sur une poutre. */
export function sieges(K, x, z, n, ry, coul = '#3f6a70') { const F = K.F, r = K.r, w = n * 0.56; acier(K, 0.35, '#57524a').dans([x, F, z, ry], l => { l.boite(w, 0.07, 0.09, { y: 0.34 }); for (const s of [1, -1]) { l.boite(0.07, 0.34, 0.07, { x: s * (w / 2 - 0.15), y: 0.17 }); l.boite(0.07, 0.03, 0.5, { x: s * (w / 2 - 0.15), y: 0.02 }); } });
  for (let i = 0; i < n; i++) { if (r() < 0.14) continue; peint(K, coul, 0.22, 0.35).dans([x, F, z, ry], l => l.entrer((i + 0.5) * 0.56 - w / 2, 0.42, 0, r.pm(0.06)).boite(0.48, 0.055, 0.44, { ch: 0.022 }).boite(0.48, 0.42, 0.05, { y: 0.30, z: -0.24, rx: -0.18, ch: 0.022 }).sortir()); }
  return dur(K, x, z, w, 0.52, 0.86, ry); }
