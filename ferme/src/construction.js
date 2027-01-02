// Pièces de maison posées par le joueur : planchers, murs, fenêtres, portes, escaliers, étages et toits, sur une grille de 3 m.
// Contrat commun : constructor({ jeu, scene, M, monde, maison, nature, perso, sol, solV, terrain, renderer, camera }), maj(dt), touche(code) -> vrai si prise,
// clic(bouton) -> vrai si pris, etat() -> objet JSON, restaurer(etat).
// S'ajoute au mode construction des barricades (B) : 1 et 2 restent les barricades, 3 à 9 sont les pièces de maison.
import { village } from './relief.js';
import * as THREE from 'three';
import { clamp } from './outils.js';
import { versMaison } from './relief.js';
import { solides } from './barricades.js';

const CASE = 3, ETAGE = 2.6, HMAX = 3, PI = Math.PI, LARGE = 0.6, LINTEAU = 2.12, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SORTES = ['sol', 'mur', 'fenetre', 'porte', 'escalier', 'etage', 'toit'];
export const PIECES = { sol: { nom: 'Plancher', cout: 4 }, mur: { nom: 'Mur', cout: 3, pv: 10 }, fenetre: { nom: 'Mur à fenêtre', cout: 3, pv: 8 }, porte: { nom: 'Porte', cout: 4, pv: 9 }, escalier: { nom: 'Escalier', cout: 6 }, etage: { nom: 'Plancher d’étage', cout: 4 }, toit: { nom: 'Toit', cout: 4 } };
const AIDE = '1 barricade · 2 mur bas · 3 plancher · 4 mur · 5 fenêtre · 6 porte · 7 escalier · 8 étage · 9 toit · R tourner · lever les yeux : un étage plus haut';
const dalle = s => s === 'sol' || s === 'etage' || s === 'toit', paroi = s => s === 'mur' || s === 'fenetre' || s === 'porte';
const dist = (b, x, z) => Math.hypot(Math.max(0, b.x0 - x, x - b.x1), Math.max(0, b.z0 - z, z - b.z1));
const croise = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
const cleDe = p => paroi(p.sorte) ? `m:${p.o},${p.i},${p.j},${p.n}` : `${p.sorte === 'escalier' ? 'e' : 'p'}:${p.i},${p.j},${p.n}`;

