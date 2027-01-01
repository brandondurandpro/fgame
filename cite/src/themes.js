// Un thème par niveau : ses matières (murs, sol, plafond, métaux, lueurs), ses lampes, son air et ses reflets.
// Les décors reçoivent les matières de leur niveau sous les noms habituels (M.mur, M.bronze, M.laiton, M.ambre…).
import * as THREE from 'three';
import { rng } from '../../src/util.js';
import { atelier } from './matieres.js';

// env : reflets ('chaud', 'froid', 'jour') et leur force ; lampes : couleurs (centre, autour) et intensités (centre, côtés, avant)
// pilastre, bandes, plafond : les éléments communs, propres à chaque salle (ou absents)
export const THEMES = {
  hall: { env: 'chaud', reflets: 0.85, hemi: [0xffc98a, 0x24160c, 0.75], lampes: [0xffd9ae, 0xffa858], force: [55, 60, 45], air: [0x150d07, 0.0065], fond: 0x0b0704, soleil: 0, pilastre: 'bronze', bandes: 'laiton', plafond: 'anneaux', plinthe: false },
  anneau: { env: 'froid', reflets: 0.75, hemi: [0x9cc4d2, 0x10161c, 0.95], lampes: [0x9fe8ff, 0x58c8d8], force: [100, 80, 90], air: [0x060d12, 0.008], fond: 0x020405, soleil: 0, pilastre: 'mince', bandes: null, plafond: 'coupole', plinthe: false },
  machines: { env: 'froid', reflets: 0.4, hemi: [0xa8b0bc, 0x0c0b0c, 0.5], lampes: [0xffb477, 0xff7830], force: [120, 140, 100], air: [0x100907, 0.010], fond: 0x080302, soleil: 0, pilastre: 'acier', bandes: 'tuyaux', plafond: 'charpente', plinthe: false },
  bibliotheque: { env: 'chaud', reflets: 0.6, hemi: [0xffe2b0, 0x3a2410, 1.0], lampes: [0xffe6bc, 0xffc878], force: [130, 120, 110], air: [0x1e1208, 0.006], fond: 0x120b05, soleil: 0, pilastre: 'bois', bandes: 'corniche', plafond: 'poutres', plinthe: false },
  jardin: { env: 'jour', reflets: 0.6, hemi: [0xd4eaff, 0x8c9070, 0.85], lampes: [0xf4f8ff, 0xeaf4ff], force: [50, 35, 40], air: [0xb9cdd8, 0.005], fond: 0xbcd4e4, soleil: 0.75, pilastre: 'colonne', bandes: 'corniche', plafond: 'verriere', plinthe: false },
  quartiers: { env: 'jour', reflets: 0.45, hemi: [0xfff0e0, 0x7a5a46, 1.05], lampes: [0xffead0, 0xffd8b0], force: [80, 75, 70], air: [0x6a584a, 0.006], fond: 0x3a2e26, soleil: 0, pilastre: 'enduit', bandes: null, plafond: 'voiles', plinthe: false },
  nef: { env: 'jour', reflets: 0.4, hemi: [0xe4e6ee, 0x282c48, 0.5], lampes: [0xfff6e8, 0xe8e4ff], force: [65, 52, 48], air: [0x101838, 0.0055], fond: 0x060a1e, soleil: 0, pilastre: 'colonne', bandes: 'corniche', plafond: null, plinthe: false },
  controle: { env: 'froid', reflets: 1.0, hemi: [0xbfe4ff, 0x1c2834, 0.9], lampes: [0xe4f4ff, 0x68c8ff], force: [120, 110, 100], air: [0x0e1a26, 0.005], fond: 0x0a121a, soleil: 1.1, pilastre: 'mince', bandes: 'filet', plafond: 'hexagones', plinthe: true },
  belvedere: { env: 'chaud', reflets: 0.85, hemi: [0xffc98a, 0x24160c, 0.75], lampes: [0xffd9ae, 0xffa858], force: [120, 132, 110], air: [0x150d07, 0.0065], fond: 0x0b0704, soleil: 0, pilastre: 'bronze', bandes: 'laiton', plafond: 'anneaux', plinthe: false },
};

