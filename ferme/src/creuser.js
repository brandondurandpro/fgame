// Terrassement à la pelle. creux.delta(x, z) : ce qu’on ajoute à la hauteur du sol (négatif dans un trou).
// Contrat commun : constructor({ jeu, scene, M, monde, maison, nature, perso, sol, solV, terrain, renderer, camera }), maj(dt), touche(code) -> vrai si prise,
// clic(bouton) -> vrai si pris, etat() -> objet JSON, restaurer(etat).
export const creux = { delta: (x, z) => 0 };
/** cacher({ x, z, id, trouver() }) : enfouit quelque chose, que trouver() rend quand on le déterre. */
export class Pelle { constructor(o) { Object.assign(this, o); } maj(dt) {} touche(k) { return false; } clic(b) { return false; } cacher(q) {} etat() { return null; } restaurer(e) {} }
