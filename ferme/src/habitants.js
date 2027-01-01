// Les habitants des villages : corps, marche, gestes, paroles et troc. new Habitants({ jeu, scene, M, monde, perso, camera, villages }).
export class Habitants { constructor(o) { Object.assign(this, o); } maj(dt) {} touche(k) { return false; } clic(b) { return false; } etat() { return null; } restaurer(e) {} }
