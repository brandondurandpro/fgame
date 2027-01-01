// La salle des machines.
// decorer({ lot, monde, M, j, n, y, h, groupe, q }) : lot.add(matiere, geometrie, tuile) ; monde.obstacles[j] / monde.disques[j] ;
// y = sol, h = plafond ; peut renvoyer une fonction (secondes, position) appelée tant que le niveau est affiché.
import { EP } from '../tour.js';
import { pilier } from '../hall.js';

export function decorer({ lot, monde, M, j, n, y }) {
  const R = n.ap - EP - 6;
  for (const a of [62, 118, 242, 298]) pilier(lot, monde, j, M, Math.sin(a * Math.PI / 180) * R, Math.cos(a * Math.PI / 180) * R, y, n.salle, 0.75);
}
