// Pièces de maison posées par le joueur.
// Contrat commun : constructor({ jeu, scene, M, monde, maison, nature, perso, sol, solV, terrain, renderer, camera }), maj(dt), touche(code) -> vrai si prise,
// clic(bouton) -> vrai si pris, etat() -> objet JSON, restaurer(etat).
export class Construction { constructor(o) { Object.assign(this, o); } maj(dt) {} touche(k) { return false; } clic(b) { return false; } etat() { return null; } restaurer(e) {} }
