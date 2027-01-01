// Plan de l'immeuble visitable « Le Sirocco » : repère local x vers l'est, z vers le sud, coin nord-ouest en TOUR.
export const TOUR = { x: 296, z: -29, L: 20, P: 24, RDC: 4.7, FH: 4.2, TOIT: 22.4, F: [0.17, 4.97, 9.17, 13.37, 17.57], H: [4.55, 8.80, 13.0, 17.2, 22.05] };
/** Thèmes, du bas vers le haut. */
export const ETAGES = [
  { cle: 'commerces', nom: 'Centre commercial', sur: 'Rez-de-chaussée', blanc: 0.55 }, { cle: 'casino', nom: 'Casino', sur: '1er étage', blanc: 0.75 }, { cle: 'cinema', nom: 'Cinéma', sur: '2e étage', blanc: 0.7 },
  { cle: 'savane', nom: 'Savane', sur: '3e étage', blanc: 0.45 }, { cle: 'piscine', nom: 'Piscine', sur: '4e étage', blanc: 0.25 }, { cle: 'toit', nom: 'Toit-terrasse', sur: 'Le Sirocco', blanc: 0 }];
export const CAGE = { x0: 0.35, x1: 3.45, z0: 17.0, z1: 23.65, pal: 18.35, mi: 22.0 };
/** Piscine : plage surélevée, bassin et plan d'eau. */
export const BASSIN = { x0: 5.0, x1: 16.4, z0: 3.4, z1: 12.4, fond: 17.62, plage: 18.77, eau: 18.62, bord: 15.4 };
export const VERRIERE = { x0: 5.6, x1: 15.8, z0: 3.9, z1: 11.9 };
export const ESCALATOR = { x0: 8.6, x1: 11.4, z0: 8.2, z1: 14.6, bas: 7.4 };
/** Fenêtres et vitrines : [début, fin, bas, haut] le long de x (nord) ou de z (est). */
export const BAIES = (() => {
  const T = TOUR, n = 6, e = 7, pn = T.L / n, pe = T.P / e, h = j => T.RDC + j * T.FH + 0.88, nord = [[[0.5, 6.1667, 0.55, 3.8], [7.1667, 12.8333, 0, 3.8], [13.8333, 19.5, 0.55, 3.8]]], est = [[[0.5, 7.5, 0.55, 3.8], [8.5, 15.5, 0.55, 3.8], [16.5, 23.5, 0.55, 3.8]]];
  for (let j = 0; j < 4; j++) { nord.push(Array.from({ length: n }, (_, i) => [(i + 0.5) * pn - 0.85, (i + 0.5) * pn + 0.85, h(j), h(j) + 2.2])); est.push(Array.from({ length: e }, (_, i) => [(i + 0.5) * pe - 0.85, (i + 0.5) * pe + 0.85, h(j), h(j) + 2.2])); } return { nord, est };
})();
/** Étage (0 à 4, 5 pour le toit) d'un point du monde, ou -1 hors de l'immeuble. */
export function etageDe(x, y, z, m = 0) { const u = x - TOUR.x, v = z - TOUR.z; if (u < -m || u > TOUR.L + m || v < -m || v > TOUR.P + m || y < -1 || y > 32) return -1; for (let k = 4; k >= 0; k--) if (y >= TOUR.F[k] - 0.35) return y > TOUR.TOIT - 0.35 ? 5 : k; return 0; }
