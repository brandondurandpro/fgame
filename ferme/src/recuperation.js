// Ferraille et gravats : on dépouille les épaves et les tas de décombres (E). Quelques minutes plus tard il y a de nouveau à prendre.
import * as THREE from 'three';
import { EPAVES } from './registre.js';
import { VILLE } from './relief.js';
import { clamp } from './outils.js';
import { OBJETS } from './inventaire.js';

const COUPS = 4, DELAI = 420, ville = (u, v) => [VILLE.x + u, VILLE.z + v];
/** [x, z, demi-largeur, demi-longueur, cap] : à la ferme, la voiture bâchée et les fûts ; en ville, les tas de gravats. */
const FERME = [[9.0, -14.8, 0.9, 2.0, 1.08], [4.9, -7.1, 0.9, 0.7, 0]];
const GRAVATS = [[40, 9.4], [38.6, 20], [-6, -9.8], [-30, -9.8], [22, 11.6], [-12.4, 24]].map(([u, v]) => [...ville(u, v), 1.4, 1.0, 0]);
/** Ferraille déjà à terre, ramassée une fois : [x, z, quantité]. */
const BUTIN = [[6.2, -3.9, 4], [-5.9, 0.9, 3], ...[[-23, -7.4, 6], [12, 8.6, 5], [-36, 8.4, 6], [55, -7.6, 5], [4.6, 33, 6]].map(([u, v, n]) => [...ville(u, v), n])];

export class Recuperation {
  constructor({ jeu, monde }) {
    Object.assign(this, { jeu, monde, t: 0, pret: 0 });
    this.L = [...[...FERME, ...EPAVES].map(q => [q, false]), ...GRAVATS.map(q => [q, true])].map(([[x, z, a, b, cap], gravats]) => {
      const p = { x, z, a, b, cap, gravats, cle: `${x.toFixed(1)},${z.toFixed(1)}`, coups: COUPS, retour: 0 }, moi = this;
      p.action = { w: new THREE.Vector3(x, -99, z), rayon: 1.5, get libelle() { return !p.coups && moi.t < p.retour ? (p.gravats ? 'Tas retourné : plus rien pour l’instant' : 'Déjà dépouillé : plus rien pour l’instant') : p.gravats ? 'Fouiller les gravats' : 'Récupérer de la ferraille'; }, utiliser: () => moi.prendre(p) };
      jeu.actions.push(p.action); return p;
    });
    jeu.inventaire.ajouter(BUTIN.map(([x, z, n]) => { const p = { x, z }, y = monde.sol(x, z, monde.hauteur(x, z) + 0.3); monde.pousser(p, 0.25, y + 0.2, y + 1.2); return { x: p.x, y: monde.hauteur(p.x, p.z), z: p.z, objet: 'ferraille', n }; }), 'semis');
  }
  prendre(p) {
    const J = this.jeu, inv = J.inventaire; if (this.t < this.pret) return; this.pret = this.t + 0.7;
    if (this.t >= p.retour) p.coups = COUPS; if (!p.coups) return inv.avis('Plus rien à en tirer pour le moment');
    const lot = p.gravats ? [['terre', 4], ['pierre', 2], ...(p.coups % 2 ? [['ferraille', 1]] : [])] : [['ferraille', 3]], pris = lot.map(([o, n]) => [o, inv.mettre(o, n)]).filter(([, n]) => n);
    if (!pris.length) { J.son.jouer('vide'); return inv.avis('Le sac est plein'); }
    p.coups--; p.retour = this.t + DELAI; J.son.jouer('coup'); J.son.jouer(p.gravats ? 'craque' : 'douille'); J.horde?.appel(J.x, J.z, 12, J.y);
    inv.avis(pris.map(([o, n]) => `+ ${n} ${OBJETS[o].nom.toLowerCase()}`).join(' · '));
  }
  /** Le point de prise suit le bord le plus proche : une épave est longue. */
  maj(dt) {
    const J = this.jeu; this.t += dt;
    for (const p of this.L) {
      if (Math.abs(p.x - J.x) > 9 || Math.abs(p.z - J.z) > 9) continue; if (this.t >= p.retour) p.coups = COUPS;
      const s = Math.sin(p.cap), c = Math.cos(p.cap), dx = J.x - p.x, dz = J.z - p.z, a = clamp(dx * c - dz * s, -p.a, p.a), b = clamp(dx * s + dz * c, -p.b, p.b), x = p.x + a * c + b * s, z = p.z - a * s + b * c;
      p.action.w.set(x, this.monde.hauteur(x, z) + 1, z);
    }
  }
  etat() { return this.L.filter(p => p.coups < COUPS && p.retour > this.t).map(p => [p.cle, p.coups, Math.round(p.retour - this.t)]); }
  restaurer(e) { for (const [cle, coups, reste] of e || []) { const p = this.L.find(q => q.cle === cle); if (p) { p.coups = coups; p.retour = this.t + reste; } } }
}