// ---------------------------------------------------------------- les peintures
const N = 512;
const ton = (r, [R, V, B], ecart = 12) => { const k = (r() - 0.5) * ecart; return `rgb(${R + k | 0},${V + k | 0},${B + k | 0})`; };
const taches = (p, r, n, teintes, lo = 4, hi = 60) => { for (let i = 0; i < n; i++) { const w = lo + r() ** 2 * hi; p.voile(r() * N, r() * N, w, w * (0.4 + r() * 1.6), teintes[r() * teintes.length | 0]); } };

const PEINTURES = {
  anneau: {
    // basalte en grands blocs, un filet pâle
    mur(p, r) {
      for (let j = 0; j < 2; j++) for (let i = -1; i < 2; i++) p.plaque(i * 256 + j * 128, j * 256, 256, 256, { c: ton(r, [36, 44, 52]), r: 0.6, m: 0.12, joint: '#080b0e' }, 3);
      taches(p, r, 500, ['rgba(0,0,0,.18)', 'rgba(120,150,170,.07)'], 2, 24);
      p.rect(0, 254, N, 3, { c: '#2f6a72', e: '#1f7078', h: 120 });
    },
    sol(p, r) {
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) p.plaque(i * 256, j * 256, 256, 256, { c: ton(r, [22, 27, 33], 6), r: 0.16, m: 0.35, joint: '#05070a' }, 2);
      taches(p, r, 300, ['rgba(140,180,190,.05)', 'rgba(0,0,0,.2)'], 2, 30);
    },
    plafond(p, r) {
      p.rect(0, 0, N, N, { c: '#0b0f13', h: 120, r: 0.8, m: 0.05 });
      for (let i = 0; i < 40; i++) p.rond(r() * N, r() * N, 1 + r() * 1.4, { c: '#7fd0da', e: '#58c0cc', h: 130 });
    },
  },
  machines: {
    // tôles d'acier noir rivetées, ceintures de cuivre, ouïes rougeoyantes
    mur(p, r) {
      for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) {
        const x = i * 256, y = j * 171;
        p.plaque(x, y, 256, 171, { c: ton(r, [34, 35, 39]), r: 0.4 + r() * 0.15, m: 0.85, joint: '#050506' }, 5);
        for (let k = 0; k < 10; k++) for (const v of [16, 155]) p.rond(x + 18 + k * 24.5, y + v, 4.5, { c: '#5c5c64', h: 235, r: 0.35, m: 0.9 });
        if ((i + j) % 2) for (let s = 0; s < 6; s++) p.rect(x + 66 + s * 22, y + 52, 10, 68, { c: '#180804', h: 40, e: s % 3 ? '#000' : '#a83006' });
      }
      for (const y of [324, 470]) { p.rect(0, y, N, 24, { c: '#8a4526', h: 225, r: 0.32, m: 1 }); p.rect(0, y + 4, N, 4, { c: '#d8855a', h: 250 }); for (let k = 0; k < 8; k++) p.rond(32 + k * 64, y + 14, 5, { c: '#f0a878', h: 255 }); }
      taches(p, r, 220, ['rgba(0,0,0,.3)', 'rgba(150,70,30,.14)']);
    },
    // tôle larmée
    sol(p, r) {
      p.rect(0, 0, N, N, { c: '#2a2b2f', h: 90, r: 0.5, m: 0.8 });
      for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
        const x = i * 32, y = j * 32, h = (i + j) % 2;
        p.rect(x + (h ? 5 : 13), y + (h ? 13 : 5), h ? 22 : 6, h ? 6 : 22, { c: '#55565e', h: 210, r: 0.34, m: 0.9 });
      }
      for (const v of [0, 256]) { p.rect(v, 0, 5, N, { c: '#08080a', h: 30 }); p.rect(0, v, N, 5, { c: '#08080a', h: 30 }); }
      taches(p, r, 260, ['rgba(0,0,0,.28)', 'rgba(160,80,30,.1)']);
    },
    plafond(p, r) {
      p.rect(0, 0, N, N, { c: '#121215', h: 80, r: 0.6, m: 0.7 });
      for (const v of [0, 240]) { p.rect(v, 0, 36, N, { c: '#27272c', h: 200 }); p.rect(0, v, N, 36, { c: '#27272c', h: 200 }); }
      for (let i = 0; i < 16; i++) for (const v of [18, 258]) { p.rond(v, i * 32 + 16, 4, { c: '#7a4a30', h: 240 }); p.rond(i * 32 + 16, v, 4, { c: '#7a4a30', h: 240 }); }
      taches(p, r, 90, ['rgba(0,0,0,.3)', 'rgba(140,70,30,.12)']);
    },
  },
  bibliotheque: {
    // lambris : planches verticales et panneaux moulurés
    mur(p, r) {
      for (let i = 0; i < 8; i++) p.plaque(i * 64, 0, 64, N, { c: ton(r, [106, 58, 28], 22), r: 0.45, m: 0, joint: '#241006' }, 2);
      for (let i = 0; i < 2; i++) for (const [y, h] of [[34, 300], [380, 104]]) {
        const x = i * 256 + 34;
        p.rect(x, y, 188, h, { c: '#3a1c0a', h: 70 }); p.rect(x + 8, y + 8, 172, h - 16, { c: '#8a5028', h: 215 }); p.rect(x + 20, y + 20, 148, h - 40, { c: ton(r, [110, 60, 30]), h: 165 });
      }
      for (let i = 0; i < 900; i++) p.voile(r() * N, r() * N, 1 + r() * 1.5, 14 + r() * 60, r() < 0.5 ? 'rgba(30,12,2,.28)' : 'rgba(220,150,90,.1)');
    },
    // parquet à bâtons rompus, en vannerie
    sol(p, r) {
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) {
        const h = (i + j) % 2, x = i * 128 + (h ? 0 : k * 32), y = j * 128 + (h ? k * 32 : 0);
        p.plaque(x, y, h ? 128 : 32, h ? 32 : 128, { c: ton(r, [128, 80, 42], 34), r: 0.28, m: 0, joint: '#2c1608' }, 1);
      }
      taches(p, r, 200, ['rgba(40,18,4,.12)', 'rgba(255,200,130,.06)']);
    },
    plafond(p, r) {
      p.rect(0, 0, N, N, { c: '#4a2812', h: 210, r: 0.55, m: 0 });
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const x = i * 256 + 28, y = j * 256 + 28; p.rect(x, y, 200, 200, { c: '#2a1408', h: 60 }); p.rect(x + 22, y + 22, 156, 156, { c: '#55301a', h: 140 }); p.rond(x + 100, y + 100, 16, { c: '#a8803c', h: 220, m: 0.8, r: 0.3 }); }
      taches(p, r, 120, ['rgba(0,0,0,.2)', 'rgba(200,130,70,.07)']);
    },
  },
  jardin: {
    // pierre de taille claire, assises d'un mètre, un peu de mousse au creux des joints
    mur(p, r) {
      for (let j = 0; j < 6; j++) for (let i = -1; i < 4; i++) p.plaque(i * 171 + (j % 2) * 85, j * 85.34, 171, 85.34, { c: ton(r, [214, 204, 180], 26), r: 0.85, m: 0, joint: '#8f8a70' }, 3);
      taches(p, r, 700, ['rgba(120,100,70,.1)', 'rgba(255,255,240,.12)'], 2, 16);
      taches(p, r, 90, ['rgba(90,130,50,.22)'], 2, 22);
    },
    // dallage irrégulier, joints d'herbe rase
    sol(p, r) {
      p.rect(0, 0, N, N, { c: '#6f8a48', h: 60, r: 0.95, m: 0 });
      for (let j = 0; j < 4; j++) for (let i = -1; i < 4; i++) {
        const x = i * 128 + (j % 2) * 64 + r() * 8, y = j * 128 + r() * 8, w = 112 + r() * 8, h = 112 + r() * 8;
        for (const dx of i < 0 ? [0, N] : [0]) p.plaque(x + dx, y, w, h, { c: ton(r, [196, 188, 166], 30), r: 0.8, m: 0, joint: '#86906a' }, 3);
      }
      taches(p, r, 500, ['rgba(90,80,55,.12)', 'rgba(255,255,235,.14)'], 2, 18);
    },
    // voûte claire à caissons de verre
    plafond(p, r) {
      p.rect(0, 0, N, N, { c: '#e4e0d2', h: 200, r: 0.8, m: 0 });
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) p.rect(i * 256 + 34, j * 256 + 34, 188, 188, { c: '#a8d0ec', h: 90, e: '#5c8cb0', r: 0.1 });
      for (const v of [128, 384]) { p.rect(v - 4, 0, 8, N, { c: '#d8d4c4', h: 220 }); p.rect(0, v - 4, N, 8, { c: '#d8d4c4', h: 220 }); }
      taches(p, r, 60, ['rgba(255,255,255,.18)']);
    },
  },
  quartiers: {
    // enduit à la chaux, soubassement de terre cuite et liseré tissé
    mur(p, r) {
      p.rect(0, 0, N, N, { c: '#e2d3bc', h: 140, r: 0.95, m: 0 });
      taches(p, r, 1400, ['rgba(160,130,95,.07)', 'rgba(255,250,240,.12)', 'rgba(190,150,110,.06)'], 3, 34);
      p.rect(0, 420, N, 92, { c: '#b0694a', h: 150, r: 0.9 });
      p.rect(0, 402, N, 18, { c: '#2f6a66', h: 175 });
      for (let i = 0; i < 16; i++) { p.rect(i * 32 + 8, 406, 16, 10, { c: '#e8c07a', h: 185 }); p.rect(i * 32 + 12, 452, 8, 30, { c: '#8a4c34', h: 130 }); }
    },
    // larges lames de chêne blond
    sol(p, r) {
      for (let i = 0; i < 8; i++) { const d = r() * N; for (const y of [d - N, d]) p.plaque(i * 64, y, 64, N, { c: ton(r, [188, 146, 98], 28), r: 0.45, m: 0, joint: '#7a5636' }, 2); }
      for (let i = 0; i < 700; i++) p.voile(r() * N, r() * N, 1 + r(), 20 + r() * 70, r() < 0.5 ? 'rgba(110,70,35,.16)' : 'rgba(255,230,190,.12)');
    },
    plafond(p, r) {
      p.rect(0, 0, N, N, { c: '#d9ccb6', h: 150, r: 0.95, m: 0 });
      taches(p, r, 500, ['rgba(140,115,85,.08)', 'rgba(255,250,240,.1)'], 3, 30);
      for (const x of [0, 256]) { p.rect(x, 0, 40, N, { c: '#a87c52', h: 220, r: 0.6 }); p.rect(x + 6, 0, 3, N, { c: '#7a5636', h: 190 }); }
    },
  },
  nef: {
    // pierre pâle à grands appareils, joints bleus et cannelures
    mur(p, r) {
      for (let j = 0; j < 4; j++) for (let i = -1; i < 2; i++) p.plaque(i * 256 + (j % 2) * 128, j * 128, 256, 128, { c: ton(r, [200, 204, 214], 18), r: 0.6, m: 0.05, joint: '#3a4a80' }, 3);
      for (const x of [124, 380]) for (const d of [0, 14]) p.rect(x + d, 0, 5, N, { c: '#9aa2bc', h: 70 });
      taches(p, r, 600, ['rgba(70,85,140,.08)', 'rgba(255,255,255,.14)'], 2, 20);
    },
    // marbre clair incrusté de losanges bleu nuit
    sol(p, r) {
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) p.plaque(i * 256, j * 256, 256, 256, { c: ton(r, [208, 210, 218], 10), r: 0.16, m: 0.1, joint: '#8a90a8' }, 2);
      for (let i = 0; i < 260; i++) p.voile(r() * N, r() * N, 20 + r() * 60, 1 + r(), 'rgba(90,100,150,.18)');
      for (const [x, y, R] of [[256, 256, 92], [0, 0, 60], [512, 0, 60], [0, 512, 60], [512, 512, 60]]) for (let v = -R; v < R; v += 2) { const w = R - Math.abs(v); p.rect(x - w, y + v, 2 * w, 2, { c: '#16235e', r: 0.14, m: 0.3 }); }
      for (const [x, y] of [[256, 256], [0, 256], [256, 0]]) p.rond(x, y, 15, { c: '#c8b064', m: 0.9, r: 0.25 });
    },
    // la nuit étoilée
    plafond(p, r) {
      p.rect(0, 0, N, N, { c: '#0e1844', h: 120, r: 0.7, m: 0.1 });
      for (let i = 0; i < 90; i++) { const x = r() * N, y = r() * N, R = 1 + r() ** 3 * 5; p.rond(x, y, R, { c: '#f4e0a0', e: '#c8a850', h: 160 }); }
      for (const v of [0, 256]) { p.rect(v, 0, 6, N, { c: '#7a6a3a', h: 220, m: 0.9, r: 0.3 }); p.rect(0, v, N, 6, { c: '#7a6a3a', h: 220, m: 0.9, r: 0.3 }); }
    },
  },
  controle: {
    // métal gris-bleu, grandes glaces sombres et arêtes lumineuses
    mur(p, r) {
      for (let i = 0; i < 2; i++) {
        const x = i * 256;
        p.plaque(x, 0, 256, N, { c: ton(r, [104, 124, 142]), r: 0.34, m: 0.75, joint: '#141e28' }, 4);
        p.rect(x + 24, 40, 208, 300, { c: '#1a2430', h: 90 }); p.rect(x + 30, 46, 196, 288, { c: '#28485c', h: 110, r: 0.06, m: 0.7 });
        for (let k = 0; k < 3; k++) p.voile(x + 46 + k * 54, 46, 10 + k * 6, 288, 'rgba(190,230,255,.07)');
        p.rect(x + 24, 352, 208, 5, { c: '#9ff0ff', e: '#2fa8d0', h: 180 });
        for (let s = 0; s < 8; s++) p.rect(x + 44, 386 + s * 13, 168, 6, { c: '#2c3a48', h: 70 });
      }
      taches(p, r, 90, ['rgba(20,35,55,.16)', 'rgba(220,240,255,.06)']);
    },
    sol(p, r) {
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
        const x = i * 256, y = j * 256;
        p.plaque(x, y, 256, 256, { c: ton(r, [70, 86, 100]), r: 0.32, m: 0.75, joint: '#101820' }, 4);
        for (let s = 0; s < 5; s++) p.rect(x + 40, y + 70 + s * 26, 176, 4, { c: '#2a3642', h: 90 });
        for (const [u, v] of [[22, 22], [234, 22], [22, 234], [234, 234]]) p.rond(x + u, y + v, 5, { c: '#8fe8ff', e: '#2080a8', h: 190 });
      }
      taches(p, r, 160, ['rgba(0,0,0,.14)', 'rgba(200,230,255,.05)']);
    },
    plafond(p, r) {
      p.rect(0, 0, N, N, { c: '#2c3a48', h: 140, r: 0.45, m: 0.7 });
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) p.rect(i * 128 + 8, j * 128 + 8, 112, 112, { c: ton(r, [52, 68, 84]), h: 100 });
      for (const v of [128, 384]) p.rect(v - 3, 24, 6, 80, { c: '#d8f8ff', e: '#58b0d8', h: 150 });
      taches(p, r, 60, ['rgba(0,0,0,.2)']);
    },
  },
};

