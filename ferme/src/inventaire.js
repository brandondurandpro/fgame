// Inventaire du personnage : objets semés dans le monde, ramassage, sac à dix cases et sauvegarde. Les outils sont à part (outillage.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VOILE, toile, pieces, TEINTES, ARMES } from './arme.js';
import { deMaison } from './relief.js';

const CASES = 10, PI = Math.PI, $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** pile : quantité par case ; soin : santé rendue ; sans soin ni munitions, l'objet se garde. */
export const OBJETS = {
  bandage: { nom: 'Bandage', pile: 5, soin: 0.5, verbe: 'Soigner', texte: 'Gaze encore sous sachet. Referme une bonne partie des plaies.' },
  conserve: { nom: 'Conserve', pile: 5, soin: 0.2, verbe: 'Manger', texte: 'Des haricots à la graisse. Rend un peu de santé.' },
  eau: { nom: 'Bouteille d’eau', pile: 5, soin: 0.12, verbe: 'Boire', texte: 'Capsule intacte. Rend un peu de santé.' },
  munitions: { nom: 'Cartouches', pile: 120, verbe: 'Garnir', texte: 'Du 9 mm. À verser dans la réserve du pistolet.' },
  essence: { nom: 'Bidon d’essence', pile: 2, verbe: 'Examiner', texte: 'Plein aux deux tiers. Le pick-up boit beaucoup.' },
  batterie: { nom: 'Batterie', pile: 3, verbe: 'Examiner', texte: 'Lourde, les cosses propres. Elle pourrait relancer une machine.' },
  cle: { nom: 'Clé', pile: 10, verbe: 'Examiner', texte: 'Une étiquette effacée pend à l’anneau. Quelle porte ouvre-t-elle ?' },
  argent: { nom: 'Billets', pile: 9999, unite: ' €', verbe: 'Examiner', texte: 'Des coupures froissées. Personne ne rend plus la monnaie.' },
  planches: { nom: 'Planches', pile: 50, verbe: 'Construire', texte: 'Du bois et des clous. B pour barricader une porte ou bâtir une maison.' },
  bois: { nom: 'Bûches', pile: 20, verbe: 'Examiner', texte: 'Du bois fraîchement coupé. C pour le débiter en planches.' },
  terre: { nom: 'Terre', pile: 50, verbe: 'Examiner', texte: 'Lourde et grasse, sortie à la pelle.' },
  pierre: { nom: 'Pierres', pile: 30, verbe: 'Examiner', texte: 'Des cailloux bien durs. Toujours utiles.' },
  repas: { nom: 'Repas chaud', pile: 5, soin: 0.7, verbe: 'Manger', texte: 'Des haricots réchauffés sur un feu de bois. Ça remet debout.' },
  ferraille: { nom: 'Ferraille', pile: 50, verbe: 'Examiner', texte: 'Tôles, tubes et boulons. De quoi renforcer un bunker ou monter une arme.' },
  chevrotine: { nom: 'Chevrotine', pile: 60, calibre: 'chevrotine', verbe: 'Garnir', texte: 'Des cartouches de chasse, pour le fusil à pompe.' },
  balles: { nom: 'Balles de carabine', pile: 90, calibre: 'balles', verbe: 'Garnir', texte: 'Longues et lourdes, pour la carabine.' },
  carreaux: { nom: 'Carreaux', pile: 30, calibre: 'carreaux', verbe: 'Garnir', texte: 'Des traits courts et raides, pour l’arbalète.' },
  // les armes trouvées ne passent pas par le sac (arme : laquelle)
  ...Object.fromEntries(Object.entries(ARMES).filter(([k]) => k !== 'pistolet').map(([k, F]) => [k, { nom: F.nom, pile: 1, arme: k, verbe: 'Examiner', texte: '' }]))
};
const cleDe = q => `${q.objet}|${q.x.toFixed(1)}|${q.z.toFixed(1)}|${q.y.toFixed(1)}`;
/** Butin de la ferme, repère de la maison : [u, hauteur du dessus qui le porte, v, objet, quantité]. */
const FERME = [
  [2.45, 1.30, -1.55, 'bandage', 1], [-2.45, 1.10, -1.90, 'cle', 1], [-2.30, 0.55, -5.15, 'eau', 1], [1.40, 0.55, -4.30, 'batterie', 1], [3.60, 0.55, -4.20, 'munitions', 12], [-4.75, 0.47, -3.20, 'essence', 1], [0.15, 0.55, -2.30, 'argent', 15],
  // armes, munitions et ferraille à trouver : la maison et ses abords, puis le bunker, du premier niveau au dernier
  [0.75, 0.55, -2.30, 'carabine', 1], [1.15, 0.55, -2.30, 'balles', 10], [4.90, 0.0, -1.20, 'arbalete', 1], [4.70, 0.0, -2.90, 'carreaux', 4], [-5.40, 0.0, -2.00, 'ferraille', 6], [3.20, 0.0, 1.10, 'ferraille', 5],
  [-13.00, -3.45, -3.30, 'pompe', 1], [-11.40, -3.45, -3.30, 'chevrotine', 12], [-6.60, -3.45, -3.80, 'ferraille', 8], [-6.20, -6.65, -3.60, 'ferraille', 10], [-9.20, -6.65, -6.00, 'chevrotine', 6], [-8.60, -11.70, -2.10, 'mitraillette', 1], [-7.80, -11.70, -2.10, 'balles', 8],
  [-6.75, -2.70, -5.45, 'bandage', 2], [-13.38, -2.66, -5.60, 'munitions', 24], [-12.10, -3.45, -3.20, 'conserve', 2], [-5.50, -3.45, -3.75, 'eau', 2], [-4.00, -5.74, -4.00, 'batterie', 1], [-12.50, -6.65, -3.70, 'conserve', 3], [-9.90, -6.65, -6.00, 'munitions', 24], [-5.20, -6.65, -3.60, 'essence', 1], [-6.50, -11.20, -2.90, 'cle', 1], [-8.30, -11.20, -0.90, 'argent', 60]];
