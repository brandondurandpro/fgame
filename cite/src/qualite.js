// Les niveaux de qualité : une seule table, lue par tous les modules ; le petit menu pour en changer en jeu (G).
export const ORDRE = ['low', 'med', 'high', 'ultra'];
const NOMS = { low: 'basse', med: 'moyenne', high: 'haute', ultra: 'ultra (4K)' };
const CLE = 'nereide.qualite';

// pixels : densité de la toile ; finesse : taille des textures calculées (1 = 512 px) ; salles : les lampes de l'intérieur
// qui portent des ombres ; effets : null = rendu direct, sans post-traitement (voir rendu.js ; occlusion : sa force)
export const PROFILS = {
  low: { pixels: () => 0.75, antialias: false, ombres: false, ombreVille: 2048, ombrePlanete: 1024, miroirMer: 0, houle: 256, octaves: 6, aniso: 8, finesse: 1, salles: null, effets: null, refletSol: false },
  med: { pixels: () => 1, antialias: true, ombres: true, ombreVille: 2048, ombrePlanete: 1024, miroirMer: 768, houle: 512, octaves: 6, aniso: 8, finesse: 1, salles: null, effets: null, refletSol: false },
  high: { pixels: dpr => Math.min(dpr, 2), antialias: false, ombres: true, ombreVille: 4096, ombrePlanete: 2048, miroirMer: 1024, houle: 512, octaves: 6, aniso: 8, finesse: 1,
    salles: { lampes: [0], taille: 1024 }, effets: { msaa: 4, surech: 0, occlusion: 0.7, halo: 0.08, smaa: false, etalonnage: false }, refletSol: false },
  // ultra : l'image est calculée en 3840 x 2160 (au plus le double de la fenêtre) puis réduite à l'écran
  ultra: { pixels: dpr => Math.min(dpr, 2), antialias: false, ombres: true, ombreVille: 8192, ombrePlanete: 4096, miroirMer: 2048, houle: 1024, octaves: 8, aniso: 16, finesse: 2,
    salles: { lampes: [0, 3], taille: 2048 }, effets: { msaa: 2, surech: 3840 * 2160, occlusion: 1, halo: 0.12, smaa: true, etalonnage: true }, refletSol: true },
};

/** ?q= s'il est valable, sinon le dernier choix fait en jeu, sinon « haute ». */
export function choisirQualite(params) {
  const demande = params.get('q');
  if (ORDRE.includes(demande)) return demande;
  let memoire = null;
  try { memoire = localStorage.getItem(CLE); } catch { /* stockage refusé */ }
  return ORDRE.includes(memoire) ? memoire : 'high';
}

/** Mémorise le choix et recharge la page à ce niveau : textures, ombres et cibles de rendu sont refaites à neuf. */
export function changerQualite(q) {
  try { localStorage.setItem(CLE, q); } catch { /* stockage refusé */ }
  const url = new URL(location.href);
  url.searchParams.set('q', q); url.searchParams.delete('view');
  location.replace(url);
}

/** Le menu : G l'ouvre et le ferme, 1 à 4 choisissent. touche(code) répond vrai si la touche a été prise. */
export function menuQualite({ element, courant, choisir }) {
  const fermer = () => { element.hidden = true; };
  fermer();
  return {
    touche(code) {
      if (code === 'KeyG') {
        element.innerHTML = `<b>Qualité du rendu</b><br>${ORDRE.map((q, i) => `<b>${i + 1}</b> ${NOMS[q]}${q === courant ? ' (actuelle)' : ''}`).join('<br>')}<br><small>Le changement recharge la page et vous repose au même endroit. <b>G</b> : fermer</small>`;
        element.hidden = !element.hidden;
        return true;
      }
      if (element.hidden) return false;
      if (code === 'Escape') { fermer(); return true; }
      const n = /^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1];
      if (!n) return false;
      fermer();
      if (ORDRE[n - 1] && ORDRE[n - 1] !== courant) choisir(ORDRE[n - 1]);
      return true;
    },
  };
}