// les métaux et les lueurs de chaque salle : [couleur, rugosité, métal] ; lueurs : [couleur, intensité]
const METAUX = {
  anneau: { bronze: [0x262d35, 0.55, 0.3], laiton: [0x8ea8b0, 0.3, 0.9], noir: [0x07090c, 0.6, 0.3], bois: [0x161b22, 0.4, 0.5], ambre: [0x3fd8d0, 1.2], blanc: [0xd8f4ff, 1.5] },
  machines: { bronze: [0x232327, 0.42, 0.88], laiton: [0xc86c3e, 0.3, 0.95], noir: [0x09090b, 0.55, 0.6], bois: [0x8a4a2a, 0.35, 0.85], ambre: [0xff5a10, 2.1], blanc: [0xffc890, 1.6] },
  bibliotheque: { bronze: [0x4e2a14, 0.45, 0.05], laiton: [0xc6a058, 0.3, 0.85], noir: [0x1c0e06, 0.55, 0.1], bois: [0x7a421e, 0.34, 0.05], ambre: [0xffc46a, 1.5], blanc: [0xfff2d8, 1.7] },
  jardin: { bronze: [0xcdc5ae, 0.8, 0], laiton: [0x7fa890, 0.45, 0.6], noir: [0x5c5a48, 0.8, 0], bois: [0xa47c52, 0.6, 0], ambre: [0xfff0c8, 1.0], blanc: [0xffffff, 1.3] },
  quartiers: { bronze: [0xac7e54, 0.55, 0], laiton: [0xd2b078, 0.35, 0.7], noir: [0x5a4436, 0.8, 0], bois: [0xb98c60, 0.5, 0], ambre: [0xffdcaa, 1.3], blanc: [0xfff4e4, 1.5] },
  nef: { bronze: [0xbabdc8, 0.6, 0.05], laiton: [0xd8d0b4, 0.3, 0.85], noir: [0x18203c, 0.6, 0.3], bois: [0x27335c, 0.4, 0.2], ambre: [0x5a88ff, 2.0], blanc: [0xdfe8ff, 1.7] },
  controle: { bronze: [0x54687c, 0.32, 0.82], laiton: [0xb8c8d4, 0.25, 0.9], noir: [0x0e151d, 0.45, 0.65], bois: [0x2a3844, 0.3, 0.5], ambre: [0x40ccff, 1.7], blanc: [0xe4f8ff, 1.8] },
};
// rotation de teinte des panneaux lumineux peints à l'ambre (résilles, grilles, tubes)
const VIRAGE = { anneau: 150, machines: -14, controle: 162, nef: 185 };

