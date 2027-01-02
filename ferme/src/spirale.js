// La Vrille : un belvédère en colimaçon. Une rampe continue s'enroule autour d'un fût vitré — cinq tours, une salle par étage, la terrasse à vingt-trois mètres.
// Repère : θ angle parcouru sur la rampe (0 au pied, 10π en haut), θ0 + θ dans le plan (de l'est vers le sud), ρ distance à l'axe, y compté depuis la ville.
// Les tours s'empilent au même (x, z) : ni monde.planchers ni monde.blocs ne savent dire cette forme, elle est calculée (monde.spirales : sol, pousser, rayon, libre).
import * as THREE from 'three';
import { Lot, V, hasard, suite, teinte, clamp, lerp } from './outils.js';
import { VILLE, TROTTOIR } from './relief.js';
import { sty } from './immeuble.js';

const PI = Math.PI, TAU = PI * 2;
/** Axe de la tour, repère de la ville : au bout de la rue du sud, sur l'îlot ouest. */
export const AXE = { u: -22, v: 105 };
const Y0 = TROTTOIR + 0.1, PAS = 4.6, TOURS = 5, H = Y0 + TOURS * PAS, EP = 0.35, FUT = 4.6, R0 = 9.4, CONE = 0.36, AT = TOURS * TAU, PALIER = 1.7, FIN = AT + PALIER, TH0 = -PI / 10, PILIER = 0.8, MUR = 0.11;
/** Bas de rampe : le garde-corps commence à DEPART, le soubassement à SOUBAS ; avant, on monte par le côté. */
const DEPART = 0.55, SOUBAS = 0.41, ARCHE = [5.0, 5.55], PORTE = 0.2;
const Y = k => Y0 + k * PAS, rext = t => R0 - CONE * Math.min(t, AT) / TAU, haut = t => Math.min(H, Y0 + t * PAS / TAU);
const ecart = (a, b) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
/** Portes du fût : l'entrée sous l'arche, puis une salle par tour, là où la rampe arrive à hauteur de son plancher. */
const PORTES = [{ a: (ARCHE[0] + ARCHE[1]) / 2, y0: Y0 - 1, y1: Y0 + 2.8 }, ...[1, 2, 3, 4].map(k => ({ a: 0, y0: Y(k) - 0.5, y1: Y(k) + 2.8 }))];
/** Cloisons rayonnantes : fin du premier tour, joues de l'arche, bout du palier. yc : hauteur qui arrête le corps. */
const MURETS = [{ a: 0, y0: -1, y1: Y(1) - EP }, ...ARCHE.map(a => ({ a, y0: -1, y1: haut(a) - 0.05 })), { a: PALIER, y0: H - 0.1, y1: H + 1.05, yc: H + 1.6 }].map(m => ({ ...m, r0: FUT - 0.1, r1: rext(m.a === PALIER ? AT : m.a || TAU) - 0.12 }));
const vitrage = y => { if (y < Y0 || y > H) return false; const d = (y - Y0) % PAS; return d > 0.9 && d < 3.7; };

const NOMS = { rampe: '#a39782', creme: '#ddd3be', sous: '#c9c0ac', brique: '#a2553a', vert: '#2f6a68' };