/** Butin de la ville, repère monde : au carrefour et au rez-de-chaussée du Sirocco. */
const VILLE = [
  [310.5, 0.15, -49.8, 'bandage', 1], [318, 0.04, -34.5, 'conserve', 1], [327, 0.01, -31.5, 'munitions', 12], [338, -0.03, -36, 'essence', 1], [352, 0.15, -31.4, 'eau', 1], [324, 0.03, -20, 'argent', 20],
  [300, 0.17, -12.5, 'bandage', 1], [312.5, 0.17, -7.5, 'conserve', 2], [297.5, 0.17, -17.5, 'eau', 1], [315, 0.17, -25, 'batterie', 1], [305, 0.17, -22.5, 'argent', 45], [312.5, 0.17, -22.5, 'cle', 1], [300, 0.17, -22.5, 'munitions', 24],
  // armes : l’arbalète au carrefour, le fusil à pompe, la carabine et la mitraillette au rez-de-chaussée du Sirocco
  [311.6, 0.15, -49.8, 'arbalete', 1], [312.4, 0.15, -49.8, 'carreaux', 4], [312.5, 0.17, -9.0, 'pompe', 1], [311.6, 0.17, -9.0, 'chevrotine', 12], [315, 0.17, -23.4, 'carabine', 1], [315, 0.17, -22.4, 'balles', 10], [297.5, 0.17, -19.2, 'mitraillette', 1],
  [308.8, 0.15, -51.0, 'ferraille', 6], [327, 0.01, -33, 'ferraille', 8], [338, -0.03, -37.4, 'ferraille', 7], [300, 0.17, -10.8, 'ferraille', 8], [312.5, 0.17, -20.8, 'ferraille', 9], [352, 0.15, -33, 'chevrotine', 6]];