/** Les matières de chaque niveau, sous les mêmes noms que celles de bronze.js. */
export function creerMatieres(M, aniso) {
  const virer = (source, degres) => {
    const t = source.emissiveMap, img = t.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.filter = `hue-rotate(${degres}deg)`; g.drawImage(img, 0, 0);
    const neuf = new THREE.CanvasTexture(c); neuf.colorSpace = t.colorSpace; neuf.wrapS = t.wrapS; neuf.wrapT = t.wrapT; neuf.anisotropy = t.anisotropy; neuf.flipY = t.flipY;
    const m = source.clone(); m.emissiveMap = neuf; m.color.set(0x0c141c); return m;
  };
  const jeux = { hall: M, belvedere: M };
  Object.entries(PEINTURES).forEach(([id, peintures], n) => {
    const r = rng(500 + n), peint = dessin => {
      const p = atelier({ c: '#202020', h: 128, r: 0.6, m: 0.2 }); dessin(p, r);
      return new THREE.MeshStandardMaterial({ ...p.finir(aniso), roughness: 1, metalness: 1, emissive: 0xffffff, emissiveIntensity: 1.3 });
    };
    const jeu = { ...M, mur: peint(peintures.mur), dalles: peint(peintures.sol), plafond: peint(peintures.plafond) };
    for (const [nom, [c, a, b]] of Object.entries(METAUX[id])) {
      jeu[nom] = b === undefined ? new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: c, emissiveIntensity: a }) : new THREE.MeshStandardMaterial({ color: c, roughness: a, metalness: b });
    }
    if (VIRAGE[id] !== undefined) for (const nom of ['ajoure', 'grille', 'tube']) jeu[nom] = virer(M[nom], VIRAGE[id]);
    if (id === 'machines') jeu.ajoure = jeu.grille;      // des ouïes à lames, pas les résilles du hall
    jeux[id] = jeu;
  });
  return jeux;
}