function enseigne() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#1f3f42'; g.fillRect(0, 0, 1024, 512); g.strokeStyle = '#e8dcb4'; g.lineWidth = 10; g.strokeRect(18, 18, 988, 476); g.fillStyle = '#e8dcb4'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 112px Georgia, "Liberation Serif", serif'; g.fillText('LA VRILLE', 660, 190); g.font = '46px Georgia, "Liberation Serif", serif'; g.fillText('BELVÉDÈRE COMMUNAL', 660, 320); g.fillText('5 tours · 23 mètres', 660, 395);
  g.lineWidth = 16; g.beginPath(); for (let i = 0; i <= 200; i++) { const a = i / 200 * TAU * 3, r = 10 + i * 0.5; g[i ? 'lineTo' : 'moveTo'](165 + Math.cos(a) * r, 256 + Math.sin(a) * r); } g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function creerSpirale({ M }) {
  const r = hasard(2311), mac = new Lot(), acier = new Lot(), bois = new Lot(), tissu = new Lot(), vit = new Lot(), lu = new Lot(), aff = new Lot(), br = new Lot(), blocs = [], butin = [];
  for (const l of [mac, acier, bois, tissu, vit, lu, aff, br]) l.r = r;
  const cx = VILLE.x + AXE.u, cz = VILLE.z + AXE.v;

  // ---------------------------------------------------------------- styles
  const deco = (k, c, o = {}) => sty(k, c, { sale: 0.35, ...o }).style, enduit = (c, o) => deco('enduit', c, { e: 0.35, ...o });
  const metal = (c, rouille = 0.25) => ({ c: teinte(c), u: [rouille * 0.5, 0.1, r(), 0], l: [0.4, 0.55, 0.1, 0] });
  const planche = (c = null, couv = 0.7) => c ? { c: teinte(c), u: [couv, 0.08, r(), 0.6], l: [0, 0, 0, 0] } : { c: [1, 1, 1], u: [0, 0.1, r(), 0.6], l: [0, 0, 0, 0] };
  const toile = c => ({ c: teinte(c), u: [0, 0, r(), 0], l: [0, 0, 0, 0] }), lueur = (c, k) => ({ c: teinte(c), u: [k, 0, r(), 0] });

  // ---------------------------------------------------------------- pièces courbes
  const pt = (rho, t, y) => V(rho * Math.cos(TH0 + t), y, rho * Math.sin(TH0 + t)), val = (f, t) => typeof f === 'function' ? f(t) : f;
  const arc = (a, b, pas = 0.08) => suite(a, b, Math.max(2, Math.ceil((b - a) / pas)));
  /** Tranche courbe de la rampe ou du fût : de r0 à r1, de y0 à y1, le long des angles `us`. st : un style, ou un par face {e: dehors, i: dedans, h: dessus, b: dessous}. */
  const tranche = (lot, st, us, r0, r1, y0, y1, faces = 'eihb') => {
    const S = f => st.c ? st : st[f], uv = (t, v) => [t * FUT, v];
    const F = { e: (t, v) => pt(val(r1, t), t, lerp(val(y0, t), val(y1, t), v)), i: (t, v) => pt(val(r0, t), t, lerp(val(y1, t), val(y0, t), v)), h: (t, v) => pt(lerp(val(r1, t), val(r0, t), v), t, val(y1, t)), b: (t, v) => pt(lerp(val(r0, t), val(r1, t), v), t, val(y0, t)) };
    for (const f of faces) lot.style(S(f)).nappe(us, [0, 1], F[f], { envers: true, uv });
  };
  /** Boîte rayonnante : de ρ0 à ρ1 à l'angle t, épaisseur e. */
  const rayonnant = (lot, st, t, rho0, rho1, y0, y1, e = 0.22) => { const q = pt((rho0 + rho1) / 2, t, (y0 + y1) / 2); lot.style(st).boite(rho1 - rho0, y1 - y0, e, { x: q.x, y: q.y, z: q.z, ry: -(TH0 + t), ch: 0.015, arete: 0 }); };
  const tube = (lot, st, us, rho, y, ray, seg = 6) => lot.style(st).tube(us.map(t => pt(val(rho, t), t, val(y, t))), ray, { seg, pas: 0.45 });
  const montant = (lot, st, rho, t, y0, y1, e = 0.09) => { const q = pt(rho, t, 0); lot.style(st).boite(e, y1 - y0, e, { x: q.x, y: (y0 + y1) / 2, z: q.z, ry: -(TH0 + t), ch: 0.01, arete: 0 }); };
  const lampe = (rho, t, y, c = '#ffc47a', k = 2.4, s = 0.13) => { const q = pt(rho, t, y); lu.style(lueur(c, k)).boite(s, s * 0.6, s, { x: q.x, y, z: q.z, ry: -(TH0 + t), ch: 0.02 }); };

  // ---------------------------------------------------------------- la rampe
  const creme = enduit(NOMS.creme, { sale: 0.08 }), sousface = enduit(NOMS.sous), chape = deco('dalle', NOMS.rampe, { e: 0.4, sale: 0.6 }), brique = enduit(NOMS.brique, { sale: 0.25 }), vert = enduit(NOMS.vert, { sale: 0.25 });
  const tout = [...arc(0, AT), ...arc(AT, FIN).slice(1)], bord = [DEPART, ...tout.filter(t => t > DEPART)], sous = [0.5, ...tout.filter(t => t > 0.5)];
  tranche(mac, chape, tout, FUT - 0.02, rext, t => haut(t) - 0.02, haut, 'h');
  tranche(mac, sousface, sous, FUT - 0.02, rext, t => haut(t) - EP, haut, 'b');
  tranche(mac, creme, sous, rext, t => rext(t) + 0.02, t => haut(t) - EP, haut, 'e');
  // garde-corps plein : le ruban qui dessine la vrille depuis la rue, liseré vert et couronnement de brique
  tranche(mac, creme, bord, t => rext(t) - 0.22, t => rext(t) + 0.02, haut, t => haut(t) + 0.98, 'ei');
  tranche(mac, brique, bord, t => rext(t) - 0.29, t => rext(t) + 0.09, t => haut(t) + 0.98, t => haut(t) + 1.09);
  tranche(mac, vert, bord, rext, t => rext(t) + 0.04, t => haut(t) + 0.06, t => haut(t) + 0.34, 'ehb');
  tranche(mac, brique, sous, rext, t => rext(t) + 0.05, t => haut(t) - EP - 0.03, t => haut(t) - EP + 0.09, 'ehb');
  for (const t of [DEPART, FIN]) { rayonnant(mac, brique, t, rext(t) - 0.34, rext(t) + 0.14, haut(t) - (t > 1 ? EP : 0.3), haut(t) + 1.22, 0.34); lampe(rext(t) - 0.1, t, haut(t) + 1.28, '#ffd9a0', 3.5, 0.2); }
  for (let t = 2.1; t < FIN - 0.4; t += PI / 2.5) lampe(rext(t) - 0.1, t, haut(t) + 1.13, '#ffc47a', 2.2, 0.11);
  for (let t = TAU + 0.7; t < AT; t += 1.15) { lampe((FUT + rext(t)) / 2, t, haut(t) - EP - 0.035, '#ffc47a', 2.0, 0.24); }

  // ---------------------------------------------------------------- soubassement du premier tour et arche d'entrée
  const pierre = { c: [1.15, 1.05, 0.95] };
  for (const [a, b] of [[SOUBAS, ARCHE[0]], [ARCHE[1], TAU]]) {
    tranche(br, pierre, arc(a, b), t => rext(t) - 0.24, t => rext(t) - 0.02, 0, t => haut(t) - (t < 0.9 ? 0.02 : EP), 'ei');
    for (let t = a + 0.35; t < b - 0.2; t += 0.62) if (haut(t) > 1.2) rayonnant(mac, creme, t, rext(t) - 0.08, rext(t) + 0.03, 0, haut(t) - EP, 0.28);
  }
  for (const m of MURETS.slice(0, 3)) rayonnant(br, pierre, m.a, m.r0, m.r1 + 0.1, 0, m.y1 + (m.a ? 0 : 0.05), 0.24);
  for (const a of ARCHE) rayonnant(mac, brique, a, rext(a) - 0.3, rext(a) + 0.08, 0, haut(a) - EP, 0.38);
  tranche(mac, brique, arc(ARCHE[0], ARCHE[1]), t => rext(t) - 0.3, t => rext(t) + 0.08, t => haut(t) - EP - 0.34, t => haut(t) - EP, 'eib');
  tranche(mac, deco('damier', '#b8b0a0', { e: 0.55 }), arc(ARCHE[0], ARCHE[1]), FUT, R0 - CONE - 0.05, TROTTOIR, TROTTOIR + 0.03, 'h');
  lampe(FUT + 0.14, (ARCHE[0] + ARCHE[1]) / 2, Y0 + 3.02, '#ffd9a0', 3.2, 0.24);

  // ---------------------------------------------------------------- le fût : cinq salles rondes vitrées
  const TEINTES = ['#b9a88a', '#8fa078', '#9ab0b8', '#b07a50', '#8a789a'], SOLS = [['damier', '#b4ac9c'], ['damier', '#c4b08c'], ['parquet', '#8a6a48'], ['moquette', '#6a3a34'], ['parquet', '#9a805a']];
  const dormant = metal('#2c3432', 0.2);
  for (let k = 0; k < TOURS; k++) {
    const y = Y(k), P = PORTES[k], plein = arc(0, TAU), troue = arc(P.a + PORTE, P.a + TAU - PORTE), porte = arc(P.a - PORTE, P.a + PORTE), faces = { e: creme, i: enduit(TEINTES[k], { sale: 0.15 }), h: brique, b: sousface };
    tranche(mac, faces, plein, FUT - 0.22, FUT - 0.02, k ? y - EP : 0, y, 'ei');
    tranche(mac, faces, troue, FUT - 0.22, FUT - 0.02, y, y + 0.9, 'eih');
    tranche(mac, faces, plein, FUT - 0.22, FUT - 0.02, y + 3.7, y + PAS - EP, 'eib');
    tranche(vit, dormant, troue, FUT - 0.12, FUT - 0.11, y + 0.9, y + 3.7, 'e'); tranche(vit, dormant, porte, FUT - 0.12, FUT - 0.11, y + 2.8, y + 3.7, 'e');
    for (let i = 0; i < 12; i++) { const t = P.a + i * TAU / 12 + TAU / 24; if (Math.abs(ecart(P.a, t)) > PORTE) montant(acier, dormant, FUT - 0.11, t, y + 0.9, y + 3.7, 0.08); }
    tube(acier, dormant, troue, FUT - 0.11, y + 2.8, 0.035); tube(acier, dormant, porte, FUT - 0.11, y + 2.8, 0.06);
    for (const s of [-1, 1]) { montant(mac, brique, FUT - 0.11, P.a + s * (PORTE + 0.015), k ? y : 0, y + 2.86, 0.18); }
    // sol et plafond
    tranche(mac, deco(SOLS[k][0], SOLS[k][1], { e: 0.6, sale: 0.5 }), plein, PILIER - 0.1, FUT - 0.1, y - 0.02, y, 'h');
    tranche(mac, sousface, plein, PILIER - 0.1, FUT - 0.1, y + PAS - EP, y + PAS, 'b');
    for (const [rho, t] of [[2.3, 0.5], [2.3, 0.5 + TAU / 3], [2.3, 0.5 + TAU * 2 / 3]]) { const q = pt(rho, t, 0), yl = y + PAS - EP; acier.style(dormant).cylindre(V(q.x, yl - 0.55, q.z), V(q.x, yl, q.z), 0.012, 0.012, 6); acier.style(metal('#3a5a52', 0.35)).cylindre(V(q.x, yl - 0.75, q.z), V(q.x, yl - 0.55, q.z), 0.26, 0.07, 14); lampe(rho, t, yl - 0.76, '#ffd9a0', 2.8, 0.17); }
    // bague de brique au pied de la salle, sur le pilier
    mac.style(brique).cylindre(V(0, y, 0), V(0, y + 0.18, 0), PILIER + 0.06, PILIER + 0.06, 20);
  }
  // pilier central : il traverse les salles et dépasse la terrasse, coiffé d'une vrille de tôle et d'un fanal
  mac.style(enduit('#b4a890', { sale: 0.15 })).cylindre(V(0, 0, 0), V(0, H + 7.2, 0), PILIER, PILIER * 0.86, 24);
  { const n = 2 * TAU, y = u => H + 3.1 + u / n * 5.4, R = u => 2.8 - 2.0 * u / n, us = arc(0, n, 0.14);
    mac.style(brique).nappe(us, [0, 0.5, 1], (u, v) => pt(lerp(PILIER * 0.8, R(u), v), u, y(u) + v * 0.35), { uv: (u, v) => [u, v] });
    tube(acier, metal('#b9a05a', 0.1), us, R, u => y(u) + 0.35, 0.07);
    acier.style(dormant).cylindre(V(0, H + 7.2, 0), V(0, H + 9.6, 0), 0.07, 0.03, 8); lu.style(lueur('#ffd9a0', 5)).boite(0.42, 0.55, 0.42, { y: H + 9.7, ch: 0.12 }); }

  // ---------------------------------------------------------------- la terrasse
  { const dalle = deco('dalle', '#b0a48e', { e: 0.5, sale: 0.6 }), us = arc(0, TAU);
    tranche(mac, dalle, us, PILIER - 0.1, FUT, H - 0.02, H, 'h'); tranche(mac, creme, us, FUT - 0.2, FUT, H - EP, H, 'e');
    const rive = arc(PALIER, TAU - 0.6); for (const y of [0.55, 1.02]) tube(acier, metal('#2f5a56'), rive, FUT - MUR, H + y, y > 1 ? 0.045 : 0.025);
    for (const t of [...suite(PALIER, TAU - 0.6, 12)]) montant(acier, metal('#2f5a56'), FUT - MUR, t, H, H + 1.04, 0.05);
    tranche(mac, brique, rive, FUT - 0.2, FUT, H, H + 0.09, 'eih'); }

  // ---------------------------------------------------------------- le mobilier (boîtes dures dans monde.blocs) et le butin
  /** Repère posé à (ρ, t) au sol de hauteur y, +x le long du mur, +z vers l'axe. */
  const pose = (rho, t, y) => { const q = pt(rho, t, y); return { x: q.x, y, z: q.z, ry: -(TH0 + t) - PI / 2 }; };
  const dur = (rho, t, y, demi, h) => { const q = pt(rho, t, 0); blocs.push({ x0: cx + q.x - demi, x1: cx + q.x + demi, z0: cz + q.z - demi, z1: cz + q.z + demi, y0: y - 0.02, y1: y + h }); };
  const meuble = (rho, t, y, f) => { const p = pose(rho, t, y); for (const l of [acier, bois, tissu, mac]) l.entrer(p.x, p.y, p.z, p.ry); f((lot, st, w, h, d, x, yy, z, o = {}) => lot.style(st).boite(w, h, d, { x, y: yy, z, ch: 0.012, ...o })); for (const l of [acier, bois, tissu, mac]) l.sortir(); };
  const loot = (rho, t, y, objet, n = 1) => { const q = pt(rho, t, 0); butin.push({ x: cx + q.x, y, z: cz + q.z, objet, n }); };
  const table = (rho, t, y, w = 1.3, d = 0.75, h = 0.78) => { meuble(rho, t, y, B => { B(bois, planche(), w, 0.06, d, 0, h - 0.03, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) B(bois, planche('#6a4a30'), 0.07, h - 0.06, 0.07, a * (w / 2 - 0.09), (h - 0.06) / 2, b * (d / 2 - 0.09)); }); dur(rho, t, y, Math.min(w, d) * 0.55, h); };
  const caisse = (rho, t, y, s = 0.7, c = '#7a6a48') => { meuble(rho, t, y, B => { B(bois, planche(c, 0.6), s, s * 0.8, s, 0, s * 0.4, 0); for (const yy of [0.04, s * 0.76]) B(bois, planche(), s + 0.04, 0.08, s + 0.04, 0, yy, 0); }); dur(rho, t, y, s * 0.55, s * 0.8); };
  const etagere = (t, y, garni) => { meuble(FUT - 0.55, t, y, B => { for (const x of [-0.75, 0.75]) B(bois, planche(), 0.06, 1.8, 0.36, x, 0.9, 0); for (const yy of [0.2, 0.75, 1.3, 1.78]) { B(bois, planche('#8a7050'), 1.5, 0.045, 0.36, 0, yy, 0); if (yy < 1.7) for (let x = -0.6; x < 0.65; x += 0.2) if (r() < garni) B(acier, metal(r.choix(['#8a2a1c', '#6a7a4a', '#b08a3a', '#8a8a84'])), 0.11, 0.1 + r() * 0.13, 0.11, x, yy + 0.1, 0); } }); for (const s of [-0.5, 0.5]) dur(FUT - 0.55, t + s / (FUT - 0.55), y, 0.3, 1.8); };
  const banc = (rho, t, y) => { meuble(rho, t, y, B => { B(bois, planche('#5a4a38'), 1.5, 0.07, 0.4, 0, 0.44, 0); for (const x of [-0.6, 0.6]) B(acier, metal('#2c3432'), 0.07, 0.42, 0.36, x, 0.21, 0); }); dur(rho, t, y, 0.35, 0.47); };

  // salle 0, l'accueil : guichet, bancs et plan de la tour
  table(3.0, 2.1, Y(0), 1.8, 0.7, 1.0); loot(3.0, 2.0, Y(0) + 1.0, 'eau'); loot(3.0, 2.22, Y(0) + 1.0, 'conserve'); banc(3.6, 3.4, Y(0)); banc(3.6, 0.7, Y(0)); caisse(3.7, 4.2, Y(0), 0.6);
  // salle 1, la buvette : tables, réserve derrière
  for (const t of [1.6, 4.3]) { table(2.5, t, Y(1)); for (const s of [-1, 1]) meuble(2.5, t + s * 0.42, Y(1), B => { B(bois, planche('#6a4a30'), 0.42, 0.06, 0.42, 0, 0.46, 0); B(acier, metal('#2c3432'), 0.07, 0.44, 0.07, 0, 0.22, 0); }); }
  etagere(3.0, Y(1), 0.75); loot(2.5, 1.6, Y(1) + 0.78, 'repas'); loot(2.5, 4.3, Y(1) + 0.78, 'eau', 2); loot(3.4, 2.75, Y(1), 'conserve', 3);
  // salle 2, le dortoir : trois lits de camp
  for (const t of [1.5, 2.9, 4.3]) { meuble(3.2, t, Y(2), B => { B(acier, metal('#4a5048'), 1.9, 0.08, 0.8, 0, 0.3, 0); for (const x of [-0.85, 0.85]) B(acier, metal('#2c3432'), 0.07, 0.3, 0.7, x, 0.15, 0); B(tissu, toile(r.choix(['#6a7256', '#7a6a58', '#5c6068'])), 1.5, 0.12, 0.78, -0.18, 0.4, 0); B(tissu, toile('#cfc8b6'), 0.34, 0.14, 0.62, 0.72, 0.41, 0); }); for (const s of [-0.5, 0.5]) dur(3.2, t + s / 3.2, Y(2), 0.38, 0.46); }
  etagere(5.4, Y(2), 0.35); loot(3.2, 1.5, Y(2) + 0.47, 'bandage', 2); loot(3.2, 4.3, Y(2) + 0.47, 'bandage'); loot(2.6, 5.5, Y(2), 'batterie');
  // salle 3, l'atelier : établi, fûts et caisses
  table(3.4, 2.8, Y(3), 2.0, 0.8, 0.9); for (const [t, c] of [[4.3, '#6a3a22'], [4.65, '#3a4a42']]) { const q = pt(3.6, t, 0); acier.style(metal(c, 0.5)).cylindre(V(q.x, Y(3), q.z), V(q.x, Y(3) + 0.92, q.z), 0.3, 0.3, 14); dur(3.6, t, Y(3), 0.3, 0.92); }
  caisse(3.5, 1.4, Y(3)); caisse(3.5, 1.42, Y(3) + 0.6, 0.5); loot(3.4, 2.65, Y(3) + 0.9, 'ferraille', 8); loot(3.4, 2.98, Y(3) + 0.9, 'cle'); loot(2.6, 4.4, Y(3), 'essence'); loot(2.8, 1.1, Y(3), 'ferraille', 6);
  // salle 4, la vigie : table des cartes et caisses de munitions
  table(2.6, 3.1, Y(4), 1.6, 1.1, 0.82); meuble(2.6, 3.1, Y(4), B => B(tissu, toile('#d8cca4'), 1.3, 0.012, 0.85, 0, 0.828, 0));
  for (const t of [1.5, 1.9, 4.8]) caisse(3.7, t, Y(4), 0.55, '#4a5036'); loot(3.7, 1.5, Y(4) + 0.44, 'chevrotine', 12); loot(3.7, 1.9, Y(4) + 0.44, 'balles', 20); loot(3.7, 4.8, Y(4) + 0.44, 'munitions', 36); loot(2.6, 3.1, Y(4) + 0.84, 'argent', 35);
  // au passage, sur la rampe
  loot(rext(TAU * 2.5) - 0.8, TAU * 2.5, haut(TAU * 2.5), 'eau');
  // la terrasse : le coffre du sommet, la longue-vue, des bancs et un drapeau
  { const t = 4.2; meuble(2.6, t, H, B => { B(bois, planche('#6a3a22', 0.65), 1.7, 0.5, 0.8, 0, 0.25, 0); B(bois, planche('#6a3a22', 0.65), 1.7, 0.1, 0.8, 0, 0.72, -0.62, { rx: -1.15 }); for (const x of [-0.7, 0, 0.7]) B(acier, metal('#b9a05a', 0.15), 0.09, 0.52, 0.84, x, 0.255, 0); }); for (const s of [-0.5, 0.5]) dur(2.6, t + s / 2.6, H, 0.4, 0.5);
    for (const [dt, objet, n] of [[-0.22, 'balles', 45], [0, 'argent', 250], [0.22, 'chevrotine', 30]]) loot(2.6, t + dt, H + 0.5, objet, n);
    loot(1.7, t - 0.3, H, 'ferraille', 30); loot(1.7, t + 0.3, H, 'munitions', 60); loot(3.5, t - 0.6, H, 'bandage', 3); loot(3.5, t + 0.6, H, 'repas', 2); }
  { const t = 2.4, q = pt(3.5, t, 0); acier.style(metal('#3a4240', 0.2)); for (let i = 0; i < 3; i++) { const a = i * TAU / 3; acier.tube([V(q.x + Math.cos(a) * 0.3, H, q.z + Math.sin(a) * 0.3), V(q.x, H + 1.2, q.z)], 0.022, { seg: 5, pas: 1 }); } const d = pt(1, t, 0); acier.style(metal('#b9a05a', 0.1)).cylindre(V(q.x - d.x * 0.25, H + 1.2, q.z - d.z * 0.25), V(q.x + d.x * 0.42, H + 1.3, q.z + d.z * 0.42), 0.06, 0.095, 12); dur(3.5, t, H, 0.22, 1.3); }
  banc(3.4, 5.4, H); banc(3.4, 3.3, H);
  { const q = pt(3.4, 0.9, 0); /* hors de la vrille de tôle qui coiffe la terrasse */ acier.style(metal('#6a6a62')).cylindre(V(q.x, H, q.z), V(q.x, H + 4.2, q.z), 0.04, 0.025, 8); dur(3.4, 0.9, H, 0.08, 3); tissu.style(toile('#8a2a1c')).nappe(suite(0, 1.5, 12), suite(0, 0.85, 5), (u, v) => V(q.x + u, H + 3.25 + v - 0.06 * u, q.z + Math.sin(u * 4.2) * 0.1 * u), { uv: (u, v) => [u, v] }); }

  // ---------------------------------------------------------------- l'enseigne : sur un poteau au pied de la rampe, et au-dessus de l'arche
  const panneau = (x, y, z, ry, w) => { const h = w / 2; aff.style({ c: [1, 1, 1], u: [0.25, 0.15, r(), 0], l: [0, 0, 0, 0] }).entrer(x, y, z, ry); const N = V(0, 0, 1), q = [aff.sommet(V(-w / 2, -h / 2, 0), N, 0, 0), aff.sommet(V(w / 2, -h / 2, 0), N, 1, 0), aff.sommet(V(w / 2, h / 2, 0), N, 1, 1), aff.sommet(V(-w / 2, h / 2, 0), N, 0, 1)]; aff.tri(q[0], q[1], q[2]); aff.tri(q[0], q[2], q[3]); aff.sortir(); acier.style(metal('#2c3432', 0.4)).boite(w + 0.1, h + 0.1, 0.06, { x: x - Math.sin(ry) * 0.04, y, z: z - Math.cos(ry) * 0.04, ry, ch: 0.01 }); };
  const dehors = t => Math.atan2(Math.cos(TH0 + t), Math.sin(TH0 + t));
  { const t = 0.16, q = pt(R0 + 0.55, t, 0), ry = dehors(t); panneau(q.x, 2.45, q.z, ry, 1.9); for (const s of [-0.8, 0.8]) { const x = q.x + Math.cos(ry) * s, z = q.z - Math.sin(ry) * s; acier.style(metal('#2c3432', 0.4)).cylindre(V(x - Math.sin(ry) * 0.06, 0, z - Math.cos(ry) * 0.06), V(x - Math.sin(ry) * 0.06, 2.9, z - Math.cos(ry) * 0.06), 0.045, 0.045, 8); blocs.push({ x0: cx + x - 0.08, x1: cx + x + 0.08, z0: cz + z - 0.08, z1: cz + z + 0.08, y0: -1, y1: 3 }); } }
  { const t = (ARCHE[0] + ARCHE[1]) / 2, q = pt(rext(t) + 0.14, t, 0); panneau(q.x, haut(t) + 0.48, q.z, dehors(t), 2.2); }

  // ---------------------------------------------------------------- maillages
  const groupe = new THREE.Group(); groupe.name = 'vrille'; groupe.position.set(AXE.u, 0, AXE.v);
  for (const [l, mat, nom, ombre] of [[mac, M.deco, 'vrille-maconnerie', true], [br, M.brique, 'vrille-briques', true], [acier, M.tole, 'vrille-acier', true], [bois, M.bois, 'vrille-bois', true], [tissu, M.tissu, 'vrille-toiles', true], [lu, M.lueur, 'vrille-lueurs', false], [aff, M.affiche(enseigne()), 'vrille-enseignes', false], [vit, M.vitre, 'vrille-vitres', false]]) { const q = l.maillage(mat, nom); q.castShadow = ombre; if (nom === 'vrille-vitres') q.renderOrder = 6; q.layers.enable(1); groupe.add(q); }

  // ---------------------------------------------------------------- collisions
  const polaire = (x, z) => { const t = (Math.atan2(z - cz, x - cx) - TH0) % TAU; return t < 0 ? t + TAU : t; };
  const pres = (x, z, m) => (x - cx) ** 2 + (z - cz) ** 2 <= (R0 + m) ** 2;
  /** Plus haut sol de la tour sous (x, z) sans dépasser lim ; -1000 s'il n'y en a pas. */
  const sol = (x, z, lim) => {
    if (!pres(x, z, 0)) return -1e3; const rho = Math.hypot(x - cx, z - cz); if (rho <= FUT) { for (let k = TOURS; k >= 0; k--) if (Y(k) <= lim) return Y(k); return -1e3; }
    let h = -1e3; for (let t = polaire(x, z); t <= FIN; t += TAU) if (rho <= rext(t)) { const q = haut(t); if (q <= lim && q > h) h = q; } return h;
  };
  /** Sort un corps (cercle de rayon rc, entre y0 et y1) des murs courbes. Modifie p. */
  const pousser = (p, rc, y0, y1) => {
    if (!pres(p.x, p.z, rc + 0.1)) return false; let touche = false;
    const ecarter = (qx, qz, R) => { const ex = p.x - qx, ez = p.z - qz, d2 = ex * ex + ez * ez; if (d2 >= R * R - 1e-9 || d2 < 1e-12) return; const d = Math.sqrt(d2); p.x = qx + ex / d * R; p.z = qz + ez / d * R; touche = true; };
    const vers = (rho, t, R) => ecarter(cx + rho * Math.cos(TH0 + t), cz + rho * Math.sin(TH0 + t), R);
    if (y0 < H + 6 && y1 > -1) ecarter(cx, cz, PILIER + rc);
    let t = polaire(p.x, p.z);
    // le fût : un anneau percé de portes
    if (y0 < H - EP && y1 > -1) { const P = PORTES.find(q => y0 >= q.y0 && y1 <= q.y1 && Math.abs(ecart(q.a, t)) < PORTE); vers(FUT - MUR, P ? P.a + (ecart(P.a, t) < 0 ? -PORTE : PORTE) : t, rc + MUR); }
    // garde-corps de la rampe, un tour après l'autre
    t = polaire(p.x, p.z); for (let j = -1; j <= TOURS; j++) { const a = clamp(t + j * TAU, DEPART, FIN), h = haut(a); if (y0 < h + 1.6 && y1 > h - EP) vers(rext(a) - 0.12, a, rc + 0.13); }
    // soubassement du premier tour
    t = polaire(p.x, p.z); for (const [a0, a1] of [[SOUBAS, ARCHE[0]], [ARCHE[1], TAU]]) { const a = clamp(t, a0, a1); if (y0 < haut(a) - 0.05 && y1 > -1) vers(rext(a) - 0.13, a, rc + 0.13); }
    // cloisons rayonnantes
    for (const m of MURETS) if (y0 < (m.yc ?? m.y1) && y1 > m.y0) { const c = Math.cos(TH0 + m.a), s = Math.sin(TH0 + m.a), k = clamp((p.x - cx) * c + (p.z - cz) * s, m.r0, m.r1); ecarter(cx + c * k, cz + s * k, rc + 0.13); }
    // rive de la terrasse
    if (y0 < H + 1.6 && y1 > H - EP) vers(FUT - MUR, clamp(polaire(p.x, p.z), PALIER, TAU - 0.6), rc + MUR);
    return touche;
  };
  /** Vrai si le point est à moins de m d'une matière. jour : le regard passe les vitres (ni les balles, ni la main, ni la caméra). */
  const plein = (x, y, z, m, jour) => {
    if (y < -1 || y > H + 9 + m || !pres(x, z, m + 0.1)) return false; const dx = x - cx, dz = z - cz, rho = Math.hypot(dx, dz);
    if (rho < PILIER + m && y < H + 7.2) return true; if (y > H + 1.6 + m) return false;
    const t = polaire(x, z);
    if (Math.abs(rho - (FUT - MUR)) < MUR + m && y < H - EP && !(jour && vitrage(y)) && !PORTES.some(q => y > q.y0 && y < q.y1 - m && Math.abs(ecart(q.a, t)) < PORTE - m / FUT)) return true;
    if (rho < FUT) { for (let k = 1; k <= TOURS; k++) if (y < Y(k) + m && y > Y(k) - EP - m) return true; }
    else for (let a = t; a <= FIN; a += TAU) { const R = rext(a); if (rho > R + 0.05 + m) continue; const h = haut(a); if (y < h + m && y > h - EP - m) return true; if (y < h && a < TAU && a > SOUBAS && !(a > ARCHE[0] && a < ARCHE[1]) && rho > R - 0.26 - m) return true; if (a >= DEPART && rho > R - 0.24 - m && y >= h && y < h + 1.09 + m) return true; }
    for (const q of MURETS) if (y > q.y0 && y < q.y1 + m) { const c = Math.cos(TH0 + q.a), s = Math.sin(TH0 + q.a), k = dx * c + dz * s; if (k > q.r0 - m && k < q.r1 + m && Math.abs(dz * c - dx * s) < 0.12 + m) return true; }
    return y > H - EP && y < H + 1.06 + m && t > PALIER && t < TAU - 0.6 && Math.abs(rho - (FUT - MUR)) < 0.08 + m;
  };
  /** Distances d'entrée et de sortie d'un rayon dans le cylindre de la tour, ou null. */
  const corde = (o, d, max) => {
    const ox = o.x - cx, oz = o.z - cz, a = d.x * d.x + d.z * d.z, R = R0 + 0.4; let k0 = 0, k1 = max;
    if (a < 1e-9) { if (ox * ox + oz * oz > R * R) return null; } else { const b = ox * d.x + oz * d.z, q = b * b - a * (ox * ox + oz * oz - R * R); if (q <= 0) return null; const s = Math.sqrt(q); k0 = Math.max(0, (-b - s) / a); k1 = Math.min(max, (-b + s) / a); }
    return k1 > k0 && Math.min(o.y + d.y * k0, o.y + d.y * k1) < H + 10 ? [k0, k1] : null;
  };
  /** Marche le long du rayon jusqu'à la première matière : [dernier point libre, premier point plein], ou null. */
  const premier = (o, d, max, m, jour, pas) => {
    const c = corde(o, d, max); if (!c) return null; const dans = k => plein(o.x + d.x * k, o.y + d.y * k, o.z + d.z * k, m, jour); let avant = c[0], parti = !(c[0] === 0 && dans(0));
    for (let k = c[0]; ; k = Math.min(c[1], k + pas)) { const q = dans(k); if (q && parti) return [avant, k]; if (!q) { parti = true; avant = k; } if (k >= c[1]) return null; }
  };
  const rayon = (o, d, max) => {
    const q = premier(o, d, max, 0, false, 0.08); if (!q) return null; let [a, b] = q; for (let i = 0; i < 7; i++) { const k = (a + b) / 2; if (plein(o.x + d.x * k, o.y + d.y * k, o.z + d.z * k, 0, false)) b = k; else a = k; }
    // sol ou plafond si seule la hauteur fait entrer dans la matière, mur sinon
    const plat = plein(o.x + d.x * a, o.y + d.y * (b + 0.01), o.z + d.z * a, 0, false), x = o.x + d.x * b - cx, z = o.z + d.z * b - cz, l = Math.hypot(x, z) || 1, s = x * d.x + z * d.z > 0 ? -1 : 1;
    return { t: b, n: plat ? [0, d.y > 0 ? -1 : 1, 0] : [s * x / l, 0, s * z / l] };
  };
  const libre = (o, d, max, marge, jour) => { const m = plein(o.x, o.y, o.z, marge, jour) ? 0 : marge, q = premier(o, d, max, m, jour, 0.09); return q ? q[0] : max; };

  // ---------------------------------------------------------------- les morts montent : un point à suivre le long de la rampe
  const mi = t => (FUT + rext(t)) / 2, P = (rho, t) => [cx + rho * Math.cos(TH0 + t), cz + rho * Math.sin(TH0 + t)];
  /** Où en est un corps : { salle } dans le fût (5 : la terrasse), { t } sur la rampe, ou null dehors. */
  const ou = c => {
    const rho = Math.hypot(c.x - cx, c.z - cz), y = c.y; if (rho < FUT - MUR) return { salle: clamp(Math.floor((y - Y0 + 0.6) / PAS), 0, TOURS), rho };
    const f = polaire(c.x, c.z), t = f + TAU * Math.round(((y - Y0) * TAU / PAS - f) / TAU); return rho <= rext(Math.max(0, t)) && t >= 0 && t <= FIN + 0.1 && Math.abs(haut(t) - y) < 0.7 ? { t, rho } : null;
  };
  /** Prochain point à viser pour aller de z jusqu'au joueur J, ou null s'il suffit d'aller droit dessus. */
  const guide = (z, J) => {
    const a = ou(z), b = ou(J); if (!b) return null; const f = polaire(z.x, z.z);
    // le hall se rejoint par l'arche, de face
    if (b.salle === 0) { const e = PORTES[0].a; if (a?.salle === 0) return null; if (a) return a.t > 0.7 ? P(mi(a.t - 0.5), a.t - 0.5) : P(R0 + 1.2, 0.2); return Math.abs(ecart(e, f)) < 0.12 ? P(3, e) : P(R0 + 1.2, Math.abs(ecart(e, f)) < 0.5 ? e : f + clamp(ecart(f, e), -0.5, 0.5)); }
    const but = b.salle != null ? b.salle * TAU : b.t;
    if (!a) return Math.abs(ecart(0.3, f)) < 0.15 ? P(mi(0.9), 0.9) : P(R0 + 1.2, f + clamp(ecart(f, 0.3), -0.5, 0.5));
    if (a.salle != null) { if (a.salle === b.salle) return null; const e = a.salle ? 0 : PORTES[0].a; return Math.abs(ecart(e, f)) < 0.12 && a.rho > 2 ? P(a.salle ? mi(a.salle * TAU) : R0 + 1.2, e) : P(3, e); }
    if (b.salle != null && Math.abs(but - a.t) < 0.12) return P(3, but);
    if (Math.abs(but - a.t) < 0.5) return b.salle != null ? P(mi(but), but) : null;
    const t = a.t + clamp(but - a.t, -0.45, 0.45); return P(mi(t), t);
  };

  let jeu = null, vu = false;
  return {
    groupe, butin, sol, pousser, rayon, libre, plein, blocs,
    emprise: [AXE.u - R0, AXE.u + R0, AXE.v - R0, AXE.v + R0],
    couvre: (x, z) => pres(x, z, 0.5),
    brancher(monde, j) { jeu = j; monde.spirales.push(this); monde.blocs.push(...blocs); },
    maj() {
      if (!jeu || jeu.mode !== 'pied' || !pres(jeu.x, jeu.z, 0)) return;
      if (!vu && !jeu.air && jeu.y > H - 0.1) { vu = true; jeu.son.jouer('chargeur'); jeu.inventaire?.avis('Le sommet de la Vrille : vingt-trois mètres. Le coffre est à toi.'); }
      // comme aux portes barricadées : on glisse aux chasseurs un détour (z.detour), tenu le temps qu'ils l'atteignent
      const horde = jeu.horde; if (horde) for (const z of horde.L) { if (z.etat !== 'suit' || !pres(z.x, z.z, 6)) continue; const q = guide(z, jeu); if (q) { z.detour = q; z.routeT = horde.t + 0.4; } }
    }
  };
}
