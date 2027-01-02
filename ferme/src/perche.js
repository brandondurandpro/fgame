// Les Hautes-Branches : le village perché. Sous les arbres géants, le foyer, l'étal et les jardins ; à 6 m, cinq terrasses et sept cabanes
// reliées par des ponts de corde ; au-dessus, la vigie. Un grand escalier de bois monte à l'entrée, côté sentier.
// Contrat d’un village : creerX({ jeu, scene, M, monde, maison, nature, perso, terrain, renderer, camera }) renvoie (ou promet)
//   { cle, nom, groupe, postes: [{ x, y, z, cap, activite, metier }], chemins: [[[x, y, z], [x, y, z]], …], maj(dt) }
// Repère du monde. Les habitants (habitants.js) se tiennent aux postes et ne marchent que le long des chemins.
// activite : 'garde', 'marchand', 'jardine', 'cuisine', 'assis', 'repos', 'enfant'. metier : texte libre facultatif.
// Collisions : monde.planchers ({x0,x1,z0,z1,y,y2,axe} : sol à plat si y2 === y, sinon rampe selon axe 'x' ou 'z'), monde.blocs et monde.gardes (boîtes x0,x1,y0,y1,z0,z1),
// monde.obstacles (cercles {x,z,r,y0,y1}, ou segments {a:[x,z],b:[x,z],r,y0,y1}).
import * as THREE from 'three';
import { equiper } from './matieres.js';
import { V, clamp, lerp } from './outils.js';
import { VILLAGES, vers, BOUCLE } from './relief.js';
import { toile, texture, mot, fond } from './enseignes.js';
import { Bati, matieres, ecorce, touffe, CASE, PONT, VOLEE } from './perche-bati.js';

