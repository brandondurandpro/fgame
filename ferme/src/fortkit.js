// Les Palissades : de quoi bâtir. Repère du village : u (x) vers l'est, w (z) vers le sud, y compté depuis le sol.
// Murs dans monde.blocs (le personnage et la caméra s'y arrêtent), meubles et garde-corps dans monde.gardes, plafonds et tabliers dans monde.tabliers (caméra seule).
import * as THREE from 'three';
import { Lot, hasard, teinte, V } from './outils.js';

export const SOL = 0.3, PI = Math.PI;
const L0 = [1, 2, 0.5, 1];
/** Les intervalles de [a, b] que ne couvre aucun trou {a, b}. */
export const decouper = (a, b, trous) => { const o = []; let s = a; for (const t of [...trous].sort((p, q) => p.a - q.a)) { if (t.a > s) o.push([s, Math.min(t.a, b)]); s = Math.max(s, t.b); } if (s < b) o.push([s, b]); return o.filter(([p, q]) => q - p > 0.03); };

export function chantier(M, monde, C) {
  const r = hasard(5150), groupe = new THREE.Group(), dedans = new THREE.Group(); groupe.name = 'palissades'; dedans.name = 'palissades-meubles'; groupe.add(dedans);
  const lots = () => { const o = {}; for (const k of ['bois', 'tole', 'tissu', 'brique', 'mat', 'lueur']) { const l = o[k] = new Lot(); l.r = r; l.entrer(C.x, SOL, C.z); } return o; };
  /** L : le bâti ; I : meubles et menus objets, cachés de loin. */
  const L = lots(), I = lots(), halos = [];
  const K = {
    r, L, I, groupe, dedans, halos, C, monde, M,
    // ---------------------------------------------------------------- styles
    bois: (brun = 0.4, clair = 0.5, creux = 0.1) => ({ c: [1, 1, 1], u: [0, creux, clair, brun], l: L0 }),
    peint: (hex, couv = 0.72) => ({ c: teinte(hex), u: [couv, 0.06, r(), 0.3], l: L0 }),
    uni: (hex, k = 1) => ({ c: teinte(hex, k), u: [0, 0, 0, 0], l: L0 }),
    zinc: (hex, rouille = 0.35) => ({ c: teinte(hex), u: [rouille, 0.1, r(), 0], l: [0.35, 0.55, 0.5, 0] }),
    feu: (hex, k = 3, vacille = 1) => ({ c: teinte(hex), u: [k, vacille, r(), 0], l: L0 }),
    // ---------------------------------------------------------------- pièces
    pave(lot, st, x0, x1, y0, y1, z0, z1, o = {}) { lot.style(st).boite(x1 - x0, y1 - y0, z1 - z0, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, ch: Math.min(0.015, Math.min(x1 - x0, y1 - y0, z1 - z0) * 0.2), arete: 0, ...o }); },
    barre(lot, st, a, b, h, e, o = {}) { const A = V(...a), B = V(...b), d = B.clone().sub(A).normalize(); lot.style(st).barre(A, B, h, e, { haut: Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), ...o }); },
    tronc(lot, st, a, b, r0, r1 = r0, seg = 8) { lot.style(st).cylindre(V(...a), V(...b), r0, r1, seg); },
    boule(lot, st, x, y, z, rx, ry = rx, rz = rx) { lot.style(st).dans([x, y, z, 0, 0, 0, [rx, ry, rz]], l => l.tour([[0, -1], [0.72, -0.7], [1, 0], [0.72, 0.7], [0, 1]], 9, { vif: false })); },
    // ---------------------------------------------------------------- collisions
    boite(L, x0, x1, z0, z1, y0, y1) { L.push({ x0: C.x + x0, x1: C.x + x1, y0: SOL + y0, y1: SOL + y1, z0: C.z + z0, z1: C.z + z1 }); },
    bloc(x0, x1, z0, z1, y0 = -0.5, y1 = 2.8) { K.boite(monde.blocs, x0, x1, z0, z1, y0, y1); },
    garde(x0, x1, z0, z1, y0 = -0.5, y1 = 1.1) { K.boite(monde.gardes, x0, x1, z0, z1, y0, y1); },
    toit(x0, x1, z0, z1, y0, y1 = y0 + 0.2) { K.boite(monde.tabliers, x0, x1, z0, z1, y0, y1); },
    /** Sol plat, ou rampe si y2 diffère : y en x0 (ou z0), y2 en x1 (ou z1). */
    plancher(x0, x1, z0, z1, y, y2 = y, axe = 'x') { monde.planchers.push({ x0: C.x + x0, x1: C.x + x1, z0: C.z + z0, z1: C.z + z1, y: SOL + y, y2: SOL + y2, axe }); },
    segment(a, b, r0, y0 = -1, y1 = 4.1) { monde.obstacles.push({ a: [C.x + a[0], C.z + a[1]], b: [C.x + b[0], C.z + b[1]], r: r0, y0: SOL + y0, y1: SOL + y1 }); },
    rond(x, z, r0, y1 = 2, y0 = -1) { monde.obstacles.push({ x: C.x + x, z: C.z + z, r: r0, y0: SOL + y0, y1: SOL + y1 }); },
    // ---------------------------------------------------------------- murs et sols
    /** Mur le long de `sens` ('x' ou 'z'), posé en f sur l'autre axe, de a à b. trous : {a, b, y0, y1} (y0 = 0 : une porte). sorte : planches, lattes ou rondins. */
    mur(sens, f, a, b, { h = 2.8, trous = [], sorte = 'planches', st, cadre = K.bois(0.85, 0.2), lot = L.bois, volets = null, dehors = 1 } = {}) {
      const X = sens === 'x', P = (s, y, e = 0) => X ? [s, y, f + e] : [f + e, y, s], le = () => typeof st === 'function' ? st() : st || K.bois(0.35 + r() * 0.35, 0.3 + r() * 0.5);
      if (sorte === 'lattes') for (let s = a; s < b - 0.05; s += 0.2) { const l = Math.min(0.19, b - s), c = s + l / 2, T = trous.filter(t => t.a < s + l - 0.03 && t.b > s + 0.03); for (const [y0, y1] of decouper(0, h, T.map(t => ({ a: t.y0, b: t.y1 })))) K.barre(lot, le(), P(c, y0), P(c, y1), l - 0.008, 0.07, { haut: X ? V(1, 0, 0) : V(0, 0, 1) }); }
      else { const ron = sorte === 'rondins', pas = ron ? 0.25 : 0.23; for (let y = ron && !X ? -0.12 : 0.01; y < h - 0.06; y += pas) { const e = Math.min(pas - (ron ? 0 : 0.012), h - y), T = trous.filter(t => t.y0 < y + e - 0.04 && t.y1 > y + 0.04); for (const [s0, s1] of decouper(a, b, T)) { const m = y + e / 2; if (ron) K.tronc(lot, le(), P(s0 === a ? s0 - 0.22 : s0, m), P(s1 === b ? s1 + 0.22 : s1, m), 0.135, 0.125, 8); else K.barre(lot, le(), P(s0, m), P(s1, m), e, 0.09); } } }
      for (const t of trous) { const ep = sorte === 'rondins' ? 0.32 : 0.17;
        for (const s of [t.a, t.b]) K.barre(L.bois, cadre, P(s, t.y0), P(s, t.y1), 0.09, ep, { haut: X ? V(1, 0, 0) : V(0, 0, 1) }); K.barre(L.bois, cadre, P(t.a - 0.1, t.y1 + 0.05), P(t.b + 0.1, t.y1 + 0.05), 0.12, ep + 0.02);
        if (t.y0 > 0.1) { K.barre(L.bois, cadre, P(t.a - 0.08, t.y0), P(t.b + 0.08, t.y0), 0.08, ep + 0.08); K.barre(L.bois, cadre, P((t.a + t.b) / 2, t.y0), P((t.a + t.b) / 2, t.y1), 0.035, 0.05, { haut: X ? V(1, 0, 0) : V(0, 0, 1) }); K.barre(L.bois, cadre, P(t.a, (t.y0 + t.y1) / 2), P(t.b, (t.y0 + t.y1) / 2), 0.035, 0.05);
          if (volets) for (const [s, k] of [[t.a, -1], [t.b, 1]]) { const l = (t.b - t.a) / 2; for (let y = t.y0 + 0.07; y < t.y1; y += 0.16) K.barre(L.bois, K.peint(volets, 0.65), P(s + k * 0.06, y, dehors * 0.13), P(s + k * (0.06 + l), y, dehors * 0.13), 0.14, 0.035); } } }
      const portes = trous.filter(t => t.y0 <= 0.1), B = (s0, s1, y0, y1) => X ? K.bloc(s0, s1, f - 0.09, f + 0.09, y0, y1) : K.bloc(f - 0.09, f + 0.09, s0, s1, y0, y1);
      for (const [s0, s1] of decouper(a, b, portes)) B(s0 === a ? s0 - 0.09 : s0, s1 === b ? s1 + 0.09 : s1, -0.5, h); for (const p of portes) B(p.a, p.b, p.y1, h);
    },
    /** Poteau d'angle. */
    poteau(x, z, h, r0 = 0.11, st = K.bois(0.8, 0.25)) { K.tronc(L.bois, st, [x, -0.2, z], [x, h + 0.04, z], r0, r0 * 0.94, 8); },
    /** Plancher de maison, à 4 cm du sol. */
    parquet(x0, x1, z0, z1, brun = 0.5) { for (let z = z0; z < z1 - 0.02; z += 0.24) { const e = Math.min(0.235, z1 - z), c = x0 + r.entre(1, Math.max(1.1, x1 - x0 - 1)); for (const [a, b] of [[x0, c], [c + 0.006, x1]]) if (b - a > 0.1) K.barre(L.bois, K.bois(brun + r.pm(0.15), 0.35 + r() * 0.35, 0.15), [a, 0.015, z + e / 2], [b, 0.015, z + e / 2], e, 0.05, { haut: V(0, 0, 1), courbe: 0, vrille: 0, bout: 0 }); } K.plancher(x0, x1, z0, z1, 0.04); },
    // ---------------------------------------------------------------- toitures
    /** Toit à deux pans, faîte selon `axe` ; couverture 'bardeaux', 'tole' ou 'chaume'. */
    pignon(x0, x1, z0, z1, { h = 2.8, haut = 1.5, axe = 'x', couv = 'bardeaux', hex = '#6a4a34', debord = 0.42, fond = true } = {}) {
      const X = axe === 'x', a0 = X ? x0 : z0, a1 = X ? x1 : z1, c0 = X ? z0 : x0, c1 = X ? z1 : x1, m = (c0 + c1) / 2, d = (c1 - c0) / 2, pente = haut / d, P = (s, c, y) => X ? [s, y, c] : [c, y, s], S = X ? x => V(x, 0, 0) : x => V(0, 0, x);
      for (const k of [-1, 1]) {
        const bas = [m + k * (d + debord), h - debord * pente], faite = [m, h + haut], lg = Math.hypot(d + debord, haut + debord * pente), dir = P(0, -k * (d + debord), haut + debord * pente), dv = V(...dir).normalize(), N = V(...dir).cross(S(1)).normalize(); if (N.y < 0) N.negate();
        const Q = (f, e = 0) => [bas[0] + (faite[0] - bas[0]) * f + (X ? N.z : N.x) * e, bas[1] + (faite[1] - bas[1]) * f + N.y * e];
        if (couv === 'tole') { const n = Math.ceil((a1 - a0 + 0.6) / 0.045), us = Array.from({ length: n + 1 }, (_, i) => a0 - 0.3 + (a1 - a0 + 0.6) * i / n); L.tole.style(K.zinc(hex, 0.45)).nappe(us, [0, 0.35, 0.7, 1], (u, v) => { const [c, y] = Q(v, 0.045 + 0.022 * Math.sin(u * 2 * PI / 0.19)); return V(...P(u, c, y)); }, { eps: 0.004 }); }
        else { const ch = couv === 'chaume', pas = ch ? 0.34 : 0.27, n = Math.ceil(lg / pas); for (let i = 0; i < n; i++) { const [c, y] = Q((i + 0.5) / n, ch ? 0.09 + (i % 2) * 0.015 : 0.035 + (i % 2) * 0.008), st = ch ? K.uni(hex, 0.75 + r() * 0.4) : K.peint(hex, 0.45 + r() * 0.35); K.barre(ch ? L.tissu : L.bois, st, P(a0 - 0.3 - r() * 0.05, c, y), P(a1 + 0.3 + r() * 0.05, c, y), lg / n * 1.3, ch ? 0.12 : 0.04, { haut: dv, vrille: 0.02, courbe: ch ? 0.02 : 0.006 }); } }
        for (const s of [a0 - 0.28, a1 + 0.28]) K.barre(L.bois, K.bois(0.8, 0.2), P(s, bas[0], bas[1] - 0.04), P(s, faite[0], faite[1] - 0.04), 0.14, 0.05, { haut: N });
      }
      K.tronc(L.bois, K.bois(0.75, 0.25), P(a0 - 0.4, m, h + haut + 0.07), P(a1 + 0.4, m, h + haut + 0.07), 0.08);
      if (fond) for (const s of [a0, a1]) for (let c = c0 + 0.1; c < c1; c += 0.2) { const y = haut * (1 - Math.abs(c - m) / d) - 0.03; if (y > 0.05) K.barre(L.bois, K.bois(0.5 + r() * 0.3, 0.3 + r() * 0.4), P(s, c, h - 0.04), P(s, c, h + y), 0.19, 0.06, { haut: X ? V(0, 0, 1) : V(1, 0, 0) }); }
      K.toit(x0, x1, z0, z1, h);
    },
    /** Toit à quatre pans. */
    croupe(x0, x1, z0, z1, { h = 2.8, haut = 1.6, hex = '#b08a45', couv = 'chaume', debord = 0.45 } = {}) {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2 + debord, hz = (z1 - z0) / 2 + debord, ch = couv === 'chaume', n = 9, y0 = h - 0.12;
      for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, x = hx * (1 - f) + 0.05, z = hz * (1 - f) + 0.05, y = y0 + haut * f + 0.04, st = () => ch ? K.uni(hex, 0.72 + r() * 0.42) : K.peint(hex, 0.45 + r() * 0.35), lot = ch ? L.tissu : L.bois, l = Math.hypot(hz / n, haut / n) * 1.45, ep = ch ? 0.11 : 0.04;
        for (const k of [-1, 1]) { K.barre(lot, st(), [cx - x, y, cz + k * z], [cx + x, y, cz + k * z], l, ep, { haut: V(0, haut, -k * hz).normalize(), vrille: 0.02 }); K.barre(lot, st(), [cx + k * x, y, cz - z], [cx + k * x, y, cz + z], l, ep, { haut: V(-k * hx, haut, 0).normalize(), vrille: 0.02 }); } }
      K.tronc(L.bois, K.bois(0.8, 0.2), [cx, y0 + haut - 0.1, cz], [cx, y0 + haut + 0.35, cz], 0.09, 0.03); K.toit(x0, x1, z0, z1, h);
    },
    /** Toit conique en chaume, sur une case ronde. */
    cone(cx, cz, R, { h = 2.6, haut = 2.0, hex = '#a8823f' } = {}) {
      const n = 7; for (let i = 0; i < n; i++) { const a = i / n, b = Math.min(1, (i + 1.35) / n); L.tissu.style(K.uni(hex, 0.75 + r() * 0.35)).dans([cx, 0, cz], l => l.tour([[R * (1 - a) + 0.09, h - 0.14 + haut * a], [R * (1 - b) + 0.03, h - 0.14 + haut * b + 0.03]], 26)); }
      K.tronc(L.bois, K.bois(0.8, 0.2), [cx, h + haut - 0.3, cz], [cx, h + haut + 0.25, cz], 0.08, 0.02); K.toit(cx - R * 0.75, cx + R * 0.75, cz - R * 0.75, cz + R * 0.75, h);
    },
    // ---------------------------------------------------------------- mobilier (y : hauteur du sol sous le meuble)
    /** Lit de 1 × 2 m centré en (x, z), long selon `sens`, tête vers les coordonnées négatives si k = 1. */
    lit(x, z, sens = 'z', hex = '#8a3a2a', k = 1, y = 0.04) {
      const X = sens === 'x', a = X ? 1.0 : 0.48, b = X ? 0.48 : 1.0, P = (s, t) => X ? [x + s * k, z + t] : [x + t, z + s * k], pv = (lot, st, s0, s1, t0, t1, y0, y1) => { const [ax, az] = P(s0, t0), [bx, bz] = P(s1, t1); K.pave(lot, st, Math.min(ax, bx), Math.max(ax, bx), y + y0, y + y1, Math.min(az, bz), Math.max(az, bz), { ch: 0.03 }); };
      pv(I.bois, K.bois(0.6, 0.35), -1, 1, -0.48, 0.48, 0.18, 0.32); for (const s of [-0.95, 0.95]) for (const t of [-0.43, 0.43]) pv(I.bois, K.bois(0.8, 0.2), s - 0.04, s + 0.04, t - 0.04, t + 0.04, 0, 0.36); pv(I.bois, K.bois(0.6, 0.35), -1.02, -0.96, -0.48, 0.48, 0.2, 0.86);
      pv(I.tissu, K.uni('#c8bc9c'), -0.94, 0.96, -0.44, 0.44, 0.3, 0.46); pv(I.tissu, K.uni(hex), -0.4, 0.99, -0.47, 0.47, 0.34, 0.49); pv(I.tissu, K.uni('#ddd5c0'), -0.88, -0.52, -0.3, 0.3, 0.44, 0.56); K.garde(x - a, x + a, z - b, z + b, -0.5, y + 0.65);
    },
    table(x0, x1, z0, z1, y = 0.04, h = 0.76) {
      const n = Math.max(2, Math.round((z1 - z0) / 0.2)), l = (z1 - z0) / n; for (let i = 0; i < n; i++) K.barre(I.bois, K.bois(0.45 + r() * 0.2, 0.4 + r() * 0.3), [x0, y + h - 0.025, z0 + l * (i + 0.5)], [x1, y + h - 0.025, z0 + l * (i + 0.5)], l - 0.006, 0.05, { haut: V(0, 0, 1) });
      for (const x of [x0 + 0.1, x1 - 0.1]) for (const z of [z0 + 0.09, z1 - 0.09]) K.barre(I.bois, K.bois(0.7, 0.25), [x, y, z], [x, y + h - 0.04, z], 0.08, 0.08); K.garde(x0, x1, z0, z1, -0.5, y + h + 0.1);
    },
    banc(x0, x1, z0, z1, y = 0, h = 0.44) { const X = x1 - x0 > z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; K.barre(I.bois, K.bois(0.5, 0.45), X ? [x0, y + h, cz] : [cx, y + h, z0], X ? [x1, y + h, cz] : [cx, y + h, z1], (X ? z1 - z0 : x1 - x0), 0.07, { haut: X ? V(0, 0, 1) : V(1, 0, 0) }); for (const k of [0.12, 0.88]) K.pave(I.bois, K.bois(0.8, 0.25), X ? x0 + (x1 - x0) * k - 0.05 : x0 + 0.03, X ? x0 + (x1 - x0) * k + 0.05 : x1 - 0.03, y, y + h - 0.03, X ? z0 + 0.03 : z0 + (z1 - z0) * k - 0.05, X ? z1 - 0.03 : z0 + (z1 - z0) * k + 0.05); K.garde(x0, x1, z0, z1, -0.5, y + h + 0.15); },
    tabouret(x, z, y = 0.04) { K.tronc(I.bois, K.bois(0.5, 0.4), [x, y + 0.4, z], [x, y + 0.46, z], 0.19); for (let i = 0; i < 3; i++) { const a = i / 3 * 2 * PI; K.tronc(I.bois, K.bois(0.8, 0.25), [x + Math.cos(a) * 0.16, y, z + Math.sin(a) * 0.16], [x + Math.cos(a) * 0.09, y + 0.41, z + Math.sin(a) * 0.09], 0.025, 0.025, 6); } },
    /** Petits objets posés : pot, bol, bouteille. */
    pot(x, y, z, hex = '#8a5a3a', k = 1, lot = I.mat) { lot.style(K.uni(hex)).dans([x, y, z, 0, 0, 0, k], l => l.tour([[0, 0], [0.06, 0], [0.095, 0.07], [0.08, 0.15], [0.045, 0.17], [0.055, 0.2], [0, 0.19]], 10)); },
    bol(x, y, z, hex = '#7a5230', soupe = '#a8641e') { I.mat.style(K.uni(hex)).dans([x, y, z], l => l.tour([[0, 0], [0.05, 0], [0.09, 0.055], [0.078, 0.055], [0.05, 0.02], [0, 0.02]], 10)); K.tronc(I.mat, K.uni(soupe), [x, y + 0.02, z], [x, y + 0.042, z], 0.07); },
    etagere(x0, x1, z0, z1, y = 0.04, niveaux = [0.5, 1.05, 1.6]) {
      const X = x1 - x0 > z1 - z0; for (const a of [0, 1]) for (const b of [0, 1]) K.pave(I.bois, K.bois(0.8, 0.25), a ? x1 - 0.06 : x0, a ? x1 : x0 + 0.06, y, y + 1.78, b ? z1 - 0.06 : z0, b ? z1 : z0 + 0.06);
      for (const n of niveaux) { K.pave(I.bois, K.bois(0.55, 0.4), x0, x1, y + n - 0.04, y + n, z0, z1); for (let s = (X ? x0 : z0) + 0.2; s < (X ? x1 : z1) - 0.15; s += 0.2 + r() * 0.18) { const px = X ? s : (x0 + x1) / 2, pz = X ? (z0 + z1) / 2 : s; if (r() < 0.6) K.pot(px, y + n, pz, ['#8a5a3a', '#5a6a4a', '#b8a678', '#4a5a6a', '#7a3a28'][r() * 5 | 0], 0.7 + r() * 0.5); else if (r() < 0.6) K.pave(I.bois, K.bois(r(), 0.5), px - 0.08, px + 0.08, y + n, y + n + 0.08 + r() * 0.1, pz - 0.08, pz + 0.08); } }
      K.garde(x0, x1, z0, z1, -0.5, y + 1.8);
    },
    coffre(x0, x1, z0, z1, y = 0.04) { K.pave(I.bois, K.bois(0.9, 0.35), x0, x1, y, y + 0.4, z0, z1); K.pave(I.bois, K.bois(0.75, 0.45), x0 - 0.02, x1 + 0.02, y + 0.4, y + 0.5, z0 - 0.02, z1 + 0.02, { ch: 0.04 }); const X = x1 - x0 > z1 - z0; for (const k of [0.16, 0.84]) K.pave(I.mat, K.uni('#2a2824'), X ? x0 + (x1 - x0) * k - 0.025 : x0 - 0.03, X ? x0 + (x1 - x0) * k + 0.025 : x1 + 0.03, y, y + 0.51, X ? z0 - 0.03 : z0 + (z1 - z0) * k - 0.025, X ? z1 + 0.03 : z0 + (z1 - z0) * k + 0.025); K.garde(x0, x1, z0, z1, -0.5, y + 0.65); },
    tonneau(x, z, y = 0, lot = I, eau = false) { lot.bois.style(K.bois(0.6, 0.35)).dans([x, y, z], l => l.tour([[0, 0.02], [0.27, 0], [0.33, 0.22], [0.34, 0.45], [0.33, 0.66], [0.27, 0.9], [0.24, 0.88], ...(eau ? [] : [[0, 0.86]])], 14)); for (const h of [0.14, 0.72]) lot.mat.style(K.uni('#33302a')).dans([x, y, z], l => l.tour([[0.322, h], [0.335, h + 0.01], [0.33, h + 0.06]], 14)); if (eau) K.tronc(lot.mat, K.uni('#101a1c'), [x, y + 0.7, z], [x, y + 0.8, z], 0.28); K.garde(x - 0.3, x + 0.3, z - 0.3, z + 0.3, -0.5, y + 1.1); },
    caisse(x, z, s = 0.55, y = 0, lot = I) { K.pave(lot.bois, K.bois(0.35 + r() * 0.3, 0.5), x - s / 2, x + s / 2, y, y + s, z - s / 2, z + s / 2); for (const h of [0.06, s - 0.06]) K.pave(lot.bois, K.bois(0.8, 0.3), x - s / 2 - 0.015, x + s / 2 + 0.015, y + h - 0.04, y + h + 0.04, z - s / 2 - 0.015, z + s / 2 + 0.015); K.garde(x - s / 2, x + s / 2, z - s / 2, z + s / 2, -0.5, y + s + 0.15); },
    tapis(x0, x1, z0, z1, hex = '#7a2e24', y = 0.043) { K.pave(I.tissu, K.uni(hex), x0, x1, y, y + 0.006, z0, z1, { ch: 0 }); for (const k of [0.14, 0.3]) K.pave(I.tissu, K.uni('#c89a4a'), x0 + k, x1 - k, y + 0.006, y + 0.007 + k * 0.01, z0 + k, z0 + k + 0.06, { ch: 0 }), K.pave(I.tissu, K.uni('#c89a4a'), x0 + k, x1 - k, y + 0.006, y + 0.007 + k * 0.01, z1 - k - 0.06, z1 - k, { ch: 0 }); },
    /** Lanterne : cage noire, verre chaud, halo. */
    lanterne(x, y, z, lot = L) { K.pave(lot.mat, K.uni('#1c1a16'), x - 0.1, x + 0.1, y + 0.13, y + 0.17, z - 0.1, z + 0.1); K.pave(lot.mat, K.uni('#1c1a16'), x - 0.08, x + 0.08, y - 0.13, y - 0.1, z - 0.08, z + 0.08); for (const a of [-1, 1]) for (const b of [-1, 1]) K.pave(lot.mat, K.uni('#1c1a16'), x + a * 0.07 - 0.008, x + a * 0.07 + 0.008, y - 0.1, y + 0.13, z + b * 0.07 - 0.008, z + b * 0.07 + 0.008); K.pave(lot.lueur, K.feu('#ffb457', 5, 0), x - 0.055, x + 0.055, y - 0.09, y + 0.11, z - 0.055, z + 0.055); K.tronc(lot.mat, K.uni('#1c1a16'), [x, y + 0.17, z], [x, y + 0.24, z], 0.02); halos.push(x, y, z); },
    /** Réunit les lots en maillages. */
    monter() {
      const mats = { bois: M.bois, tole: M.tole, tissu: M.tissu, brique: M.brique, mat: M.simple(0xffffff, { vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }), lueur: M.lueur };
      for (const [jeu, g] of [[L, groupe], [I, dedans]]) for (const [k, l] of Object.entries(jeu)) if (l.nb) { const m = l.maillage(mats[k], 'palissades-' + k); if (k === 'lueur') m.castShadow = false; g.add(m); }
    }
  };
  return K;
}
