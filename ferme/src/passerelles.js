// Liaisons entre les toits : passerelles et tyrolienne.
// actions : [{ w: THREE.Vector3 (monde, à hauteur de taille), rayon, libelle, utiliser(jeu) }] ; butin : [{ x, y, z, objet, n }].
export function creerPasserelles({ scene, M, monde, quartier }) {
  return { actions: [], butin: [], /** Vrai quand la liaison déplace elle-même le personnage. */ maj(dt, jeu) { return false; } };
}
