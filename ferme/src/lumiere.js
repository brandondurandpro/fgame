// Lumière précalculée : visibilité du ciel, lampes et rebonds rangés dans des textures 3D (voir cuisson.js pour le calcul).
import * as THREE from 'three';
import { G } from './matieres.js';
import { TOUR } from './plan.js';

/** Grilles : la maison et le bunker partagent la même texture, l'un derrière l'autre en profondeur. */
export const GRILLE = { L: 96, H: 56, maison: { P: 76, min: [-7.7, -0.45, -7.3], t: [13.4, 7.7, 10.9] }, bunker: { P: 46, min: [-14.2, -11.9, -7.6], t: [17.6, 12.5, 8.4] }, camion: { L: 44, H: 36, P: 80, min: [-1.7, -0.35, -3.1], t: [3.4, 2.8, 6.2] } };
/** Immeuble visitable de la ville : sa propre grille, mise à la place de la maison quand on est en ville. */
export const GRILLE_TOUR = { L: 96, H: 128, P: 112, min: [-1.2, -0.3, -1.2], t: [22.4, 26.5, 26.4] };
const P = GRILLE.maison.P + GRILLE.bunker.P;

const tex = (d, L, H, Pr, rgb9) => { const t = new THREE.Data3DTexture(rgb9 ? new Uint32Array(d.buffer, d.byteOffset, d.byteLength / 4) : d, L, H, Pr); if (rgb9) { t.format = THREE.RGBFormat; t.type = THREE.UnsignedInt5999Type; } t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 4; t.needsUpdate = true; return t; };
async function lire(nom) { const r = await fetch(new URL(`../lumiere/${nom}.gz`, import.meta.url)); if (!r.ok) throw new Error(nom + ' : ' + r.status); const d = new Uint8Array(await r.arrayBuffer()); if (d[0] !== 0x1f || d[1] !== 0x8b) return d; /* déjà décompressé par le serveur */ return new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }

const chez = { rep: null, ville: false, k: 0, V: null, T: null }, REP_TOUR = new THREE.Matrix4().makeTranslation(-TOUR.x, 0, -TOUR.z);
/** Bascule les volumes entre la cour et l'immeuble de la ville. */
export function lumiereVille(v) {
  if (v === chez.ville) return; chez.ville = v; const g = v ? GRILLE_TOUR : GRILLE.maison; G.gRep.value.copy(v ? REP_TOUR : chez.rep); G.gVmin.value.set(...g.min); G.gVinv.value.set(...g.t.map(x => 1 / x)); if (v) G.gVz.value.set(1, 0, 0, 0.5 / GRILLE_TOUR.P); else G.gVz.value.set(GRILLE.maison.P / P, 0, 0, 0.5 / P); poser();
}
function poser() { const { V, T, ville, k } = chez; if (ville) { if (T) { G.gVolA.value = T.A; G.gVolB.value = T.B; G.gVolC.value = T.C; } G.gVolOn.value = T ? 1 : 0; } else if (V) { G.gVolA.value = V.A; G.gVolB.value = V.B[k]; G.gVolC.value = V.C[k]; G.gVolOn.value = 1; } }
export function installerTour(d) { const { L, H, P } = GRILLE_TOUR; chez.T = { A: tex(d.A, L, H, P), B: tex(d.B, L, H, P, true), C: tex(d.C, L, H, P) }; if (chez.ville) poser(); }
export async function chargerTour() { const r = await Promise.all(['tourA', 'tourB', 'tourC'].map(lire)); installerTour({ A: r[0], B: r[1], C: r[2] }); }

export function placerGrilles(maison) {
  maison.updateMatrixWorld(true); G.gRep.value.copy(maison.matrixWorld).invert(); const v = (u, a, inv) => u.value.set(...(inv ? a.map(x => 1 / x) : a)); v(G.gVmin, GRILLE.maison.min); v(G.gVinv, GRILLE.maison.t, true); v(G.gWmin, GRILLE.bunker.min); v(G.gWinv, GRILLE.bunker.t, true); v(G.gCamMin, GRILLE.camion.min); v(G.gCamInv, GRILLE.camion.t, true); G.gVz.value.set(GRILLE.maison.P / P, 0, 0, 0.5 / P); chez.rep = G.gRep.value.clone();
}
const N3 = new THREE.Matrix3();
/** À appeler quand le pick-up bouge. */
export function suivreCamion(camion) { G.gRepCam.value.copy(camion.matrixWorld).invert(); G.gCamN.value.copy(N3.setFromMatrix4(G.gRepCam.value)); }

/** Pose les données dans les uniformes. d : { A, B0, C0, B1, C1, camion } ; 0 = secteur coupé, 1 = groupe électrogène en marche. */
export function installer(d) {
  const { L, H } = GRILLE, K = GRILLE.camion, V = { A: tex(d.A, L, H, P), B: [tex(d.B0, L, H, P, true), tex(d.B1, L, H, P, true)], C: [tex(d.C0, L, H, P), tex(d.C1, L, H, P)] };
  chez.V = V; G.gVolCam.value = tex(d.camion, K.L, K.H, K.P); const courant = k => { chez.k = k; poser(); }; courant(0); return { courant };
}
export async function chargerLumiere() { const noms = ['A', 'B0', 'C0', 'B1', 'C1', 'camion'], r = await Promise.all(noms.map(lire)); return installer(Object.fromEntries(noms.map((n, i) => [n, r[i]]))); }