/** Forme d'une pièce, dans son repère : planches à dessiner, volumes et sol à donner au monde. bas : point le plus bas du terrain sous un plancher. */
function forme({ sorte, i, j, n, o, base, bas = base - 0.3, s = 1 }) {
  const y = base + n * ETAGE, P = [], B = [];
  const th = paroi(sorte) ? (o === 'x' ? 0 : PI / 2) : sorte === 'escalier' ? o * PI / 2 : 0, cos = Math.round(Math.cos(th)), sin = Math.round(Math.sin(th));
  const cx = paroi(sorte) && o === 'z' ? i * CASE : (i + 0.5) * CASE, cz = paroi(sorte) && o === 'x' ? j * CASE : (j + 0.5) * CASE;
  const mondeDe = (x, z) => [cx + x * cos + z * sin, cz - x * sin + z * cos];
  /** planche : largeur, hauteur, épaisseur, centre, matière, inclinaisons ; f : 1 bardage qui peut tomber, 2 battant */
  const pl = (w, h, d, x, yy, z, m, rz = 0, rx = 0, f = 0) => P.push({ w, h, d, x, y: yy, z, m, rz, rx, f });
  const boite = (x0, x1, z0, z1, y0, y1, plus) => { const [a, b] = mondeDe(x0, z0), [c, e] = mondeDe(x1, z1), q = { x0: Math.min(a, c), x1: Math.max(a, c), z0: Math.min(b, e), z1: Math.max(b, e), y0: y + y0, y1: y + y1, ...plus }; B.push(q); return q; };
  let sol = null, battant = null;
  if (dalle(sorte)) {
    const deck = sorte === 'toit' ? 5 : -1;
    if (deck < 0) for (let k = 0; k < 7; k++) pl(2.995, 0.06, CASE / 7 - 0.006, 0, -0.03, -1.5 + (k + 0.5) * CASE / 7, k % 3);
    else { pl(CASE, 0.1, CASE, 0, -0.052, 0, deck); for (const z of [-1, 0, 1]) pl(CASE, 0.025, 0.09, 0, 0.005, z, 3); for (const c of [-1, 1]) { pl(CASE + 0.14, 0.17, 0.06, 0, -0.1, c * 1.54, 1); pl(0.06, 0.17, CASE + 0.14, c * 1.54, -0.1, 0, 1); } }
    if (sorte === 'sol') { const h = Math.max(0.12, base - bas + 0.25); for (const c of [-1, 1]) { pl(2.99, h, 0.07, 0, -0.05 - h / 2, c * 1.455, 4); pl(0.07, h, 2.85, c * 1.455, -0.05 - h / 2, 0, 4); } boite(-1.5, 1.5, -1.5, 1.5, -h - 0.15, 0, { dur: true }); }
    else { for (const x of [-1.35, 0, 1.35]) pl(0.1, 0.11, 2.98, x, -0.118, 0, 1); boite(-1.5, 1.5, -1.5, 1.5, -0.16, 0, { plat: true }); }
    sol = { x0: cx - 1.5, x1: cx + 1.5, z0: cz - 1.5, z1: cz + 1.5, y, y2: y };
  } else if (sorte === 'escalier') {
    const nb = 12; for (let k = 0; k < nb; k++) pl(1.4, 0.06, 0.27, 0, (k + 1) * ETAGE / nb - 0.03, -1.5 + (k + 0.5) * CASE / nb, k % 3);
    const long = Math.hypot(CASE, ETAGE), pente = Math.atan2(ETAGE, CASE); for (const c of [-1, 1]) { pl(0.08, 0.24, long - 0.1, c * 0.72, ETAGE / 2 - 0.06, 0, 1, 0, -pente); pl(0.1, ETAGE - 0.3, 0.1, c * 0.72, (ETAGE - 0.3) / 2, 1.32, 1); pl(0.06, 0.06, long - 0.1, c * 0.74, ETAGE / 2 + 0.92, 0, 6, 0, -pente); for (const t of [0.2, 1.5, 2.8]) pl(0.06, 0.95, 0.06, c * 0.74, t * ETAGE / CASE + 0.47, -1.5 + t, 6); }
    // les flancs : des tranches un peu sous la rampe, qu'on monte sans les heurter mais qu'on ne traverse pas de côté
    for (let k = 0; k < 8; k++) { const t = k * CASE / 8, h = t * ETAGE / CASE - 0.1; if (h > 0.3) boite(-0.76, 0.76, -1.5 + t, -1.5 + t + CASE / 8, -0.1, h); }
    const [x0, z0] = mondeDe(-0.72, -1.5), [x1, z1] = mondeDe(0.72, 1.5), axe = o % 2 ? 'x' : 'z', monte = o < 2;
    sol = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), axe, y: monte ? y : y + ETAGE, y2: monte ? y + ETAGE : y };
  } else {
    const H = ETAGE - 0.006, nb = 10, pas = H / nb, trou = sorte === 'porte' ? [0, LINTEAU] : sorte === 'fenetre' ? [0.95, 1.95] : null;
    for (const x of [-1.5, 0, 1.5]) if (x || !trou) pl(0.17, H, 0.17, x, H / 2, 0, 1);
    for (let k = 0; k < nb; k++) { const a = k * pas, b = a + pas, couper = trou && b > trou[0] + 0.02 && a < trou[1] - 0.02, m = [0, 2, 0, 1, 2][Math.abs(k + i * 3 + j) % 5]; if (couper) for (const c of [-1, 1]) pl(1.5 - LARGE, pas - 0.012, 0.1, c * (1.5 + LARGE) / 2, a + pas / 2, 0, m, 0, 0, 1); else pl(2.99, pas - 0.012, 0.1, 0, a + pas / 2, 0, m, 0, 0, 1); }
    if (!trou) boite(-1.5, 1.5, -0.09, 0.09, -0.08, ETAGE, { mur: true });
    else {
      for (const c of [-1, 1]) { pl(0.09, trou[1] - trou[0], 0.16, c * (LARGE + 0.04), (trou[0] + trou[1]) / 2, 0, 6); boite(c < 0 ? -1.5 : LARGE, c < 0 ? -LARGE : 1.5, -0.09, 0.09, -0.08, ETAGE, { mur: true }); }
      pl(2 * LARGE + 0.18, 0.09, 0.18, 0, trou[1] + 0.045, 0, 6); boite(-LARGE, LARGE, -0.09, 0.09, trou[1], ETAGE, { mur: true });
      if (sorte === 'fenetre') { pl(2 * LARGE + 0.18, 0.07, 0.24, 0, trou[0] - 0.035, 0, 6); pl(0.045, trou[1] - trou[0], 0.045, 0, (trou[0] + trou[1]) / 2, 0, 6); pl(2 * LARGE, 0.045, 0.045, 0, (trou[0] + trou[1]) / 2, 0, 6); /* la caméra ne sort pas par la fenêtre ; les balles, si */ boite(-LARGE, LARGE, -0.09, 0.09, trou[0], trou[1], { plat: true, oeil: true, piece: true }); boite(-LARGE, LARGE, -0.09, 0.09, -0.08, trou[0], { mur: true }); }
      else { for (let k = 0; k < 5; k++) pl(0.232, 2.07, 0.06, -LARGE + 0.02 + (k + 0.5) * 0.232, 1.045, 0, 6, 0, 0, 2); for (const yy of [0.32, 1.72]) for (const c of [-1, 1]) pl(1.08, 0.13, 0.025, 0, yy, c * 0.043, 1, 0, 0, 2); for (const c of [-1, 1]) pl(0.05, 0.14, 0.05, LARGE - 0.17, 1.05, c * 0.058, 3, 0, 0, 2); battant = boite(-LARGE, LARGE, -0.05, 0.05, 0, LINTEAU, { porte: true }); }
    }
  }
  const murs = B.filter(q => !q.plat), R = murs.length ? murs : B, bloc = { x0: Math.min(...R.map(q => q.x0)), x1: Math.max(...R.map(q => q.x1)), z0: Math.min(...R.map(q => q.z0)), z1: Math.max(...R.map(q => q.z1)), y0: y - 0.2, y1: y + ETAGE };
  return { sorte, i, j, n, o, s, base, bas, y, cx, cz, th, planches: P, boites: B, sol, battant, bloc, mondeDe };
}

