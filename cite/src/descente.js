// La liaison entre la tour, les abysses et le hangar : le voile, le chargement à la première visite seulement, puis
// l'échange de monde sous les pieds du personnage. Tout est bâti d'un coup (la carte des abysses, le vaisseau à l'air,
// les vaisseaux de la flotte) et gardé : les visites suivantes sont immédiates et la mémoire ne grossit plus. La carte
// n'est pas téléchargée tant qu'on reste dans la tour ; le hangar vu de la ville, lui, s'habille après le démarrage
// (hangar.habiller), et la première visite attend qu'il ait fini.
import { OCCLUSION } from './rendu.js';

const attendre = ms => new Promise(r => setTimeout(r, ms));
/** Deux images : ce qui précède est à l'écran avant qu'on n'occupe la page. */
const affichee = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r())));
const FONDU = 450;   // doit suivre la transition de #voile (index.html)

/**
 * tour : { scene, monde } de l'intérieur de la flèche ; voile : l'élément #voile (ses animations tournent sur le
 * compositeur : il reste vivant pendant que la carte se construit).
 * hangar : creerHangar() ; ville : { scene, camera, rendre(cam), volumes } pour envol.js.
 * surVue, surRemonter : voir creerAbysses ; surHangar() : le voyageur vient de quitter le siège au hangar ;
 * surEchec(erreur) : le trajet n'a pas pu se faire.
 */
