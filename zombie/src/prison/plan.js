// Plan du pénitencier de Dolores : bloc cellulaire à trois étages, cour, dépendances, porte à herse, quai de chargement.
import { fbm2, noise2, sstep } from '../util.js';

export const WORLD = { x0: -60, z0: -44, x1: 100, z1: 44 }, BOUNDS = { x0: -37.6, x1: 94, z0: -40, z1: 40 };
/** Enceinte : faces intérieures. */
export const MUR = { x0: -38, x1: 48, z0: -27, z1: 27, h: 6.4, t: 1.0 };
/** Bloc cellulaire : intérieur de x0 à x1, de -z à z ; façades des cellules à cf, bord des galeries à gal. */
export const BLOC = { x0: -35, x1: 0, z: 8.5, t: 0.6, h: 9.3, cf: 5.5, gal: 4.2, sol: [0.15, 3.15, 6.15], c0: -34, pas: 2.4, n: 12, est: -5.2 };
/** Cellule du joueur : côté sud, dernier étage, cinquième porte. */
export const MOI = { s: 1, etage: 2, i: 4 };
export const cellX = i => BLOC.c0 + BLOC.pas * (i + 0.5);
export const ARMURERIE = { x0: 8, x1: 17, z0: -26.4, z1: -18.5, h: 3.9, porte: [11.8, 13.2] };
export const CHAUFFERIE = { x0: 24, x1: 36, z0: 17, z1: 26.4, h: 4.6, porte: [28.8, 31.2] };
export const ATELIER = { x0: 5, x1: 18, z0: 20.4, z1: 26.8 };
export const PORTE = { x0: 46.5, x1: 51.5, z: 1.9, h: 4.2, herse: 49 };
export const POTENCE = { x: 24, z: 0 };
export const VANNES = [[28.0, 24.6, Math.PI], [13.0, 19.4, Math.PI], [41.4, -14.0, -Math.PI / 2]];
export const PHARE = [46.8, 10.2, -3.45];
export const VOIE = 80, QUAI = { x0: 73.2, x1: 77.9, z0: -13, z1: 5, y: 0.85 };
export const DEPART = [78.4, -4.2];

export const inBloc = (x, z, m = 0) => x > BLOC.x0 - m && x < BLOC.x1 + m && Math.abs(z) < BLOC.z + m;
const inRect = (r, x, z, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;
/** À l'abri sous un toit. */
export const couvert = (x, z) => inBloc(x, z, 0.3) || inRect(ARMURERIE, x, z) || inRect(CHAUFFERIE, x, z) || inRect(ATELIER, x, z) || (x > PORTE.x0 && x < PORTE.x1 && Math.abs(z) < PORTE.z);
export const dansCour = (x, z) => inRect(MUR, x, z);
/** Terrain : presque plat dans l'enceinte, bosselé dehors, talus sous la voie ferrée. */
export function ground(x, z) {
  const d = Math.max(MUR.x0 - x, x - MUR.x1, MUR.z0 - z, z - MUR.z1), out = sstep(0, 26, d), road = sstep(9, 3.5, Math.abs(z)) * (x > 45 ? 1 : 0), n = (fbm2(x * 0.05 + 3, z * 0.05 + 8, 3) - 0.5) * 2.4 * out + (noise2(x * 0.35, z * 0.35) - 0.5) * 0.07 * (1 - out * 0.4);
  const v = Math.max(sstep(9, 3, Math.abs(x - VOIE)), sstep(3.5, 0.5, Math.max(QUAI.x0 - x, x - QUAI.x1 - 3, QUAI.z0 - z, z - QUAI.z1))); return n * (1 - road * 0.85) * (1 - v) + sstep(3.6, 2.0, Math.abs(x - VOIE)) * 0.10 - inBlocK(x, z) * 0.06;
}
const inBlocK = (x, z) => sstep(1.2, 0, Math.max(BLOC.x0 - x, x - BLOC.x1, Math.abs(z) - BLOC.z));
const walkable = (x, z) => x < MUR.x1 + 0.6 ? x > MUR.x0 && z > MUR.z0 && z < MUR.z1 : x < BOUNDS.x1 && z > -38 && z < 38;
export const PLAN = { WORLD, BOUNDS, ground, layers: 3, walkable, mouille: true };
