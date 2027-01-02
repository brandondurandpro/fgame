// Outils en main : hache (2), pelle (3). jeu.outil vaut null, 'hache' ou 'pelle'. La hache abat les arbres, qui laissent souche et bûches.
// Contrat commun : constructor({ jeu, scene, M, monde, maison, nature, perso, sol, solV, terrain, renderer, camera }), maj(dt), touche(code) -> vrai si prise,
// clic(bouton) -> vrai si pris, etat() -> objet JSON, restaurer(etat). coup(suite) : lance le geste, suite() au moment de l’impact.
import * as THREE from 'three';
import { equiper } from './matieres.js';
import { modeleOutil } from './perso.js';
import { deMaison } from './relief.js';
import { clamp } from './outils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), DUREE = { hache: 0.8, pelle: 0.6 }, IMPACT = 0.55, PORTEE = 1.15, FEUILLES = [[0.42, 0.20, 0.04], [0.50, 0.30, 0.05], [0.28, 0.10, 0.03]];
/** La hache attend, plantée dans un billot près du tas de bois (repère de la maison). */
const BILLOT = { u: 5.6, v: -2.2, h: 0.44, lacet: 0.9 };

/** Entaille : un fuseau de bois clair qui épouse un fût de rayon 1, tourné vers +z. */
function entaille() {
  const p = [], id = [], n = 10; for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, s = Math.sin(u), c = Math.cos(u), h = Math.cos(u * Math.PI / 2); p.push(s, h, c, s * 1.035, 0, c * 1.035, s, -h, c); if (i < n) for (let j = 0; j < 2; j++) { const a = i * 3 + j; id.push(a, a + 1, a + 3, a + 3, a + 1, a + 4); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.setIndex(id); g.computeVertexNormals(); return g;
}

export class Outillage {
  constructor(o) {
    Object.assign(this, o); this.avoir = new Set(); this.abattus = []; this.entames = new Map(); this.t = null; this.dernier = null;
    this.bois = equiper(new THREE.MeshStandardMaterial({ color: 0xb58a55, roughness: 0.85 }), { nom: 'simple' }); this.coin = entaille(); this.billot();
  }
  a(nom) { return this.avoir.has(nom); }
  billot() {
    const [x, z] = deMaison(BILLOT.u, BILLOT.v), y = this.monde.sol(x, z, 1), H = BILLOT.h, ecorce = equiper(new THREE.MeshStandardMaterial({ color: 0x37281a, roughness: 1 }), { nom: 'simple' }), b = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.27, H, 14), [ecorce, this.bois, this.bois]), g = new THREE.Group(), h = modeleOutil('hache');
    b.position.y = H / 2; h.rotation.x = 2.2; h.position.set(0, H + 0.49, -0.43); g.add(b, h); g.position.set(x, y, z); g.rotation.y = BILLOT.lacet; g.name = 'billot'; g.traverse(o => { o.castShadow = o.receiveShadow = true; o.layers.enable(1); }); this.scene.add(g); this.monde.obstacles.push({ x, z, r: 0.27, y0: y - 0.5, y1: y + H });
    this.hacheAuSol = h; this.action = { w: V(x, y + 0.9, z), k: 0, rayon: 1.8, libelle: 'Prendre : la hache', utiliser: () => this.donner('hache') }; this.jeu.actions.push(this.action);
  }
  retirerHache() { this.hacheAuSol.visible = false; const i = this.jeu.actions.indexOf(this.action); if (i >= 0) this.jeu.actions.splice(i, 1); }
  /** Un outil de plus, pris aussitôt en main. */
  donner(nom) {
    this.avoir.add(nom); if (nom === 'hache') this.retirerHache(); this.jeu.outil = nom; this.jeu.son.jouer('chargeur'); this.jeu.inventaire?.avis(nom === 'hache' ? 'Hache prise. Clic pour frapper un arbre, 2 pour la ranger' : 'Pelle en main. Clic pour creuser, 3 pour la ranger');
  }
  /** Mains libres de tout menu et de tout mode de construction. */
  libre() { const j = this.jeu; return j.mode === 'pied' && !j.transition && !j.pendu && !j.fenetre && !j.barricades?.actif; }
  touche(k) {
    const m = /^(?:Digit|Numpad)([123])$/.exec(k), j = this.jeu; if (!m || !this.libre()) return false; if (m[1] === '1') { j.outil = null; return false; } // le pistolet reprend la main
    const nom = m[1] === '2' ? 'hache' : 'pelle'; if (!this.a(nom)) j.inventaire?.avis(nom === 'hache' ? 'Pas de hache. Il y en a une près du tas de bois' : 'Pas de pelle. C pour la fabriquer'); else j.outil = j.outil === nom ? null : nom; return true;
  }
  /** La pelle laisse passer le clic au terrassement. */
  clic(b) { const o = this.jeu.outil; if (!o || !this.libre()) return false; if (b === 0) this.coup(); return o === 'hache'; }
  coup(suite) {
    const j = this.jeu, o = j.outil; if (!o || j.mode !== 'pied' || j.pendu) return false;
    if (this.t != null) { if (!suite) return this.t === 0; if (this.porte || this.suite) return false; this.suite = suite; return true; }
    this.t = 0; this.type = o; this.suite = suite; this.porte = false; const c = this.cible = o === 'hache' ? this.viser() : null; this.visee = c && !j.premiere ? Math.atan2(c.x - j.x, c.z - j.z) : j.cy;
    this.son((s, t, d) => s.bruit(t + 0.28, 0.18, 0.16, d, { f0: 450, f1: 1700, q: 1.4, a: 0.09 })); return true;
  }
  /** Le tronc le mieux placé devant le personnage, à portée de fer. */
  viser() {
    const j = this.jeu, fx = Math.sin(j.cy), fz = Math.cos(j.cy); let b = null, m = 1e9;
    for (const t of this.nature.troncs) { const dx = t.x - j.x, dz = t.z - j.z; if (Math.abs(dx) > 2.5 || Math.abs(dz) > 2.5) continue; const l = Math.hypot(dx, dz), d = l - t.r, c = (dx * fx + dz * fz) / Math.max(l, 0.01); if (d > PORTEE || c < 0.35 || Math.abs(t.y - j.y) > 1.5) continue; if (d - c < m) { m = d - c; b = t; } }
    return b;
  }
  son(f, v = 1, loin = 0) { const s = this.jeu.son; if (s.c) f(s, s.c.currentTime, s.bus(v, loin)); }
  impact() {
    this.suite?.(); this.suite = null; const j = this.jeu, t = this.cible; if (this.type !== 'hache' || !t || !this.nature.troncs.includes(t)) return;
    const dx = t.x - j.x, dz = t.z - j.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l; if (l - t.r > PORTEE + 0.4) return;
    let e = this.entames.get(t); if (!e) { e = { n: 0, total: clamp(Math.round(t.r * 15), 3, 7), m: new THREE.Mesh(this.coin, this.bois) }; e.m.layers.enable(1); this.scene.add(e.m); this.entames.set(t, e); } e.n++;
    // l’entaille s’ouvre du côté du bûcheron
    const y = j.y + 1.05, f = this.nature.fut(t, y), k = e.n / e.total, px = f.x - ux * f.r * 0.9, pz = f.z - uz * f.r * 0.9; e.m.position.set(f.x, y, f.z); e.m.rotation.y = Math.atan2(-ux, -uz); e.m.scale.set(f.r * 1.01, 0.025 + 0.07 * k, f.r * 1.01);
    for (let i = 0; i < 14; i++) { const v = 0.6 + Math.random() * 1.8; j.poussiere.jeter(px - ux * 0.08, y, pz - uz * 0.08, -ux * v + (Math.random() - 0.5) * 1.8, 0.4 + Math.random() * 1.8, -uz * v + (Math.random() - 0.5) * 1.8, { d: 0.8, s0: 0.02 + Math.random() * 0.03, s1: 0.02, o: 1, g: 9.8, c: [0.55, 0.36, 0.17], net: 1 }); }
    this.feuilles(t.x, t.y + t.a.s * 6, t.z, 14, 2.2);
    this.son((s, q, d) => { s.bruit(q, 0.08, 0.9, d, { f0: 1500, f1: 420, q: 1.1 }); s.ton(q, 0.13, 0.8, d, 190, 65); s.bruit(q, 0.025, 0.5, d, { type: 'highpass', f0: 2800 }); }); j.secousse = Math.max(j.secousse, 0.12); j.horde?.appel(j.x, j.z, 16, j.y);
    if (e.n >= e.total) this.abattre(t, ux, uz);
  }
  feuilles(x, y, z, n, etale) { for (let i = 0; i < n; i++) this.jeu.poussiere.jeter(x + (Math.random() - 0.5) * etale * 2, y + (Math.random() - 0.5) * etale, z + (Math.random() - 0.5) * etale * 2, (Math.random() - 0.5) * 0.9, -0.8 - Math.random(), (Math.random() - 0.5) * 0.9, { d: 1.6 + Math.random(), s0: 0.07 + Math.random() * 0.05, s1: 0.07, o: 0.95, g: 0.9, c: FEUILLES[i % 3], net: 1 }); }
  /** L’arbre tombe à l’opposé du bûcheron ; les bûches restent le long du tronc. */
  abattre(t, dx, dz) {
    const j = this.jeu, { x, z } = t.a, y0 = t.y, gros = t.r > 0.27, e = this.entames.get(t); if (e) { this.scene.remove(e.m); this.entames.delete(t); }
    const { duree, haut } = this.nature.abattre(t, dx, dz, () => {
      this.son((s, q, d) => { s.ton(q, 0.6, 1.1, d, 80, 28); s.bruit(q, 0.55, 1.0, d, { type: 'lowpass', f0: 1000, f1: 90 }); s.bruit(q + 0.04, 1.0, 0.3, d, { f0: 3800, f1: 1300, q: 0.6, a: 0.05 }); }); j.secousse = Math.max(j.secousse, 0.45);
      for (let i = 1; i <= 5; i++) { const px = x + dx * haut * i / 6, pz = z + dz * haut * i / 6, py = this.monde.sol(px, pz, y0 + 3); this.feuilles(px, py + 1.0, pz, 12, 1.2); for (let k = 0; k < 3; k++) j.poussiere.jeter(px, py + 0.15, pz, (Math.random() - 0.5) * 2, 0.4, (Math.random() - 0.5) * 2, { d: 1.6, s0: 0.2, s1: 1.4, o: 0.22, c: [0.30, 0.22, 0.13] }); }
    });
    this.abattus.push([x, z]); this.son((s, q, d) => { s.grince(q, 1.3, 0.07, d, 150); s.bruit(q, 0.14, 0.7, d, { f0: 1000, f1: 280 }); for (let i = 1; i < 6; i++) s.bruit(q + i * 0.17, 0.04, 0.3, d, { f0: 1700 - i * 130, q: 3 }); });
    const n = clamp(Math.round(haut / 3.2), 2, 5), buches = []; for (let i = 0; i < n; i++) { const l = 1.2 + i * 1.3, c = (Math.random() - 0.5) * 0.7, p = { x: x + dx * l - dz * c, z: z + dz * l + dx * c }; let y = this.monde.sol(p.x, p.z, y0 + 2.5); this.monde.pousser(p, 0.3, y + 0.25, y + 1.4); y = this.monde.sol(p.x, p.z, y0 + 2.5); buches.push({ x: p.x, y, z: p.z, objet: 'bois', n: gros ? 2 : 1, delai: duree + 1.1 }); }
    j.inventaire?.ajouter(buches, 'garde'); j.sauvegarde?.ecrire();
  }
  maj(dt) {
    const j = this.jeu; this.nature.animer(dt);
    // un outil sorti range le pistolet ; ressortir le pistolet range l’outil
    if (j.outil !== this.dernier) { this.dernier = j.outil; this.t = null; this.suite = null; if (j.outil) { j.arme.degainer(false); j.arme.vise = false; } } else if (j.outil && j.arme.sortie) j.outil = this.dernier = null;
    if (this.t != null) { this.t += dt; const u = this.t / DUREE[this.type]; if (!this.porte && u >= IMPACT) { this.porte = true; this.impact(); } if (u >= 1 || j.mode !== 'pied' || j.pendu) this.t = null; }
    j.viseeOutil = this.t == null ? null : this.visee; this.perso.outil = j.pendu ? null : j.outil; this.perso.frappe = this.t == null ? null : this.t / DUREE[this.type];
  }
  etat() { return { avoir: [...this.avoir], outil: this.jeu.outil, abattus: this.abattus }; }
  restaurer(e) {
    this.avoir = new Set(e.avoir); if (this.a('hache')) this.retirerHache(); this.abattus = e.abattus || []; for (const [x, z] of this.abattus) this.nature.abattreA(x, z); this.jeu.outil = this.a(e.outil) ? e.outil : null;
  }
}