/** Les trois ambiances de reflets : sans elles le métal resterait noir, et avec une seule tout prendrait sa teinte. */
export function creerReflets(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const scene = ({ fond, cotes, haut, bas }) => {
    const env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.SphereGeometry(30, 24, 12), new THREE.MeshBasicMaterial({ color: fond, side: THREE.BackSide })));
    const panneau = (w, h, rgb, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.material.color.setRGB(...rgb); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; panneau(3.5, 12, cotes, Math.cos(a) * 22, 1 + (i % 3) * 3, Math.sin(a) * 22); }
    panneau(16, 16, haut, 4, 24, 3); panneau(30, 30, bas, 0, -22, 0);
    return pmrem.fromScene(env, 0.03).texture;
  };
  const l = {
    chaud: scene({ fond: 0x24160b, cotes: [3.4, 1.9, 0.75], haut: [1.5, 1.35, 1.15], bas: [0.22, 0.13, 0.07] }),
    froid: scene({ fond: 0x0e1826, cotes: [1.0, 2.1, 3.1], haut: [1.4, 1.6, 2.0], bas: [0.07, 0.11, 0.18] }),
    jour: scene({ fond: 0x8c9aa6, cotes: [2.0, 2.2, 2.4], haut: [3.0, 3.2, 3.5], bas: [0.5, 0.45, 0.35] }),
  };
  pmrem.dispose();
  return l;
}
