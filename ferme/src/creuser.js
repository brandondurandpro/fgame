// Terrassement à la pelle : trous à bords en pente, morceaux de sol fins par-dessus la grille, terre, pierres et butin enfoui.
// creux.delta(x, z) : ce qu’on ajoute à la hauteur du sol (négatif dans un trou).
// Contrat commun : constructor({ jeu, scene, M, monde, maison, nature, perso, sol, solV, terrain, renderer, camera }), maj(dt), touche(code) -> vrai si prise,
// clic(bouton) -> vrai si pris, etat() -> objet JSON, restaurer(etat).
import { village } from './relief.js';
import * as THREE from 'three';
import { clamp, lerp, hasard, bruit } from './calcul.js';
import { EAU, BOUCLE, vers, versRoute, versMaison, enVille, lotissement, ranch, hameau, CHEMIN } from './relief.js';
import { ouvrirSol } from './terrain.js';
import { OBJETS } from './inventaire.js';

/** Fond plat d’un coup, pente des bords (33°), profondeur par coup et au plus, portée, maille des morceaux fins. */
const R0 = 0.3, PENTE = 0.65, PAS = 0.22, MAX = 0.66, PORTEE = 1.0, FIN = 0.13, CASE = 4;
/** Le fond reste au-dessus de cette altitude : plus bas, le jeu se croit dans l’escalier du bunker. */
const PLANCHER = -0.44;
const rayon = d => R0 + d / PENTE, cle = (i, j) => (i + 1000) * 4096 + j + 1000;

const cases = new Map(); let trous = [], masque = false;
/** Range un trou dans les cases qu’il touche. */
function ranger(t) { const R = rayon(t.d); for (let i = Math.floor((t.x - R) / CASE); i <= Math.floor((t.x + R) / CASE); i++) for (let j = Math.floor((t.z - R) / CASE); j <= Math.floor((t.z + R) / CASE); j++) { const k = cle(i, j), L = cases.get(k); if (!L) cases.set(k, [t]); else if (!L.includes(t)) L.push(t); } }
export const creux = {
  delta(x, z) {
    if (masque || !trous.length) return 0; const L = cases.get(cle(Math.floor(x / CASE), Math.floor(z / CASE))); if (!L) return 0;
    let p = 0; for (const t of L) { const q = t.d - PENTE * Math.max(0, Math.hypot(x - t.x, z - t.z) - R0); if (q > p) p = q; } return -p;
  },
};
/** Exécute f comme si rien n’était creusé. */
const intact = f => { const m = masque; masque = true; try { return f(); } finally { masque = m; } };
const distSeg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
/** Décor sans collision, qu’un trou laisserait en l’air : [x, z, rayon] des piquets du barbelé (même tracé que decor.js), d’un pneu et d’un seau. */
function plantes() {
  const L = [[5.0, -3.6, 0.35], [-4.75, -4.75, 0.25]]; let s = 0;
  for (let i = 0; i < BOUCLE.length - 1; i++) { const [x, z] = BOUCLE[i], [X, Z] = BOUCLE[i + 1], d = Math.hypot(X - x, Z - z); s += d; if (Math.hypot(x, z) < 34 || s < 3.4) continue; s = 0; const k = 4.4 + 0.8 * bruit(i * 0.13), px = x + (Z - z) / d * -k, pz = z + (X - x) / d * k; if (Math.abs(vers(BOUCLE, px, pz)[0]) >= 3.4 && Math.abs(versRoute(px, pz)) >= 7 && Math.abs(vers(CHEMIN, px, pz)[0]) >= 3.2) L.push([px, pz, 0.12]); }
  return L;
}
/** Ce qu’on peut trouver en creusant : [objet, quantité]. */
const BUTIN = [['conserve', 1], ['eau', 1], ['bandage', 1], ['munitions', 8], ['argent', 12], ['cle', 1], ['planches', 2]];

