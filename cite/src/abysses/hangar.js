// Le hangar du puits de lune : charpente, pont roulant, chemins de câbles, tuyauteries, établis, caisses, lampes ;
// la carte du pont (ombres de contact, flaques, crasse, peinture) et la sonde qui donne ses reflets au sol mouillé.
import * as THREE from 'three';
import { rng } from '../../../src/util.js';
import { bruit } from '../mondes/textures.js';
import { PUITS } from './plan.js';
import { boite, cyl, boule, tige, tore, TAU } from './outils.js';
import { entre, panneau, oct, T, RY, RZ, RX } from './kit.js';
import { bloc, rouleau, boulon, barre, tube, transformer } from './navire/aretes.js';
import { Z } from './navire/modele.js';

// rectangles occupés au sol : [x, z, demi-largeur, demi-profondeur, noirceur, flou] (pour les ombres de contact)
const EMPREINTES = [];
const ombre = (x, z, hx, hz, force = 0.6, flou = 0.35) => EMPREINTES.push([x, z, hx, hz, force, flou]);

export function amenagerHangar({ eau, M, ch, L, ecran, bloque, bloqueB }) {
  const S = 'hangar', r = rng(57), { x0, x1, z0, z1 } = PUITS, m = 0.3;
  EMPREINTES.length = 0;
  const u = (solides, o) => ch.unique(solides, S, o);
  const ou = (x, y, z, ry = 0) => T(x, y, z).multiply(RY(ry));

  // ------------------------------------------------------------ garde-corps et borne (collisions dans plan.js)
  for (const [a, b] of [[[x0 - m, z0 - m], [x1 + m, z0 - m]], [[x1 + m, z0 - m], [x1 + m, z1 + m]], [[x1 + m, z1 + m], [1.25, z1 + m]], [[-1.25, z1 + m], [x0 - m, z1 + m]], [[x0 - m, z1 + m], [x0 - m, z0 - m]]]) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 1.6), ry = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    const s = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      s.push([Z.sombre, bloc(0.07, 1.04, 0.09, x, 0.54, z, 0.016, 0, ry)], [Z.meca, bloc(0.17, 0.05, 0.17, x, 0.062, z, 0.014, 0, ry)], [Z.jaune, bloc(0.09, 0.1, 0.11, x, 1.05, z, 0.022, 0, ry)]);
      ombre(x, z, 0.08, 0.08, 0.5, 0.12);
    }
    u(s);
    L.add(M.jaune, tige([a[0], 1.09, a[1]], [b[0], 1.09, b[1]], 0.04, 10));
    for (const [y, ray] of [[0.75, 0.022], [0.42, 0.022]]) L.add(M.acier, tige([a[0], y, a[1]], [b[0], y, b[1]], ray, 8));
  }
  {
    const x = 2.4, z = z1 + 0.35;
    u([[Z.meca, bloc(0.36, 0.08, 0.3, x, 0.04, z, 0.03)], [Z.sombre, bloc(0.17, 1.28, 0.13, x, 0.68, z, 0.04)], [Z.peint, bloc(0.6, 0.4, 0.13, x, 1.45, z, 0.045)], [Z.ambre, bloc(0.4, 0.02, 0.012, x, 1.23, z + 0.07, 0.003)]]);
    L.add(M.vertFeu, boule(0.06, x, 1.72, z, 10)); ombre(x, z, 0.16, 0.14);
  }
  ecran(2.4, 1.45, z1 + 0.42, 0, 0.5, 0.29, (g, w, h) => { g.fillStyle = '#04261c'; g.fillRect(0, 0, w, h); g.fillStyle = '#7dffc8'; g.textAlign = 'center'; g.font = `${h * 0.34}px system-ui, sans-serif`; g.fillText('LE CAURI', w / 2, h * 0.42); g.font = `${h * 0.17}px system-ui, sans-serif`; g.fillText('montez par la rampe', w / 2, h * 0.78, w - 20); });
  for (const s of [-1, 1]) L.add(M.vertFeu, boite(0.05, 0.012, 2.4, s * 1.35, 0.048, z1 + 1.9));

  // ------------------------------------------------------------ les poteaux en I du pont roulant
  for (const s of [-1, 1]) for (const z of [-54.6, -44, -33.4]) {
    const x = s * 9.4;
    const g = ch.piece('poteau', () => {
      const l = [[Z.sombre, bloc(0.1, 8, 0.34, 0, 4, 0, 0.012)], [Z.peint, bloc(0.4, 8, 0.075, 0, 4, 0.19, 0.022)], [Z.peint, bloc(0.4, 8, 0.075, 0, 4, -0.19, 0.022)],
        [Z.meca, bloc(0.72, 0.09, 0.72, 0, 0.045, 0, 0.025)], [Z.meca, bloc(0.62, 0.12, 0.62, 0, 7.94, 0, 0.03)]];
      for (const y of [0.5, 2.6, 5.2]) l.push([Z.sombre, bloc(0.4, 0.06, 0.34, 0, y, 0, 0.012)]);
      for (const a of [-0.27, 0.27]) for (const b of [-0.27, 0.27]) l.push([Z.acier, boulon([a, 0.11, b], [0, 1, 0], 0.04)]);
      for (const f of [-1, 1]) {
        l.push([Z.peint, panneau([[f * 0.18, 0.09], [f * 0.34, 0.09], [f * 0.18, 0.5]], -0.03, 0.06, 0.012)]);
        for (let y = 0.3; y < 7.8; y += 0.6) l.push([Z.acier, boulon([f * 0.13, y, 0.23], [0, 0, 1], 0.018)], [Z.acier, boulon([f * 0.13, y, -0.23], [0, 0, -1], 0.018)]);
      }
      l.push([Z.jaune, bloc(0.44, 0.9, 0.46, 0, 0.62, 0, 0.03)], [Z.noir, bloc(0.46, 0.16, 0.48, 0, 0.5, 0, 0.012)], [Z.noir, bloc(0.46, 0.16, 0.48, 0, 0.86, 0, 0.012)]);
      return l;
    });
    ch.poser(g, T(x, 0, z), S);
    if (z !== -44) u([[Z.peint, entre([x, 6.6, z], [x, 7.85, z + (z < -44 ? 1.5 : -1.5)], 0.18, 0.14, 0.03)]]);
    bloque(x, z, 0.4, 10); ombre(x, z, 0.34, 0.34, 0.75, 0.4);
  }
  // les chemins de roulement, puis le pont : deux poutres en caisson, sommiers, treuil, crochet
  for (const s of [-1, 1]) {
    const l = [[Z.sombre, bloc(0.34, 0.4, 22.4, s * 9, 8.2, -44, 0.04)], [Z.meca, bloc(0.48, 0.07, 22.4, s * 9, 8.44, -44, 0.018)], [Z.meca, bloc(0.48, 0.07, 22.4, s * 9, 7.96, -44, 0.018)]];
    for (let z = -54.5; z <= -33.5; z += 1.5) l.push([Z.peint, bloc(0.42, 0.4, 0.07, s * 9, 8.2, z, 0.014)]);
    u(l);
  }
  {
    const l = [], zc = -44.5;
    for (const dz of [-0.42, 0.42]) {
      l.push([Z.jaune, bloc(18.3, 0.52, 0.2, 0, 8.76, zc + dz, 0.035)], [Z.meca, bloc(18.3, 0.06, 0.3, 0, 9.03, zc + dz, 0.015)], [Z.meca, bloc(18.3, 0.06, 0.3, 0, 8.49, zc + dz, 0.015)]);
      for (let x = -8.4; x <= 8.5; x += 1.4) l.push([Z.sombre, bloc(0.07, 0.48, 0.26, x, 8.76, zc + dz, 0.014)]);
    }
    for (const s of [-1, 1]) {
      l.push([Z.peint, bloc(0.6, 0.5, 1.6, s * 9, 8.72, zc, 0.08)]);
      for (const d of [-0.58, 0.58]) l.push([Z.noir, rouleau(0.19, 0.5, 14, 0.04, T(s * 9, 8.5, zc + d).multiply(RZ(Math.PI / 2)))]);
      for (let k = 0; k < 3; k++) l.push([Z.noir, bloc(0.22, 0.53, 0.24, s * (7.6 + k * 0.46), 8.76, zc, 0.02)]);
    }
    // le chariot et son crochet, garé sur le côté
    const xc = 5.6;
    l.push([Z.meca, bloc(1.5, 0.34, 1.15, xc, 8.3, zc, 0.08)], [Z.peint, bloc(0.9, 0.3, 0.8, xc, 8.0, zc, 0.1)], [Z.noir, rouleau(0.22, 0.75, 16, 0.04, T(xc, 8.0, zc).multiply(RX(Math.PI / 2)))]);
    l.push([Z.ambre, bloc(0.09, 0.05, 0.09, xc - 0.62, 8.1, zc + 0.55, 0.012)], [Z.blanc, bloc(0.22, 0.03, 0.16, xc + 0.3, 7.84, zc, 0.008)]);
    for (const dx of [-0.09, 0.09]) l.push([Z.noir, tube([[xc + dx, 7.9, zc], [xc + dx, 6.6, zc], [xc + dx * 0.5, 6.1, zc]], 0.016, 5, 6)]);
    l.push([Z.jaune, bloc(0.34, 0.4, 0.22, xc, 5.92, zc, 0.07)], [Z.acier, barre([xc, 5.72, zc], [xc, 5.48, zc], 0.04)]);
    l.push([Z.acier, tube([[xc, 5.5, zc], [xc + 0.14, 5.38, zc], [xc + 0.06, 5.22, zc], [xc - 0.08, 5.28, zc]], 0.035, 7, 14)]);
    u(l);
  }

  // ------------------------------------------------------------ la charpente, les gaines et les projecteurs
  for (const z of [-54.2, -48.5, -40.5, -34]) {
    const l = [[Z.sombre, bloc(25.7, 0.22, 0.26, 0, 9.86, z, 0.04)], [Z.sombre, bloc(24.6, 0.14, 0.18, 0, 9.22, z, 0.03)]];
    for (let x = -12; x < 12; x += 2) l.push([Z.meca, entre([x, 9.26, z], [x + 1, 9.78, z], 0.08, 0.08, 0.018)], [Z.meca, entre([x + 1, 9.78, z], [x + 2, 9.26, z], 0.08, 0.08, 0.018)]);
    for (let x = -12; x <= 12; x += 2) l.push([Z.peint, bloc(0.22, 0.2, 0.3, x, 9.22, z, 0.04)]);
    u(l);
  }
  for (const s of [-1, 1]) {
    // gaine de ventilation à pans, avec ses brides et ses bouches
    const x = s * 11.3, l = [[Z.peint, rouleau(0.46, 23, 8, 0.05, T(x, 9.0, -44).multiply(RX(Math.PI / 2)))]];
    for (let z = -54.5; z <= -33; z += 2.7) l.push([Z.meca, rouleau(0.52, 0.12, 8, 0.03, T(x, 9.0, z).multiply(RX(Math.PI / 2)))], [Z.meca, bloc(0.05, 0.55, 0.05, x, 9.6, z, 0.01)]);
    for (let z = -51; z <= -36; z += 5.4) {
      l.push([Z.meca, bloc(0.5, 0.18, 0.9, x - s * 0.1, 8.55, z, 0.05)]);
      for (let k = -3; k <= 3; k++) l.push([Z.noir, bloc(0.42, 0.03, 0.06, x - s * 0.1, 8.45, z + k * 0.115, 0.007)]);
    }
    u(l);
  }
  const projecteur = (x, z) => {
    const g = ch.piece('cloche', () => {
      const l = [[Z.noir, rouleau(0.2, 0.3, 12, 0.05, T(0, 0.3, 0))], [Z.meca, rouleau(0.42, 0.2, 12, 0.08, T(0, 0.07, 0))], [Z.bronze, rouleau(0.46, 0.05, 12, 0.015, T(0, -0.035, 0))], [Z.blanc, rouleau(0.31, 0.03, 12, 0.008, T(0, -0.062, 0))], [Z.meca, bloc(0.06, 0.6, 0.06, 0, 0.74, 0, 0.012)]];
      for (let k = 0; k < 8; k++) { const a = k * TAU / 8; l.push([Z.meca, bloc(0.03, 0.26, 0.16, Math.cos(a) * 0.24, 0.27, Math.sin(a) * 0.24, 0.007, 0, -a)]); }
      return l;
    });
    ch.poser(g, T(x, 8.5, z), S);
  };
  for (const x of [-5, 5]) for (const z of [-50.5, -38]) projecteur(x, z);
  projecteur(0, -34.6);

  // ------------------------------------------------------------ chemins de câbles et tuyauteries le long des parois
  const chemin = (a, b, y) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, nx = -uz, nz = ux;
    const P = (t, dy = 0, d = 0) => [a[0] + ux * t + nx * d, y + dy, a[1] + uz * t + nz * d];
    const s = [];
    for (const d of [-0.16, 0.16]) s.push([Z.meca, entre(P(0, 0, d), P(l, 0, d), 0.035, 0.09, 0.01)]);
    for (let t = 0.3; t < l; t += 0.42) s.push([Z.meca, entre(P(t, -0.035, -0.16), P(t, -0.035, 0.16), 0.05, 0.02, 0.005)]);
    const n = Math.max(2, Math.round(l / 2.1));
    for (let i = 0; i <= n; i++) s.push([Z.sombre, entre(P(l * i / n, -0.08, -0.34), P(l * i / n, -0.08, 0.18), 0.07, 0.07, 0.014)]);
    for (const [d, ray, dy, zone] of [[-0.09, 0.038, 0.01, Z.noir], [0.0, 0.026, -0.01, Z.noir], [0.07, 0.03, 0, Z.noir], [0.12, 0.014, 0, Z.jaune]]) {
      const pts = [];
      for (let i = 0; i <= n; i++) { pts.push(P(l * i / n, dy + 0.02, d)); if (i < n) pts.push(P(l * (i + 0.5) / n, dy - 0.01 - r() * 0.05, d + (r() - 0.5) * 0.03)); }
      s.push([zone, tube(pts, ray, 6, n * 8)]);
    }
    u(s);
  };
  // le parement est à 0,15 du nu : les supports s'y appuient
  chemin([-12.45, -55.5], [-12.45, -32.6], 4.3);
  chemin([12.45, -32.6], [12.45, -55.5], 4.3);
  chemin([12.4, -55.4], [-12.4, -55.4], 4.75);
  // tuyaux du fond, avec brides, vannes et manomètres
  {
    const s = [];
    for (const [y, ray, zone] of [[0.85, 0.11, Z.sombre], [1.2, 0.07, Z.bronze], [1.46, 0.045, Z.meca]]) {
      for (const [a, b] of [[-11.5, -2.6], [2.6, 8.6]]) {
        s.push([zone, barre([a, y, -55.55], [b, y, -55.55], ray, 10)]);
        for (let x = a + 0.5; x < b; x += 2.2) s.push([Z.meca, rouleau(ray * 1.5, 0.07, 10, 0.015, T(x, y, -55.55).multiply(RZ(Math.PI / 2)))]);
        for (const x of [a, b]) s.push([zone, tube([[x, y, -55.55], [x, y, -55.66], [x, y, -55.82]], ray, 8, 4)]);
      }
    }
    for (const x of [-7, -3.4, 4.2]) {
      s.push([Z.meca, bloc(0.22, 0.28, 0.24, x, 0.85, -55.5, 0.05)], [Z.acier, barre([x, 0.85, -55.4], [x, 0.85, -55.26], 0.03)]);
      L.add(M.rouge, new THREE.TorusGeometry(0.17, 0.025, 8, 24).translate(x, 0.85, -55.24));
      for (let k = 0; k < 3; k++) { const a = k * TAU / 3; s.push([Z.jaune, entre([x, 0.85, -55.24], [x + Math.cos(a) * 0.16, 0.85 + Math.sin(a) * 0.16, -55.24], 0.025, 0.02, 0.005)]); }
      s.push([Z.acier, rouleau(0.09, 0.05, 16, 0.012, T(x + 0.5, 1.55, -55.5).multiply(RX(Math.PI / 2)))], [Z.cabine, rouleau(0.07, 0.01, 16, 0.002, T(x + 0.5, 1.55, -55.47).multiply(RX(Math.PI / 2)))]);
    }
    // coffrets électriques et descentes de câbles
    for (const [x, z, ry] of [[-12.5, -40, Math.PI / 2], [-12.5, -52, Math.PI / 2], [12.5, -36, -Math.PI / 2], [12.5, -50, -Math.PI / 2]]) {
      const M2 = ou(x, 0, z, ry);
      u([[Z.peint, bloc(0.8, 1.05, 0.24, 0, 1.6, 0, 0.05)], [Z.meca, bloc(0.68, 0.9, 0.03, 0, 1.6, 0.13, 0.012)], [Z.noir, bloc(0.05, 0.16, 0.04, 0.24, 1.6, 0.16, 0.012)], [Z.ambre, bloc(0.05, 0.02, 0.012, -0.2, 1.96, 0.15, 0.003)], [Z.cyan, bloc(0.05, 0.02, 0.012, -0.1, 1.96, 0.15, 0.003)], [Z.jaune, bloc(0.2, 0.06, 0.008, -0.14, 1.3, 0.148, 0.002)],
        [Z.noir, tube([[-0.2, 2.12, 0], [-0.22, 3.2, -0.04], [-0.1, 4.3, -0.02]], 0.035, 6, 14)], [Z.noir, tube([[0.1, 2.12, 0], [0.14, 3.3, -0.02], [0.2, 4.3, -0.02]], 0.022, 6, 14)],
        [Z.noir, tube([[0.28, 1.08, 0], [0.36, 0.5, 0.04], [0.5, 0.1, 0.02], [0.9, 0.06, 0]], 0.028, 6, 16)]], { m: M2 });
      ombre(x, z, 0.16, 0.42, 0.45, 0.25);
    }
    u(s);
  }

  // ------------------------------------------------------------ établis, caisses, réserves
  for (const z of [-36.5, -47.5]) {
    const M2 = ou(-12.05, 0, z, Math.PI / 2), s = [[Z.acier, bloc(3.4, 0.09, 0.92, 0, 0.96, 0, 0.025)], [Z.meca, bloc(3.42, 0.04, 0.94, 0, 0.9, 0, 0.012)], [Z.noir, bloc(3.3, 1.25, 0.06, 0, 2.05, -0.44, 0.02)]];
    for (const x of [-1.62, -0.55, 0.55, 1.62]) s.push([Z.sombre, bloc(0.09, 0.9, 0.8, x, 0.45, 0, 0.018)]);
    for (const x of [-1.085, 1.085]) for (let k = 0; k < 3; k++) {
      s.push([Z.peint, bloc(0.94, 0.24, 0.05, x, 0.22 + k * 0.26, 0.36, 0.02)], [Z.noir, bloc(0.36, 0.035, 0.035, x, 0.28 + k * 0.26, 0.4, 0.01)]);
    }
    for (let x = -1.45; x <= 1.46; x += 0.29) {
      const h = 0.3 + r() * 0.3;
      s.push([Z.acier, barre([x, 2.35 - h, -0.39], [x, 2.35, -0.39], 0.014 + r() * 0.012, 8)], [[Z.meca, Z.bronze, Z.jaune][r() * 3 | 0], bloc(0.07 + r() * 0.06, 0.09, 0.05, x, 2.33 - h, -0.39, 0.015)]);
    }
    // étau, mallettes, pièces démontées
    s.push([Z.meca, bloc(0.26, 0.14, 0.18, 1.3, 1.08, 0.2, 0.035)], [Z.meca, bloc(0.07, 0.16, 0.22, 1.42, 1.2, 0.2, 0.018)], [Z.meca, bloc(0.07, 0.16, 0.22, 1.24, 1.2, 0.2, 0.018)], [Z.acier, barre([1.46, 1.08, 0.2], [1.62, 1.08, 0.2], 0.018)]);
    s.push([Z.jaune, bloc(0.44, 0.18, 0.28, -1.2, 1.1, 0.05, 0.04, 0, 0.3)], [Z.noir, bloc(0.2, 0.035, 0.03, -1.2, 1.21, 0.05, 0.01, 0, 0.3)]);
    for (let k = 0; k < 5; k++) s.push([[Z.bronze, Z.acier, Z.meca][k % 3], rouleau(0.05 + r() * 0.07, 0.06 + r() * 0.12, 10, 0.015, T(-0.6 + k * 0.3 + r() * 0.1, 1.08, -0.05 + r() * 0.3))]);
    s.push([Z.peint, bloc(1.5, 0.1, 0.16, 0, 2.78, -0.36, 0.03)], [Z.blanc, bloc(1.3, 0.02, 0.08, 0, 2.72, -0.34, 0.005)]);
    u(s, { m: M2 });
    bloqueB(-12.05, z, 1.2, 3.5, 0, 1.15); ombre(-12.1, z, 0.46, 1.72, 0.7, 0.3);
  }
  const caisse = (w, clair) => ch.piece(`caisse${Math.round(w * 100)}${clair}`, () => {
    const h = 0.86, l = [[clair ? Z.peint : Z.sombre, bloc(w - 0.05, h - 0.05, w - 0.05, 0, h / 2, 0, 0.02)]];
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      l.push([Z.meca, bloc(0.09, h, 0.09, a * (w / 2 - 0.045), h / 2, b * (w / 2 - 0.045), 0.025)]);
      for (const y of [0.05, h - 0.05]) l.push([Z.acier, boulon([a * (w / 2 - 0.045), y, b * w / 2], [0, 0, b], 0.018)]);
    }
    for (const y of [0.045, h - 0.045]) for (const b of [-1, 1]) l.push([Z.meca, bloc(w - 0.16, 0.09, 0.06, 0, y, b * (w / 2 - 0.03), 0.018)], [Z.meca, bloc(0.06, 0.09, w - 0.16, b * (w / 2 - 0.03), y, 0, 0.018)]);
    for (const b of [-1, 1]) {
      l.push([clair ? Z.plaque : Z.peint, panneau(oct(-w * 0.32, 0.2, w * 0.32, h - 0.2, 0.08), b > 0 ? w / 2 - 0.035 : -w / 2, 0.035, 0.01)]);
      l.push([Z.noir, bloc(w * 0.26, 0.05, 0.05, 0, h * 0.68, b * (w / 2 + 0.01), 0.014)], [Z.jaune, bloc(w * 0.3, 0.07, 0.008, 0, h * 0.36, b * (w / 2 + 0.002), 0.002)]);
    }
    return l;
  });
  for (const [x, z, n] of [[10.9, -35, 3], [10.2, -53.6, 2], [-9.9, -54.2, 3], [11.4, -48.5, 1]]) {
    for (let i = 0; i < n; i++) ch.poser(caisse(1.25 - i * 0.18, i % 2 === 1), ou(x, i * 0.865, z, r() * 0.5 - 0.25), S);
    bloque(x, z, 0.85, Math.max(1.2, n * 0.9)); ombre(x, z, 0.63, 0.63, 0.75, 0.3);
  }
  // bouteilles de gaz enchaînées
  {
    const g = ch.piece('bouteille', () => [[Z.peint, rouleau(0.14, 1.2, 12, 0.06, T(0, 0.65, 0))], [Z.meca, rouleau(0.15, 0.06, 12, 0.012, T(0, 0.05, 0))], [Z.acier, rouleau(0.045, 0.12, 8, 0.012, T(0, 1.3, 0))], [Z.noir, bloc(0.17, 0.05, 0.05, 0, 1.36, 0, 0.012)], [Z.jaune, rouleau(0.143, 0.14, 12, 0.004, T(0, 1.02, 0))]]);
    for (let k = 0; k < 5; k++) ch.poser(g, T(12.3, 0, -43.2 + k * 0.34), S);
    L.add(M.noir, tige([12.12, 0.95, -43.4], [12.12, 0.95, -41.65], 0.012, 5));
    bloqueB(12.3, -42.5, 0.45, 1.9, 0, 1.4); ombre(12.3, -42.5, 0.22, 0.9, 0.65, 0.22);
  }
  // le dévidoir et son ombilical
  for (let k = 0; k < 3; k++) L.add(M.noir, tore(0.55 - k * 0.045, 0.055, 8.4, 0.065 + k * 0.1, -34, 48));
  u([[Z.noir, tube([[8.4, 0.08, -34.55], [7.6, 0.05, -35.8], [6.9, 0.05, -36.4], [6.4, 0.06, -37.3], [6.45, 0.35, -38.3], [6.2, 0.95, -38.9]], 0.05, 7, 40)],
    [Z.meca, bloc(0.22, 0.24, 0.3, 6.25, 1.0, -39, 0.05)]]);
  bloque(8.4, -34, 0.65, 1.1); ombre(8.4, -34, 0.55, 0.55, 0.6, 0.25);
  // hélice de rechange sur son support
  {
    const s = [[Z.meca, bloc(0.9, 0.14, 1.5, 11.5, 0.07, -39.4, 0.04)], [Z.sombre, bloc(0.4, 0.86, 0.5, 11.55, 0.55, -39.4, 0.06)], [Z.bronze, rouleau(0.22, 0.46, 16, 0.07, T(11.35, 1.1, -39.4).multiply(RZ(Math.PI / 2)))], [Z.acier, rouleau(0.08, 0.6, 12, 0.02, T(11.35, 1.1, -39.4).multiply(RZ(Math.PI / 2)))]];
    for (let k = 0; k < 5; k++) {
      const pale = panneau([[-0.1, 0.16], [0.1, 0.16], [0.24, 0.5], [0.21, 0.82], [0.02, 0.94], [-0.18, 0.76], [-0.2, 0.44]], -0.022, 0.044, 0.016);
      s.push([Z.bronze, transformer(pale, T(11.25, 1.1, -39.4).multiply(RY(-Math.PI / 2)).multiply(RZ(k * TAU / 5)).multiply(RY(0.55)))]);
    }
    u(s);
    bloque(11.4, -39.4, 0.9, 2); ombre(11.5, -39.4, 0.45, 0.75, 0.7, 0.3);
  }
  // l'écran du fond, dans son cadre
  u([[Z.meca, panneau(oct(-3.75, 5.5, 3.75, 7.3, 0.3), -55.78, 0.14, 0.035, [oct(-3.5, 5.65, 3.5, 7.15, 0.1)])], [Z.noir, bloc(7.1, 1.55, 0.06, 0, 6.4, -55.82, 0.01)]]);
  ecran(0, 6.4, -55.73, 0, 7, 1.5, (g, w, h) => {
    g.fillStyle = '#031419'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,200,215,.22)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    g.fillStyle = '#7fe6f4'; g.textAlign = 'center';
    g.font = `${h * 0.36}px system-ui, sans-serif`; g.fillText('PUITS DE LUNE', w / 2, h * 0.5);
    g.font = `${h * 0.16}px system-ui, sans-serif`; g.fillStyle = '#d8f6f8'; g.fillText('bassin ouvert sur l’océan', w / 2, h * 0.82);
    g.fillStyle = '#ffb347'; for (let i = 0; i < 5; i++) { g.fillRect(8, 8 + i * 9, 14 + (i * 7) % 20, 4); g.fillRect(w - 40, 8 + i * 9, 30 - (i * 11) % 22, 4); }
  });

  // ------------------------------------------------------------ les lampes
  for (const x of [-5, 5]) for (const z of [-50.5, -38]) eau.lampe(x, 8.3, z, x < 0 ? 0xe4f2ff : 0xfff0da, 4.2, 18, 1);
  eau.lampe(0, 8.3, -34.6, 0xffe6c0, 2.6, 15, 1);
  for (const [x, y, z] of [[-12, 2.55, -36.5], [-12, 2.55, -47.5]]) eau.lampe(x, y, z, 0xffb866, 0.8, 5.5);
  for (const [x, z] of [[12.1, -47], [12.1, -34.5]]) { eau.lampe(x, 3.3, z, 0xffa94d, 0.9, 7); u([[Z.meca, bloc(0.12, 0.34, 0.5, x + 0.33, 3.3, z, 0.04)], [Z.ambre, bloc(0.04, 0.16, 0.32, x + 0.25, 3.3, z, 0.012)]]); }
  eau.lampe(0, -1.6, -44.5, 0x58f0ff, 1.5, 11);
}

