// Les immeubles de la ville : seul le Sirocco est bâti au démarrage. Les autres montrent leur façade (lueurs, enseigne) et un volume plein ;
// leur intérieur est construit, meublé et éclairé par petits morceaux quand on approche, puis caché quand on s'éloigne.
import * as THREE from 'three';
import { IMMEUBLES, TOUR, distanceA, immeubleDe } from './plan.js';
import { batir, creerBouchons, Kit } from './immeuble.js';
import { Chantier } from './chantier.js';
import { Accessoires } from './accessoires.js';
import { chargerImmeuble } from './lumiere.js';

const APPROCHE = 22, HESITATION = 2.5;
const souffler = () => new Promise(r => setTimeout(r, 14));

/** Panneau de façade d'un immeuble, dessiné au canevas. */
function enseigne(bat) {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 190; const g = c.getContext('2d'), E = bat.enseigne;
  g.fillStyle = E.fond; g.fillRect(0, 0, 1200, 190); g.strokeStyle = E.bord; g.lineWidth = 6; g.strokeRect(7, 7, 1186, 176); g.textAlign = 'center'; g.textBaseline = 'middle';
  const mot = (s, y, t, c2, police) => { do { g.font = `bold ${t}px ${police}`; t -= 2; } while (g.measureText(s).width > 1120 && t > 10); g.fillStyle = c2; g.fillText(s, 600, y); };
  mot(E.titre, 76, 112, E.c, 'Georgia, "Liberation Serif", serif'); mot(E.sous, 152, 46, E.bord, '"Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class Quartier {
  /** sirocco : l'immeuble déjà bâti ; ville : reçoit les volumes pleins des immeubles pas encore construits. */
  constructor({ M, A, scene, renderer, camera, ville, uni, qualite, sirocco }) {
    Object.assign(this, { M, A, scene, renderer, camera, ville, uni, qualite }); this.tours = new Map(); this.actif = IMMEUBLES[0]; this.file = new Map(); this.attente = new Map(); this.butin = []; this.monde = this.horde = this.arme = this.nature = null;
    if (sirocco) this.tours.set('sirocco', sirocco);
    for (const b of IMMEUBLES.slice(1)) {
      const g = new THREE.Group(); g.name = 'facade-' + b.cle; g.position.set(b.x, 0, b.z); scene.add(g); const vide = new THREE.Group(); vide.userData.cle = b.cle; vide.position.copy(g.position); scene.add(vide);
      for (const m of creerBouchons(M, b, b.lueurs, undefined, Math.random)) vide.add(m);
      { const toit = new THREE.Mesh(new THREE.PlaneGeometry(b.L, b.P).rotateX(-Math.PI / 2), M.simple(0x14110e)); toit.position.set(b.L / 2, TOUR.TOIT - 0.06, b.P / 2); vide.add(toit); }
      { const [a0, a1] = b.baies.nord[0][1], U = { facade: [0, 0, 1, 1, 1200 / 190] }, C = new Chantier(5), K = new Kit(C, A, 0, U); K.caisson('facade', (a0 + a1) / 2, 4.52, -0.36, Math.PI, 0.92, { lueur: 0.8, w: 6.2 }); C.monter(g, { affiche: M.affiche(enseigne(b)), tole: M.tole }); }
      // L'ancien bloc plein projetait son ombre sur les voisins : on la garde (invisible), sauf quand on est dedans.
      const ombre = new THREE.Mesh(new THREE.BoxGeometry(b.L - 0.7, b.ombre, b.P - 0.7), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); ombre.position.set(b.x + b.L / 2, b.ombre / 2, b.z + b.P / 2); ombre.castShadow = true; ombre.name = 'ombre-' + b.cle; scene.add(ombre);
      const bloc = { x0: b.x, x1: b.x + b.L, z0: b.z, z1: b.z + b.P, y0: -1, y1: TOUR.TOIT, immeuble: b.cle }; ville.blocs.push(bloc); this.attente.set(b.cle, { facade: g, vide, bloc, ombre });
    }
    this.racines = [...this.attente.values()].flatMap(a => [a.facade, a.vide]);
  }
  /** Bâtit l'immeuble s'il ne l'est pas encore. Rend la main entre chaque morceau. */
  construire(bat) {
    if (typeof bat === 'string') bat = IMMEUBLES.find(b => b.cle === bat);
    if (this.tours.has(bat.cle) || !bat.module) return Promise.resolve(this.tours.get(bat.cle));
    if (this.file.has(bat.cle)) return this.file.get(bat.cle);
    const p = (async () => {
      const t0 = performance.now(), def = (await import(bat.module)).default, A = new Accessoires(this.M, {}, this.qualite); A.cache = this.A.cache;
      const gen = batir(bat, def, this.M, A, { uni: this.uni }); let q = gen.next(), long = 0; while (!q.done) { await souffler(); const t = performance.now(); q = gen.next(); long = Math.max(long, performance.now() - t); } const T = q.value;
      T.kits.forEach((k, i) => { A.C['e' + i] = k.C; }); await A.monter(Object.fromEntries(T.etages.map((g, i) => ['e' + i, g]))); await souffler();
      if (this.nature) T.kits.forEach((k, i) => { if (k.herbes.length) this.nature.herbes(T.etages[i], k.herbes, { dedans: true }); });
      await chargerImmeuble(bat).catch(e => console.warn('lumière absente (' + bat.nom + ') : ' + e.message));
      // les textures montent une à une sur la carte graphique, pour ne pas figer l'image
      const vues = new Set(); T.groupe.traverse(o => { for (const m of [o.material].flat()) if (m) for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) vues.add(m[k]); });
      for (const t of vues) { this.renderer.initTexture(t); await souffler(); }
      T.groupe.traverse(o => o.layers.enable(1));
      T.etages.forEach(g => { g.visible = false; }); await this.renderer.compileAsync(T.groupe, this.camera, this.scene);
      this.scene.add(T.groupe); const a = this.attente.get(bat.cle); a.vide.visible = false; a.bloc.y1 = -2; a.bloc.y0 = -3; this.tours.set(bat.cle, T);
      if (this.monde) this.monde.tours.push(T.collisions());
      if (this.horde) this.horde.habiter(T.morts);
      this.butin.push(...T.kits.flatMap(k => k.butin || [])); // objets à ramasser, semés à la première image où le sac existe
      if (this.arme) this.arme.ajouter(T.munitions.map(m => ({ ...m, y: Math.max(m.y, this.monde.sol(m.x, m.z, m.y + 0.3)) })));
      this.temps = { ...this.temps, [bat.cle]: { total: performance.now() - t0 | 0, morceau: long | 0 } };
      return T;
    })(); p.catch(e => { console.error(e); }); this.file.set(bat.cle, p); return p;
  }
  /** Choisit l'immeuble à éclairer et à montrer, et lance la construction de celui qu'on approche. */
  suivre(p) {
    let d = distanceA(this.actif, p.x, p.z); for (const b of IMMEUBLES) if (this.tours.has(b.cle)) { const e = distanceA(b, p.x, p.z); if (e < d - (e === 0 ? 0 : HESITATION)) { d = e; this.actif = b; } }
    if (!this.enCours) { let b = null, m = APPROCHE; for (const q of IMMEUBLES) { const e = distanceA(q, p.x, p.z); if (q.module && !this.file.has(q.cle) && e < m) { m = e; b = q; } } if (b) { this.enCours = true; this.construire(b).finally(() => { this.enCours = false; }); } }
    return this.actif;
  }
  get tour() { return this.tours.get(this.actif.cle); }
  /** N'affiche que l'étage où l'on se trouve (et ses voisins visibles) ; les autres immeubles n'ont que leurs lueurs. */
  voir(p, e) {
    if (this.butin.length) { const sac = this.inventaire || globalThis.GAME?.jeu.inventaire; if (sac) { sac.semer(this.butin); this.butin = []; } }
    // en hauteur (toits, passerelles, tyrolienne), tous les toits bâtis se voient ; leurs blocs d'ombre ne doivent plus les assombrir
    const haut = p.y > 15 && (e < 0 || e === 5);
    for (const [cle, a] of this.attente) a.ombre.visible = immeubleDe(p.x, p.y, p.z)?.cle !== cle && !(haut && this.tours.has(cle));
    for (const [cle, T] of this.tours) {
      const b = T.bat, ici = b === this.actif, rue = e < 0, cage = p.x < b.x + 3.8 && p.z > b.z + b.P - 7.1, pres = rue && distanceA(b, p.x, p.z) < 42, voisins = T.def.voisins || (cle === 'sirocco' ? [[0, 1], [4, 5]] : []);
      T.etages.forEach((g, k) => { g.visible = (haut && k === 5) || ici && (rue ? (k === 0 && pres) || (k === 5 && p.y > 15) : k === e || (cage && Math.abs(k - e) === 1) || voisins.some(([u, v]) => (e === u && k === v) || (e === v && k === u))); });
      T.bouchons.forEach((m, k) => { m.visible = !T.etages[k].visible; });
    }
  }
  /** Vrai si l'étage k de cet immeuble est affiché. */
  voit(bat, k) { return !!this.tours.get(bat?.cle || 'sirocco')?.etages[k]?.visible; }
  static de(x, y, z) { return immeubleDe(x, y, z); }
}
