// La traversée : enchaîne voile, chargement de la planète, déplacement du personnage et libération de la précédente.
// Banc d'essai complet et exemple d'emploi : banc.js (cite/mondes.html).
//
// Pour la tour : l'anneau mesure 6,3 m de haut sur une estrade de 9,8 m de large (rayon 3,2 ; tout suit `rayon`),
// le pupitre est à (3,55 ; 4,55) × rayon / 3,2 du centre, repère de l'anneau. Hors de Néréide (v.lieu !== 'nereide'),
// ne pas appeler l'ascenseur, interieur.actualiser ni l'ombre de contact. La caméra doit voir à 600 m au moins.
//
//   const relais = creerRelais(monde)                  (physique.js) puis creerJoueur(scene, relais)
//   const anneau = creerAnneau({ scene, position, cap, destinations: destinationsDepuis('nereide') })
//   const v = creerVoyage({ renderer, q, joueur, relais, oeil, surArrivee: ({ yaw, pitch }) => …,
//                           origine: { scene, monde: anneau.envelopper(monde), anneau, exposition: 0.8 } })
//   Chaque image : si !v.fige, joueur.avancer(dt, commandes, yaw) ; joueur.cadrer(oeil, yaw, pitch) ;
//                  v.actualiser(dt) ; si !v.rendre(oeil) : rendre sa propre scène ; v.dessinerVoile().
//   Touches : v.touche(code) → true si consommée ; v.invite() → texte d'interaction ; v.lieu ; v.planete (ou null).
//   v.allerImmediat(id) après chargerPlanete(id) ·
//   await v.aller(id)  (sans effet de voile : 'nereide', 'akhra', 'vyrn', 'oumbe') · v.dispose()
import { creerVoile } from './passage.js';
import { ORIGINE, chargerPlanete, creerPlaneteSync } from './planetes/index.js';

export function creerVoyage({ renderer, q = 'high', joueur, relais, oeil, origine, surArrivee }) {
  const voile = creerVoile();
  let planete = null, phase = null, force = 0, t = 0, teinte = ORIGINE.teinte, attente = null;
  relais.actuel = origine.monde;
  const courant = () => planete ?? origine;

  const construire = id => id === ORIGINE.id ? null : creerPlaneteSync(id, { renderer, q });
  function basculer(id, neuve = construire(id)) {
    const ancienne = planete;
    planete = neuve;
    const lieu = courant();
    lieu.scene.add(joueur.corps);            // le personnage quitte l'ancienne scène avant qu'elle soit libérée
    lieu.anneau.reinitialiser();
    relais.actuel = lieu.monde;
    const a = planete ? planete.arrivee : origine.anneau.arrivee;
    joueur.placer(a.x, a.y, a.z, a.yaw + Math.PI);
    ancienne?.dispose();
    planete?.actualiser(0, joueur.pos, oeil);
    surArrivee?.({ yaw: a.yaw, pitch: -0.04, lieu: id });
  }
  async function aller(id) {
    if (id !== ORIGINE.id) await chargerPlanete(id);
    basculer(id);
  }

  function actualiser(dt) {
    t += dt;
    const res = courant().anneau.actualiser(dt, phase ? null : joueur.pos);
    planete?.actualiser(dt, joueur.pos, oeil);
    if (res && !phase) { phase = 'depart'; force = 0; attente = res.destination.id; teinte = res.destination.teinte; }
    if (phase === 'depart') {
      force += dt / 0.4;
      if (force >= 1) {
        force = 1; phase = 'charge';
        // une image avec le voile plein s'affiche avant la construction de la planète
        Promise.resolve(attente === ORIGINE.id || chargerPlanete(attente)).then(() => new Promise(r => setTimeout(r, 40)))
          .then(async () => {
            const p = construire(attente);
            if (p) await renderer.compileAsync(p.scene, oeil);          // les nuanceurs se préparent sans figer l'image
            basculer(attente, p); phase = 'arrivee'; force = 1.35;
          })
          .catch(e => { console.error(e); phase = 'arrivee'; force = 1; });
      }
    } else if (phase === 'arrivee') { force -= Math.min(dt, 1 / 30) / 0.9; if (force <= 0) { force = 0; phase = null; } }
  }

  return {
    actualiser, aller,
    allerImmediat: id => basculer(id),        // si le module de la planète est déjà chargé (chargerPlanete)
    get lieu() { return planete?.id ?? ORIGINE.id; },
    get planete() { return planete; },
    get scene() { return courant().scene; },
    get anneau() { return courant().anneau; },
    get fige() { return phase !== null && !(phase === 'arrivee' && force < 0.4); },
    get enTransit() { return phase !== null; },
    rendre(camera) {
      if (!planete) return false;
      renderer.toneMappingExposure = planete.exposition;
      if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
      renderer.render(planete.scene, camera);
      return true;
    },
    dessinerVoile() { voile.dessiner(renderer, force, t, teinte); },
    touche: code => phase ? code === 'KeyE' : courant().anneau.touche(code, joueur.pos),
    invite: () => phase ? '' : courant().anneau.invite(joueur.pos),
    dispose() { origine.scene.add(joueur.corps); relais.actuel = origine.monde; planete?.dispose(); planete = null; voile.dispose(); },
  };
}
