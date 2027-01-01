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
/**
 * Fenêtres et vitrines d'un immeuble de L × P : [début, fin, bas, haut] le long de x (nord) ou de z (est).
 * Mêmes découpes que la façade dessinée par ville.js (travées de 3,3 m, vitrines doubles au rez-de-chaussée, porte dans la 2e vitrine nord).
 */
export function baies(L, P) {
  const T = TOUR, h = j => T.RDC + j * T.FH + 0.88, rive = (l, porte) => { const n = Math.max(1, Math.floor(l / 6.6)), c = l / n; return Array.from({ length: n }, (_, i) => [i * c + 0.5, (i + 1) * c - 0.5, porte && i === 1 ? 0 : 0.55, 3.8]); };
  const etage = (l, j) => { const n = Math.floor(l / 3.3), p = l / n; return Array.from({ length: n }, (_, i) => [(i + 0.5) * p - 0.85, (i + 0.5) * p + 0.85, h(j), h(j) + 2.2]); };
  const nord = [rive(L, true)], est = [rive(P, false)]; for (let j = 0; j < 4; j++) { nord.push(etage(L, j)); est.push(etage(P, j)); } return { nord, est };
}
export const BAIES = baies(TOUR.L, TOUR.P);
/** Cage d'escalier, au coin sud-ouest : mêmes cotes que le Sirocco, calées sur le mur sud. */
export const cageDe = P => ({ x0: CAGE.x0, x1: CAGE.x1, z0: P - 7.0, z1: P - 0.35, pal: P - 5.65, mi: P - 2.0 });
/**
 * Les immeubles visitables, en repère monde (coin nord-ouest en x, z). Tous ont les hauteurs d'étage du Sirocco ;
 * les décors sont dans les modules nommés par `module`, chargés quand on approche.
 * sons : bruit des pas par étage ('terre' étouffé, 'beton', 'metal', 'bois').
 */
