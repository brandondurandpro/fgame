// Inventaire du personnage et objets à ramasser.
export class Inventaire {
  constructor({ jeu, scene, M, monde }) { Object.assign(this, { jeu, scene, M, monde }); }
  /** objets : [{ x, y, z, objet, n }] en repère monde. */
  semer(objets) {}
}