// ------------------------------------------------------------------ la carte du pont
/** R : ombres de contact ; V : flaques ; B : crasse ; A : peinture. Couvre x ∈ [-13, 13], z ∈ [-57, -31]. */
export function carteHangar() {
  const N = 512, E = N / 26, px = x => (x + 13) * E, pz = z => (z + 57) * E, r = rng(91);
  const calque = (fond, dessiner) => { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = fond; g.fillRect(0, 0, N, N); dessiner(g); return g.getImageData(0, 0, N, N).data; };
  const ao = calque('#fff', g => {
    // au pied des parois
    for (const [x, z, w, h, dx, dz] of [[-13, -56, 26, 1.2, 0, 1], [-13, -33.2, 26, 1.2, 0, -1], [-13, -56, 1.2, 24, 1, 0], [11.8, -56, 1.2, 24, -1, 0]]) {
      const gr = g.createLinearGradient(px(x + (dx < 0 ? w : 0)), pz(z + (dz < 0 ? h : 0)), px(x + (dx > 0 ? w : 0)), pz(z + (dz > 0 ? h : 0)));
      gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(px(x), pz(z), w * E, h * E);
    }
    // sous chaque objet : un noyau serré et un halo large
    for (const [x, z, hx, hz, force, flou] of EMPREINTES) {
      for (const [f, k] of [[flou, force * 0.7], [flou * 0.3, force * 0.6]]) {
        g.filter = `blur(${Math.max(1, f * E).toFixed(1)}px)`; g.fillStyle = `rgba(0,0,0,${k})`;
        g.fillRect(px(x - hx - f * 0.3), pz(z - hz - f * 0.3), (hx + f * 0.3) * 2 * E, (hz + f * 0.3) * 2 * E);
      }
    }
    // le dessous des bras du berceau, au bord du bassin
    g.filter = `blur(${0.3 * E}px)`; g.fillStyle = 'rgba(0,0,0,.6)';
    for (const x of [-6.6, 6.6]) for (const z of [-45.6, -42.2]) g.fillRect(px(x - 0.5), pz(z - 0.4), E, 0.8 * E);
    g.filter = 'none';
  });
  const b1 = bruit(N, 6, 4, 93), b2 = bruit(N, 24, 3, 94), b3 = bruit(N, 3, 5, 95);
  const eauAuSol = new Uint8Array(N * N), crasse = new Uint8Array(N * N);
  for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) {
    const x = k / E - 13, z = j / E - 57;
    const bord = Math.hypot(Math.max(Math.abs(x) - 6, 0), Math.max(Math.abs(z + 45) - 7, 0));     // distance au bassin
    const v = b1[i] * 0.8 + b2[i] * 0.2 + 0.2 * Math.max(0, 1 - bord / 3.5);
    eauAuSol[i] = 255 * Math.max(0, Math.min(1, (v - 0.6) / 0.045));
    crasse[i] = 255 * Math.max(0.45, Math.min(1, 0.62 + b3[i] * 0.7 - 0.2 * Math.max(0, b2[i] - 0.55) * 4));
  }
  const peinture = calque('#000', g => {
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 0.1 * E;
    // l'allée de circulation autour du bassin, la zone interdite devant la rampe, les emplacements
    g.strokeRect(px(-8.7), pz(-54.1), 17.4 * E, 19.6 * E);
    g.strokeRect(px(-7.4), pz(-53.2), 14.8 * E, 16.6 * E);
    g.strokeRect(px(-1.9), pz(-37.2), 3.8 * E, 3.6 * E);
    g.save(); g.beginPath(); g.rect(px(-1.9), pz(-37.2), 3.8 * E, 3.6 * E); g.clip(); g.lineWidth = 0.16 * E;
    for (let d = -6; d < 8; d += 0.75) { g.beginPath(); g.moveTo(px(-1.9 + d), pz(-37.2)); g.lineTo(px(-1.9 + d + 3.6), pz(-33.6)); g.stroke(); }
    g.restore();
    g.font = `bold ${0.9 * E}px system-ui, sans-serif`; g.textAlign = 'center';
    for (const [t, x, z] of [['A1', -10.4, -42], ['A2', 10.4, -45.5], ['02', 0, -54.6]]) g.fillText(t, px(x), pz(z));
    // la peinture est usée
    g.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 2600; k++) { g.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.6})`; g.fillRect(r() * N, r() * N, 1 + r() * 4, 1 + r() * 3); }
    g.globalCompositeOperation = 'source-over';
  });
  const data = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { data[i * 4] = ao[i * 4]; data[i * 4 + 1] = eauAuSol[i]; data[i * 4 + 2] = crasse[i]; data[i * 4 + 3] = peinture[i * 4]; }
  const t = new THREE.DataTexture(data, N, N);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/** Photographie le hangar une fois, sans le vaisseau : le sol mouillé et le bassin s'y reflètent. */
export function sonder(renderer, scene, eau, suivre) {
  const u = eau.uniforms, cible = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const camera = new THREE.CubeCamera(0.1, 400, cible);
  camera.position.set(0, 3, -44);
  // seuls la charpente et l'eau : chaque matière rendue ici coûte un nuanceur de plus à compiler
  const caches = [];
  scene.traverse(o => { if (o.visible && (o.isMesh || o.isPoints) && !o.name.startsWith('kit ') && !suivre.includes(o)) { o.visible = false; caches.push(o); } });
  for (const o of suivre) o.position.set(camera.position.x, o.position.y, camera.position.z);
  u.uSondeOn.value = 0; u.uSonde.value = null; u.uDehors.value = 0;
  camera.update(renderer, scene);
  caches.forEach(o => { o.visible = true; });
  u.uSonde.value = cible.texture; u.uSondeOn.value = 1;
  return cible;
}