const etages = L => L.map(([cle, nom, sur, blanc, son = 'beton']) => ({ cle, nom, sur, blanc, son }));
export const IMMEUBLES = [
  { cle: 'sirocco', nom: 'Le Sirocco', x: TOUR.x, z: TOUR.z, L: TOUR.L, P: TOUR.P, lumiere: 'tour', etages: ETAGES.map((e, k) => ({ ...e, son: ['beton', 'terre', 'terre', 'terre', 'beton', 'beton'][k] })) },
  { cle: 'hopital', nom: 'Hôpital Sainte-Odile', x: 273, z: -29, L: 22, P: 24, module: './hopital.js', ombre: 29.8, lueurs: [0x4c5a48, 0x5a4a26, 0x1c4a40, 0x232c4e, 0x4a2450], enseigne: { titre: 'HÔPITAL SAINTE-ODILE', sous: 'URGENCES  ·  BLOC  ·  LABORATOIRE  ·  HÉLIPORT', fond: '#e4e2d6', bord: '#8c1d18', c: '#8c1d18' }, facade: { c: [0.90, 0.95, 0.90], eca: 0.7 }, etages: etages([['urgences', 'Accueil et urgences', 'Rez-de-chaussée', 0.35], ['chambres', 'Chambres', '1er étage', 0.4], ['bloc', 'Bloc opératoire', '2e étage', 0.3], ['labo', 'Laboratoire', '3e étage', 0.35], ['serre', 'Serre médicinale', '4e étage', 0.3, 'terre'], ['heliport', 'Héliport', 'Sainte-Odile', 0]]) },
  { cle: 'musee', nom: 'Muséum Sainte-Aubépine', x: 339, z: 13, L: 24, P: 26, module: './musee.js', ombre: 26.5, lueurs: [0x5a3226, 0x2c4426, 0x6a4a14, 0x0c3a5a, 0x1c1646], enseigne: { titre: 'MUSÉUM SAINTE-AUBÉPINE', sous: 'DINOSAURES  ·  ÉGYPTE  ·  FONDS MARINS  ·  PLANÉTARIUM', fond: '#1e2a24', bord: '#c8a048', c: '#e8d8a0' }, facade: { c: [1.0, 0.94, 0.80], eca: 0.25 }, etages: etages([['hall', 'Grand hall', 'Rez-de-chaussée', 0.35], ['dinosaures', 'Dinosaures', '1er étage', 0.4], ['egypte', 'Égypte ancienne', '2e étage', 0.35, 'terre'], ['ocean', 'Fonds marins', '3e étage', 0.4], ['planetarium', 'Planétarium', '4e étage', 0.25, 'terre'], ['observatoire', 'Observatoire', 'Sainte-Aubépine', 0]]) },
  { cle: 'hotel', nom: 'Grand Hôtel des Brumes', x: 367, z: 10, L: 20, P: 24, module: './hotel.js', ombre: 29.8, lueurs: [0x6a4418, 0x5a1a1c, 0x2c3c1c, 0x1a5a8a, 0x5a2448], enseigne: { titre: 'GRAND HÔTEL DES BRUMES', sous: 'RESTAURANT  ·  BIBLIOTHÈQUE  ·  PATINOIRE  ·  SUITES', fond: '#241018', bord: '#c8a048', c: '#e8d090' }, facade: { c: [1.05, 0.86, 0.80], eca: 0.6 }, etages: etages([['reception', 'Réception', 'Rez-de-chaussée', 0.35], ['restaurant', 'Restaurant', '1er étage', 0.4], ['bibliotheque', 'Bibliothèque', '2e étage', 0.4], ['patinoire', 'Patinoire', '3e étage', 0.25], ['suite', 'Suite royale', '4e étage', 0.4], ['potager', 'Potager', 'Toit des Brumes', 0, 'terre']]) },
  { cle: 'residence', nom: 'Résidence des Tilleuls', x: 398, z: -28, L: 22, P: 24, module: './appartements.js', ombre: 23.5, lueurs: [0x5a4424, 0x4a3a28, 0x2c3a4a, 0x5a2a1a, 0x3a4a2a], enseigne: { titre: 'RÉSIDENCE DES TILLEULS', sous: 'APPARTEMENTS  ·  GARDIEN  ·  TERRASSE COMMUNE', fond: '#2a3a2c', bord: '#d8c48a', c: '#f0e6c4' }, facade: { c: [1.08, 0.90, 0.72], eca: 0.55 }, etages: etages([['entree', 'Hall et loge', 'Rez-de-chaussée', 0.35], ['premier', 'Appartements 1A à 1C', '1er étage', 0.4, 'bois'], ['deuxieme', 'Appartements 2A à 2C', '2e étage', 0.4, 'bois'], ['troisieme', 'Appartements 3A à 3C', '3e étage', 0.4, 'bois'], ['quatrieme', 'Appartements 4A à 4C', '4e étage', 0.4, 'bois'], ['terrasse', 'Terrasse commune', 'Les Tilleuls', 0]]) },
];
for (const b of IMMEUBLES) { b.cage = cageDe(b.P); b.baies = baies(b.L, b.P); }
/** Immeuble dont l'emprise (à m près) contient le point, ou null. */
export function immeubleDe(x, y, z, m = 0) { if (y < -1 || y > 32) return null; for (const b of IMMEUBLES) { const u = x - b.x, v = z - b.z; if (u >= -m && u <= b.L + m && v >= -m && v <= b.P + m) return b; } return null; }
/** Étage (0 à 4, 5 pour le toit) d'un point du monde, ou -1 hors des immeubles. */
export function etageDe(x, y, z, m = 0) { if (!immeubleDe(x, y, z, m)) return -1; for (let k = 4; k >= 0; k--) if (y >= TOUR.F[k] - 0.35) return y > TOUR.TOIT - 0.35 ? 5 : k; return 0; }
/** Distance au sol entre un point et l'emprise d'un immeuble. */
export const distanceA = (b, x, z) => Math.hypot(Math.max(0, b.x - x, x - b.x - b.L), Math.max(0, b.z - z, z - b.z - b.P));