export class Construction {
  constructor(o) {
    Object.assign(this, o); Object.assign(this, { cases: new Map(), choix: null, rot: 0, projet: null, cassables: [], sale: false, ouvert: false, lots: [] });
    const mat = (c, x = {}) => this.M.simple(c, { roughness: 0.88, emissive: c, emissiveIntensity: 0.05, ...x });
    this.mats = [mat(0x8a6a44), mat(0x6e5234), mat(0x9a7c54), mat(0x34302a, { metalness: 0.6, roughness: 0.5 }), mat(0x67605a, { roughness: 0.95 }), mat(0x433630, { roughness: 0.8 }), mat(0x593a26)];
    this.cube = new THREE.BoxGeometry(1, 1, 1); this.groupe = new THREE.Group(); this.groupe.name = 'constructions'; this.scene.add(this.groupe);
  }
  get B() { return this.jeu.barricades; }
  get pret() { const J = this.jeu; return !!this.B?.actif && J.mode === 'pied' && !J.transition && !J.inventaire?.ouvert; }
  get inv() { return this.jeu.inventaire; }
  // ------------------------------------------------------------------ entrées
  touche(k) {
    if (!this.pret) return false; const d = /^(?:Digit|Numpad)([1-9])$/.exec(k);
    if (d) { const n = +d[1]; this.choix = n < 3 ? null : SORTES[n - 3]; this.rot = 0; this.projet = null; if (n < 3) { this.cacher(); return false; } }
    else if (!this.choix) return false; else if (k === 'KeyR') this.rot = (this.rot + 1) % 4; else if (k === 'KeyE') this.valider(); else return false;
    this.apercu(); return true;
  }
  clic(b) { if (b !== 0 || !this.choix || !this.pret) return false; this.valider(); this.apercu(); return true; }
  // ------------------------------------------------------------------ viser
  get(cle) { return this.cases.get(cle); }
  /** Hauteur de base de la maison qui touche ces cases (ou leurs voisines), ou undefined. */
  baseDe(cases) {
    const chercher = L => { for (const [i, j] of L) for (let n = 0; n <= HMAX; n++) { const p = this.get(`p:${i},${j},${n}`) || this.get(`e:${i},${j},${n}`) || [`m:x,${i},${j},${n}`, `m:x,${i},${j + 1},${n}`, `m:z,${i},${j},${n}`, `m:z,${i + 1},${j},${n}`].map(c => this.get(c)).find(Boolean); if (p) return p.base; } };
    return chercher(cases) ?? chercher(cases.flatMap(([i, j]) => [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]));
  }
  niveau(base) { return clamp(Math.round((this.jeu.y - base) / ETAGE), 0, HMAX); }
  /** Hauteur d'un premier plancher : au ras du point le plus haut, sans dépasser une marche au-dessus du plus bas. */
  assise(i, j) {
    const h = (x, z) => this.monde.hauteur(x, z); let bas = 1e9, haut = -1e9, large = -1e9;
    for (let a = -CASE; a <= 2 * CASE + 0.01; a += 0.5) for (let b = -CASE; b <= 2 * CASE + 0.01; b += 0.5) { const t = h(i * CASE + a, j * CASE + b); large = Math.max(large, t); if (a >= 0 && a <= CASE && b >= 0 && b <= CASE) { bas = Math.min(bas, t); haut = Math.max(haut, t); } }
    const voisin = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].map(([a, b]) => this.get(`p:${a},${b},0`)).find(Boolean);
    return { bas, haut, base: voisin ? voisin.base : Math.max(haut + 0.08, Math.min(large + 0.06, bas + 0.36)) };
  }
  /** Ce que donnerait une pose devant le personnage : { piece } si la place est prise, sinon une forme et sa raison de refus. */
  viser() {
    const J = this.jeu, fx = Math.sin(J.cy), fz = Math.cos(J.cy), sorte = this.choix, au = k => [J.x + fx * k, J.z + fz * k];
    let q;
    if (paroi(sorte)) {
      const o = (Math.abs(fz) >= Math.abs(fx)) !== !!(this.rot & 1) ? 'x' : 'z', [px, pz] = au(1.4), i = o === 'x' ? Math.floor(px / CASE) : Math.round(px / CASE), j = o === 'x' ? Math.round(pz / CASE) : Math.floor(pz / CASE);
      const cases = o === 'x' ? [[i, j - 1], [i, j]] : [[i - 1, j], [i, j]], base = this.baseDe(cases);
      // le regard levé vise l’étage au-dessus
      q = { sorte, i, j, o, n: base === undefined ? 0 : Math.min(HMAX, this.niveau(base) + (J.cp > 0.3 ? 1 : 0)), base: base ?? this.monde.hauteur(o === 'x' ? (i + 0.5) * CASE : i * CASE, o === 'x' ? j * CASE : (j + 0.5) * CASE) + 0.1 };
      // le battant s'ouvre à l'opposé de celui qui la pose
      q.s = (o === 'x' ? Math.sign(j * CASE - J.z) : Math.sign(i * CASE - J.x)) || 1; if (this.rot & 2) q.s = -q.s;
    } else {
      const viser = ([px, pz]) => { const i = Math.floor(px / CASE), j = Math.floor(pz / CASE), base = this.baseDe([[i, j]]), n = base === undefined ? 0 : this.niveau(base); return { i, j, base, n }; };
      let c = viser(au(1.8));
      if (sorte === 'sol') { const a = this.assise(c.i, c.j); q = { sorte, ...c, o: 0, n: 0, base: this.get(`p:${c.i},${c.j},0`)?.base ?? a.base, bas: a.bas, haut: a.haut, etage: c.n > 0 }; }
      else if (sorte === 'escalier') q = { sorte, ...c, o: ((Math.abs(fz) >= Math.abs(fx) ? (fz >= 0 ? 0 : 2) : (fx >= 0 ? 1 : 3)) + this.rot) % 4, base: c.base ?? this.monde.hauteur((c.i + 0.5) * CASE, (c.j + 0.5) * CASE) + 0.1 };
      else {
        const niveau = d => { let n = d.n >= 1 && !this.get(`p:${d.i},${d.j},${d.n}`) ? d.n : d.n + 1; if (this.get(`e:${d.i},${d.j},${n - 1}`)) n++; if (this.rot & 1) n = n === d.n ? d.n + 1 : Math.max(1, d.n); return Math.min(n, HMAX + 1); };
        const tient = d => d.base !== undefined && !this.get(`p:${d.i},${d.j},${niveau(d)}`) && this.tiendrait({ sorte, i: d.i, j: d.j, n: niveau(d), o: 0 });
        // dedans, face à un mur, le point visé tombe dehors : on couvre d’abord la case où l’on est ; le porte-à-faux vient ensuite
        const ici = viser([J.x, J.z]), fonde = d => !!this.get(`p:${d.i},${d.j},0`);
        if (tient(ici) && (!fonde(c) && fonde(ici) || !tient(c) && !this.get(`p:${c.i},${c.j},${niveau(c)}`))) c = ici;
        q = { sorte, ...c, o: 0, n: niveau(c), base: c.base ?? this.monde.hauteur((c.i + 0.5) * CASE, (c.j + 0.5) * CASE) + 0.1 };
      }
    }
    const pris = !q.etage && this.get(cleDe(q)); if (pris) return { piece: pris }; /* à l’étage, la fondation sous les pieds n’est pas visée */
    const f = forme(q); f.raison = this.refus(q, f); return f;
  }
  // ------------------------------------------------------------------ soutien
  /** Les pièces qui tiennent : les planchers du sol, puis étage par étage ce qui repose dessus. */
  soutenues(L) {
    const M = new Map(L.map(p => [cleDe(p), p])), S = new Set(), ok = c => { const p = M.get(c); return !!p && S.has(p); };
    for (let n = 0; n <= HMAX + 1; n++) {
      const N = L.filter(p => p.n === n), planchers = N.filter(p => dalle(p.sorte)), porte = planchers.filter(p => n === 0 || [`m:x,${p.i},${p.j},${n - 1}`, `m:x,${p.i},${p.j + 1},${n - 1}`, `m:z,${p.i},${p.j},${n - 1}`, `m:z,${p.i + 1},${p.j},${n - 1}`].some(ok));
      // une case de porte-à-faux : un plancher tient aussi à un voisin qui, lui, repose sur un mur
      const appui = new Set(porte.map(cleDe)); for (const p of planchers) if (appui.has(cleDe(p)) || [[p.i - 1, p.j], [p.i + 1, p.j], [p.i, p.j - 1], [p.i, p.j + 1]].some(([a, b]) => appui.has(`p:${a},${b},${n}`))) S.add(p);
      for (const p of N) if (paroi(p.sorte) && ((p.o === 'x' ? [[p.i, p.j - 1], [p.i, p.j]] : [[p.i - 1, p.j], [p.i, p.j]]).some(([a, b]) => ok(`p:${a},${b},${n}`)) || ok(`m:${p.o},${p.i},${p.j},${n - 1}`))) S.add(p);
      for (const p of N) if (p.sorte === 'escalier' && ok(`p:${p.i},${p.j},${n}`)) S.add(p);
    }
    return S;
  }
  tiendrait(q) { return this.soutenues([...this.cases.values(), q]).has(q); }
  refus(q, f) {
    if (village(this.jeu.x, this.jeu.z, 5)) return 'On ne construit pas chez les autres';
    const J = this.jeu, cout = PIECES[q.sorte].cout, stock = this.inv.compter('planches'), h = (x, z) => this.monde.hauteur(x, z);
    if (q.sorte === 'sol') {
      if (q.etage) return 'En hauteur, c’est le plancher d’étage (8)';
      if (q.haut > q.base - 0.02) return 'Le sol remonte trop ici : commence par la case la plus haute';
      if (this.inv.objets.some(o => o.y < q.base - 0.1 && o.y > q.bas - 0.6 && o.x > q.i * CASE && o.x < (q.i + 1) * CASE && o.z > q.j * CASE && o.z < (q.j + 1) * CASE)) return 'Ramasse d’abord ce qui est posé là'; if (q.base - q.bas > 1.7) return 'Le terrain est trop pentu';
      if (q.base - J.y > 1.2) return 'Trop haut pour toi';
    } else if (!this.tiendrait(q)) return paroi(q.sorte) || q.sorte === 'escalier' ? 'Pose d’abord un plancher (3)' : 'Il faut un mur dessous pour le porter';
    if (q.n > HMAX || (q.n === HMAX && q.sorte !== 'toit' && q.sorte !== 'etage')) return 'Trop haut';
    if ((q.sorte === 'etage' || q.sorte === 'toit') && this.get(`e:${q.i},${q.j},${q.n - 1}`)) return 'L’escalier débouche ici';
    if (q.sorte === 'escalier' && this.get(`p:${q.i},${q.j},${q.n + 1}`)) return 'Un plancher bouche l’escalier';
    if (paroi(q.sorte) && q.n === 0) { const a = [-1.4, -0.7, 0, 0.7, 1.4].map(u => h(...f.mondeDe(u, 0))); if (Math.max(...a) > q.base + 0.05) return 'Le sol remonte trop ici'; }
    if (stock < cout) return `Il faut ${cout} planches (${stock} dans le sac)`;
    const b = f.bloc, X = q.o === 'x', zone = paroi(q.sorte) ? { x0: b.x0 + (X ? 0.25 : 0.02), x1: b.x1 - (X ? 0.25 : 0.02), z0: b.z0 + (X ? 0.02 : 0.25), z1: b.z1 - (X ? 0.02 : 0.25) } : { x0: b.x0 + 0.2, x1: b.x1 - 0.2, z0: b.z0 + 0.2, z1: b.z1 - 0.2 };
    if (this.encombre(zone, f.y + 0.35, f.y + 1.9)) return 'Le décor occupe la place';
    const gene = (x, y, z, r) => f.boites.some(c => !c.plat && c.y1 > y + 0.44 && c.y0 < y + 1.72 && dist(c, x, z) < r);
    if (gene(J.x, J.y, J.z, 0.29) || (q.sorte === 'escalier' && Math.abs(J.y - f.y) < 1.5 && dist(f.sol, J.x, J.z) < 0.2)) return 'Recule : tu es sur l’emplacement';
    if (J.horde?.L.some(m => m.etat !== 'mort' && gene(m.x, m.y, m.z, 0.33))) return 'Un mort est sur le passage';
    { const P = J.pickup, s = Math.sin(P.cap), c = Math.cos(P.cap); if (Math.abs(P.y - f.y) < 2) for (let u = -1; u <= 1; u += 0.5) for (let v = -2.65; v <= 2.8; v += 0.45) if (dist(zone, P.x + u * c + v * s, P.z - u * s + v * c) === 0) return 'Le pick-up gêne'; }
    if (paroi(q.sorte)) {
      if (this.inv.objets.some(o => o.y - f.y > -0.5 && o.y - f.y < 2 && dist(b, o.x, o.z) < 0.06)) return 'Un objet est posé là';
      if (this.B.pieces.some(p => Math.abs(p.y - f.y) < 1 && croise(p.bloc, zone))) return 'Une barricade occupe la place';
    }
    return '';
  }
  /** Bâtiments, clôtures, troncs, maison de la ferme et bunker dans le rectangle. */
  encombre(zone, ya, yb) {
    if (solides(this.monde, zone, ya, yb, () => false).length) return true;
    const rond = (x, z, r) => dist(zone, x, z) < r;
    for (const o of this.monde.obstacles) { if (o.y1 <= ya - 0.2 || o.y0 >= yb) continue; if (!o.a) { if (rond(o.x, o.z, o.r)) return true; } else { const n = Math.ceil(Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]) / 0.25) || 1; for (let k = 0; k <= n; k++) if (rond(o.a[0] + (o.b[0] - o.a[0]) * k / n, o.a[1] + (o.b[1] - o.a[1]) * k / n, o.r)) return true; } }
    if (this.monde.troncs.some(o => rond(o.x, o.z, o.r))) return true;
    for (let x = zone.x0; ; x = Math.min(zone.x1, x + 0.4)) { for (let z = zone.z0; ; z = Math.min(zone.z1, z + 0.4)) { const [u, v] = versMaison(x, z); if (u > -4.9 && u < 4.9 && v > -6.8 && v < 1.4 || this.monde.chez(x, z)) return true; if (z >= zone.z1) break; } if (x >= zone.x1) break; }
    return false;
  }
  // ------------------------------------------------------------------ poser, abîmer, retirer
  valider() {
    const q = this.projet = this.viser(); if (q.piece) return this.demonter(q.piece);
    if (q.raison) { this.jeu.son.jouer('vide'); return this.inv.avis(q.raison); }
    this.inv.retirer('planches', PIECES[q.sorte].cout); this.ajouter(q); this.jeu.son.jouer('coup'); this.jeu.son.jouer('craque'); this.jeu.horde?.appel(q.cx, q.cz, 10, q.y);
  }
  /** Inscrit une forme dans le monde (sans rien payer : sert aussi à la restauration). */
  ajouter(f, pv, ouverte = false) {
    const d = PIECES[f.sorte], p = Object.assign(f, { maison: true, cle: cleDe(f), cout: d.cout, max: d.pv || 1, pv: pv ?? (d.pv || 1), secoue: 0 });
    this.cases.set(p.cle, p); this.monde.poses.push(...p.boites); if (p.sol) this.monde.dalles.push(p.sol);
    if (p.sorte === 'porte') {
      const pivot = { rotation: { y: 0 } }, [x, z] = p.mondeDe(0, 0), a = p.action = { w: V(x, p.y + 1, z), rayon: 1.6, nom: 'la porte', son: 'porte', pivot, axe: 'y', repos: 0, ouvre: p.s * 1.75, k: ouverte ? 1 : 0, ouverte, bloc: p.battant };
      if (ouverte) { pivot.rotation.y = a.ouvre; p.battant.off = true; } this.jeu.actions.push(a);
    }
    this.change(); return p;
  }
  retirer(p) {
    const oter = (L, x) => { const i = L.indexOf(x); if (i >= 0) L.splice(i, 1); }; this.cases.delete(p.cle); for (const b of p.boites) oter(this.monde.poses, b); if (p.sol) oter(this.monde.dalles, p.sol);
    if (p.action) { oter(this.jeu.actions, p.action); if (this.jeu.cible === p.action) this.jeu.cible = null; } p.pv = 0; this.change();
  }
  change() { this.sale = true; this.cassables = [...this.cases.values()].filter(p => paroi(p.sorte)); this.B?.rebatir(); }
  demonter(p) {
    if (this.cases.get(p.cle) !== p) return; const n = Math.max(1, Math.floor(p.cout * p.pv / p.max)), pris = this.inv.mettre('planches', n), J = this.jeu; if (n > pris) this.inv.ajouter([{ x: J.x, y: J.y, z: J.z, objet: 'planches', n: n - pris }]);
    this.retirer(p); J.son.jouer('craque'); J.son.jouer('douille'); const k = this.ecrouler(); this.inv.avis(`+ ${n} planches récupérées${k ? ` · ${k} pièce${k > 1 ? 's' : ''} effondrée${k > 1 ? 's' : ''}` : ''}`);
  }
  /** Fait tomber tout ce qui n'est plus porté ; renvoie le nombre de pièces perdues. */
  ecrouler() {
    const L = [...this.cases.values()], S = this.soutenues(L), T = L.filter(p => !S.has(p)); for (const p of T) { this.debris(p, p.planches.filter((_, i) => i % 2 === 0).slice(0, 8)); this.retirer(p); }
    // les barricades posées sur un plancher disparu tombent avec lui
    for (const p of [...this.B?.pieces || []]) if (p.y > this.monde.hauteur(p.x, p.z) + 0.6 && this.monde.sol(p.x, p.z, p.y + 0.1) < p.y - 0.3) this.B.frapper(p, 99);
    if (T.length) this.jeu.son.jouer('choc', 2); return T.length;
  }
  /** Un mort (ou le pick-up) cogne : le bardage saute planche à planche, puis la paroi tombe. */
  frapper(p, k = 1) {
    if (this.cases.get(p.cle) !== p) return; const avant = this.perdues(p); p.pv -= k; p.secoue = 0.3; const J = this.jeu, loin = Math.hypot(p.cx - J.x, p.cz - J.z) * 0.3; J.son.jouer('coup', loin); J.son.jouer('craque', loin); this.sale = true;
    if (p.pv > 0) { const apres = this.perdues(p); this.debris(p, [...apres].filter(q => !avant.has(q))); return; }
    this.debris(p, p.planches); this.retirer(p); J.son.jouer('choc', loin); const n = this.ecrouler(); if (loin < 6) this.inv.avis(n ? `Un mur a cédé : ${n} pièce${n > 1 ? 's' : ''} s’effondre${n > 1 ? 'nt' : ''}` : 'Un mur de ta maison a cédé');
  }
  /** Planches du bardage déjà arrachées : toujours les mêmes pour un même état. */
  perdues(p) { if (p.pv >= p.max) return new Set(); const L = p.planches.filter(q => q.f === 1), n = Math.round(L.length * 0.6 * (1 - Math.max(0, p.pv) / p.max)); return new Set(L.map((q, i) => [(i * 7 + p.i * 3 + p.j * 5 + 101) % 11 + i / 100, q]).sort((a, b) => a[0] - b[0]).slice(0, n).map(c => c[1])); }
  debris(p, L) {
    if (!this.B) return; for (const q of L) { const o = new THREE.Mesh(new THREE.BoxGeometry(q.w, q.h, q.d), this.mats[q.m]); this.matrice(p, q).decompose(o.position, o.quaternion, new THREE.Vector3()); o.castShadow = true; this.scene.add(o); const s = Math.random() < 0.5 ? -1 : 1; this.B.debris.push({ o, sol: p.y + 0.04, vx: (Math.random() - 0.5) * 0.8 + Math.sin(p.th) * s * 0.6, vz: (Math.random() - 0.5) * 0.8 + Math.cos(p.th) * s * 0.6, vy: Math.random() * 1.2, r: (Math.random() - 0.5) * 6, t: 4 }); }
  }
  // ------------------------------------------------------------------ dessin : un lot d'instances par matière
  matrice(p, q, gros = 0) {
    const m = (this.m1 ||= new THREE.Matrix4()), t = (this.m2 ||= new THREE.Matrix4()), e = (this.e1 ||= new THREE.Euler()), s = p.secoue > 0 ? Math.sin(p.secoue * 70) * p.secoue * 0.1 : 0;
    m.makeRotationY(p.th).setPosition(p.cx + Math.sin(p.th) * s, p.y, p.cz + Math.cos(p.th) * s);
    if (q.f === 2 && p.action) { m.multiply(t.makeTranslation(-LARGE, 0, 0)).multiply(t.makeRotationY(-p.action.pivot.rotation.y)).multiply(t.makeTranslation(LARGE, 0, 0)); }
    t.makeRotationFromEuler(e.set(q.rx, 0, q.rz)).setPosition(q.x, q.y, q.z); m.multiply(t); return m.scale(V(q.w + gros, q.h + gros, q.d + gros));
  }
  dessiner() {
    this.sale = false; const L = this.mats.map(() => []);
    for (const p of this.cases.values()) { const ote = this.perdues(p); for (const q of p.planches) if (!ote.has(q)) L[q.m].push(this.matrice(p, q).clone()); }
    L.forEach((l, k) => { let o = this.lots[k]; if (!o || o.instanceMatrix.count < l.length) { if (o) { this.groupe.remove(o); o.dispose(); } o = this.lots[k] = new THREE.InstancedMesh(this.cube, this.mats[k], Math.max(64, l.length * 2)); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.layers.enable(1); this.groupe.add(o); } l.forEach((m, i) => o.setMatrixAt(i, m)); o.count = l.length; o.visible = l.length > 0; o.instanceMatrix.needsUpdate = true; o.computeBoundingSphere(); });
  }
  cacher() { if (this.fantome) this.fantome.visible = false; }
  /** Le fantôme vert, rouge ou jaune de la pièce visée, et le texte d'invite. */
  apercu() {
    const B = this.B; if (!B || !this.choix || !this.pret) return this.cacher(); const q = this.projet = this.viser(), p = q.piece || q;
    if (!this.fantome) { this.fantome = new THREE.InstancedMesh(this.cube, B.voiles.oui, 64); this.fantome.frustumCulled = false; this.fantome.renderOrder = 8; this.scene.add(this.fantome); }
    const f = this.fantome; p.planches.slice(0, 64).forEach((c, i) => f.setMatrixAt(i, this.matrice(p, c, q.piece ? 0.035 : 0.012))); f.count = Math.min(64, p.planches.length); f.instanceMatrix.needsUpdate = true; f.material = B.voiles[q.piece ? 'demonter' : q.raison ? 'non' : 'oui']; f.visible = true; B.fantome.visible = false;
    if (q.piece) { const L = [...this.cases.values()].filter(c => c !== p), n = L.length - this.soutenues(L).size; B.texte = `Démonter : ${PIECES[p.sorte].nom.toLowerCase()}${p.pv < p.max ? ` (état ${Math.ceil(p.pv / p.max * 100)} %)` : ''}${n ? ` · ${n} pièce${n > 1 ? 's' : ''} s’effondrer${n > 1 ? 'ont' : 'a'}` : ''}`; }
    else B.texte = q.raison || `Poser : ${PIECES[q.sorte].nom.toLowerCase()}${q.n ? `, niveau ${q.n}` : ''} · ${PIECES[q.sorte].cout} planches sur ${this.inv.compter('planches')}`;
  }
  // ------------------------------------------------------------------ ce que les morts demandent
  /** Proie à un autre niveau : l'escalier à prendre, { droit: point } ou { vers: { x, y, z } }, ou null. */
  passage(z, J) {
    let m = null, dm = 1e9; const monte = J.y > z.y;
    for (const p of this.cases.values()) {
      if (p.sorte !== 'escalier') continue; if (monte ? !(z.y > p.y - 0.7 && z.y < p.y + ETAGE - 0.15 && J.y > p.y + 1.2) : !(z.y > p.y + 0.15 && z.y < p.y + ETAGE + 0.7 && J.y < p.y + ETAGE - 1.2)) continue;
      const d = Math.hypot(p.cx - z.x, p.cz - z.z); if (d < dm) { dm = d; m = p; }
    }
    if (!m) return null; const cos = Math.cos(m.th), sin = Math.sin(m.th), dx = z.x - m.cx, dz = z.z - m.cz, u = dx * cos - dz * sin, v = dx * sin + dz * cos, [ex, ez] = m.mondeDe(0, monte ? -1.15 : 1.75), rampe = m.y + (v + 1.5) * ETAGE / CASE;
    // déjà sur les marches (ou à leur départ) : il n’y a plus qu’à suivre
    if ((Math.abs(u) < 0.85 && Math.abs(v) < 1.7 && Math.abs(z.y - rampe) < 0.6) || Math.hypot(z.x - ex, z.z - ez) < 0.5) return { droit: m.mondeDe(0, monte ? 2.4 : -2.2) };
    return { vers: { x: ex, z: ez, y: monte ? m.y : m.y + ETAGE } };
  }
  /** Les portes bâties, pour qu'on puisse les barricader. */
  entrees() { return [...this.cases.values()].filter(p => p.sorte === 'porte').map(p => ({ x: p.cx, y: p.y, z: p.cz, nx: p.o === 'x' ? 0 : 1, nz: p.o === 'x' ? 1 : 0, l: 2 * LARGE })); }
  // ------------------------------------------------------------------ une image
  maj(dt) {
    const B = this.B; if (!B) return; const J = this.jeu, actif = B.actif && J.mode === 'pied';
    if (actif && !this.ouvert) this.inv.avis(AIDE); this.ouvert = actif;
    const P = J.pickup, volant = J.mode === 'volant' && P.choc > 1.2;
    for (const p of this.cases.values()) {
      if (p.secoue > 0) { p.secoue = Math.max(0, p.secoue - dt); this.sale = true; }
      if (p.action) { const a = p.action.pivot.rotation.y; if (a !== p.angle) { p.angle = a; this.sale = true; } const ouverte = !!p.battant.off; if (ouverte !== p.franchie) { p.franchie = ouverte; p.marge = ouverte ? 0.27 : 0; B.sale(); } }
      if (volant && paroi(p.sorte) && [1.62, 0, -1.62].some(k => p.boites.some(b => !b.off && b.y1 > P.y + 0.5 && b.y0 < P.y + 1.4 && dist(b, P.x + Math.sin(P.cap) * k, P.z + Math.cos(P.cap) * k) < 1.15))) this.frapper(p, P.choc * 2);
    }
    if (actif && this.choix) this.apercu(); else { this.cacher(); if (actif && B.texte) B.texte += ' · 3 à 9 : maison'; }
    if (this.sale) this.dessiner();
  }
  // ------------------------------------------------------------------ sauvegarde
  etat() {
    const a = x => Math.round(x * 1000) / 1000;
    return { p: [...this.cases.values()].map(p => [p.sorte, p.i, p.j, p.n, p.o, a(p.base), a(p.bas), p.s, p.pv, p.action?.ouverte ? 1 : 0]), b: (this.B?.pieces || []).map(p => [p.sorte, a(p.x), a(p.y), a(p.z), p.axe, a(p.l), p.cout, p.pv]) };
  }
  restaurer(e) {
    if (!e || !this.B) return; for (const p of [...this.cases.values()]) this.retirer(p); for (const p of [...this.B.pieces]) this.B.retirer(p);
    for (const [sorte, i, j, n, o, base, bas, s, pv, ouverte] of e.p || []) if (PIECES[sorte]) this.ajouter(forme({ sorte, i, j, n, o, base, bas, s }), pv, !!ouverte);
    for (const [sorte, x, y, z, axe, l, cout, pv] of e.b || []) this.B.creer({ sorte, x, y, z, axe, l, cout }, pv);
  }
}
