// Les bâtiments tout montés du menu de fabrication : rien que des listes de pièces, dans leur repère (a : la largeur, b : la profondeur, façade en b = 0).
// construction.js les tourne, les pose sur la grille et en tire le prix : la somme des pièces, ni plus ni moins.
// Une pièce : { sorte, a, b, n (étage), cote : 'av' | 'ar' | 'g' | 'd' (parois), vers : quarts de tour depuis le fond (escalier, lit, marche), s }

/** porte : la case de façade qui la porte ; baies : par étage, les ouvertures « a b côté » ; lits : [a, b, étage] ; etages 2 : l'escalier monte de la case (1, D - 1) vers la droite. */
function plan({ W, D, etages = 1, porte, baies, lits, beton = false }) {
  const P = [], cases = []; for (let a = 0; a < W; a++) for (let b = 0; b < D; b++) cases.push([a, b]);
  const tour = [...cases.filter(([, b]) => !b).map(c => [...c, 'av']), ...cases.filter(([, b]) => b === D - 1).map(c => [...c, 'ar']), ...cases.filter(([a]) => !a).map(c => [...c, 'g']), ...cases.filter(([a]) => a === W - 1).map(c => [...c, 'd'])];
  for (let n = 0; n < etages; n++) {
    for (const [a, b] of cases) if (!(n && a === 1 && b === D - 1)) P.push({ sorte: n ? 'etage' : beton ? 'dalleb' : 'sol', a, b, n });
    for (const [a, b, cote] of tour) P.push({ sorte: !n && cote === 'av' && a === porte ? (beton ? 'porteb' : 'porte') : baies[n].includes(`${a}${b}${cote}`) ? (beton ? 'meurtriere' : 'fenetre') : beton ? 'murb' : 'mur', a, b, n, cote });
  }
  if (etages > 1) P.push({ sorte: 'escalier', a: 1, b: D - 1, n: 0, vers: 1 });
  // toits : s dit au béton quels bords sont dehors, à la pente où elle en est (profondeur, rang, pignons, cheminée)
  for (const [a, b] of cases) P.push(beton ? { sorte: 'toitb', a, b, n: etages, s: (!a ? 1 : 0) | (a === W - 1 ? 2 : 0) | (!b ? 4 : 0) | (b === D - 1 ? 8 : 0) }
    : { sorte: 'pente', a, b, n: etages, s: D * 100 + b * 10 + ((!a ? 1 : 0) | (a === W - 1 ? 2 : 0) | (a === W - 1 && b === D - 1 ? 4 : 0)) });
  for (const [a, b, n] of lits) P.push({ sorte: 'lit', a, b, n, vers: 0 });
  P.push({ sorte: beton ? 'marcheb' : 'marche', a: porte, b: 0, n: 0, vers: 2 });
  return { W, D, etages, pieces: P };
}

const BAIES3 = ['00av', '20av', '00g', '20d'];
export const PLANS = [
  { cle: 'cabane', nom: 'Cabane', texte: '6 × 6 m : une porte, des fenêtres, un toit en pente et un lit.', ...plan({ W: 2, D: 2, porte: 0, baies: [['10av', '00g', '10d']], lits: [[0, 1, 0]] }) },
  { cle: 'maison', nom: 'Maison', texte: '9 × 6 m de plain-pied : quatre fenêtres, toit de tuiles, un lit.', ...plan({ W: 3, D: 2, porte: 1, baies: [BAIES3], lits: [[0, 1, 0]] }) },
  { cle: 'etage', nom: 'Maison à étage', texte: '9 × 6 m : un escalier, une chambre en haut, deux lits.', ...plan({ W: 3, D: 2, etages: 2, porte: 1, baies: [BAIES3, ['00av', '10av', '20av', '00ar', '00g', '20d']], lits: [[0, 1, 0], [0, 1, 1]] }) },
  { cle: 'bunker', nom: 'Bunker', texte: '6 × 6 m de béton, terre contre les murs : porte blindée, meurtrières, un lit.', ...plan({ W: 2, D: 2, porte: 0, baies: [['10av', '00g', '10d']], lits: [[0, 1, 0]], beton: true }) },
  { cle: 'fortin', nom: 'Grand bunker', texte: '9 × 6 m : le même en plus large, quatre meurtrières.', ...plan({ W: 3, D: 2, porte: 1, baies: [BAIES3], lits: [[0, 1, 0]], beton: true }) }
];