const PI = Math.PI;
/** Ôte le piquet planté au milieu du sentier, et les fils des deux travées qui y tenaient ; les piquets voisins restent. Les places sont celles du semis de decor.js. */
function ouvrirCloture(decor) {
  const P = [[28.99, 24.12], [36.55, 25.85], [40.05, 26.28]], dans = (x, y, z) => { if (y > 2.4 || x < P[0][0] - 0.5 || x > P[2][0] + 0.5 || z < 23 || z > 27.5) return false; if (Math.hypot(x - P[1][0], z - P[1][1]) < 0.5) return true; if (Math.hypot(x - P[0][0], z - P[0][1]) < 0.3 || Math.hypot(x - P[2][0], z - P[2][1]) < 0.3) return false; return Math.abs(vers(P, x, z)[0]) < 0.3; };
  for (const m of decor?.children || []) { const g = m.geometry, p = g.attributes.position, ix = g.index.array, garde = []; for (let i = 0; i < ix.length; i += 3) { const a = ix[i], b = ix[i + 1], c = ix[i + 2]; if (!dans((p.getX(a) + p.getX(b) + p.getX(c)) / 3, (p.getY(a) + p.getY(b) + p.getY(c)) / 3, (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3)) garde.push(a, b, c); } if (garde.length < ix.length) g.setIndex(garde); }
}
export function creerPerche({ jeu, scene, M, monde, maison, nature, camera }) {
  const Q = VILLAGES.find(q => q.cle === 'perche'), X = u => Q.x + u, Z = w => Q.z + w, sol = (u, w) => monde.hauteur(X(u), Z(w)), G = sol(0, 0);
  const B = new Bati(monde), r = B.r, groupe = new THREE.Group(), menu = new THREE.Group(); groupe.name = 'hautes-branches'; groupe.add(menu);
  /** Hauteurs des tabliers, absolues. */
  const Y = { p1: G + 6.0, p2: G + 5.5, p3: G + 6.8, p4: G + 6.5, p5: G + 5.8, v: G + 11.5 };

  // ---------------------------------------------------------------- les arbres : porteurs des terrasses, puis ceux qui les entourent
  const ARBRES = { p1: [2, -4, 1.5, 25], p2: [-12.6, -8, 0.95, 20], p3: [19.3, -0.8, 0.95, 21], p4: [3, 16.5, 1.15, 22], p5: [-13, 12.5, 0.95, 19], v: [21, 13.8, 0.8, 22], a: [-24, 1, 1.15, 23], b: [21, -17, 1.25, 25], c: [-6, 26, 1.0, 21], d: [9, -24, 1.15, 23] }, tronc = {}, feuilles = [];
  for (const [k, [u, w, R, H]] of Object.entries(ARBRES)) { tronc[k] = { x: X(u), z: Z(w), R, H }; feuilles.push(...B.arbre(X(u), Z(w), R, H, sol(u, w)).map(p => [p, R])); }

  // ---------------------------------------------------------------- les terrasses, leurs rambardes et leurs ouvertures
  const ou = (c, l = PONT) => [c - l / 2, c + l / 2], T = (u0, u1, w0, w1, y, trous, a) => B.tablier(X(u0), X(u1), Z(w0), Z(w1), y, trous, tronc[a]);
  T(-18, -8, -12, -3, Y.p2, { n: [ou(X(-13.5), VOLEE)], e: [ou(Z(-5.5))], s: [ou(X(-11))] }, 'p2');
  T(-3, 9, -11, 3, Y.p1, { o: [ou(Z(-5.5))], e: [ou(Z(-2))], s: [ou(X(3.5))] }, 'p1');
  T(14, 23, -7, 3, Y.p3, { o: [ou(Z(-2))], s: [ou(X(21), VOLEE)] }, 'p3');
  T(-4, 10, 11, 21, Y.p4, { n: [ou(X(3.5))], o: [ou(Z(13))] }, 'p4');
  T(-19, -9, 8, 17, Y.p5, { e: [ou(Z(13))], n: [ou(X(-11))] }, 'p5');
  T(18, 24, 11, 16, Y.v, { n: [ou(X(21), VOLEE)] }, 'v');

  // ---------------------------------------------------------------- ponts de corde
  const ponts = {
    est: B.pont('x', X(-8), X(-3), Z(-5.5), Y.p2, Y.p1, 0.2), levant: B.pont('x', X(9), X(14), Z(-2), Y.p1, Y.p3, 0.2), midi: B.pont('z', Z(3), Z(11), X(3.5), Y.p1, Y.p4, 0.3),
    bas: B.pont('x', X(-9), X(-4), Z(13), Y.p5, Y.p4, 0.2), long: B.pont('z', Z(-3), Z(8), X(-11), Y.p2, Y.p5, 0.42),
  };
  // haubans : les tabliers et les ponts tiennent aussi par le haut des troncs
  const hauban = (k, u, y, w, h) => { const t = tronc[k], a = Math.atan2(Z(w) - t.z, X(u) - t.x); B.corde([[t.x + Math.cos(a) * t.R * 0.9, y + h, t.z + Math.sin(a) * t.R * 0.9], [X(u), y + 0.1, Z(w)]], 0.022); };
  for (const [k, y, pts] of [['p1', Y.p1, [[-3, -11], [-3, 3], [9, 3]]], ['p2', Y.p2, [[-8, -12], [-8, -3], [-18, -3]]], ['p3', Y.p3, [[23, -7], [23, 3]]], ['p4', Y.p4, [[10, 21], [-4, 21], [10, 11]]], ['p5', Y.p5, [[-19, 17], [-9, 17], [-19, 8]]], ['v', Y.v, [[18, 16], [24, 16], [24, 11]]]]) for (const [u, w] of pts) hauban(k, u, y, w, 6.5);

  // ---------------------------------------------------------------- escaliers : l'entrée (deux volées et un palier) puis la montée à la vigie
  const milieu = (G + Y.p2) / 2;
  B.volee(X(-13.5), Z(-23), G, Z(-18.1), milieu, G); B.volee(X(-13.5), Z(-18.1), milieu, Z(-16.9), milieu, G); B.volee(X(-13.5), Z(-16.9), milieu, Z(-12), Y.p2, G);
  B.bequille(X(-13.5), Z(-18), milieu, G); B.bequille(X(-13.5), Z(-17), milieu, G); B.bequille(X(-13.5), Z(-13.4), lerp(milieu, Y.p2, 0.7), G);
  B.volee(X(21), Z(3), Y.p3, Z(11), Y.v, sol(21, 7)); B.bequille(X(21), Z(7), lerp(Y.p3, Y.v, 0.5), sol(21, 7));
  // portique d'entrée au pied de l'escalier : deux perches, un linteau, des fanions
  for (const s of [-1, 1]) { B.poutre([X(-13.5 + s * 1.5), G - 0.2, Z(-23.4)], [X(-13.5 + s * 1.4), G + 3.6, Z(-23.4)], 0.24, 0.24); monde.obstacles.push({ x: X(-13.5 + s * 1.5), z: Z(-23.4), r: 0.15, y0: G - 1, y1: G + 3 }); B.lanterne(X(-13.5 + s * 1.12), G + 2.95, Z(-23.4), { fil: 0.3 }); }
  B.poutre([X(-15.3), G + 3.35, Z(-23.4)], [X(-11.7), G + 3.42, Z(-23.4)], 0.2, 0.22); B.fanions([X(-14.9), G + 3.25, Z(-23.45)], [X(-12.1), G + 3.28, Z(-23.45)], 0.2);
  for (const [i, c] of ['#b0392a', '#d99a2b', '#2f7a80'].entries()) B.banniere(X(-14.3 + i * 0.8), G + 3.3, Z(-23.5), [0, -1], 0.5, 0.75, c);

  // ---------------------------------------------------------------- les cabanes
  const HUTTES = [
    [-18, -14.8, -9.2, -5.2, Y.p2, 'e', Z(-7), { fanion: '#2f7a80' }], [3.8, 9, -11, -7, Y.p1, 's', X(6.4), { mur: '#9a7444', paille: '#96783c', cadre: '#8a2f22', fanion: '#b0392a' }],
    [14.6, 18.6, -7, -3.6, Y.p3, 's', X(16.6), { fanion: '#d99a2b' }], [14, 17.6, -0.4, 3, Y.p3, 'n', X(15.8), { mur: '#b08c56', cadre: '#2f5a5e', fanion: '#6f4a8a' }],
    [-4, -0.4, 15.4, 19.6, Y.p4, 'e', Z(17.5), { paille: '#a8904e', fanion: '#4f7a34' }], [6.2, 10, 14.6, 19, Y.p4, 'o', Z(16.8), { mur: '#93703f', cadre: '#6a4a80', fanion: '#d99a2b' }],
    [-19, -15.4, 9.4, 13.6, Y.p5, 'e', Z(11.5), { mur: '#8f8a52', paille: '#8c8648', cadre: '#3f6a3a', fanion: '#8a3a6a' }],
  ];
  for (const [u0, u1, w0, w1, y, cote, p, o] of HUTTES) {
    const x0 = X(u0), x1 = X(u1), z0 = Z(w0), z1 = Z(w1); B.cabane(x0, x1, z0, z1, y, cote, p, o);
    // dedans : natte, paillasse, étagère, lanterne ; dehors : lanterne et herbes à l'égout
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, dx = cote === 'e' ? 1 : cote === 'o' ? -1 : 0, dz = cote === 's' ? 1 : cote === 'n' ? -1 : 0, fx = dx ? (dx > 0 ? x0 + 0.62 : x1 - 0.62) : cx, fz = dz ? (dz > 0 ? z0 + 0.62 : z1 - 0.62) : cz;
    B.tissu(o.fanion, false).boite(1.7, 0.012, 1.4, { x: cx, y: y + 0.007, z: cz, ch: 0 }); B.tissu('#c9b88a', false).boite(1.25, 0.02, 0.95, { x: cx, y: y + 0.012, z: cz, ch: 0 });
    { const lx = dx ? 0.75 : 1.8, lz = dx ? 1.8 : 0.75, px = dx ? fx - dx * 0.05 : x0 + 1.05, pz = dz ? fz - dz * 0.05 : z0 + 1.05; B.caisse(px, y, pz, lx, 0.24, lz, { dur: false }); B.tissu('#b8a67c', false).boite(lx - 0.08, 0.1, lz - 0.08, { x: px, y: y + 0.29, z: pz, ch: 0.04 }); B.tissu(o.fanion, false).boite(dx ? lx - 0.04 : lx * 0.62, 0.05, dx ? lz * 0.62 : lz - 0.04, { x: px + (dx ? 0 : lx * 0.18), y: y + 0.36, z: pz + (dx ? lz * 0.18 : 0), ch: 0.02 }); B.boite('gardes', px - lx / 2, px + lx / 2, y, y + 1.6, pz - lz / 2, pz + lz / 2); }
    { const ex = dx ? fx : x1 - 0.5, ez = dz ? fz : z1 - 0.5; for (const h of [0.95, 1.4]) { B.poutre([ex - (dx ? 0.1 : 0.35), y + h, ez - (dx ? 0.35 : 0.1)], [ex + (dx ? -0.1 : 0.35), y + h, ez + (dx ? 0.35 : -0.1)], 0.22, 0.04, { haut: V(dx ? 1 : 0, 0, dx ? 0 : 1) }); for (let i = 0; i < 3; i++) B.jarre(ex + (dx ? 0 : (i - 1) * 0.24), y + h + 0.02, ez + (dx ? (i - 1) * 0.24 : 0), r.entre(0.35, 0.6), r.choix(['#9a5a36', '#6a7a4a', '#c0a070', '#4a6a7a'])); } }
    B.lanterne(cx, y + 2.34, cz, { fil: 0.12 });
    const mx = dx ? (dx > 0 ? x1 + 0.3 : x0 - 0.3) : p, mz = dz ? (dz > 0 ? z1 + 0.3 : z0 - 0.3) : p; B.lanterne(mx + (dz ? 1.05 : 0), y + 2.28, mz + (dx ? 1.05 : 0), { fil: 0.14 }); for (let i = 0; i < 4; i++) B.botte(mx - (dz ? 0.9 + i * 0.22 : 0), y + 2.24, mz - (dx ? 0.9 + i * 0.22 : 0));
  }

  // ---------------------------------------------------------------- la vie sur les terrasses
  const guirlande = (a, ha, b, hb, creux) => { const bord = (k, vk) => { const t = tronc[k], v = tronc[vk], d = Math.hypot(v.x - t.x, v.z - t.z); return [t.x + (v.x - t.x) / d * t.R * 0.9, t.z + (v.z - t.z) / d * t.R * 0.9]; }, [ax, az] = bord(a, b), [bx, bz] = bord(b, a); B.fanions([ax, ha, az], [bx, hb, bz], creux); };
  guirlande('p1', Y.p1 + 4.2, 'p2', Y.p2 + 4, 0.7); guirlande('p1', Y.p1 + 4.4, 'p4', Y.p4 + 3.8, 0.8); guirlande('p1', Y.p1 + 4.0, 'p3', Y.p3 + 3.6, 0.7); guirlande('p4', Y.p4 + 3.9, 'p5', Y.p5 + 4, 0.7); guirlande('p2', Y.p2 + 3.8, 'p5', Y.p5 + 3.8, 0.9);
  for (const [u, y, w, n, h, c] of [[-1.2, Y.p1, 3, [0, 1], 1.9, '#b0392a'], [7, Y.p1, 3, [0, 1], 1.6, '#d99a2b'], [-3, Y.p1, -9, [-1, 0], 1.7, '#2f7a80'], [1, Y.p4, 21, [0, 1], 1.8, '#6f4a8a'], [7.5, Y.p4, 21, [0, 1], 2.1, '#b0392a'], [-18, Y.p2, -10.5, [-1, 0], 1.5, '#d99a2b'], [-16, Y.p5, 17, [0, 1], 1.7, '#4f7a34'], [23, Y.p3, -3, [1, 0], 1.6, '#2f7a80'], [21, Y.v, 16, [0, 1], 2.2, '#b0392a']]) B.banniere(X(u), y - 0.32, Z(w), n, 0.85, h, c);
  // lanternes sous les rives et aux têtes de pont
  for (const [u, y, w] of [[-3, Y.p1, -11], [9, Y.p1, 3], [-3, Y.p1, 3], [-8, Y.p2, -12], [-18, Y.p2, -3], [14, Y.p3, 3], [23, Y.p3, -7], [10, Y.p4, 11], [-4, Y.p4, 21], [-9, Y.p5, 17], [-19, Y.p5, 8]]) B.lanterne(X(u), y - 0.3, Z(w), { fil: 0.5 + r() * 0.5, c: r.choix(['#ffb050', '#ff9a3a', '#ffc87a']) });
  for (const p of Object.values(ponts)) for (const q of [p[0], p[p.length - 1]]) { const h = Math.abs(p[0][0] - p[p.length - 1][0]) > 0.1; const s = PONT / 2 + 0.18, d = s + 0.34; B.poutre([q[0] + (h ? 0 : s), q[1] + 1.48, q[2] + (h ? s : 0)], [q[0] + (h ? 0 : d + 0.04), q[1] + 1.5, q[2] + (h ? d + 0.04 : 0)], 0.05, 0.05); B.lanterne(q[0] + (h ? 0 : d), q[1] + 1.47, q[2] + (h ? d : 0), { fil: 0.08, k: 2.2 }); }
  // grande place : table basse et coussins tressés, tambour, réserve d'eau
  const coussin = (u, y, w, c) => { B.tissu(c, false).entrer(X(u), y + 0.012, Z(w)).tour([[0, 0], [0.3, 0], [0.34, 0.05], [0.26, 0.1], [0, 0.09]], 12).sortir(); };
  B.bois(0.7).entrer(X(-0.6), Y.p1, Z(2.1)).tour([[0, 0.28], [0.55, 0.28], [0.56, 0.34], [0, 0.34]], 18).tour([[0.09, 0], [0.07, 0.28]], 8).sortir(); B.boite('gardes', X(-1.05), X(-0.15), Y.p1, Y.p1 + 1.6, Z(1.65), Z(2.55));
  for (const [i, [u, w]] of [[-1, 1], [-1.9, 2], [0.6, 2.2]].entries()) coussin(u, Y.p1, w, ['#b0392a', '#d99a2b', '#2f7a80'][i]); for (let i = 0; i < 3; i++) B.jarre(X(-0.6 + r.pm(0.3)), Y.p1 + 0.34, Z(2.1 + r.pm(0.3)), 0.45);
  for (const [u, y, w, k] of [[-2.5, Y.p1, -10.4, 1.5], [-1.9, Y.p1, -10.5, 1.15], [22.4, Y.p3, -6.3, 1.4], [9.4, Y.p4, 11.7, 1.5], [-18.3, Y.p5, 16.3, 1.6], [-8.7, Y.p2, -11.3, 1.4]]) { B.jarre(X(u), y, Z(w), k, r.choix(['#9a5a36', '#b0764a', '#6a5a46'])); B.boite('gardes', X(u) - 0.15 * k, X(u) + 0.15 * k, y, y + 1.6, Z(w) - 0.15 * k, Z(w) + 0.15 * k); }
  // vigie : parasol de chaume autour du tronc, cloche d'alerte, longue-vue
  { const x = X(21), z = Z(13.8), L = () => B.mat('#9a7c3e', 'chaume'), n = 10; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, b = (i + 1) / n * PI * 2, P = (t, R, y) => V(x + Math.cos(t) * R, Y.v + y, z + Math.sin(t) * R); B.face(L(), [P(a, 2.9, 2.75), P(b, 2.9, 2.75), P(b, 0.75, 3.9), P(a, 0.75, 3.9)], [[i * 1.8, 1.6], [(i + 1) * 1.8, 1.6], [(i + 0.75) * 1.8, 0], [(i + 0.25) * 1.8, 0]]); B.corde([[...P(a, 0.8, 3.86).toArray()], [...P(a, 2.9, 2.73).toArray()]], 0.035, false, '#7a5c30'); } }
  B.tissu('#b08a3a', false).entrer(X(19.2), Y.v + 1.75, Z(11.5)).tour([[0.17, 0], [0.16, 0.04], [0.11, 0.12], [0.07, 0.26], [0, 0.28]], 14).sortir(); B.corde([[X(19.2), Y.v + 2.03, Z(11.5)], [X(19.2), Y.v + 2.9, Z(11.9)]], 0.012);
  B.bois(0.9, true).tube([V(X(23.3), Y.v + 1.2, Z(12.5)), V(X(23.75), Y.v + 1.28, Z(12.4))], 0.055, { seg: 8, pas: 0.2 }); B.poutre([X(23.4), Y.v, Z(12.5)], [X(23.4), Y.v + 1.16, Z(12.5)], 0.07, 0.07);

  // ---------------------------------------------------------------- au pied des arbres : le foyer commun
  const gy = (u, w) => sol(u, w);
  { const u = -3, w = 7, y = gy(u, w); for (let i = 0; i < 13; i++) { const a = i / 13 * PI * 2; B.tissu('#7a766c', false).boite(0.3 + r() * 0.08, 0.2 + r() * 0.1, 0.22, { x: X(u) + Math.cos(a) * 0.72, y: y + 0.08, z: Z(w) + Math.sin(a) * 0.72, ry: -a + PI / 2, ch: 0.08 }); }
    for (let i = 0; i < 5; i++) { const a = i * 1.26; B.poutre([X(u) + Math.cos(a) * 0.5, y + 0.03, Z(w) + Math.sin(a) * 0.5], [X(u) - Math.cos(a) * 0.12, y + 0.2, Z(w) - Math.sin(a) * 0.12], 0.11, 0.11, {}, 1); }
    for (let i = 0; i < 9; i++) { const a = r() * 6.3, d = r() * 0.25, h = r.entre(0.18, 0.42); B.lueur(r.choix(['#ff6a1a', '#ff8a24', '#ffb040']), r.entre(2.5, 5), 1).entrer(X(u) + Math.cos(a) * d, y + 0.08, Z(w) + Math.sin(a) * d).tour([[0.07, 0], [0.085, h * 0.3], [0, h]], 6).sortir(); }
    for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3 + 0.3; B.poutre([X(u) + Math.cos(a) * 0.85, y, Z(w) + Math.sin(a) * 0.85], [X(u), y + 1.75, Z(w)], 0.06, 0.06); } B.corde([[X(u), y + 1.72, Z(w)], [X(u), y + 0.95, Z(w)]], 0.012, false, '#1c1a16'); B.tissu('#2a2824', false).entrer(X(u), y + 0.55, Z(w)).tour([[0, 0], [0.2, 0.02], [0.3, 0.16], [0.27, 0.34], [0.3, 0.38], [0.26, 0.38], [0, 0.3]], 18).sortir();
    monde.obstacles.push({ x: X(u), z: Z(w), r: 0.9, y0: y - 1, y1: y + 1.5 });
    for (const [a, b, c] of [[-5.2, 7, '#b0392a'], [-0.8, 7, '#2f7a80'], [-3, 9.2, '#d99a2b'], [-4.6, 8.7, '#6f4a8a']]) coussin(a, gy(a, b), b, c);
    for (const [a, b, c, d] of [[-6.5, 9.4, -4.6, 10.6], [-1.6, 10.5, 0.3, 9.6]]) { B.tissu('#6a5034', false).tube([V(X(a), y + 0.2, Z(b)), V(X(c), y + 0.2, Z(d))], 0.2, { seg: 10, pas: 0.4 }); monde.obstacles.push({ a: [X(a), Z(b)], b: [X(c), Z(d)], r: 0.2, y0: y - 1, y1: y + 0.6 }); }
    B.caisse(X(-1.5), y, Z(8.6), 0.5, 0.35, 0.4); }
  // banc circulaire autour du grand tronc
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, b = (i + 0.82) / 12 * PI * 2; B.poutre([X(2) + Math.cos(a) * 2.25, G + 0.4, Z(-4) + Math.sin(a) * 2.25], [X(2) + Math.cos(b) * 2.25, G + 0.4, Z(-4) + Math.sin(b) * 2.25], 0.07, 0.4, { haut: V(0, 1, 0) }); B.poutre([X(2) + Math.cos(a) * 2.25, G - 0.05, Z(-4) + Math.sin(a) * 2.25], [X(2) + Math.cos(a) * 2.25, G + 0.38, Z(-4) + Math.sin(a) * 2.25], 0.12, 0.12); }

  // ---------------------------------------------------------------- l'étal de troc sous sa toile
  { const y = gy(-4, -15); for (const [u, w] of [[-5.9, -15.6], [-2.1, -15.6], [-5.9, -13.4], [-2.1, -13.4]]) { B.poutre([X(u), y - 0.1, Z(w)], [X(u), y + (w < -14 ? 2.35 : 2.75), Z(w)], 0.1, 0.1); monde.obstacles.push({ x: X(u), z: Z(w), r: 0.08, y0: y - 1, y1: y + 2.4 }); }
    const C = ['#a8432c', '#d8c9a0', '#2f7a80', '#d8c9a0']; for (let i = 0; i < 8; i++) { const a = X(-6.2 + i * 0.55), b = a + 0.55; B.tissu(C[i % 4], false).nappe([0, 0.5, 1], [0, 0.25, 0.5, 0.75, 1], (s, t) => V(lerp(a, b, s), y + lerp(2.36, 2.78, t) - Math.sin(t * PI) * 0.12 - Math.sin(s * PI) * 0.03, Z(lerp(-15.9, -13.1, t)))); const L = B.tissu(C[i % 4], false), n = V(0, 0, -1), id = [[a, 2.36], [b, 2.36], [(a + b) / 2, 2.08]].map(([x, h]) => L.sommet(V(x, y + h, Z(-15.9)), n, x, h)); L.tri(id[0], id[1], id[2]); }
    B.bois(0.5).boite(3.2, 0.08, 0.62, { x: X(-4), y: y + 0.94, z: Z(-15.55) }); for (let i = 0; i < 14; i++) B.poutre([X(-5.5 + i * 0.231), y, Z(-15.8)], [X(-5.5 + i * 0.231), y + 0.9, Z(-15.8)], 0.2, 0.05, { haut: V(1, 0, 0) });
    B.boite('gardes', X(-5.6), X(-2.4), y, y + 1.4, Z(-15.86), Z(-15.24));
    for (let i = 0; i < 6; i++) { const x = X(-5.35 + i * 0.5); if (i % 3 === 2) { B.tissu('#c8b070', false).entrer(x, y + 0.98, Z(-15.55)).tour([[0, 0], [0.12, 0], [0.17, 0.1], [0, 0.09]], 12).sortir(); for (let k = 0; k < 7; k++) B.tissu(r.choix(['#b0392a', '#d9762a', '#7a8a2a'])).entrer(x + r.pm(0.08), y + 1.1, Z(-15.55) + r.pm(0.08)).tour([[0, -0.045], [0.045, 0], [0, 0.045]], 8).sortir(); } else B.jarre(x, y + 0.98, Z(-15.55), r.entre(0.6, 0.95), r.choix(['#9a5a36', '#6a7a4a', '#c0a070'])); }
    B.caisse(X(-6.5), y, Z(-14.4), 0.6, 0.55, 0.6); B.caisse(X(-6.5), y + 0.55, Z(-14.4), 0.45, 0.35, 0.45, { dur: false }); B.lanterne(X(-4), y + 2.22, Z(-15.4), { fil: 0.2 }); }
  // séchoirs à herbes et à toiles teintes
  for (const [u0, w0, u1, w1, quoi] of [[3, -17.4, 7.4, -16.6, 'herbes'], [4, -19.2, 8.4, -18.4, 'toiles'], [-9.5, 4.2, -9.5, 8.6, 'herbes']]) { const y = gy(u0, w0), a = [X(u0), y + 2.15, Z(w0)], b = [X(u1), y + 2.15, Z(w1)]; for (const p of [a, b]) { B.poutre([p[0], y - 0.1, p[2]], [p[0], p[1] + 0.15, p[2]], 0.11, 0.11); monde.obstacles.push({ x: p[0], z: p[2], r: 0.1, y0: y - 1, y1: y + 2.2 }); } if (quoi === 'herbes') { B.fil(a, b, 0.08, 14, p => B.botte(p[0], p[1], p[2]), false); B.fil([a[0], y + 1.5, a[2]], [b[0], y + 1.5, b[2]], 0.06, 12, p => B.botte(p[0], p[1], p[2]), false); } else B.fil(a, b, 0.1, 5, (p, i) => { const t = V(b[0] - a[0], 0, b[2] - a[2]).normalize(); B.tissu(['#b0392a', '#d99a2b', '#2f7a80', '#6f4a8a', '#4f7a34'][i], false).nappe([0, 0.33, 0.67, 1], [0, 0.33, 0.67, 1], (s, v) => V(p[0] + t.x * (s - 0.5) * 0.7, p[1] - v * r.entre(1.25, 1.3), p[2] + t.z * (s - 0.5) * 0.7 + Math.sin(s * 8 + i) * 0.05 * v)); }, false); }
  // métier à tisser
  { const y = gy(6.8, 9); for (const u of [5.9, 7.7]) B.poutre([X(u), y - 0.05, Z(9.2)], [X(u), y + 1.9, Z(9.2)], 0.12, 0.12); for (const h of [0.35, 1.8]) B.poutre([X(5.8), y + h, Z(9.2)], [X(7.8), y + h, Z(9.2)], 0.1, 0.1); for (let i = 0; i < 26; i++) B.corde([[X(6 + i * 0.064), y + 0.35, Z(9.2)], [X(6 + i * 0.064), y + 1.8, Z(9.2)]], 0.006, true, '#d8cba4'); for (let i = 0; i < 9; i++) B.tissu(['#a8432c', '#a8432c', '#d8c9a0', '#2f7a80', '#d99a2b'][i % 5], false).boite(1.66, 0.075, 0.025, { x: X(6.8), y: y + 0.43 + i * 0.077, z: Z(9.2), ch: 0 }); B.boite('gardes', X(5.8), X(7.8), y, y + 1.9, Z(9.05), Z(9.35)); }

  // ---------------------------------------------------------------- jardins au sol, jardins suspendus
  const plants = [], plant = (x, y, z, k, cas = 0) => plants.push([x, y, z, k, cas]);
  for (const u0 of [10.4, 13.6]) { const y = gy(u0, 8), w0 = 5.8, w1 = 10.2; for (const u of [u0, u0 + 1.8]) B.poutre([X(u), y + 0.16, Z(w0)], [X(u), y + 0.16, Z(w1)], 0.32, 0.1); for (const w of [w0, w1]) B.poutre([X(u0), y + 0.16, Z(w)], [X(u0 + 1.8), y + 0.16, Z(w)], 0.32, 0.1); B.tissu('#3a281a', false).boite(1.72, 0.22, w1 - w0 - 0.1, { x: X(u0 + 0.9), y: y + 0.13, z: Z((w0 + w1) / 2), ch: 0 }); B.boite('gardes', X(u0), X(u0 + 1.8), y, y + 0.9, Z(w0), Z(w1)); for (let i = 0; i < 26; i++) plant(X(u0 + 0.25 + (i % 3) * 0.65 + r.pm(0.15)), y + 0.34, Z(w0 + 0.25 + i / 26 * (w1 - w0 - 0.4)), r.entre(0.18, 0.36), i % 3); for (let i = 0; i < 4; i++) B.poutre([X(u0 + 0.9 + r.pm(0.5)), y, Z(w0 + 0.6 + i)], [X(u0 + 0.9 + r.pm(0.5)), y + 1.1, Z(w0 + 0.6 + i)], 0.03, 0.03, {}, 0.7, true); }
  /** Pot pendu par trois cordes sous une rive, avec ce qui en retombe. */
  const suspendu = (x, y, z, l) => { const b = y - l; for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3; B.corde([[x, y, z], [x + Math.cos(a) * 0.18, b + 0.24, z + Math.sin(a) * 0.18]], 0.008, true); } B.tissu(r.choix(['#9a5a36', '#7a6a4a', '#b0764a']), false).entrer(x, b, z).tour([[0, 0], [0.14, 0.02], [0.22, 0.22], [0.2, 0.26], [0, 0.22]], 12).sortir(); plant(x, b + 0.34, z, r.entre(0.28, 0.42), r() * 3 | 0); for (let i = 0; i < 4; i++) { const a = r() * 6.3, e = r.entre(0.4, 1.1); B.corde([[x + Math.cos(a) * 0.19, b + 0.23, z + Math.sin(a) * 0.19], [x + Math.cos(a) * 0.3, b + 0.05, z + Math.sin(a) * 0.3], [x + Math.cos(a) * 0.27 + r.pm(0.1), b + 0.23 - e, z + Math.sin(a) * 0.27 + r.pm(0.1)]], 0.009, true, '#4a5a24'); for (let k = 1; k < 4; k++) plant(x + Math.cos(a) * 0.28, b + 0.2 - e * k / 3.4, z + Math.sin(a) * 0.28, 0.09, 1); } };
  for (const [u, y, w] of [[-2, Y.p4, 21.2], [4, Y.p4, 21.2], [5.3, Y.p4, 21.2], [10.2, Y.p4, 13], [9.2, Y.p1, 0.4], [9.2, Y.p1, -5], [0.8, Y.p1, -11.2], [2.2, Y.p1, -11.2], [-19.2, Y.p5, 15], [-14, Y.p5, 17.2], [-18.2, Y.p2, -4], [-16, Y.p2, -2.8], [23.2, Y.p3, 0.5], [16.5, Y.p3, -7.2], [-4.2, Y.p4, 11.8]]) suspendu(X(u), y - 0.25, Z(w), r.entre(0.6, 1.5));
  // jardinières accrochées aux rambardes
  for (const [u0, w0, u1, w1, y] of [[-1, 21.15, 2.4, 21.15, Y.p4], [6, 21.15, 9.4, 21.15, Y.p4], [-2.4, -11.15, 2.6, -11.15, Y.p1], [23.15, -5.6, 23.15, -2.4, Y.p3], [-18.15, -11.4, -18.15, -9.6, Y.p2]]) { const l = Math.hypot(u1 - u0, w1 - w0); B.poutre([X(u0), y + 0.62, Z(w0)], [X(u1), y + 0.62, Z(w1)], 0.17, 0.17, {}, 0.8); for (let i = 0; i < l * 3.4; i++) { const t = (i + 0.5) / (l * 3.4); plant(X(lerp(u0, u1, t)), y + 0.79, Z(lerp(w0, w1, t)), r.entre(0.13, 0.22), r() * 3 | 0); } }

  // ---------------------------------------------------------------- lanternes au sol le long de l'allée
  for (const [u, w] of [[-11.5, -24], [-7, -19.5], [5, -10], [-8, -2], [8.2, 3.6]]) { const y = gy(u, w); B.poutre([X(u), y - 0.1, Z(w)], [X(u), y + 1.9, Z(w)], 0.09, 0.09); B.poutre([X(u), y + 1.86, Z(w)], [X(u) + 0.38, y + 1.9, Z(w)], 0.06, 0.06); B.lanterne(X(u) + 0.34, y + 1.86, Z(w), { fil: 0.12 }); monde.obstacles.push({ x: X(u), z: Z(w), r: 0.07, y0: y - 1, y1: y + 2 }); }

  // ---------------------------------------------------------------- trouée dans les barbelés de la piste (decor.js), qui barrent le départ du sentier
  ouvrirCloture(scene.getObjectByName('decor'));

  // ---------------------------------------------------------------- à ramasser : dans des coffres et sur des caisses, à des places fixes (la sauvegarde s'y repère)
  { const coffre = (u, y, w) => { B.caisse(X(u), y, Z(w), 0.5, 0.4, 0.38, { c: '#7a5634' }); B.tissu('#b08a3a', false).boite(0.52, 0.045, 0.4, { x: X(u), y: y + 0.4, z: Z(w) }); };
    for (const [u, y, w] of [[-17.45, Y.p2, -5.9], [8.35, Y.p1, -10.35], [-3.45, Y.p4, 19.0], [-18.4, Y.p5, 13.0], [23.1, Y.v, 15.2], [21.9, Y.p3, -6.1]]) coffre(u, y, w);
    jeu.inventaire?.ajouter([[-17.45, Y.p2 + 0.43, -5.9, 'argent', 18], [8.35, Y.p1 + 0.43, -10.35, 'conserve', 2], [-3.45, Y.p4 + 0.43, 19.0, 'eau', 1], [-18.4, Y.p5 + 0.43, 13.0, 'bandage', 2], [23.1, Y.v + 0.43, 15.2, 'munitions', 12], [21.9, Y.p3 + 0.43, -6.1, 'cle', 1], [-1.5, gy(-1.5, 8.6) + 0.35, 8.6, 'repas', 1], [-6.5, gy(-6.5, -14.4) + 0.9, -14.4, 'planches', 6]].map(([u, y, w, objet, n]) => ({ x: X(u), y, z: Z(w), objet, n })), 'semis'); }

  // ---------------------------------------------------------------- maillages
  const mats = matieres(), matE = ecorce(nature.foret.lots[0].pres[0].material), matF = nature.foret.lots[0].pres[1].material, ajouter = (g, k, m, ombre = true) => { if (!B.L[k].nb) return; const o = B.L[k].maillage(m, 'perche-' + k); o.castShadow = ombre; if (k === 'ecorce') o.receiveShadow = false; /* à l'ombre des houppiers les fûts viraient au noir */ g.add(o); };
  ajouter(groupe, 'bois', M.bois); ajouter(groupe, 'ecorce', matE); ajouter(groupe, 'tresse', mats.tresse); ajouter(groupe, 'chaume', mats.chaume); ajouter(groupe, 'tissu', M.tissu); ajouter(groupe, 'lueur', M.lueur, false); ajouter(menu, 'bois2', M.bois, false); ajouter(menu, 'tissu2', M.tissu, false);
  const semis = (g, liste, f, ombre) => { const o = new THREE.InstancedMesh(g, matF, liste.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(); liste.forEach((p, i) => { const [pos, s, col] = f(p, i); o.setMatrixAt(i, m.compose(pos, q.setFromEuler(e.set(r.pm(0.25), r() * 6.3, r.pm(0.25))), s)); o.setColorAt(i, c.setRGB(...col)); }); o.castShadow = ombre; o.receiveShadow = true; o.computeBoundingSphere(); o.layers.enable(1); return o; };
  const AUTOMNE = [[1.1, 0.92, 0.7], [1.0, 0.96, 0.82], [1.15, 1.04, 0.7], [0.92, 0.98, 0.86]];
  { const grand = touffe(41, 46, [CASE.roux, CASE.roux, CASE.clair], 0.72), o = semis(grand, feuilles, ([p, R]) => { const k = r.entre(2.0, 2.9) * (0.8 + R * 0.2), t = r.choix(AUTOMNE), w = r.entre(0.75, 1.12); return [p, V(k, k * r.entre(0.6, 0.8), k), [t[0] * w, t[1] * w, t[2] * w]]; }, true); o.name = 'perche-feuillage'; groupe.add(o); }
  { const petit = touffe(43, 12, [CASE.clair, CASE.buisson], 1.15), o = semis(petit, plants, ([x, y, z, k, cas]) => [V(x, y, z), V(k, k, k), [[0.75, 1.15, 0.6], [0.6, 0.95, 0.55], [1.2, 0.8, 0.6]][cas]], false); o.name = 'perche-plants'; menu.add(o); }

  // ---------------------------------------------------------------- panneau au bord de la boucle, là où part le sentier
  { const x = 37.4, z = 24.1, y = monde.hauteur(x, z), P = new Bati(monde); P.poutre([x, y - 0.3, z], [x, y + 2.25, z], 0.15, 0.15, { haut: V(1, 0, 0) }); for (const s of [-1, 1]) P.poutre([x, y + 1.95, z + s * 0.75], [x, y + 2.2, z], 0.07, 0.07); const o = P.L.bois.maillage(M.bois, 'perche-poteau'); groupe.add(o); monde.obstacles.push({ x, z, r: 0.12, y0: y - 1, y1: y + 2.3 });
    const [c, g] = toile(1024, 640), dessin = (dy, fleche) => { fond(g, 1024, 320, '#5a3d22', '#caa25a'); mot(g, 'LES HAUTES-BRANCHES', 512, 112 + dy, 96, 930, { police: 'Georgia, serif', gras: 'bold', c: '#f4e2b0', trait: 8, tc: '#2a1a0c' }); mot(g, fleche < 0 ? '←  le village dans les arbres' : 'le village dans les arbres  →', 512, 236 + dy, 60, 900, { police: 'Georgia, serif', c: '#f0d9a0', trait: 6, tc: '#2a1a0c' }); };
    dessin(0, 1); g.save(); g.translate(0, 320); dessin(0, -1); g.restore(); const t = texture(c), mat = equiper(new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }), { nom: 'simple' });
    // deux faces : le village est à droite de qui arrive par l'ouest, à gauche de qui arrive par l'est
    for (const [s, v0] of [[-1, 0.5], [1, 0]]) { const p = new THREE.PlaneGeometry(1.75, 0.55), uv = p.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + uv.getY(i) * 0.5); const m = new THREE.Mesh(p, mat); m.position.set(x + s * 0.095, y + 1.55, z); m.rotation.y = s * PI / 2; m.castShadow = m.receiveShadow = true; m.layers.enable(1); groupe.add(m); } }

  // ---------------------------------------------------------------- nom du lieu (repère de la maison)
  { const L = (u, w, d, y0, y1, nom) => { const c = maison.worldToLocal(V(X(u), 0, Z(w))); jeu.lieux.unshift({ nom, x0: c.x - d, x1: c.x + d, z0: c.z - d, z1: c.z + d, y0, y1 }); }; L(0, 0, 25, -2, 40, 'Val des Cèdres · Les Hautes-Branches'); L(21, 13.5, 3.2, Y.v - 0.2, 40, 'Les Hautes-Branches · La vigie'); }

  // ---------------------------------------------------------------- les habitants : postes et chemins
  const N = {}, chemins = [], au = (k, u, w, y) => N[k] = [X(u), y ?? gy(u, w), Z(w)], lier = (...L) => { for (const s of L) { const q = s.split(' '); for (let i = 1; i < q.length; i++) { if (!N[q[i - 1]] || !N[q[i]]) throw new Error('chemin inconnu : ' + s); chemins.push([N[q[i - 1]], N[q[i]]]); } } };
  // au sol
  au('s0', -13.5, -23); au('entree', -13.5, -24.5); au('guet', -11.6, -24.5); au('allee', -4, -18); au('coin', 0.2, -14.8); au('etal', -4, -14.5); au('herbes', 4, -15); au('tronc', 2, -8); au('ouest', -6, -4); au('feu', -3, 5); au('banc1', -5.2, 7); au('banc2', -0.8, 7); au('sud', -3, 9.2); au('est', 7, -3); au('metier', 7, 5); au('jardin', 9, 8);
  lier('s0 entree guet allee coin etal', 'allee herbes', 'coin tronc ouest feu', 'feu banc1 sud banc2 feu', 'tronc est metier jardin', 'metier banc2', 'herbes tronc');
  // escalier d'entrée et première terrasse
  au('m1', -13.5, -18.1, milieu); au('m2', -13.5, -16.9, milieu); au('s3', -13.5, -12, Y.p2);
  au('a2', -13.5, -11, Y.p2); au('b2', -10.4, -10.3, Y.p2); au('c2', -9.5, -5.5, Y.p2); au('d2', -11, -4, Y.p2); au('o2', -14.2, -10, Y.p2); au('h2', -14.1, -7, Y.p2); au('i2', -16.4, -7, Y.p2); au('q2', -13.8, -4.3, Y.p2);
  lier('s0 m1 m2 s3 a2 b2 c2 d2', 'a2 o2 h2 i2', 'h2 q2 d2');
  // les ponts : un point à chaque changement de pente
  const pont = (k, de, vers) => { let p = N[de]; for (const q of ponts[k]) { chemins.push([p, q]); p = q; } chemins.push([p, N[vers]]); };
  // grande place
  au('a1', -2.2, -5.5, Y.p1); au('n1', 2.6, -6.4, Y.p1); au('d1', 6.4, -6.2, Y.p1); au('i1', 6.4, -9, Y.p1); au('e1', 8, -2, Y.p1); au('g1', 6, 1, Y.p1); au('s1', 3.5, 1.8, Y.p1); au('w1', 0.6, 1.1, Y.p1); au('k1', -1.6, -1, Y.p1);
  lier('a1 n1 d1 i1', 'd1 e1 g1 s1 w1 k1 a1'); pont('est', 'c2', 'a1');
  au('a3', 15, -2, Y.p3); au('d3', 16.6, -2.6, Y.p3); au('i3', 16.6, -5.3, Y.p3); au('d4', 15.8, -1.4, Y.p3); au('i4', 15.8, 1.2, Y.p3); au('n3', 19.3, -2.7, Y.p3); au('e3', 21.5, -2, Y.p3); au('v3', 21, 2, Y.p3); au('r0', 21, 3, Y.p3);
  lier('a3 d3 i3', 'a3 d4 i4', 'd4 d3 n3 e3 v3 r0'); pont('levant', 'e1', 'a3');
  au('r1', 21, 11, Y.v); au('vn', 21, 12, Y.v); au('vo', 19.2, 13.8, Y.v); au('vs', 21, 15.2, Y.v); au('ve', 22.7, 13.8, Y.v); lier('r0 r1 vn vo vs ve vn');
  au('a4', 3.5, 12, Y.p4); au('w4', -2.6, 13, Y.p4); au('m4', 0.2, 14.6, Y.p4); au('d5', 0.6, 17.5, Y.p4); au('i5', -2.2, 17.5, Y.p4); au('s4', 3, 19.9, Y.p4); au('m6', 5.4, 13.6, Y.p4); au('d6', 5.2, 16.8, Y.p4); au('i6', 8.1, 16.8, Y.p4);
  lier('a4 w4 m4 d5 i5', 'a4 m6 d6 i6', 'd5 s4 d6'); pont('midi', 's1', 'a4');
  au('e5', -10, 13, Y.p5); au('n5', -11, 9, Y.p5); au('d5b', -14.7, 11.5, Y.p5); au('i7', -17.2, 11.5, Y.p5); au('s5', -12.6, 15.6, Y.p5); au('o5', -15, 14.6, Y.p5); au('c5', -14.6, 9, Y.p5);
  lier('n5 e5 s5 o5 d5b i7', 'n5 c5 d5b'); pont('bas', 'e5', 'w4'); pont('long', 'd2', 'n5');

  const vise = (a, u, w) => Math.atan2(X(u) - a[0], Z(w) - a[2]), P = (k, activite, metier, u, w) => ({ x: N[k][0], y: N[k][1], z: N[k][2], cap: vise(N[k], u, w), activite, metier });
  const postes = [P('guet', 'garde', 'guetteur de l’escalier', -11.6, -40), P('etal', 'marchand', 'troqueuse', -4, -20), P('feu', 'cuisine', 'cuisinier du foyer', -3, 7), P('banc1', 'assis', 'conteur', -3, 7), P('banc2', 'assis', 'vannière', -3, 7), P('jardin', 'jardine', 'jardinier', 12, 8), P('tronc', 'enfant', null, 2, -4),
    P('vs', 'garde', 'vigie', 21, 40), P('s4', 'jardine', 'jardinière des pots suspendus', 3, 30), P('i2', 'repos', 'cordier', -10, -7), P('i1', 'assis', 'doyenne', 6.4, 0), P('w1', 'enfant', null, -3, 4), P('i6', 'repos', 'tisserand', 0, 16.8), P('e3', 'assis', 'guetteur du levant', 40, -2), P('i7', 'cuisine', 'herboriste', -18.6, 11.5), P('metier', 'jardine', 'tisserande', 6.8, 9.2)];

  let fumee = 0;
  return {
    cle: 'perche', nom: 'Les Hautes-Branches', groupe, postes, chemins,
    maj(dt) {
      // jeu.js ne retient un plancher qu'à 44 cm au-dessus des pieds : en sautant dans la montée d'une volée on passerait dessous, puis à travers. La rampe porte toujours.
      if (jeu.mode === 'pied') for (const v of B.rampes) { if (jeu.x < v.x0 || jeu.x > v.x1 || jeu.z < v.za || jeu.z > v.zb) continue; const h = lerp(v.ya, v.yb, (jeu.z - v.za) / (v.zb - v.za)); if (jeu.y < h - 0.02 && jeu.y > h - 1.6) { jeu.y = h; if (jeu.vy <= 0) { jeu.vy = 0; jeu.air = false; } } }
      const p = camera.position, d = Math.hypot(p.x - Q.x, p.z - Q.z); menu.visible = d < 95;
      if (d < 70 && (fumee -= dt) <= 0) { fumee = 0.22; jeu.poussiere?.jeter(X(-3) + r.pm(0.15), G + 1.0, Z(7) + r.pm(0.15), 0.25 + r.pm(0.1), 0.7 + r() * 0.3, 0.1 + r.pm(0.1), { d: 3.5, s0: 0.15, s1: 1.4, o: 0.14, c: [0.36, 0.34, 0.32] }); }
    },
  };
}