export function creerDescente({ renderer, q, aniso, joueur, relais, oeil, rendu, tour, voile, hangar, ville, surVue, surRemonter, surHangar, surEchec }) {
  let module = null, carte = null, envol = null, lieu = null, phase = null, opaque = false, neuve = false;
  // dans la ville, le personnage ne doit pas se cuire dans les ombres, qui ne sont calculées qu'une fois
  const ombres = new Map();
  function porterOmbre(oui) {
    joueur.corps.traverse(o => { if (!o.isMesh) return; if (!ombres.has(o)) ombres.set(o, o.castShadow); o.castShadow = oui && ombres.get(o); });
  }

  /** La préparation de la première visite prend plusieurs secondes : on dit où elle en est. */
  const avancement = k => { voile.querySelector('small').textContent = k === null ? '' : `Première visite : préparation de la base et du hangar, ${Math.round(k * 100)} %`; };
  async function fermer(texte, sens) {
    voile.querySelector('b').textContent = texte; voile.dataset.sens = sens; avancement(null);
    voile.hidden = false; void voile.offsetWidth; voile.classList.add('plein');
    await attendre(FONDU); await affichee();
    opaque = true;
  }
  async function ouvrir() {
    opaque = false;
    await affichee();
    phase = 'arrivee'; voile.classList.remove('plein');
    await attendre(FONDU);
    voile.hidden = true;
  }

  async function batir() {
    avancement(0);
    module ??= await import('./abysses/index.js');
    const { creerEnvol } = await import('./envol.js');
    await module.precharger();
    await hangar.habiller({ renderer, q, aniso, camera: oeil, attendu: true, amorcer: d => rendu.amorcer(d) });
    await affichee();
    let n = 0;
    const souffler = () => { avancement(0.04 * ++n); return affichee(); };    // dix étapes, moins de la moitié de l'attente
    // ultra : la carte ne connaît que trois niveaux
    const neuf = await module.creerAbyssesParEtapes({ renderer, q: q === 'ultra' ? 'high' : q, aniso, joueur, chauffe: false, surVue, surRemonter }, souffler);
    const e = creerEnvol({
      renderer, rendu, carte: neuf, joueur, hangar, ville,
      hote: {
        auHangar() { allerAuHangar(); surHangar(); },
        auxAbysses() { if (lieu !== 'abysses') plonger(); },
      },
    });
    await e.preparer(souffler);
    carte = neuf; envol = e; neuve = true;
    await renderer.compileAsync(carte.scene, oeil);
    avancement(0.45);
  }
  function plonger() { porterOmbre(true); carte.scene.add(joueur.corps); relais.actuel = carte.monde; lieu = 'abysses'; }
  function allerAuHangar() { porterOmbre(false); ville.scene.add(joueur.corps); relais.actuel = hangar.monde; hangar.etat.present = true; lieu = 'hangar'; }
  function emerger() {
    if (carte?.pilotage) carte.debarquer();
    envol?.quitter();
    porterOmbre(true); tour.scene.add(joueur.corps); relais.actuel = tour.monde; joueur.corps.visible = true; lieu = null;
  }
  /**
   * Tout est dessiné une fois, sous le voile et dans les mêmes cibles que le jeu : le pilote graphique ne finit un
   * nuanceur qu'à sa première image. Quelques matières à la fois, pour ne jamais figer longtemps.
   */
  async function chauffer() {
    if (!neuve) return;
    const couvert = opaque;
    opaque = true;                              // le jeu ne dessine pas entre deux paquets
    carte.actualiser(0, joueur.pos, oeil);
    const paquets = carte.paquets(), n = paquets.length + 1;
    for (let i = 0; i < paquets.length; i++) {
      renderer.toneMappingExposure = carte.exposition;
      rendu.image(() => carte.chauffer(oeil, paquets[i]), oeil, OCCLUSION.abysses);
      avancement(0.45 + 0.55 * (i + 1) / n);
      await affichee();
    }
    for (const etape of [0, 1]) {               // le hangar, le vaisseau puis la flotte, vus de la ville
      envol.chauffer(oeil, etape);
      await affichee();
    }
    avancement(1);
    neuve = false; opaque = couvert;
  }

  /** Charge au besoin, puis pose le voyageur au sas ('abysses') ou à l'ascenseur du hangar. arrive() le place. */
  async function allerImmediat(but, arrive) {
    try {
      if (!carte) await batir();
      if (carte.pilotage) carte.debarquer();
      envol.quitter();
      carte.mouiller(but === 'hangar' ? 'hangar' : 'puits');          // on retrouve toujours le vaisseau là où l'on arrive
      hangar.etat.present = but === 'hangar';
      if (but === 'hangar') allerAuHangar(); else plonger();
      arrive(); await chauffer();
    } catch (e) { emerger(); throw e; }        // le personnage revient sous les pieds de la tour
  }

  async function trajet(but, texte, sens, arrive) {
    if (phase || lieu === but) return;
    phase = 'depart';
    try {
      await fermer(texte, sens);
      const premiere = !carte;
      await allerImmediat(but, arrive);
      if (!premiere) await attendre(400);      // le temps du trajet
    } catch (e) {
      console.error(e); surEchec?.(e);
    }
    await ouvrir();
    phase = null;
  }

  return {
    /** null (la tour, la ville), 'abysses' ou 'hangar' : la carte à laquelle le voyageur et son vaisseau sont rendus. */
    get lieu() { return lieu; },
    get carte() { return carte; },
    get envol() { return envol; },
    get credit() { return module?.CREDIT ?? ''; },
    get enTransit() { return phase !== null; },
    get fige() { return phase === 'depart'; },
    /** Voile plein : inutile de dessiner. */
    get opaque() { return opaque; },

    descendre: arrive => trajet('abysses', 'Descente vers les abysses', 'descente', arrive),
    monterAuHangar: arrive => trajet('hangar', 'Vers le hangar', 'remontee', arrive),
    /** arrive() replace le voyageur dans la tour. */
    async remonter(arrive) {
      if (phase || !lieu) return;
      phase = 'depart';
      await fermer('Retour à la tour', lieu === 'abysses' ? 'remontee' : 'descente');
      emerger(); arrive();
      opaque = false;
      await attendre(500);
      await ouvrir();
      phase = null;
    },
    allerImmediat,
    remonterImmediat() { if (lieu) emerger(); },
  };
}
