// Le carnet des destinations. Le code d'une planète n'est chargé qu'au premier voyage.
//
//   await chargerPlanete(id)                       charge le module (sans rien construire)
//   const p = await creerPlanete(id, { renderer, q, aniso })     (ou creerPlaneteSync après chargement)
//     p.scene        sa scène, ciel et lumières compris, avec son anneau de retour p.anneau
//     p.monde        physique pour creerJoueur (sol, plafond, pousser, plein ; estrade et anneau compris)
//     p.arrivee      { x, y, z, yaw } : où poser le voyageur
//     p.exposition   renderer.toneMappingExposure à employer
//     p.actualiser(dt, posPieds, camera)   anime ciel, particules, ombres (pas l'anneau : voir p.anneau.actualiser)
//     p.dispose()    libère toute la mémoire ; retirer d'abord le personnage de p.scene
import { assembler } from './commun.js';

export const ORIGINE = { id: 'nereide', nom: 'Néréide', teinte: 0x7fd8ff };
export const PLANETES = [
  { id: 'akhra', nom: 'Akhra, les sables jumeaux', teinte: 0xffb35c, charger: () => import('./desert.js') },
  { id: 'vyrn', nom: 'Vyrn, la nuit de givre', teinte: 0x6fffd8, charger: () => import('./glace.js') },
  { id: 'oumbe', nom: 'Oumbé, la forêt géante', teinte: 0xd58bff, charger: () => import('./jungle.js') },
];
export const destinationsDepuis = id => [ORIGINE, ...PLANETES].filter(p => p.id !== id).map(({ id, nom, teinte }) => ({ id, nom, teinte }));

const modules = new Map(), fiche = id => { const f = PLANETES.find(p => p.id === id); if (!f) throw new Error('planète inconnue ' + id); return f; };
export async function chargerPlanete(id) { if (!modules.has(id)) modules.set(id, await fiche(id).charger()); return modules.get(id); }
export function creerPlaneteSync(id, options) {
  if (!modules.has(id)) throw new Error('planète non chargée ' + id);
  return assembler(fiche(id), modules.get(id).decor, destinationsDepuis(id), options);
}
export async function creerPlanete(id, options) { await chargerPlanete(id); return creerPlaneteSync(id, options); }