export const ICONES = {
  cabane: '<path d="M4 11h16v10H4z" fill="#a47c4c"/><path d="M2 12l10-9 10 9z" fill="#8a4630"/><path d="M7 14h4v7H7z" fill="#593a26"/><path d="M14 14h4v3h-4z" fill="#cfd9b4"/>',
  maison: '<path d="M2 11h20v10H2z" fill="#a47c4c"/><path d="M1 12l5-7h12l5 7z" fill="#8a4630"/><path d="M10 14h4v7h-4z" fill="#593a26"/><path d="M4 14h4v3H4zM16 14h4v3h-4z" fill="#cfd9b4"/>',
  etage: '<path d="M4 8h16v14H4z" fill="#a47c4c"/><path d="M2 9l10-8 10 8z" fill="#8a4630"/><path d="M10 16h4v6h-4z" fill="#593a26"/><path d="M6 11h4v3H6zM14 11h4v3h-4zM6 16h3v3H6zM15 16h3v3h-3z" fill="#cfd9b4"/>',
  bunker: '<path d="M1 21l4-8h14l4 8z" fill="#6a4a2c"/><path d="M5 8h14v13H5z" fill="#8f8c84"/><path d="M4 6h16v3H4z" fill="#6c6a64"/><path d="M10 13h5v8h-5z" fill="#465052"/><path d="M6 12h3v1.5H6z" fill="#1a1a18"/>',
  fortin: '<path d="M0 21l3-8h18l3 8z" fill="#6a4a2c"/><path d="M3 8h18v13H3z" fill="#8f8c84"/><path d="M2 6h20v3H2z" fill="#6c6a64"/><path d="M10 13h4v8h-4z" fill="#465052"/><path d="M5 12h3v1.5H5zM16 12h3v1.5h-3z" fill="#1a1a18"/>',
  bandage: '<circle cx="12" cy="12" r="9" fill="#e9e4d6"/><path d="M10 6h4v4h4v4h-4v4h-4v-4H6v-4h4z" fill="#b3261e"/>',
  conserve: '<rect x="6" y="4" width="12" height="16" rx="2" fill="#a9a9a4"/><rect x="6" y="8" width="12" height="8" fill="#b4542c"/>',
  eau: '<path d="M10 2h4v4l2 3v11a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V9l2-3z" fill="#6fa8c9"/><path d="M8 12h8v5H8z" fill="#e9e4d6"/>',
  munitions: '<path d="M5 9q2-7 4 0v12H5zM10 9q2-7 4 0v12h-4zM15 9q2-7 4 0v12h-4z" fill="#c89a46"/>',
  essence: '<path d="M5 7l4-4h8l2 3v15H5z" fill="#a8301f"/><path d="M8 10l8 8M16 10l-8 8" stroke="#5c150d" stroke-width="1.6"/>',
  batterie: '<rect x="3" y="7" width="18" height="13" rx="1" fill="#3a3a38"/><path d="M6 4h3v3H6zM15 4h3v3h-3z" fill="#b9b6ad"/><rect x="3" y="11" width="18" height="4" fill="#d6a526"/>',
  cle: '<circle cx="7" cy="12" r="4.5" fill="none" stroke="#d6a94a" stroke-width="2.6"/><path d="M11 10.8h11v2.4h-2v4h-2.4v-4H16v3h-2.4v-3H11z" fill="#d6a94a"/>',
  argent: '<rect x="2" y="6" width="20" height="12" rx="1" fill="#6f8f5a"/><circle cx="12" cy="12" r="3.5" fill="#cfd9b4"/>',
  planches: '<path d="M3 5h18v4H3zM3 10h18v4H3zM3 15h18v4H3z" fill="#a47c4c"/><path d="M5 6h2v2H5zM17 11h2v2h-2zM5 16h2v2H5z" fill="#34302a"/>',
  bois: '<path d="M5 5h12v6H5zM7 13h12v6H7z" fill="#6b4a2c"/><ellipse cx="17" cy="8" rx="2.6" ry="3" fill="#d0a468"/><ellipse cx="19" cy="16" rx="2.6" ry="3" fill="#d0a468"/><circle cx="17" cy="8" r="1" fill="#8a6234"/><circle cx="19" cy="16" r="1" fill="#8a6234"/>',
  terre: '<path d="M2 20q4-13 10-13t10 13z" fill="#6a4527"/><path d="M8 14h2v2H8zM13 11h2v2h-2zM15 16h2v2h-2z" fill="#3d2716"/>',
  ferraille: '<path d="M3 17l5-9 5 3-2 8zM13 6l8 2-2 11-6-3z" fill="#8e8d86"/><circle cx="9" cy="14" r="2" fill="#3a3a38"/><circle cx="17" cy="11" r="2" fill="#8a4a24"/>',
  chevrotine: '<path d="M5 5h4v11H5zM10 5h4v11h-4zM15 5h4v11h-4z" fill="#a8301f"/><path d="M5 16h4v4H5zM10 16h4v4h-4zM15 16h4v4h-4z" fill="#c89a46"/>',
  balles: '<path d="M6 8l2-6 2 6v13H6zM14 8l2-6 2 6v13h-4z" fill="#c89a46"/>',
  pierre: '<path d="M3 19l2-7 6-2 4 4 0 5z" fill="#8f8a80"/><path d="M12 11l4-5 5 3 1 8-6 1z" fill="#6d6961"/>',
  repas: '<path d="M4 11h16q-1 9-8 9t-8-9z" fill="#b9b6ad"/><ellipse cx="12" cy="11" rx="8" ry="2.4" fill="#b4542c"/><path d="M9 7q-2-2 0-4M14 7q-2-2 0-4" fill="none" stroke="#e9e4d6" stroke-width="1.4"/>',
  carreaux: '<path d="M5 20L17 6M9 21L20 9" stroke="#a47c4c" stroke-width="2" fill="none"/><path d="M15 4l5-2-2 5zM18 7l4-2-2 5z" fill="#b9b6ad"/><path d="M3 18l4 0-1 4zM7 19l4 0-1 4z" fill="#a8301f"/>',
  pompe: '<path d="M1 17l3-6 5-1 1-2h13v3H13v2h-3l-1 3-2-1v-2l-3 1-1 3z" fill="#a47c4c"/><path d="M10 8h13v3H10z" fill="#8e8d86"/><path d="M13 11h6v2.4h-6z" fill="#6b4a2c"/>',
  carabine: '<path d="M1 18l3-6 6-1h8v2h-7l-2 4-2-1v-2l-3 1-1 3z" fill="#a47c4c"/><path d="M10 11h13v1.6H10z" fill="#8e8d86"/><path d="M8 7h9v2.6H8zM10 9h1.6v2H10zM14 9h1.6v2H14z" fill="#b9b6ad"/>',
  mitraillette: '<path d="M6 8h13v5H6zM19 9.5h4v2h-4z" fill="#8e8d86"/><path d="M12 13h3v8h-3zM6 13h4l-2 6H5z" fill="#b9b6ad"/><path d="M1 8h5v1.5H2.5v3H6V14H1z" fill="#8e8d86"/>',
  arbalete: '<path d="M1 14l4-3h13v3H8l-2 4-3-1 1-3z" fill="#a47c4c"/><path d="M17 3q5 9 0 19" fill="none" stroke="#8e8d86" stroke-width="2.4"/><path d="M17 3L9 12l8 10" fill="none" stroke="#e9e4d6" stroke-width="1"/><path d="M8 11h15v1.4H8z" fill="#b9b6ad"/>',
  hache: '<path d="M6 21L15 8l2 1.4L8.4 22z" fill="#a47c4c"/><path d="M12 5l5-3q5 2 5 8l-4-1-2 2-5-3.6z" fill="#b9b6ad"/>',
  pelle: '<path d="M4 2h6v2H8v11H6V4H4z" fill="#a47c4c"/><path d="M3 14h8v4q-1 4-4 5-3-1-4-5z" fill="#b9b6ad"/>'
};