export class Pelle {
  constructor(o) {
    Object.assign(this, o); this.morceaux = new Map(); this.caches = []; this.trouves = new Set(); this.pret = 0; this.refus = ''; this.tRefus = 0; this.r = hasard(Date.now() % 100000);
    this.buissons = (this.nature?.foret?.A || []).filter(a => a.e === 6); this.plantes = plantes();
    // herbes, feuilles et cailloux : semés comme sur le sol intact (même tirage), puis ôtés des trous et des tas
    for (const t of this.nature?.tapis || []) { const semer = t.semer; t.semer = (r, x, z) => { const q = intact(() => semer(r, x, z)); if (!q) return q; const d = creux.delta(q.x, q.z); if (d < -0.02 || this.caches.some(c => Math.hypot(c.x - q.x, c.z - q.z) < 0.55)) return null; q.y += d; return q; }; }
    // les roues descendent dans les trous (sans cela le pick-up s’arrête au niveau des flaques), et les pas n’y clapotent pas
    for (const P of this.jeu.engins || []) if (P.h) { const h = P.h; P.h = (x, z) => { const d = creux.delta(x, z); return d ? intact(() => h.call(P, x, z)) + d : h.call(P, x, z); }; }
    const pas = this.perso?.pas; if (pas) this.perso.pas = c => intact(() => pas(c));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(32 * 3), 3));
    this.cercle = new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: 0xf2dfae, transparent: true, opacity: 0.7, depthWrite: false })); this.cercle.frustumCulled = false; this.cercle.visible = false; this.cercle.name = 'visee-pelle'; this.scene.add(this.cercle);
  }
  /** Profondeur creusée en un point. */
  profondeur(x, z) { return -creux.delta(x, z) || 0; }
  get tenue() { const J = this.jeu; return J.outil === 'pelle' && J.mode === 'pied' && !J.transition && !J.inventaire?.ouvert && !J.barricades?.actif; }

  // ------------------------------------------------------------------ butin enfoui
  /** cacher({ x, z, id, trouver() }) : enfouit quelque chose, que trouver() rend quand on le déterre. */
  cacher({ x, z, id, trouver }) {
    if (this.trouves.has(id) || this.caches.some(c => c.id === id)) return;
    const y = this.terrain.hauteur(x, z), g = new THREE.Group(), r = hasard(Math.abs(Math.round(x * 31 + z * 17)) + 7), terre = this.M.simple(0x6e4a2c, { roughness: 1 }), pierre = this.M.simple(0x77705f, { roughness: 0.9 }), bois = this.M.simple(0x6e5234, { roughness: 0.9 });
    const dome = new THREE.SphereGeometry(0.44, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), a = dome.attributes.position; for (let i = 0; i < a.count; i++) { const k = 0.84 + 0.3 * Math.abs(Math.sin(a.getX(i) * 23 + a.getZ(i) * 31)); a.setXYZ(i, a.getX(i) * k, a.getY(i) * 0.3 * k, a.getZ(i) * k); } dome.computeVertexNormals();
    const poser = (geo, m, px, py, pz, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.rotation.set(0, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); };
    poser(dome, terre, 0, -0.03, 0);
    for (let i = 0; i < 4; i++) { const an = i * 1.7 + r() * 0.8, d = 0.24 + r() * 0.2; poser(new THREE.IcosahedronGeometry(0.035 + r() * 0.03, 0), pierre, Math.cos(an) * d, 0.08 - d * 0.14, Math.sin(an) * d, r() * 6); }
    // un piquet penché et son chiffon rouge : le repère
    poser(new THREE.BoxGeometry(0.045, 0.52, 0.035), bois, 0.02, 0.29, -0.03, 0.4, 0.13); poser(new THREE.BoxGeometry(0.15, 0.075, 0.008), this.M.simple(0x8c2218, { roughness: 0.9 }), 0.03, 0.48, -0.06, 0.4, -0.25);
    g.position.set(x, y, z); g.name = 'cache'; { const h = this.terrain.hauteur; g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(h(x - 0.4, z) - h(x + 0.4, z), 0.8, h(x, z - 0.4) - h(x, z + 0.4)).normalize()); } this.scene.add(g); this.caches.push({ x, z, id, trouver, o: g }); this.ressemer(x, z, 0.8);
    if (enVille(x, z, 1)) console.warn('pelle : cache « ' + id + ' » en ville, on la déterre sans pouvoir creuser');
  }
  deterrer(c) {
    this.caches.splice(this.caches.indexOf(c), 1); this.scene.remove(c.o); c.o.traverse(o => o.geometry?.dispose()); this.trouves.add(c.id); this.ressemer(c.x, c.z, 0.8);
    try { c.trouver?.(); } catch (e) { console.warn('pelle : cache ' + c.id + ' : ' + e.message); }
  }

  // ------------------------------------------------------------------ où creuser
  /** Le point visé devant le personnage, ramené sur une cache ou un trou tout proche : { x, z, trou, cache }. */
  viser() {
    const J = this.jeu; let x = J.x + Math.sin(J.cy) * PORTEE, z = J.z + Math.cos(J.cy) * PORTEE;
    const pres = (L, m) => L.reduce((b, q) => { const d = Math.hypot(q.x - x, q.z - z); return d < m ? (m = d, q) : b; }, null), cache = pres(this.caches, 0.9);
    if (cache) ({ x, z } = cache); const trou = pres(trous, 0.45); if (trou) ({ x, z } = trou); return { x, z, trou, cache };
  }
  /** Ce que donnerait un coup : la visée, plus d (profondeur obtenue), raison (refus) et fond (déjà au plus bas). */
  juger() {
    const q = this.viser(), { x, z } = q, cur = this.profondeur(x, z), brut = this.terrain.brut(x, z), max = Math.min(MAX, brut - PLANCHER); q.d = Math.min(max, cur + PAS);
    q.raison = this.interdit(x, z, rayon(Math.max(q.d, cur, PAS)), q.cache) || (this.flaque(x, z, rayon(Math.max(q.d, cur, PAS)) * 0.8) ? 'Une flaque : la boue se referme aussitôt' : '') || (max < 0.12 ? 'L’eau affleure, impossible de creuser plus bas' : '');
    q.fond = !q.raison && q.d < cur + 0.03; return q;
  }
  /** Vrai si une flaque touche le disque (on n’en voit qu’à moins de 24 m du centre de la cour). */
  flaque(x, z, R) { return Math.hypot(x, z) < 24 + R && [[0, 0], ...Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)])].some(([a, b]) => this.terrain.brut(x + a * R, z + b * R) < EAU); }
  /** Pourquoi on ne peut pas creuser un disque de rayon R, ou ''. */
  interdit(x, z, R, cache) {
    const J = this.jeu, T = this.terrain;
    if (village(x, z, R + 1)) return 'Pas dans un village : ce sol est à eux';
    if (enVille(x, z, R + 1)) return 'Pas en ville : trottoirs, chaussée et fondations';
    if (lotissement(x, z, R)) return 'Pas dans le lotissement : sous les pelouses, ce n’est que du remblai';
    if (ranch(x, z, R)) return 'Pas dans la cour du ranch : la terre y est tassée comme de la pierre';
    const s = T.qui(x, z), dedans = s && [[-R, -R], [R, -R], [-R, R], [R, R]].every(([a, b]) => T.qui(x + a, z + b) === s) && (s === this.sol ? Math.max(Math.abs(x), Math.abs(z)) + R < 180 : s.name === 'passage' && x + R < 220 && z - R > -86 && z + R < 116);
    if (!dedans) return 'Le sol est trop dur ici';
    { const [u, v] = versMaison(x, z); if (u > -15.5 - R && u < 6 + R && v > -8 - R && v < 3.4 + R) return 'Pas si près de la maison : le bunker est dessous'; }
    if (Math.abs(J.y - T.hauteur(J.x, J.z)) > 0.5 || Math.abs(T.hauteur(x, z) - J.y) > 0.9) return 'Il faut avoir les deux pieds sur la terre';
    { const m = this.monde.surface, h = this.monde.sol(x, z, J.y + 0.3); this.monde.surface = m; if (h > T.hauteur(x, z) + 0.08) return 'Pas de terre à cet endroit'; }
    for (const P of J.engins) { const s2 = Math.sin(P.cap), c = Math.cos(P.cap), dx = x - P.x, dz = z - P.z, u = dx * c - dz * s2, v = dx * s2 + dz * c; if (Math.hypot(Math.max(0, Math.abs(u) - 1.1), Math.max(0, -2.7 - v, v - 2.8)) < R) return P === J.pickup ? 'Le pick-up gêne' : 'Le tracteur gêne'; }
    const boite = b => Math.hypot(Math.max(0, b.x0 - x, x - b.x1), Math.max(0, b.z0 - z, z - b.z1)) < R;
    if ((J.barricades?.pieces || []).some(p => boite(p.bloc)) || [this.monde.poses, this.monde.dalles].some(L => L?.some(boite))) return 'Pas sous une construction'; /* poses, dalles : ce qu’ajoute construction.js */
    if (this.monde.blocs.some(b => !b.off && boite(b))) return 'Un mur occupe la place';
    if (cache) return ''; // au pied d'une cache, ni racines ni ferraille n'arrêtent la pelle
    const y = T.brut(x, z);
    if (this.monde.obstacles.some(o => o.y1 > y - 0.3 && o.y0 < y + 1 && (o.a ? distSeg(x, z, o.a, o.b) : Math.hypot(x - o.x, z - o.z)) < o.r + R * 0.8)) return 'Quelque chose gêne la pelle';
    if (this.plantes.some(([a, b, r]) => Math.hypot(x - a, z - b) < r + R * 0.8)) return 'Un piquet ou de la ferraille gêne la pelle';
    if (this.monde.troncs.some(o => Math.abs(x - o.x) < 3 && Math.abs(z - o.z) < 3 && Math.hypot(x - o.x, z - o.z) < o.r + R * 0.8)) return 'Trop de racines près de cet arbre';
    if (this.buissons.some(o => Math.abs(x - o.x) < 3 && Math.abs(z - o.z) < 3 && Math.hypot(x - o.x, z - o.z) < 0.4 + R * 0.6)) return 'Un buisson gêne';
    return '';
  }

  // ------------------------------------------------------------------ creuser
  /** Un coup de pelle. Renvoie vrai si la terre a bougé ou qu’on a déterré quelque chose. */
  creuser() {
    const J = this.jeu, q = this.juger(), { x, z, cache } = q, avis = t => J.inventaire?.avis(t);
    if (q.raison || q.fond) { J.son.jouer('impact', 1); if (cache && Math.abs(J.y - this.terrain.hauteur(x, z)) < 1.2) { this.deterrer(cache); return true; } /* en ville : déterré sans trou */ avis(q.raison || 'La pelle bute sur la roche'); return false; }
    let t = q.trou; const objets = (J.inventaire?.objets || []).filter(o => Math.hypot(o.x - x, o.z - z) < rayon(q.d) && Math.abs(o.y - this.terrain.hauteur(o.x, o.z)) < 0.15);
    if (t) t.d = Math.max(t.d, q.d); else { t = { x, z, d: q.d, b: 0 }; trous.push(t); }
    this.tailler([t]);
    for (const o of objets) { o.y = this.terrain.hauteur(o.x, o.z); o.o.position.y = o.y; } // ce qui traînait là descend avec la terre
    J.son.jouer('corps', 1); J.son.jouer('impact', 2); J.secousse = Math.max(J.secousse, 0.12);
    const y = this.terrain.hauteur(x, z); for (let i = 0; i < 16; i++) { const a = Math.random() * 6.28, v = 0.3 + Math.random() * 0.9; J.poussiere.jeter(x + Math.cos(a) * 0.2, y + 0.08, z + Math.sin(a) * 0.2, Math.cos(a) * v, 1 + Math.random() * 1.8, Math.sin(a) * v, { d: 0.7, s0: 0.03 + Math.random() * 0.07, s1: 0.04, o: 0.95, g: 9.8, c: [0.11, 0.07, 0.04], net: 1 }); }
    this.recolter(t);
    for (const c of [...this.caches]) if (c === cache || Math.hypot(c.x - x, c.z - z) < R0 + 0.35) this.deterrer(c);
    return true;
  }
  /** Terre, pierres et, une fois par trou au plus, une trouvaille. */
  recolter(t) {
    const J = this.jeu, inv = J.inventaire; if (!inv) return; const pris = []; let plein = false;
    const mettre = (objet, n) => { if (!OBJETS[objet]) return 0; const k = inv.mettre(objet, n); if (k) pris.push(`+ ${k} ${OBJETS[objet].nom.toLowerCase()}`); if (k < n) plein = true; return k; };
    mettre('terre', 2); if (this.r() < 0.4) mettre('pierre', 1 + (this.r() < 0.2));
    if (!t.b && this.r() < 0.12) { const [objet, n] = this.r.choix(BUTIN); if (OBJETS[objet]) { t.b = 1; const k = mettre(objet, n); if (k < n) inv.ajouter([{ x: t.x, y: this.terrain.hauteur(t.x, t.z), z: t.z, objet, n: n - k }]); } }
    if (pris.length || plein) inv.avis(pris.join(' · ') + (plein ? (pris.length ? ' · ' : '') + 'le sac est plein' : ''));
  }

  // ------------------------------------------------------------------ le sol
  /** Ouvre la grille sous ces trous, refait les morceaux fins touchés et ressème autour. */
  tailler(L) {
    const sales = new Set();
    for (const t of L) {
      ranger(t); const R = rayon(t.d) + 0.08, s = this.terrain.qui(t.x, t.z); if (!s?.userData.grille) continue;
      const { ax, az } = s.userData.grille, noter = (i, j, neuf) => { const k = `${s.name}:${Math.floor(ax[i] / 8)}:${Math.floor(az[j] / 8)}`; let m = this.morceaux.get(k); if (!m) this.morceaux.set(k, m = { s, cellules: new Map(), o: null }); if (neuf) m.cellules.set(j * 4096 + i, [i, j]); sales.add(m); };
      const { neuves, touchees } = ouvrirSol(s, t.x - R, t.x + R, t.z - R, t.z + R); for (const [i, j] of neuves) noter(i, j, true); for (const [i, j] of touchees) noter(i, j, false);
      this.ressemer(t.x, t.z, R);
    }
    for (const m of sales) this.batir(m);
    for (const c of this.caches) c.o.position.y = this.terrain.hauteur(c.x, c.z);
  }
  /** Maille fine des cellules retirées : la grille d’origine interpolée, plus le creux ; la terre remuée n’a ni herbe ni eau. */
  batir(m) {
    if (!m.cellules.size) return; const g0 = m.s.geometry, { ax, az } = m.s.userData.grille, n = ax.length, P = g0.attributes.position.array, N = g0.attributes.normal.array, S = g0.attributes.aS.array, pos = [], nor = [], s4 = [], idx = [], e = 0.05;
    for (const [i, j] of m.cellules.values()) {
      const W = ax[i + 1] - ax[i], D = az[j + 1] - az[j], nu = Math.max(1, Math.ceil(W / FIN)), nv = Math.max(1, Math.ceil(D / FIN)), k = j * n + i, coins = [k, k + 1, k + n, k + n + 1], b0 = pos.length / 3;
      for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) {
        const u = a / nu, v = b / nv, x = lerp(ax[i], ax[i + 1], u), z = lerp(az[j], az[j + 1], v), w = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v], de = (T, c, q) => w[0] * T[coins[0] * c + q] + w[1] * T[coins[1] * c + q] + w[2] * T[coins[2] * c + q] + w[3] * T[coins[3] * c + q];
        const d = creux.delta(x, z), f = clamp(-d / 0.09), H = de(S, 4, 0), nx = de(N, 3, 0), ny = de(N, 3, 1), nz = de(N, 3, 2), gx = -nx / ny + (creux.delta(x + e, z) - creux.delta(x - e, z)) / (2 * e), gz = -nz / ny + (creux.delta(x, z + e) - creux.delta(x, z - e)) / (2 * e), l = Math.hypot(gx, 1, gz), piste = de(S, 4, 2);
        pos.push(x, lerp(de(P, 3, 1), H, f) + d, z); nor.push(-gx / l, 1 / l, -gz / l);
        s4.push(lerp(H, Math.max(H, EAU + 0.08), f), lerp(de(S, 4, 1), 0.08, f), lerp(piste, piste < 0 ? -9 : 9, f), lerp(de(S, 4, 3), 1.3 + Math.min(0.7, -d), f));
      }
      for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) { const q = b0 + b * (nu + 1) + a; idx.push(q, q + nu + 1, q + 1, q + 1, q + nu + 1, q + nu + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(s4, 4)); g.setIndex(idx); g.computeBoundingSphere();
    if (m.o) { m.o.geometry.dispose(); m.o.geometry = g; } else { m.o = new THREE.Mesh(g, m.s.material); m.o.receiveShadow = m.o.castShadow = true; m.o.name = 'terrassement'; m.s.add(m.o); }
  }
  /** Oublie les cases de végétation autour d’un point : elles se resèmeront. */
  ressemer(x, z, R) {
    for (const t of this.nature?.tapis || []) { const md = a => ((a % t.k) + t.k) % t.k; for (let j = Math.floor((z - R) / t.cel); j <= Math.floor((z + R) / t.cel); j++) for (let i = Math.floor((x - R) / t.cel); i <= Math.floor((x + R) / t.cel); i++) { const s = md(j) * t.k + md(i); if (t.cles[s] === i * 4096 + j) t.cles[s] = null; } }
  }

  // ------------------------------------------------------------------ contrat commun
  clic(bouton) {
    const J = this.jeu; if (bouton !== 0 || !this.tenue) return false;
    if (J.temps >= this.pret) { this.pret = J.temps + 0.6; this.coup = J.temps; this.creuser(); this.tRefus = 0; } return true;
  }
  touche(k) { return false; }
  maj(dt) {
    const J = this.jeu, C = this.cercle, loin = c => Math.hypot(c.x - J.x, c.z - J.z) > 80; for (const c of this.caches) c.o.visible = !loin(c);
    C.visible = this.tenue; if (!C.visible) return;
    const q = this.viser(); if ((this.tRefus -= dt) <= 0) { this.tRefus = 0.2; const j = this.juger(); this.refus = j.cache ? '' : j.raison || (j.fond ? 'fond' : ''); }
    C.material.color.setHex(this.refus ? 0xd0503a : 0xf2dfae); const a = C.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const an = i / a.count * Math.PI * 2, x = q.x + Math.cos(an) * 0.42, z = q.z + Math.sin(an) * 0.42; a.setXYZ(i, x, this.terrain.hauteur(x, z) + 0.035, z); } a.needsUpdate = true;
  }
  etat() { const m = v => Math.round(v * 1000) / 1000; return { t: trous.map(t => [m(t.x), m(t.z), m(t.d), t.b]), c: [...this.trouves] }; }
  restaurer(e) {
    this.trouves = new Set(e?.c || []); for (const c of [...this.caches]) if (this.trouves.has(c.id)) { this.caches.splice(this.caches.indexOf(c), 1); this.scene.remove(c.o); this.ressemer(c.x, c.z, 0.8); }
    trous = (e?.t || []).filter(q => q.slice(0, 3).every(Number.isFinite) && !hameau(q[0], q[1], 0.5)).map(([x, z, d, b]) => ({ x, z, d: Math.min(d, MAX), b })); cases.clear(); this.tailler(trous);
    for (const o of this.jeu.inventaire?.objets || []) if (creux.delta(o.x, o.z) < -0.02 && Math.abs(o.y - this.terrain.brut(o.x, o.z)) < 0.15) o.y = o.o.position.y = this.terrain.hauteur(o.x, o.z);
  }
}
