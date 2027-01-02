// Les Palissades : les sept maisons et leur mobilier. Toutes ont la porte ouverte, sans battant : les habitants y entrent.
import { V } from './outils.js';
import { PI } from './fortkit.js';

const porte = (a, b) => ({ a, b, y0: 0, y1: 2.31 }), fenetre = (a, b) => ({ a, b, y0: 0.93, y1: 1.86 });
/** Emprises [u0, u1, w0, w1] et noms affichés. */
export const MAISONS = [
  ['La grande maison', -8, 4, -16.5, -10], ['Chez Marthe', 8, 15, -16.5, -10], ['La case ronde', -20.3, -13.7, -11.3, -4.7], ['La maison carrée', -21, -15, 3, 9],
  ['La longère', -12, -2, 10.5, 15.5], ['La longère', -12, -7, 15.5, 20.5], ['La cabane', 1, 7.4, 12, 17.5], ['La forge', 11, 18, 8, 13.5],
];

export function maisons(K) {
  const { L, I, r } = K;
  const coins = (x0, x1, z0, z1, h = 2.8) => { for (const x of [x0, x1]) for (const z of [z0, z1]) K.poteau(x, z, h); };
  const marche = (x0, x1, z0, z1) => K.pave(L.bois, K.bois(0.7, 0.3), x0, x1, -0.05, 0.035, z0, z1);

  // ---- la grande maison : rondins, toit de bardeaux, la longue table de la communauté
  { const st = () => K.bois(0.55 + r() * 0.35, 0.3 + r() * 0.45), o = { sorte: 'rondins', h: 2.8, st, volets: '#4e6a58' };
    K.mur('x', -10, -8, 4, { ...o, trous: [fenetre(-6.4, -5.2), porte(-2.75, -1.25), fenetre(1.0, 2.2)] }); K.mur('x', -16.5, -8, 4, { ...o, dehors: -1, trous: [fenetre(-3.4, -2.2)] }); K.mur('z', -8, -16.5, -10, { ...o, dehors: -1 }); K.mur('z', 4, -16.5, -10, { ...o, trous: [fenetre(-13.9, -12.7)] });
    K.parquet(-7.95, 3.95, -16.45, -9.95); marche(-2.9, -1.1, -10, -9.45); K.pignon(-8, 4, -16.5, -10, { haut: 2.0, hex: '#5e4030' });
    for (const u of [-5, 1]) K.barre(L.bois, K.bois(0.8, 0.25), [u, 2.72, -16.4], [u, 2.72, -10.1], 0.2, 0.16);
    K.table(-6.4, -3.9, -13.4, -12.4); K.banc(-6.3, -4.0, -14.0, -13.65, 0.04); K.banc(-6.3, -4.0, -12.15, -11.8, 0.04); for (const [u, w] of [[-5.9, -13.1], [-5.1, -12.7], [-4.4, -13.15]]) K.bol(u, 0.8, w); K.pot(-5.5, 0.8, -12.95, '#5a6a4a', 1.2);
    K.lit(-7.35, -15.35, 'z', '#8a3a2a'); K.lit(-5.85, -15.35, 'z', '#3a5270'); K.lit(3.35, -15.35, 'z', '#6a5a2a'); K.coffre(0.4, 1.5, -16.35, -15.75); K.etagere(3.45, 3.85, -12.2, -10.6); K.tapis(-3.2, 0.4, -14.9, -12.2);
    // l'âtre, contre le pignon ouest
    for (const [x0, x1, z0, z1, y0, y1] of [[-7.9, -7.2, -12.0, -11.75, 0, 0.9], [-7.9, -7.2, -10.75, -10.5, 0, 0.9], [-7.95, -7.15, -12.05, -10.45, 0.9, 1.12], [-7.95, -7.6, -11.6, -10.9, 1.12, 3.9]]) K.pave(L.brique, K.uni('#ffffff'), x0, x1, y0, y1, z0, z1);
    K.pave(I.lueur, K.feu('#ff4a08', 1.5), -7.82, -7.5, 0.04, 0.08, -11.48, -11.02); for (const [a, b] of [[-11.55, -11.05], [-10.95, -11.5]]) K.tronc(I.bois, K.bois(1, 0, 0.6), [-7.72, 0.11, a], [-7.5, 0.13, b], 0.05, 0.045, 7); K.garde(-7.9, -7.15, -12.0, -10.5, -0.5, 1.2);
    K.lanterne(-2, 2.45, -13.2, I); K.lanterne(-3.15, 2.05, -9.8);
  }
  // ---- chez Marthe : planches peintes ocre, toit de tôle rouillée, faîte nord-sud
  { const st = () => K.peint('#b9823c', 0.62 + r() * 0.2), o = { st, h: 2.8, volets: '#3f6270' };
    K.mur('x', -10, 8, 15, { ...o, trous: [fenetre(8.8, 9.9), porte(10.8, 12.2), fenetre(13.1, 14.2)] }); K.mur('x', -16.5, 8, 15, { ...o, dehors: -1 }); K.mur('z', 8, -16.5, -10, { ...o, dehors: -1, trous: [fenetre(-12.6, -11.5)] }); K.mur('z', 15, -16.5, -10, { ...o, trous: [fenetre(-13.8, -12.7)] }); coins(8, 15, -16.5, -10);
    K.parquet(8.05, 14.95, -16.45, -9.95, 0.3); marche(10.7, 12.3, -10, -9.45); K.pignon(8, 15, -16.5, -10, { axe: 'z', haut: 1.5, couv: 'tole', hex: '#8a4a36' });
    K.lit(14.35, -15.35, 'z', '#5a2f4a'); K.lit(8.65, -15.35, 'z', '#2f5a4a'); K.etagere(10.2, 12.9, -16.4, -15.95); K.table(13.2, 14.7, -12.6, -11.5); K.tabouret(12.8, -12.05); K.bol(13.7, 0.8, -12.0); K.pot(14.3, 0.8, -11.75, '#b8a678');
    K.tapis(10.2, 12.9, -14.6, -12.6, '#2e4a5a'); K.tonneau(8.55, -10.6, 0.04); K.lanterne(11.5, 2.45, -13, I);
  }
  // ---- la case ronde : torchis et lattes, chaume ; la porte regarde l'est
  { const cx = -17, cz = -8, R = 3.3, demi = Math.asin(0.72 / R), P = (a, y, d = R) => [cx + Math.cos(a) * d, y, cz + Math.sin(a) * d];
    for (let i = 0, n = 104; i < n; i++) { const a = i / n * 2 * PI, b = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(b) < demi + 0.02) continue; const fen = Math.abs(Math.abs(b) - PI / 2) < 0.14, haut = { haut: V(-Math.sin(a), 0, Math.cos(a)) }; for (const [y0, y1] of fen ? [[0, 1.0], [1.8, 2.6]] : [[0, 2.6]]) K.barre(L.bois, K.peint('#a9714a', 0.8 + r() * 0.15), P(a, y0), P(a, y1), R * 2 * PI / n - 0.006, 0.1, haut); }
    for (const y of [0.12, 2.52]) for (let i = 0; i < 28; i++) { const a = demi + i / 28 * (2 * PI - 2 * demi), b = demi + (i + 1) / 28 * (2 * PI - 2 * demi); K.tronc(L.bois, K.bois(0.85, 0.2), P(a, y, R + 0.07), P(b, y, R + 0.07), 0.045, 0.045, 6); }
    for (const a of [-demi, demi]) K.tronc(L.bois, K.bois(0.85, 0.25), P(a, -0.1), P(a, 2.45), 0.09); K.barre(L.bois, K.bois(0.85, 0.25), P(-demi, 2.4), P(demi, 2.4), 0.16, 0.2);
    for (let i = 0, n = 72; i < n; i++) { const a = i / n * 2 * PI, x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < demi + 0.05) continue; K.bloc(x - 0.14, x + 0.14, z - 0.14, z + 0.14, -0.5, 2.6); }
    K.bloc(cx + R - 0.2, cx + R + 0.1, cz - 0.75, cz + 0.75, 2.3, 2.6);
    for (let z = -R + 0.12; z < R - 0.12; z += 0.24) { const l = Math.sqrt((R - 0.04) ** 2 - z * z); K.barre(L.bois, K.bois(0.5 + r.pm(0.15), 0.35 + r() * 0.35, 0.15), [cx - l, 0.015, cz + z], [cx + l, 0.015, cz + z], 0.238, 0.05, { haut: V(0, 0, 1), courbe: 0, vrille: 0, bout: 0 }); } K.plancher(cx - 2.3, cx + 2.3, cz - 2.3, cz + 2.3, 0.04); K.plancher(cx + 2.2, cx + 3.6, cz - 0.7, cz + 0.7, 0.04);
    K.cone(cx, cz, R + 0.75, { h: 2.6, haut: 2.5 });
    K.lit(-18.75, -8, 'z', '#7a4a6a'); K.table(-17.1, -16.2, -10.5, -9.8, 0.04, 0.46); K.tabouret(-17.7, -10.1); K.tapis(-17.6, -15.6, -9, -7, '#6a3a1e'); K.etagere(-17.8, -16.2, -5.75, -5.35, 0.04, [0.5, 1.05]);
    // herbes mises à sécher sous le toit
    for (let i = 0; i < 16; i++) { const a = r() * 2 * PI, d = 1.4 + r() * 1.4, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; const y = 2.36 + r() * 0.12, st = K.uni(['#4e5a2a', '#6e6030', '#564238'][i % 3], 0.8 + r() * 0.4); K.tronc(I.mat, K.uni('#8a7448'), [x, y, z], [x, 2.75, z], 0.005, 0.005, 4); for (let q = 0; q < 7; q++) { const b = q * 0.9, e = 0.03 + r() * 0.07; K.tronc(I.mat, st, [x, y + 0.02, z], [x + Math.cos(b) * e, y - 0.2 - r() * 0.14, z + Math.sin(b) * e], 0.006, 0.017, 4); } }
    K.lanterne(-17, 2.3, -8, I);
  }
  // ---- la maison carrée : planches brutes, toit de chaume à quatre pans
  { const o = { h: 2.7, volets: '#7a3428' };
    K.mur('x', 3, -21, -15, { ...o, dehors: -1, trous: [fenetre(-18.6, -17.4)] }); K.mur('x', 9, -21, -15, { ...o, trous: [fenetre(-18.6, -17.4)] }); K.mur('z', -21, 3, 9, { ...o, dehors: -1 }); K.mur('z', -15, 3, 9, { ...o, trous: [fenetre(3.6, 4.6), porte(5.3, 6.7), fenetre(7.4, 8.4)] }); coins(-21, -15, 3, 9, 2.7);
    K.parquet(-20.95, -15.05, 3.05, 8.95, 0.6); marche(-15, -14.45, 5.2, 6.8); K.croupe(-21, -15, 3, 9, { h: 2.7, haut: 2.2 });
    K.lit(-19.8, 3.65, 'x', '#47603a'); K.lit(-19.8, 8.35, 'x', '#8a5a24'); K.table(-18.4, -17.2, 7.2, 8.4); K.tabouret(-17.9, 6.9); K.bol(-18.0, 0.8, 7.7); K.coffre(-20.85, -20.25, 5.5, 6.6); K.etagere(-17.2, -15.5, 3.15, 3.55); K.tapis(-19.4, -17.2, 4.9, 7.1, '#4a5a34'); K.lanterne(-18, 2.35, 6, I);
  }
  // ---- la longère en L : lattes verticales, deux toits de tôle
  { const st = () => K.bois(0.45 + r() * 0.3, 0.45 + r() * 0.4), o = { sorte: 'lattes', st, h: 2.8, volets: '#6a6a3a' };
    K.mur('x', 10.5, -12, -2, { ...o, dehors: -1, trous: [fenetre(-10.4, -9.2), porte(-5.2, -3.8)] }); K.mur('z', -2, 10.5, 15.5, { ...o, trous: [fenetre(12.4, 13.6)] }); K.mur('x', 15.5, -7, -2, { ...o, trous: [fenetre(-5.1, -3.9)] });
    K.mur('z', -12, 10.5, 20.5, { ...o, dehors: -1, trous: [fenetre(12.4, 13.6), fenetre(17.4, 18.6)] }); K.mur('x', 20.5, -12, -7, { ...o }); K.mur('z', -7, 15.5, 20.5, { ...o, trous: [fenetre(17.4, 18.6)] });
    coins(-12, -2, 10.5, 15.5); coins(-12, -7, 20.5, 20.5); K.poteau(-7, 15.5, 2.8);
    K.parquet(-11.95, -2.05, 10.55, 15.5); K.parquet(-11.95, -7.05, 15.5, 20.45, 0.65); marche(-5.3, -3.7, 9.95, 10.5);
    K.pignon(-12, -2, 10.5, 15.5, { haut: 1.35, couv: 'tole', hex: '#6a6e70' }); K.pignon(-12, -7, 15.5, 20.5, { axe: 'z', haut: 1.35, couv: 'tole', hex: '#7a4634' }); K.barre(L.bois, K.bois(0.8, 0.25), [-11.9, 2.72, 15.5], [-7, 2.72, 15.5], 0.18, 0.16);
    K.table(-7.8, -5.9, 13.8, 14.9); K.banc(-7.7, -6.0, 15.05, 15.35, 0.04); K.bol(-7.3, 0.8, 14.3); K.pot(-6.4, 0.8, 14.4, '#5a6a4a'); K.etagere(-2.55, -2.15, 10.7, 12.1); K.coffre(-3.4, -2.3, 14.7, 15.35); K.lit(-11.35, 19.4, 'z', '#8a3a2a', -1); K.lit(-7.65, 19.4, 'z', '#3a5270', -1); K.lit(-11.35, 15.6, 'z', '#6a5a2a'); K.tapis(-10.4, -8.6, 13.2, 17.2, '#5a2e3a'); K.tonneau(-11.5, 11.05, 0.04);
    // métier à tisser
    for (const u of [-11.75, -10.55]) K.barre(I.bois, K.bois(0.7, 0.4), [u, 0.04, 14.0], [u, 1.7, 14.0], 0.08, 0.08); for (const y of [0.5, 1.62]) K.tronc(I.bois, K.bois(0.5, 0.5), [-11.85, y, 14.0], [-10.45, y, 14.0], 0.04); for (let i = 0; i < 9; i++) K.pave(I.tissu, K.uni(['#a8442a', '#d8c79a', '#3a5a6a'][i % 3]), -11.7, -10.6, 0.54 + i * 0.07, 0.6 + i * 0.07, 13.99, 14.01, { ch: 0 }); K.garde(-11.85, -10.45, 13.9, 14.1, -0.5, 1.7);
    K.lanterne(-5, 2.4, 13, I); K.lanterne(-9.5, 2.4, 17.8, I);
  }
  // ---- la cabane : planches grises et vertes, toit à un pan qui descend vers le sud
  { const st = () => r() < 0.3 ? K.bois(0.15, 0.7) : K.peint('#5f7a66', 0.4 + r() * 0.3), o = { st, sorte: 'lattes' };
    K.mur('x', 12, 1, 7.4, { ...o, h: 3.1, dehors: -1, trous: [fenetre(1.7, 2.7), porte(3.3, 4.7), fenetre(5.5, 6.7)] }); K.mur('x', 17.5, 1, 7.4, { ...o, h: 2.45 }); K.mur('z', 1, 12, 17.5, { ...o, h: 2.45, dehors: -1 }); K.mur('z', 7.4, 12, 17.5, { ...o, h: 2.45, trous: [fenetre(14, 15.2)] });
    for (const u of [1, 7.4]) for (let w = 12.1; w < 17.5; w += 0.2) { const y = 2.45 + 0.65 * (17.5 - w) / 5.5; K.barre(L.bois, K.bois(0.5, 0.45), [u, 2.43, w], [u, y, w], 0.19, 0.06, { haut: V(0, 0, 1) }); }
    for (const [u, w, h] of [[1, 12, 3.1], [7.4, 12, 3.1], [1, 17.5, 2.45], [7.4, 17.5, 2.45]]) K.poteau(u, w, h);
    const n = 160; L.tole.style(K.zinc('#55666a', 0.5)).nappe(Array.from({ length: n + 1 }, (_, i) => 0.6 + 7.2 * i / n), [0, 0.5, 1], (u, v) => V(u, 3.34 - 0.83 * v + 0.022 * Math.sin(u * 2 * PI / 0.19), 11.55 + 6.4 * v), { eps: 0.004 }); K.toit(1, 7.4, 12, 17.5, 2.45);
    K.parquet(1.05, 7.35, 12.05, 17.45, 0.4); marche(3.2, 4.8, 11.45, 12); K.lit(6.3, 16.85, 'x', '#3a5270', -1); K.table(1.15, 2.1, 14.4, 15.9); K.tabouret(2.55, 15.1); K.caisse(1.5, 16.9, 0.6, 0.04); K.caisse(2.2, 16.95, 0.5, 0.04); K.caisse(1.65, 16.9, 0.42, 0.64); K.etagere(6.9, 7.3, 12.6, 14.0);
    for (let i = 0; i < 6; i++) K.barre(I.bois, K.bois(0.3, 0.7), [4.6, 0.09 + i * 0.045, 16.0 + (i % 2) * 0.05], [6.0, 0.09 + i * 0.045, 16.0 + (i % 2) * 0.05], 0.18, 0.04, { haut: V(0, 0, 1) });
    K.lanterne(4, 2.35, 14.5, I);
  }
  // ---- la forge et l'armurerie : trois murs de brique et de planches, façade ouverte au nord
  { for (const [x0, x1, z0, z1] of [[11, 18, 13.38, 13.62], [10.9, 11.14, 8, 13.5], [17.86, 18.1, 8, 13.5]]) { K.pave(L.brique, K.uni('#ffffff'), x0, x1, -0.1, 1.15, z0, z1); K.bloc(x0, x1, z0, z1, -0.5, 2.7); }
    for (let y = 1.16; y < 2.65; y += 0.23) { K.barre(L.bois, K.bois(0.5 + r() * 0.3, 0.4), [11, y + 0.11, 13.5], [18, y + 0.11, 13.5], 0.215, 0.09); for (const u of [11.02, 17.98]) K.barre(L.bois, K.bois(0.5 + r() * 0.3, 0.4), [u, y + 0.11, 8], [u, y + 0.11, 13.5], 0.215, 0.09); }
    for (const u of [11.05, 17.95]) { K.poteau(u, 8.05, 2.95, 0.13); K.rond(u, 8.05, 0.13, 3); K.poteau(u, 13.45, 2.6, 0.13); } K.barre(L.bois, K.bois(0.8, 0.25), [10.8, 2.9, 8.05], [18.2, 2.9, 8.05], 0.2, 0.18);
    const n = 180; L.tole.style(K.zinc('#7a4434', 0.6)).nappe(Array.from({ length: n + 1 }, (_, i) => 10.6 + 7.8 * i / n), [0, 0.5, 1], (u, v) => V(u, 3.14 - 0.6 * v + 0.022 * Math.sin(u * 2 * PI / 0.19), 7.4 + 6.6 * v), { eps: 0.004 }); K.toit(11, 18, 8, 13.5, 2.65);
    // le foyer, sa cheminée et l'enclume
    K.pave(L.brique, K.uni('#ffffff'), 16.3, 17.85, 0, 0.75, 11.7, 13.4); K.pave(L.brique, K.uni('#ffffff'), 16.75, 17.75, 1.65, 4.1, 12.4, 13.35); K.pave(L.mat, K.uni('#1a1612'), 16.6, 17.75, 0.75, 0.8, 11.9, 13.1); K.pave(L.lueur, K.feu('#ff5a0a', 4), 16.8, 17.55, 0.78, 0.84, 12.1, 12.9); for (const u of [16.8, 17.7]) K.pave(L.brique, K.uni('#ffffff'), u - 0.1, u + 0.1, 0.75, 1.65, 13.05, 13.35); K.garde(16.3, 17.9, 11.7, 13.4, -0.5, 1.4); K.halos.push(17.15, 1.0, 12.4);
    K.tronc(I.bois, K.bois(0.8, 0.3), [15.6, 0, 11.4], [15.6, 0.5, 11.4], 0.25, 0.22); K.pave(I.mat, K.uni('#3a3a3c'), 15.32, 15.88, 0.5, 0.62, 11.28, 11.52); K.pave(I.mat, K.uni('#4a4a4e'), 15.22, 16.0, 0.62, 0.74, 11.24, 11.56); K.tronc(I.mat, K.uni('#4a4a4e'), [16.0, 0.68, 11.4], [16.28, 0.69, 11.4], 0.06, 0.01, 8); K.garde(15.25, 16.1, 11.15, 11.65, -0.5, 1.0);
    K.table(11.2, 11.95, 9.2, 12.4, 0, 0.86); for (let i = 0; i < 7; i++) { const w = 9.4 + i * 0.42; K.pave(I.mat, K.uni(i % 2 ? '#55555a' : '#6a4a2a'), 11.3 + r() * 0.15, 11.75 + r() * 0.1, 0.86, 0.9 + r() * 0.03, w, w + 0.07); } K.tonneau(17.4, 9.0, 0, I, true);
    // râtelier : lances, haches, arcs et boucliers contre le mur du fond
    for (let i = 0; i < 7; i++) { const u = 12.4 + i * 0.22; K.tronc(I.bois, K.bois(0.4, 0.55), [u, 0.02, 13.05], [u, 2.0, 13.28], 0.022, 0.02, 6); K.tronc(I.mat, K.uni('#9a9a9e'), [u, 2.0, 13.28], [u, 2.24, 13.31], 0.04, 0.002, 6); }
    for (const y of [0.9, 1.6]) K.barre(I.bois, K.bois(0.75, 0.35), [12.2, y, 13.28], [14.0, y, 13.28], 0.09, 0.05);
    for (const [u, hex] of [[14.6, '#8a2e24'], [15.4, '#2e4a6a']]) { K.tronc(I.bois, K.peint(hex, 0.75), [u, 1.65, 13.36], [u, 1.65, 13.28], 0.34, 0.34, 18); K.boule(I.mat, K.uni('#6a6a70'), u, 1.65, 13.26, 0.08, 0.08, 0.05); }
    for (const u of [16.0, 16.25]) { I.bois.style(K.bois(0.7, 0.4)).tube([V(u, 1.0, 13.3), V(u - 0.1, 1.35, 13.22), V(u - 0.1, 1.75, 13.22), V(u, 2.1, 13.3)], 0.018, { seg: 5, pas: 0.1 }); K.tronc(I.mat, K.uni('#c8bc9c'), [u, 1.0, 13.3], [u, 2.1, 13.3], 0.003, 0.003, 4); }
    K.barre(L.bois, K.bois(0.6, 0.4), [12.6, 2.85, 7.98], [16.4, 2.85, 7.98], 0.34, 0.05); K.lanterne(11.35, 2.35, 8.25); K.lanterne(17.65, 2.35, 8.25);
  }
}