/** Petits modèles faits main, la base posée à y = 0 : { objet: [[géométrie, matière]] }. */
function formes(M) {
  const mat = (c, o = {}) => M.simple(c, { roughness: 0.55, emissive: c, emissiveIntensity: 0.16, ...o }), blanc = mat(0xcfc9b8, { roughness: 0.9 }), rouge = mat(0x8a1c14), metal = mat(0x8e8d86, { metalness: 0.75, roughness: 0.35 }), noir = mat(0x1a1a18), laiton = mat(0xb08a3a, { metalness: 0.8, roughness: 0.32 }), ocre = mat(0xb07a1c), olive = mat(0x3f4526), bleu = mat(0x2f6d94, { roughness: 0.2 }), vert = mat(0x49683a, { roughness: 0.85 });
  const B = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), C = (r0, r1, h, x = 0, y = 0, z = 0, n = 14) => new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y, z), F = {};
  F.bandage = [[C(0.062, 0.062, 0.075, 0, 0.0375), blanc], [B(0.075, 0.006, 0.022, 0, 0.078), rouge], [B(0.022, 0.006, 0.075, 0, 0.078), rouge], [B(0.07, 0.008, 0.05, 0.07, 0.004, 0.02), blanc]];
  F.conserve = [[C(0.052, 0.052, 0.125, 0, 0.0625), metal], [C(0.054, 0.054, 0.075, 0, 0.062), rouge], [C(0.046, 0.046, 0.006, 0, 0.128), metal]];
  F.eau = [[new THREE.LatheGeometry([[0, 0], [0.046, 0], [0.048, 0.02], [0.048, 0.17], [0.018, 0.225], [0.017, 0.25], [0, 0.25]].map(p => new THREE.Vector2(...p)), 16), bleu], [C(0.050, 0.050, 0.06, 0, 0.10), blanc], [C(0.022, 0.022, 0.022, 0, 0.259), blanc]];
  F.ferraille = [[B(0.2, 0.03, 0.14, 0, 0.015), metal], [B(0.12, 0.025, 0.18, 0.04, 0.045), noir], [C(0.018, 0.018, 0.22, -0.05, 0.075), metal]];
  F.chevrotine = [[B(0.15, 0.07, 0.1, 0, 0.035), rouge], [B(0.152, 0.018, 0.102, 0, 0.05), laiton]];
  F.balles = [[B(0.16, 0.09, 0.08, 0, 0.045), olive], [B(0.162, 0.018, 0.082, 0, 0.065), laiton]];
  F.munitions = [[B(0.17, 0.075, 0.105, 0, 0.0375), olive], [B(0.172, 0.016, 0.107, 0, 0.05), ocre], ...[-0.06, -0.03, 0, 0.03, 0.06].map(x => [C(0.004, 0.011, 0.045, x, 0.097, 0, 10), laiton])];
  F.essence = [[B(0.23, 0.27, 0.12, 0, 0.135), rouge], [B(0.13, 0.025, 0.03, -0.02, 0.31), rouge], [B(0.025, 0.04, 0.03, -0.075, 0.285), rouge], [B(0.025, 0.04, 0.03, 0.035, 0.285), rouge], [C(0.022, 0.022, 0.04, 0.085, 0.29), noir], [B(0.24, 0.014, 0.125, 0, 0.14), noir]];
  F.batterie = [[B(0.22, 0.14, 0.125, 0, 0.07), noir], [B(0.222, 0.035, 0.127, 0, 0.08), ocre], [C(0.015, 0.015, 0.03, -0.065, 0.155), metal], [C(0.015, 0.015, 0.03, 0.065, 0.155), rouge]];
  F.cle = [[new THREE.TorusGeometry(0.038, 0.011, 8, 20).rotateX(PI / 2).translate(-0.07, 0.012, 0), laiton], [B(0.125, 0.016, 0.018, 0.025, 0.012), laiton], [B(0.016, 0.016, 0.035, 0.08, 0.012, 0.022), laiton], [B(0.016, 0.016, 0.026, 0.045, 0.012, 0.018), laiton]];
  F.argent = [[B(0.16, 0.018, 0.08, 0, 0.009), vert], [B(0.16, 0.018, 0.08, 0.008, 0.027, 0.006).rotateY(0.14), vert], [B(0.032, 0.042, 0.088, 0, 0.022), blanc]];
  F.planches = [[B(0.46, 0.028, 0.09, 0, 0.014, -0.05), ocre], [B(0.44, 0.028, 0.09, 0.02, 0.014, 0.05), ocre], [B(0.45, 0.028, 0.09, -0.01, 0.043).rotateY(0.12), ocre], [B(0.012, 0.012, 0.012, -0.16, 0.062, 0.02), noir], [B(0.012, 0.012, 0.012, 0.15, 0.062, -0.02), noir]];
  const terre = mat(0x4a2e1a, { roughness: 1 }), roche = mat(0x77736a, { roughness: 0.9 }), ecorce = mat(0x3d2a1a, { roughness: 1 }), aubier = mat(0xb88a52, { roughness: 0.85 });
  const rondin = (y, z, r, l, a) => [[new THREE.CylinderGeometry(r, r, l, 11, 1, true).rotateZ(PI / 2).rotateY(a).translate(0, y, z), ecorce], [C(r * 0.96, r * 0.96, l - 0.004, 0, 0, 0, 11).rotateZ(PI / 2).rotateY(a).translate(0, y, z), aubier]];
  F.bois = [...rondin(0.075, -0.08, 0.075, 0.56, 0.04), ...rondin(0.075, 0.08, 0.07, 0.52, -0.05), ...rondin(0.2, 0, 0.065, 0.5, 0.12)];
  const bloc = (r, x, y, z, e = 0.7, d = 0) => new THREE.IcosahedronGeometry(r, d).scale(1, e, 0.9).translate(x, y, z);
  F.terre = [[new THREE.SphereGeometry(0.14, 12, 6, 0, PI * 2, 0, PI / 2).scale(1, 0.6, 1), terre], ...[[0.14, 0.05], [-0.1, 0.12], [0.02, -0.15]].map(([x, z]) => [bloc(0.035, x, 0.02, z), terre])];
  F.pierre = [[bloc(0.085, -0.03, 0.05, 0), roche], [bloc(0.06, 0.08, 0.035, 0.05), roche], [bloc(0.05, 0.03, 0.03, -0.09), roche]];
  F.repas = [[C(0.11, 0.075, 0.07, 0, 0.035, 0, 18), metal], [C(0.098, 0.098, 0.008, 0, 0.068, 0, 18), ocre], [B(0.012, 0.006, 0.17, 0.05, 0.078, 0.05), metal]];
  F.carreaux = [-0.03, 0, 0.03].flatMap((z, i) => [[C(0.005, 0.005, 0.30, 0, 0, 0, 8).rotateZ(PI / 2).rotateY((i - 1) * 0.06).translate(0, 0.012, z), aubier], [B(0.05, 0.004, 0.022, -0.125, 0.014, z), rouge], [C(0.001, 0.011, 0.04, 0, 0, 0, 8).rotateZ(-PI / 2).translate(0.165, 0.012, z + (i - 1) * -0.009), metal]]);
  // les armes, couchées sur le flanc (l’arbalète reste sur sa crosse, l’arc à plat)
  const teintes = {}; for (const nom in ARMES) { if (nom === 'pistolet') continue; const a = nom === 'arbalete'; F[nom] = pieces(nom).filter(([, , q]) => q !== 'decharge').map(([g, m]) => [a ? g.translate(0, 0.075, 0) : g.rotateX(-PI / 2).translate(0, 0.028, 0), teintes[m] ||= mat(TEINTES[m][0], { roughness: TEINTES[m][1], metalness: TEINTES[m][2], emissiveIntensity: 0.10 })]); }
  for (const k in F) { const lots = new Map(); for (const [g, m] of F[k]) { if (!lots.has(m)) lots.set(m, []); lots.get(m).push(g); } F[k] = [...lots].map(([m, g]) => [mergeGeometries(g.some(x => !x.index) ? g.map(x => x.index ? x.toNonIndexed() : x) : g), m]); }
  return F;
}
const etoile = () => toile(64, (g, n) => { const h = n / 2, q = g.createRadialGradient(h, h, 0, h, h, h * 0.35); q.addColorStop(0, 'rgba(255,250,225,1)'); q.addColorStop(1, 'rgba(255,215,130,0)'); g.fillStyle = q; g.fillRect(0, 0, n, n); g.fillStyle = 'rgba(255,240,200,.9)'; g.translate(h, h); for (let i = 0; i < 4; i++) { g.rotate(PI / 2); g.beginPath(); g.moveTo(-2, 0); g.lineTo(0, -h); g.lineTo(2, 0); g.fill(); } });

export class Inventaire {
  constructor({ jeu, scene, M, monde }) {
    // pris : ce qu’il reste des objets semés qu’on a entamés (0 = ramassé) ; boites : boîtes de munitions déjà vidées
    Object.assign(this, { jeu, scene, M, monde, objets: [], sac: Array(CASES).fill(null), ouvert: false, village: false, t: 0, tAvis: 0, pris: new Map(), boites: new Set() });
    this.formes = formes(M); this.matEclat = new THREE.SpriteMaterial({ map: etoile(), color: new THREE.Color(2.4, 2.0, 1.2), ...VOILE, blending: THREE.CustomBlending, blendDst: THREE.OneFactor });
    this.mettre('planches', 24); this.ajouter(FERME.map(([u, y, v, objet, n]) => { const [x, z] = deMaison(u, v); return { x, y, z, objet, n }; }));
    const p = $('sac'), choisir = e => e.target.closest?.('button[data-i]'); p.onclick = e => { const b = choisir(e); if (b) this[b.dataset.a](+b.dataset.i); else if (e.target === p) this.fermer(); }; p.oncontextmenu = e => { e.preventDefault(); const b = choisir(e); if (b) this.jeter(+b.dataset.i); };
    document.addEventListener('pointerlockchange', () => { if (this.ouvert && document.pointerLockElement) document.exitPointerLock(); });
  }
  /** objets : [{ x, y, z, objet, n }] en repère monde. Munitions : n jusqu'à 5 compte des boîtes de 12, au-delà des cartouches. */
  semer(objets = []) {
    const ext = objets.map(q => q.objet === 'munitions' && (q.n || 1) <= 5 ? { ...q, n: (q.n || 1) * 12 } : q);
    if (!this.village) { this.village = true; ext.push(...VILLE.map(([x, y, z, objet, n]) => ({ x, y, z, objet, n }))); } this.ajouter(ext, 'semis');
  }
  /** mode : 'semis' (posé par le décor, ne revient pas une fois pris), 'garde' (sauvegardé tel quel) ou 'passager' (son module s’en charge).
      Par défaut : semis avant le début de la partie, gardé ensuite. delai : secondes avant d’apparaître. */
  ajouter(objets, mode = this.jeu.sauvegarde?.prete ? 'garde' : 'semis') {
    for (const q of objets) {
      if (!OBJETS[q.objet]) { console.warn('objet inconnu : ' + q.objet); continue; }
      const cle = mode === 'semis' ? cleDe(q) : null, reste = cle ? this.pris.get(cle) : undefined; if (reste === 0) continue;
      const y = Math.max(q.y, this.monde.sol(q.x, q.z, q.y + 0.3)), o = new THREE.Group(), modele = new THREE.Group(), eclat = new THREE.Sprite(this.matEclat); for (const [g, m] of this.formes[q.objet]) { const x = new THREE.Mesh(g, m); x.receiveShadow = true; modele.add(x); }
      const it = { type: 'objet', cle, garde: mode === 'garde', delai: q.delai || 0, objet: q.objet, n: reste ?? (q.n || 1), x: q.x, y, z: q.z, o, eclat, phase: Math.random() * 9, pris: false, get libelle() { const d = OBJETS[this.objet]; return 'Prendre : ' + d.nom + (d.unite ? ` (${this.n}${d.unite})` : this.n > 1 ? ' × ' + this.n : ''); }, utiliser: () => this.prendre(it) };
      modele.rotation.y = it.phase * 1.7; modele.scale.setScalar(1.15); eclat.position.y = q.objet === 'essence' ? 0.42 : q.objet === 'eau' ? 0.34 : 0.19; eclat.scale.setScalar(0); o.add(modele, eclat); o.position.set(it.x, y, it.z); o.name = 'butin'; o.visible = false; this.scene.add(o); this.objets.push(it);
    }
  }
  // ------------------------------------------------------------------ ramassage
  /** Vrai si rien ne sépare la poitrine du personnage de l'objet. */
  vu(j, it) { const a = V(j.x, j.y + 1.3, j.z), d = V(it.x, it.y + 0.1, it.z).sub(a), l = d.length(); return !this.monde.rayon(a, d.divideScalar(l), l - 0.1); }
  /** L'objet le mieux placé devant le personnage, s'il bat la note m : [objet, note] ou null. */
  chercher(j, fx, fz, m) {
    let b = null; for (const it of this.objets) { const dx = it.x - j.x, dz = it.z - j.z, h = it.y - j.y; if (it.delai > 0 || Math.abs(dx) > 1.7 || Math.abs(dz) > 1.7 || h < -0.6 || h > 1.75) continue; const d = Math.hypot(dx, dz); if (d > 1.7) continue; const c = d > 0.01 ? (dx * fx + dz * fz) / d : 1; if (c < 0.15 && d > 0.6) continue; const s = d - c * 0.9; if (s >= m || !this.vu(j, it)) continue; m = s; b = it; }
    return b && [b, m];
  }
  /** Range n unités dans le sac ; renvoie la quantité qui a trouvé place. */
  mettre(objet, n) {
    const max = OBJETS[objet].pile; let reste = n; for (const s of this.sac) if (s?.objet === objet && reste > 0) { const k = Math.min(reste, max - s.n); s.n += k; reste -= k; }
    for (let i = 0; i < CASES && reste > 0; i++) if (!this.sac[i]) { const k = Math.min(reste, max); this.sac[i] = { objet, n: k }; reste -= k; } return n - reste;
  }
  compter(objet) { return this.sac.reduce((n, s) => n + (s?.objet === objet ? s.n : 0), 0); }
  /** Ôte n unités, en commençant par les dernières cases. */
  retirer(objet, n) { for (let i = CASES - 1; i >= 0 && n > 0; i--) { const s = this.sac[i]; if (s?.objet !== objet) continue; const k = Math.min(n, s.n); s.n -= k; n -= k; if (!s.n) this.sac[i] = null; } }
  prendre(it) {
    if (it.pris) return; const d = OBJETS[it.objet]; if (d.arme) { if (it.cle) this.pris.set(it.cle, 0); this.oter(it); return this.jeu.arme.obtenir(d.arme); } const k = this.mettre(it.objet, it.n); if (!k) { this.jeu.son.jouer('vide'); return this.avis('Le sac est plein'); } it.n -= k; if (it.cle) this.pris.set(it.cle, it.n); this.jeu.son.jouer(it.objet === 'munitions' ? 'munitions' : 'chargeur');
    this.avis(`+ ${k}${d.unite || ' ×'} ${d.unite ? '' : d.nom}${it.n ? ' (le sac est plein)' : ''}`.trim()); if (!it.n) this.oter(it);
  }
  oter(it) { it.pris = true; this.scene.remove(it.o); this.objets.splice(this.objets.indexOf(it), 1); }
  // ------------------------------------------------------------------ sauvegarde
  etat() { return { sac: this.sac, pris: [...this.pris], laches: this.objets.filter(o => o.garde).map(({ x, y, z, objet, n }) => ({ x, y, z, objet, n })), boites: [...this.boites] }; }
  restaurer(e) {
    this.sac = Array.from({ length: CASES }, (_, i) => OBJETS[e.sac?.[i]?.objet] ? { ...e.sac[i] } : null); this.pris = new Map(e.pris); this.boites = new Set(e.boites);
    for (const it of [...this.objets]) { const reste = it.cle ? this.pris.get(it.cle) : undefined; if (reste === 0 || it.garde) this.oter(it); else if (reste != null) it.n = reste; }
    this.ajouter(e.laches || [], 'garde');
  }
  // ------------------------------------------------------------------ sac
  utiliser(i) {
    const s = this.sac[i]; if (!s) return; const d = OBJETS[s.objet], j = this.jeu;
    if (d.soin) { if ((j.vie ?? 1) >= 0.995) return this.avis('Tu n’es pas blessé'); j.vie = Math.min(1, (j.vie ?? 1) + d.soin); s.n--; j.son.jouer('chargeur'); this.avis(`${d.nom} : santé à ${Math.round(j.vie * 100)} %`); }
    else if (s.objet === 'munitions') { j.arme.garnir('munitions', s.n); this.avis(`+ ${s.n} cartouches dans la réserve (${j.arme.res.munitions})`); s.n = 0; j.son.jouer('munitions'); } else if (d.calibre) { j.arme.garnir(d.calibre, s.n); this.avis(`+ ${s.n} ${d.nom.toLowerCase()} dans la réserve (${j.arme.res[d.calibre]})`); s.n = 0; j.son.jouer('munitions'); } else if (s.objet === 'planches' && j.barricades) { this.fermer(); j.barricades.ouvrir(); return; } else return this.avis(d.texte);
    if (s.n <= 0) this.sac[i] = null; this.dessiner();
  }
  /** Repose une case entière aux pieds du personnage. */
  jeter(i) {
    const s = this.sac[i], j = this.jeu; if (!s) return; if (j.mode !== 'pied') return this.avis('Descends d’abord du pick-up'); const p = { x: j.x + Math.sin(j.cy) * 0.7, z: j.z + Math.cos(j.cy) * 0.7 }; this.monde.pousser(p, 0.18, j.y + 0.2, j.y + 1.5); let y = this.monde.sol(p.x, p.z, j.y);
    if (y < j.y - 0.6 || !this.vu(j, { x: p.x, y, z: p.z })) { p.x = j.x; p.z = j.z; y = j.y; } this.ajouter([{ x: p.x, y, z: p.z, objet: s.objet, n: s.n }]); this.sac[i] = null; j.son.jouer('douille'); this.dessiner();
  }
  ouvrir() {
    const j = this.jeu; if (this.ouvert || j.transition || (j.mode !== 'pied' && j.mode !== 'volant')) return; this.ouvert = true; j.T.clear(); j.arme.vise = false; j.verrou = false; document.exitPointerLock?.(); this.dessiner(); $('sac').hidden = false;
  }
  fermer(reprendre = true) { if (!this.ouvert) return; this.ouvert = false; $('sac').hidden = true; if (reprendre) this.jeu.verrouiller(); }
  basculer() { if (this.ouvert) this.fermer(); else this.ouvrir(); }
  dessiner() {
    if (!$('sac')) return; $('sac-place').textContent = `${this.sac.filter(Boolean).length} / ${CASES} cases`; $('sac-cases').innerHTML = this.sac.map((s, i) => { const t = (i + 1) % 10; if (!s) return `<li class="vide"><kbd>${t}</kbd></li>`; const d = OBJETS[s.objet]; return `<li><kbd>${t}</kbd><b>${d.unite ? s.n + d.unite : '× ' + s.n}</b><svg viewBox="0 0 24 24">${ICONES[s.objet]}</svg><strong>${d.nom}</strong><p>${d.texte}</p><div><button data-a="utiliser" data-i="${i}">${d.verbe}</button><button data-a="jeter" data-i="${i}">Jeter</button></div></li>`; }).join('');
  }
  avis(texte) { const e = $('avis'); e.textContent = texte; e.hidden = false; this.tAvis = Math.max(2.2, texte.length * 0.06); }
  /** Chaque image : éclats, objets lointains cachés, jauge de santé. */
  maj(dt) {
    const j = this.jeu; this.t += dt; if (this.tAvis > 0 && (this.tAvis -= dt) <= 0) $('avis').hidden = true; if (this.ouvert) { const v = Math.round((j.vie ?? 1) * 100); $('sac-sante').textContent = v + ' %'; $('sac-jauge').style.width = v + '%'; }
    for (const b of j.arme.boites) { b.cle ??= cleDe({ objet: 'boite', ...b }); if (b.pris) this.boites.add(b.cle); else if (this.boites.has(b.cle)) { b.pris = true; b.o.visible = false; } }
    for (const it of this.objets) { if (it.delai > 0) { it.delai -= dt; it.o.visible = false; continue; } const dy = Math.abs(it.y - j.y), v = it.o.visible = dy < (it.y < -1 || j.y < -1 ? 2.6 : 12) && (it.x - j.x) ** 2 + (it.z - j.z) ** 2 < 900; if (v) it.eclat.scale.setScalar(0.02 + 0.17 * Math.max(0, Math.sin(this.t * 2.1 + it.phase)) ** 14); }
  }
}
