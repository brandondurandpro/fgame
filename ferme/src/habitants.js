// Les habitants des villages : qui ils sont, leurs promenades le long des chemins, ce qu'ils disent (E) et le troc avec les marchands.
// new Habitants({ jeu, scene, monde, villages }). Contrat commun des modules : touche, clic, maj, etat, restaurer.
import * as THREE from 'three';
import { Corps, matiereGens, FOULEE, raccourci } from './gens.js';
import { OBJETS, ICONES } from './inventaire.js';
import { clamp, hasard } from './calcul.js';

const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), $ = id => document.getElementById(id);
const angle = a => Math.atan2(Math.sin(a), Math.cos(a)), dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), milieu = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Confiance à partir de laquelle on est accueilli et de nouveaux échanges s'ouvrent. */
const AMI = 3;

// ------------------------------------------------------------------ les deux communautés
const pris = (r, L) => L[r() * L.length | 0];
const PEAUX = ['#c98f70', '#d29a7a', '#a8704c', '#8a5636', '#deae8c', '#b9825e'], CHEVEUX = ['#2a1a0e', '#4a2a14', '#7a4a1e', '#b08850', '#8a8880', '#1a1410', '#6a2a12'];
/** Apparence selon la communauté, le rôle et le sexe. */
const HABITS = {
  fort(r, role, f) {
    const h = { haut: pris(r, ['#5a5f3e', '#6b5a40', '#4c5048', '#7a4a30', '#56606c', '#6e6a58']), bas: pris(r, ['#34362c', '#3a3028', '#44423a', '#2c3038']), chaussures: '#241a12', marque: '#9a3420', bottes: 0.30, coiffure: f ? pris(r, ['chignon', 'queue', 'court']) : pris(r, ['court', 'court', 'chauve']), barbe: !f && r() < 0.45 };
    if (r() < 0.4) h.foulard = h.marque;
    if (role === 'garde') Object.assign(h, { gilet: '#2e3026', epaules: '#4a4c44', couvre: 'casque', teinteCouvre: '#5a5e50', outil: 'lance', bottes: 0.38, carrure: 1.07 });
    else if (role === 'marchand') Object.assign(h, { tablier: '#8a6a40', couvre: 'kepi', teinteCouvre: '#4a3a28' });
    else if (role === 'cuisine') Object.assign(h, { tablier: '#b8b0a0', couvre: 'bandeau', teinteCouvre: '#9a3420', outil: 'louche', courtes: true });
    else if (role === 'jardine') Object.assign(h, { couvre: 'kepi', teinteCouvre: '#5a4a2c', outil: 'houe', courtes: true, gilet: r() < 0.5 ? '#54422c' : null });
    else if (role !== 'enfant') Object.assign(h, { gilet: r() < 0.6 ? pris(r, ['#3e4432', '#54422c']) : null, couvre: r() < 0.35 ? 'kepi' : null, teinteCouvre: '#4a4c3a' });
    else Object.assign(h, { courtes: true, bottes: 0.22, couvre: r() < 0.5 ? 'kepi' : null, teinteCouvre: '#9a3420' });
    return h;
  },
  perche(r, role, f) {
    const h = { haut: pris(r, ['#4f6b3a', '#7a6a2e', '#3f5a48', '#8a5a2a', '#6a7a40', '#8a7a58']), bas: pris(r, ['#4a3a22', '#3a4028', '#5a4a30']), chaussures: '#6a4a2a', marque: pris(r, ['#c8962a', '#a8562a', '#d0b060']), coiffure: f ? pris(r, ['long', 'tresses', 'queue']) : pris(r, ['long', 'court', 'queue']), barbe: !f && r() < 0.35, bottes: r() < 0.5 ? 0.22 : 0.12, carrure: 0.94 };
    h.tunique = f && r() < 0.5 ? null : h.haut; if (!h.tunique) h.jupe = pris(r, ['#4a5a34', '#6a4a2a', '#54603a']);
    h.couvre = pris(r, ['feuilles', 'capuche', 'bandeau', null]); h.teinteCouvre = h.couvre === 'feuilles' ? '#55702a' : pris(r, ['#34482a', '#4a4426', '#5a3c22']);
    if (role === 'garde') Object.assign(h, { couvre: 'capuche', teinteCouvre: '#2e4028', cape: '#33452c', outil: 'baton', bottes: 0.34, jupe: null, tunique: h.haut });
    else if (role === 'marchand') Object.assign(h, { couvre: 'paille', teinteCouvre: '#b89a58', dos: 'sac' });
    else if (role === 'jardine') Object.assign(h, { outil: 'panier', dos: r() < 0.6 ? 'hotte' : null, courtes: true });
    else if (role === 'cuisine') Object.assign(h, { tablier: '#9a8a5c', outil: 'louche', courtes: true });
    else if (role === 'repos') Object.assign(h, { cape: r() < 0.5 ? '#4a4a2a' : null, outil: r() < 0.25 ? 'baton' : null });
    else if (role === 'enfant') Object.assign(h, { courtes: true, bottes: 0.1, couvre: r() < 0.6 ? 'feuilles' : null, teinteCouvre: '#6a8a34' });
    return h;
  },
};
const FEMMES = new Set(['Maud', 'Inès', 'Solène', 'Agathe', 'Perrine', 'Odile', 'Noémie', 'Colette', 'Zoé', 'Judith', 'Sylve', 'Liane', 'Églantine', 'Noisette', 'Pervenche', 'Fougère', 'Viorne', 'Myrtille', 'Brindille', 'Mousse']);
const COMMUNAUTES = {
  fort: {
    noms: ['Roussel', 'Maud', 'Bastien', 'Inès', 'Gaspard', 'Solène', 'Victor', 'Agathe', 'Yannick', 'Perrine', 'Lucas', 'Odile', 'Marcel', 'Noémie', 'Thibault', 'Colette', 'Rémi', 'Judith', 'Firmin', 'Armand'], enfants: ['Zoé', 'Nino', 'Basile', 'Maud la petite'],
    roles: { garde: 'garde', marchand: 'intendance', jardine: 'potager', cuisine: 'cuisine', assis: 'au repos', repos: 'au repos', enfant: 'enfant' },
    mefiant: ['Halte. Garde tes mains où je peux les voir.', 'Un étranger. Parle, mais fais court.', 'On ne te connaît pas. Ici, ça se mérite.'],
    accueil: ['Te revoilà. La porte t’est ouverte.', 'Content de te voir entier. Entre, réchauffe-toi.', 'Tiens, un visage connu. Ça fait du bien.'],
    dit: {
      garde: ['Personne ne franchit la palissade sans que je l’aie compté.', 'Quatre heures de guet, relève à l’heure. C’est comme ça qu’on tient.', 'La nuit, j’écoute. Les morts traînent les pieds, ça s’entend de loin.'],
      marchand: ['Ici on ne vend rien : on échange. À prix fixe, sans discuter.', 'La réserve est tenue au clou près. Qu’est-ce que tu apportes ?', 'Les billets ne valent plus rien. La pierre, si.'],
      jardine: ['Des choux, des poireaux, des raves. Personne n’en rêve, mais ça nourrit.', 'La terre d’ici est lourde. Il faut la retourner deux fois.'],
      cuisine: ['Une louche par personne. Deux pour ceux qui descendent de garde.', 'Le secret de la soupe ? Qu’il y en ait demain aussi.'],
      assis: ['Le capitaine dit que dormir fait partie du service. J’obéis.', 'Dix minutes assis. Après, je reprends les pieux du côté nord.'],
      repos: ['Tant que les pieux tiennent, on tient.', 'Règle numéro un : la porte ferme à la tombée du jour. Dehors ou dedans, il faut choisir.'],
      enfant: ['Tu viens de dehors ? Moi, j’ai pas le droit.', 'Quand je serai grand, c’est moi qui tiendrai la porte !'],
    },
    convoi: ['Des moteurs du côté de la ville, il y a quelques matins. Si tu cherches quelqu’un, commence par ce qu’il a laissé derrière lui.', 'Le convoi civil ? On l’a deviné depuis le chemin de ronde : il filait vers l’est sans s’arrêter.'],
    fin: 'Alors tu les as retrouvés. Garde-les près de toi, et derrière du solide.',
    merci: ['Marché conclu. Compté, rangé.', 'Correct. Reviens quand tu veux.'], refus: 'Range d’abord ton arme. On reparlera troc après.',
    arme: 'Ton arme au fourreau, ou tu restes à la porte.',
    touche: ['Hé ! C’est sur moi que tu tires ?!', 'Baisse ça tout de suite !', 'Aux armes ! … Tu as perdu la tête ?'], bruit: ['Cessez le feu ! Tu vas ameuter toute la forêt !', 'Pas de coups de feu près des murs !'],
    offres: [{ donne: ['pierre', 8], recoit: ['munitions', 12] }, { donne: ['planches', 10], recoit: ['bandage', 1] }, { donne: ['bois', 6], recoit: ['repas', 1] }, { donne: ['terre', 15], recoit: ['conserve', 2], ami: true }, { donne: ['essence', 1], recoit: ['munitions', 48], ami: true }],
  },
  perche: {
    noms: ['Sylve', 'Orme', 'Liane', 'Frêne', 'Églantine', 'Saule', 'Noisette', 'Merle', 'Pervenche', 'Sorbier', 'Fougère', 'Houx', 'Viorne', 'Genêt', 'Myrtille', 'Alder', 'Mousse', 'Cyprien', 'Charme', 'Ronce'], enfants: ['Brindille', 'Caillou', 'Faine', 'Roitelet'],
    roles: { garde: 'guet', marchand: 'partage', jardine: 'cueillette', cuisine: 'cuisine', assis: 'à l’écoute', repos: 'à l’écoute', enfant: 'enfant' },
    mefiant: ['Doucement… Tu marches fort. Les oiseaux se sont tus.', 'Parle bas. Ici, le bruit voyage.', 'Nous ne te connaissons pas encore. La forêt non plus.'],
    accueil: ['Les branches te reconnaissent. Moi aussi.', 'Tu marches plus doucement qu’au premier jour. C’est bien.', 'Assieds-toi un moment, si tu veux. Rien ne presse ici.'],
    dit: {
      garde: ['De là-haut, on voit venir bien avant d’être vu.', 'Je n’ai pas besoin de murs. J’ai de la hauteur.'],
      marchand: ['La forêt donne, nous partageons. Laisse ce que tu as en trop.', 'Nous ne comptons pas en billets. Une chose contre une chose.'],
      jardine: ['Je ne plante presque rien. J’attends ce qui pousse, et je remercie.', 'Mûres, faines, châtaignes. Il faut savoir où, et quand.', 'Les champignons à lames blanches, on les laisse aux morts.'],
      cuisine: ['Orties, châtaignes et un peu de patience.', 'Feu petit, fumée petite. On ne veut pas qu’on nous trouve.'],
      assis: ['Écoute… Le vent dit s’il va pleuvoir.', 'Chut. Un pic, à gauche. Tant qu’il tape, rien ne marche en dessous.'],
      repos: ['Les morts ne lèvent jamais les yeux. Voilà pourquoi nous vivons ici.', 'Le soir, on remonte les échelles. Après, plus rien ne monte.'],
      enfant: ['Je connais toutes les planches qui grincent !', 'Tu sais imiter la chouette ? Moi oui.'],
    },
    convoi: ['Il y a quelques matins, une longue poussière montait du côté de la ville.', 'La poussière du convoi a filé vers l’est, longtemps. Elle n’a pas fait demi-tour.'],
    fin: 'Ton pas est plus léger. Tu les as retrouvés, n’est-ce pas ?',
    merci: ['Que ça te serve.', 'C’est équitable. La forêt est contente.'], refus: 'Pas tant que tu fais parler la poudre. Attends que les oiseaux reviennent.',
    arme: 'Cette chose, range-la. Elle fait peur aux petits.',
    touche: ['Arrête ! Que t’avons-nous fait ?', 'Non ! Pose ça, je t’en prie.', 'Tu tires sur des gens qui ne t’ont rien fait…'], bruit: ['Chut ! Tout ce qui rôde vient de t’entendre.', 'Plus un coup, par pitié. Les nids…'],
    offres: [{ donne: ['planches', 6], recoit: ['eau', 2] }, { donne: ['conserve', 2], recoit: ['bandage', 2] }, { donne: ['bois', 4], recoit: ['conserve', 1] }, { donne: ['eau', 3], recoit: ['repas', 1], ami: true }, { donne: ['pierre', 6], recoit: ['bandage', 1], ami: true }],
  },
};
/** Pour chaque point [x, z, y0, y1] : le dessus le plus haut de ce qui est bâti là, entre y0 et y1 (−∞ si rien). Un seul passage pour tout un village : ses maillages fusionnés sont trop gros pour un rayon par siège. */
function hauteurs(groupe, points) {
  const out = points.map(() => -Infinity); if (!points.length) return out;
  const X0 = Math.min(...points.map(q => q[0])), X1 = Math.max(...points.map(q => q[0])), Z0 = Math.min(...points.map(q => q[1])), Z1 = Math.max(...points.map(q => q[1])), S = [V(), V(), V()], un = new THREE.Matrix4(); groupe?.updateMatrixWorld(true);
  groupe?.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return; const g = o.geometry, P = g.attributes.position, I = g.index, M = o.matrixWorld.equals(un) ? null : o.matrixWorld; if (!g.boundingBox) g.computeBoundingBox();
    const B = g.boundingBox.clone().applyMatrix4(o.matrixWorld); if (B.min.x > X1 || B.max.x < X0 || B.min.z > Z1 || B.max.z < Z0) return;
    for (let i = 0, n = I ? I.count : P.count; i < n; i += 3) {
      for (let k = 0; k < 3; k++) { S[k].fromBufferAttribute(P, I ? I.getX(i + k) : i + k); if (M) S[k].applyMatrix4(M); }
      const [a, b, c] = S, x0 = Math.min(a.x, b.x, c.x), x1 = Math.max(a.x, b.x, c.x); if (x0 > X1 || x1 < X0) continue;
      const z0 = Math.min(a.z, b.z, c.z), z1 = Math.max(a.z, b.z, c.z); if (z0 > Z1 || z1 < Z0) continue;
      for (let k = 0; k < points.length; k++) {
        const [x, z, bas, haut] = points[k]; if (x < x0 || x > x1 || z < z0 || z > z1) continue;
        const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z); if (Math.abs(det) < 1e-9) continue;
        const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / det, v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / det; if (u < 0 || v < 0 || u + v > 1) continue;
        const y = u * a.y + v * b.y + (1 - u - v) * c.y; if (y >= bas && y <= haut && y > out[k]) out[k] = y;
      }
    }
  });
  return out;
}
/** Le métier dit parfois si l'on cherche une femme (true) ou un homme (false) ; null : peu importe. */
const genre = m => !m ? null : /(euse|ière|maraîchère|tisserande|doyenne)(?![a-zà-ÿ])/i.test(m) ? true : /(portier|forgeron|veilleur|chasseur|maraîcher|conteur|guetteur|cordier|jardinier|cuisinier|tisserand)(?![a-zà-ÿ])/i.test(m) ? false : null;
const quantite = (o, n) => { const d = OBJETS[o]; return `${n} × ${d.nom.toLowerCase()}`; };

// ------------------------------------------------------------------ le réseau des chemins d'un village
class Reseau {
  constructor(chemins = []) {
    const N = this.N = [], E = this.E = [], noeud = p => { let i = N.findIndex(q => dist3(q, p) < 0.35); if (i < 0) i = N.push([...p]) - 1; return i; }, arete = (a, b) => { if (a !== b && !E.some(e => (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a))) E.push([a, b]); };
    for (const c of chemins) for (let i = 1; i < c.length; i++) arete(noeud(c[i - 1]), noeud(c[i]));
    // un chemin qui part du milieu d'un autre : on coupe celui-ci
    for (let n = 0; n < N.length; n++) for (let i = 0; i < E.length; i++) { const [a, b] = E[i]; if (a === n || b === n) continue; const q = this.projeter(N[n], N[a], N[b]); if (q.t > 0.02 && q.t < 0.98 && dist3(q.p, N[n]) < 0.35) { E[i] = [a, n]; arete(n, b); } }
    this.V = N.map(() => []); for (const [a, b] of E) { const l = dist3(N[a], N[b]); this.V[a].push([b, l]); this.V[b].push([a, l]); }
  }
  projeter(p, a, b) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], t = l ? clamp(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l) : 0; return { t, p: milieu(a, b, t) }; }
  /** Point de chemin le plus proche, à portée de quelques pas et au même niveau ; null sinon. */
  lier(p, portee = 1.8) { let m = null, d = portee; for (const [a, b] of this.E) { const q = this.projeter(p, this.N[a], this.N[b]), h = Math.hypot(q.p[0] - p[0], q.p[2] - p[2]); if (h < d && Math.abs(q.p[1] - p[1]) < 0.4) { d = h; m = { a, b, p: q.p }; } } return m; }
  /** Point au hasard, les longs tronçons plus souvent. */
  hasard(r) { const L = this.E.map(([a, b]) => dist3(this.N[a], this.N[b])); let x = r() * L.reduce((s, l) => s + l, 0), i = 0; while (i < L.length - 1 && x > L[i]) x -= L[i++]; const [a, b] = this.E[i]; return { a, b, p: milieu(this.N[a], this.N[b], r()) }; }
  /** Suite de points menant du lien de départ au lien d'arrivée, et sa longueur ; null si rien ne les relie. */
  route(de, vers) {
    if ((de.a === vers.a && de.b === vers.b) || (de.a === vers.b && de.b === vers.a)) return { pts: [de.p, vers.p], l: dist3(de.p, vers.p) };
    const N = this.N, D = N.map(() => Infinity), avant = N.map(() => -1), fait = new Set(); D[de.a] = dist3(de.p, N[de.a]); D[de.b] = dist3(de.p, N[de.b]);
    for (;;) { let n = -1; for (let i = 0; i < N.length; i++) if (!fait.has(i) && D[i] < Infinity && (n < 0 || D[i] < D[n])) n = i; if (n < 0) break; fait.add(n); for (const [q, l] of this.V[n]) if (D[n] + l < D[q]) { D[q] = D[n] + l; avant[q] = n; } }
    const a = D[vers.a] + dist3(N[vers.a], vers.p), b = D[vers.b] + dist3(N[vers.b], vers.p); let n = a < b ? vers.a : vers.b; const l = Math.min(a, b); if (!(l < Infinity)) return null;
    const pts = [vers.p]; for (; n >= 0; n = avant[n]) pts.unshift(N[n]); pts.unshift(de.p); return { pts, l };
  }
}

const STYLE = `
#hab-dit { position: fixed; left: 50%; bottom: 5%; transform: translateX(-50%); width: min(660px, calc(100vw - 32px)); max-height: 60vh; overflow: auto; padding: 14px 22px; background: rgb(20 15 10 / .93); border: 1px solid rgb(239 230 210 / .3); border-top: 3px solid var(--ambre); z-index: 4; }
#hab-dit header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; } #hab-dit header b { font-size: 24px; color: var(--ambre); } #hab-dit header em { font-style: normal; opacity: .65; font-size: 14px; } #hab-dit p { margin: 8px 0; font-size: 20px; }
#hab-dit ul { display: grid; gap: 5px; margin: 10px 0; padding: 0; list-style: none; } #hab-dit li { display: flex; align-items: center; gap: 9px; padding: 5px 8px; background: rgb(239 230 210 / .08); } #hab-dit li.non { opacity: .5; } #hab-dit li svg { width: 26px; height: 26px; flex: none; } #hab-dit li small { margin-left: auto; opacity: .75; }
#hab-dit footer { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 20px; font-size: 15px; opacity: .9; } #hab-dit footer span { display: flex; align-items: center; gap: 8px; } #hab-dit footer em { font-style: normal; opacity: .65; }
#hab-cri { position: fixed; left: 50%; bottom: 33%; transform: translateX(-50%); width: min(620px, 90vw); text-align: center; font-size: 22px; text-shadow: var(--ombre); pointer-events: none; z-index: 3; } #hab-cri b { color: var(--ambre); }
body.hab-parle #invite, body.hab-parle #aide, body.hab-parle #hab-cri { visibility: hidden; }`;

export class Habitants {
  constructor(o) {
    Object.assign(this, o); this.ouvert = false; this.gens = []; this.actions = []; this.confiance = { fort: 0, perche: 0 }; this.froid = { fort: 0, perche: 0 }; this.connus = new Set(); this.tirs = 0; this.vise = null; this.tCri = 0; this.matiere = matiereGens(); this.groupe = new THREE.Group(); this.groupe.name = 'habitants'; this.scene.add(this.groupe);
    const st = document.createElement('style'); st.textContent = STYLE; document.head.append(st); const el = id => { const e = document.createElement('div'); e.id = id; e.hidden = true; document.body.append(e); return e; };
    this.page = el('hab-dit'); this.page.setAttribute('role', 'dialog'); this.cri = el('hab-cri'); this.cri.setAttribute('role', 'status');
    // souris relâchée (Échap) : la conversation se ferme
    document.addEventListener('pointerlockchange', () => { if (this.ouvert && !document.pointerLockElement) this.fermer(); });
    this.peupler();
  }
  // ------------------------------------------------------------------ les gens
  /** (Re)peuple les villages d'après leurs postes et leurs chemins. */
  peupler() {
    for (const p of this.gens) { this.groupe.remove(p.corps.o); p.corps.maille.geometry.dispose(); p.corps.maille.skeleton.dispose(); }
    for (const a of this.actions) { const i = this.jeu.actions.indexOf(a); if (i >= 0) this.jeu.actions.splice(i, 1); } this.gens = []; this.actions = []; this.lieux = [];
    for (const v of this.villages) {
      const C = COMMUNAUTES[v.cle]; if (!C) continue; const r = hasard(v.cle === 'fort' ? 31 : 77), R = new Reseau(v.chemins), postes = (v.postes || []).slice(0, 22).map(q => ({ ...q })), pts = [...postes.map(q => [q.x, q.y, q.z]), ...R.N];
      if (!pts.length) continue;
      const lieu = { cle: v.cle, x: pts.reduce((s, q) => s + q[0], 0) / pts.length, z: pts.reduce((s, q) => s + q[2], 0) / pts.length, gens: [] }; this.lieux.push(lieu);
      // des flâneurs sur les chemins quand le village a peu de postes
      for (let essai = 0; R.E.length && postes.length < 12 && essai < 200; essai++) { const q = R.hasard(r), [x, y, z] = q.p; if (postes.every(o => Math.hypot(o.x - x, o.y - y, o.z - z) > 2.2)) postes.push({ x, y, z, cap: r() * 2 * PI, activite: 'repos', flaneur: true }); }
      if (!postes.some(q => q.activite === 'marchand')) { const q = postes.find(q => q.activite !== 'enfant'); if (q) q.activite = 'marchand'; }
      let petits = 0; const libres = [...C.noms]; for (const q of postes) { const role = C.roles[q.activite] ? q.activite : 'repos', enfant = role === 'enfant', g = genre(q.metier), i = enfant ? -1 : Math.max(0, libres.findIndex(n => g === null || FEMMES.has(n) === g)), nom = enfant ? C.enfants[petits++ % C.enfants.length] : libres.splice(i, 1)[0] || C.noms[0], f = FEMMES.has(nom.split(' ')[0]), h = HABITS[v.cle](r, role, f);
        Object.assign(h, { peau: pris(r, PEAUX), cheveux: pris(r, CHEVEUX) }, enfant ? { taille: 0.64 + r() * 0.08, tete: 1.2, barbe: false, carrure: 0.92, outil: null } : { taille: (f ? 0.95 : 1.0) + r.pm(0.035) }); if (f) h.carrure = (h.carrure || 1) * 0.93;
        const y = this.appui(q.x, q.y, q.z), p = { v: v.cle, C, nom, role, metier: q.metier, corps: new Corps(h, this.matiere), base: [q.x, q.y, q.z], x: q.x, y, z: q.z, cap: q.cap || 0, capPoste: q.cap || 0, taille: h.taille, R, lien: R.E.length ? R.lier([q.x, q.y, q.z], q.flaneur ? 0.5 : 1.8) : null, etat: 'poste', t: r.entre(2, 25), temps: r() * 60, phi: r(), allure: 0, peur: 0, dec: [0, 0], vitesse: enfant ? 1.5 : r.entre(0.75, 0.95), attente: 0, flaneur: !!q.flaneur, r, visites: 0 };
        p.banc = q.banc; p.marcheur = !!p.lien && (p.flaneur || ['garde', 'repos', 'enfant', 'jardine', 'cuisine'].includes(role)); p.marchand = role === 'marchand';
        p.corps.o.position.set(p.x, p.y, p.z); p.corps.o.rotation.y = p.cap; p.corps.animer(0, { quoi: this.pose(p), t: p.temps, phi: 0, allure: 0 }); this.groupe.add(p.corps.o);
        const moi = this; p.action = { type: 'habitant', qui: p, w: V(p.x, p.y + 1, p.z), rayon: 2.3, get libelle() { return `Parler à ${p.nom}${p.marchand ? ' (troc)' : ''}`; }, utiliser: () => moi.parler(p) };
        this.jeu.actions.push(p.action); this.actions.push(p.action); this.gens.push(p); lieu.gens.push(p);
      }
      this.asseoir(lieu.gens.filter(p => p.role === 'assis' && !p.banc), v.groupe);
    }
  }
  /** Installe les assis : sur le banc ou le coussin déjà bâti sous leur poste (ou juste derrière), sinon sur une bûche qu'on apporte. */
  asseoir(assis, groupe) {
    const points = assis.flatMap(p => [0, 0.5].map(d => [p.base[0] - Math.sin(p.cap) * d, p.base[2] - Math.cos(p.cap) * d, p.y + 0.03, p.y + 0.75])), haut = hauteurs(groupe, points);
    assis.forEach((p, i) => {
      const y = p.y, [banc, coussin] = [h => h > 0.36 && h < 0.56, h => h > 0.05 && h < 0.22], k = [0, 1].find(k => banc(haut[2 * i + k] - y) || !k && coussin(haut[2 * i] - y));
      if (k === undefined) { const b = new THREE.Mesh(this.buche ||= new THREE.CylinderGeometry(0.17, 0.19, 0.45, 10).translate(0, 0.225, -0.03), this.boisBuche ||= this.matiereBuche()); b.castShadow = b.receiveShadow = true; b.scale.setScalar(1 / p.taille); p.corps.o.add(b); return; }
      const h = haut[2 * i + k] - y, [x, z] = points[2 * i + k]; p.base = [x, p.base[1], z]; p.x = x; p.z = z;
      if (coussin(h)) { p.coussin = true; p.pose0 = h; p.y += h; p.corps.pose = null; p.corps.animer(0, { quoi: 'coussin', t: p.temps, phi: 0, allure: 0 }); }
      p.corps.o.position.set(p.x, p.y, p.z);
    });
  }
  matiereBuche() { const m = this.matiere.clone(); m.vertexColors = false; m.color.set('#4a321c'); m.userData = {}; m.onBeforeCompile = this.matiere.onBeforeCompile; m.customProgramCacheKey = () => 'ferme-habitant-buche'; return m; }
  /** Sol sous les pieds : la hauteur du chemin, ajustée au plancher ou au terrain s'il en est tout près. */
  appui(x, y, z) { const h = this.monde.sol(x, z, y + 0.05, 0.3); return Math.abs(h - y) < 0.35 ? h : y; }
  pose(p) { return p.etat === 'poste' && !p.flaneur ? (p.coussin ? 'coussin' : p.role === 'repos' && p.v === 'fort' ? 'bras-croises' : p.role) : p.role === 'enfant' ? 'enfant' : p.role === 'garde' ? 'garde' : 'repos'; }

  /** Avance la promenade d'un habitant. */
  promener(p, dt) {
    p.vu = 0;
    if (p.etat === 'poste' || p.etat === 'pause') {
      if ((p.t -= dt) > 0) return 0;
      if (p.etat === 'pause') { p.route = [...p.retour]; p.i = 0; p.etat = 'retour'; return 0; }
      let q = null; for (let k = 0; k < 6 && !q; k++) { const c = p.R.route(p.lien, p.R.hasard(p.r)); if (c && c.l > 3 && c.l < (p.role === 'garde' ? 45 : 28)) q = c; }
      if (!q) { p.t = 8; return 0; } p.route = q.pts; p.retour = [...q.pts].reverse().slice(1).concat([p.base]); p.i = 0; p.etat = 'aller'; return 0;
    }
    let reste = p.vitesse * dt, fait = 0; const de = p.pos ||= [...p.base];
    while (reste > 0) {
      const c = p.route[p.i]; if (!c) break; const d = dist3(de, c); if (d > 1e-3) { p.dir = [c[0] - de[0], c[2] - de[2]]; p.montee = clamp((c[1] - de[1]) / (Math.hypot(...p.dir) || 1), -0.9, 0.9); }
      if (d <= reste) { de.splice(0, 3, ...c); reste -= d; fait += d; p.i++; } else { de.splice(0, 3, ...milieu(de, c, reste / d)); fait += reste; reste = 0; }
    }
    if (p.i >= p.route.length) { if (p.etat === 'aller') { p.etat = 'pause'; p.t = p.role === 'enfant' ? p.r.entre(0.5, 3) : p.r.entre(4, 11); } else { p.etat = 'poste'; p.t = p.role === 'enfant' || p.flaneur ? p.r.entre(4, 14) : p.r.entre(20, 60); p.pos = null; } }
    return fait;
  }
  animer(p, dt) {
    const J = this.jeu, jx = J.x - p.x, jz = J.z - p.z, d = Math.hypot(jx, jz), pres = J.mode === 'pied' && Math.abs(J.y - p.y) < 1.4 && d < 2.6, parle = this.qui === p && this.ouvert; let fait = 0; p.temps += dt; p.peur = Math.max(0, p.peur - dt); p.attente = pres || parle || p.peur > 0 ? 0.8 : Math.max(0, p.attente - dt);
    if (p.marcheur && !p.attente) fait = this.promener(p, dt);
    const marche = fait > 1e-5; p.allure += ((marche ? 1 : 0) - p.allure) * (1 - Math.exp(-9 * dt));
    // dans les escaliers et sur les ponts : les pieds suivent la pente, à plus petits pas
    p.pente = (p.pente || 0) + ((marche ? p.montee || 0 : 0) - (p.pente || 0)) * (1 - Math.exp(-8 * dt)); p.phi += fait / (FOULEE * p.taille * raccourci(p.pente));
    // position : sur le chemin, un peu à droite pour se croiser
    const route = p.etat !== 'poste' && p.pos, droite = route && p.dir && p.i > 1 && p.i < p.route.length - 1, n = droite ? Math.hypot(...p.dir) || 1 : 1, k = 1 - Math.exp(-3 * dt);
    p.dec[0] += ((droite ? -p.dir[1] / n * 0.12 : 0) - p.dec[0]) * k; p.dec[1] += ((droite ? p.dir[0] / n * 0.12 : 0) - p.dec[1]) * k;
    const [x, y, z] = route ? p.pos : p.base; p.x = x + p.dec[0]; p.z = z + p.dec[1]; p.y = this.appui(p.x, y, p.z) + (route ? 0 : p.pose0 || 0);
    // cap : la marche, le joueur, ou la tâche
    const assis = p.role === 'assis' && p.etat === 'poste', face = (pres || parle || p.peur > 0) && !assis, but = face ? Math.atan2(jx, jz) : marche ? Math.atan2(p.dir[0], p.dir[1]) : p.etat === 'poste' ? p.capPoste : p.cap;
    p.cap = angle(p.cap + angle(but - p.cap) * (1 - Math.exp(-(marche ? 9 : 5) * dt)));
    let regard = null; if (d < (parle ? 8 : 4.5) && Math.abs(J.y - p.y) < 2) { const lacet = angle(Math.atan2(jx, jz) - p.cap); if (Math.abs(lacet) < 2) regard = [clamp(-Math.atan2(J.y + 1.6 - p.y - 1.62 * p.taille, d), -0.6, 0.5), clamp(lacet, -1.15, 1.15)]; }
    p.corps.o.position.set(p.x, p.y, p.z); p.corps.o.rotation.y = p.cap;
    p.corps.animer(dt, { quoi: face || p.attente ? (p.role === 'garde' ? 'garde' : assis ? (p.coussin ? 'coussin' : 'assis') : p.v === 'fort' && this.confiance.fort < AMI ? 'bras-croises' : p.role === 'enfant' ? 'enfant' : 'repos') : this.pose(p), t: p.temps, phi: p.phi, allure: p.allure, pente: p.pente, regard, peur: p.peur });
  }

  // ------------------------------------------------------------------ conversation
  parler(p) {
    const J = this.jeu; if (this.ouvert || J.mode !== 'pied' || J.transition) return; const C = p.C, ami = this.confiance[p.v] >= AMI, H = J.histoire, dit = C.dit[p.role] || C.dit.repos, L = [];
    L.push(this.froid[p.v] > 0 ? C.refus : J.arme.sortie ? C.arme : pris(p.r, p.role === 'enfant' ? C.dit.enfant : ami ? C.accueil : C.mefiant));
    L.push(dit[p.visites % dit.length]);
    if (H?.actif && H.reveille && p.role !== 'enfant' && (p.marchand || p.role === 'garde' || p.visites % 2)) L.push(H.fin ? C.fin : C.convoi[H.trouves.has('radio') ? 1 : 0]);
    if (ami && p.role !== 'enfant') L.push(dit[(p.visites + 1) % dit.length]); p.visites++;
    const cle = p.v + ':' + p.nom; if (!this.connus.has(cle) && !(this.froid[p.v] > 0)) { this.connus.add(cle); this.confiance[p.v] = Math.min(8, this.confiance[p.v] + 1); }
    this.ouvert = true; this.qui = p; this.lignes = L; this.ligne = 0; this.reponse = null; J.T.clear(); J.vx = J.vz = 0; J.arme.vise = false; document.body.classList.add('hab-parle'); this.page.hidden = false; this.dessiner();
  }
  offres(p) { return p.C.offres.filter(o => !o.ami || this.confiance[p.v] >= AMI); }
  dessiner() {
    const p = this.qui, fin = this.ligne >= this.lignes.length - 1, inv = this.jeu.inventaire; let troc = '';
    if (p.marchand) { const O = this.offres(p); troc = `<ul>${O.map((o, i) => { const n = inv.compter(o.donne[0]); return `<li class="${n < o.donne[1] ? 'non' : ''}"><kbd>${i + 1}</kbd><svg viewBox="0 0 24 24">${ICONES[o.donne[0]]}</svg>${quantite(...o.donne)} → <svg viewBox="0 0 24 24">${ICONES[o.recoit[0]]}</svg><b>${quantite(...o.recoit)}</b><small>tu en as ${n}</small></li>`; }).join('')}</ul>`; }
    this.page.innerHTML = `<header><b>${p.nom}</b><em>${p.C === COMMUNAUTES.fort ? 'Les Palissades' : 'Les Hautes-Branches'} · ${p.metier || p.C.roles[p.role]}</em></header><p>« ${this.reponse || this.lignes[this.ligne]} »</p>${troc}<footer><span><kbd>E</kbd>${fin ? 'Au revoir' : 'Continuer'}</span>${p.marchand ? `<span><kbd>1</kbd> à <kbd>${this.offres(p).length}</kbd>Échanger</span>` : ''}<span><kbd>Échap</kbd>Fermer</span>${p.marchand && this.confiance[p.v] < AMI ? '<em>D’autres échanges quand on te fera confiance.</em>' : ''}</footer>`;
  }
  suite() { this.reponse = null; if (this.ligne < this.lignes.length - 1) { this.ligne++; this.dessiner(); } else { this.fermer(); if (!document.pointerLockElement) this.jeu.verrouiller(); } }
  fermer() { if (!this.ouvert) return; this.ouvert = false; this.qui = null; this.page.hidden = true; document.body.classList.remove('hab-parle'); this.jeu.T.clear(); this.jeu.sauvegarde?.ecrire(); }
  /** Échange n° i du marchand : rien n'est pris tant qu'on n'est pas sûr que tout rentre dans le sac. */
  troquer(i) {
    const p = this.qui; if (!p?.marchand) return; const o = this.offres(p)[i], J = this.jeu, inv = J.inventaire; if (!o) return; const dire = (t, son) => { this.reponse = t; if (son) J.son.jouer(son); this.dessiner(); };
    if (this.froid[p.v] > 0) return dire(p.C.refus, 'vide');
    const [quoi, prix] = o.donne, [objet, n] = o.recoit, a = inv.compter(quoi); if (a < prix) return dire(`Il te manque de quoi payer : ${quantite(quoi, prix)}, tu en as ${a}.`, 'vide');
    const avant = inv.sac.map(s => s && { ...s }); inv.retirer(quoi, prix); if (inv.mettre(objet, n) < n) { inv.sac = avant; return dire('Ton sac est plein. Fais de la place, je garde ta part.', 'vide'); }
    this.confiance[p.v] = Math.min(8, this.confiance[p.v] + 1); inv.avis(`− ${quantite(quoi, prix)}  + ${quantite(objet, n)}`); inv.dessiner(); dire(pris(p.r, p.C.merci), objet === 'munitions' ? 'munitions' : 'chargeur'); J.sauvegarde?.ecrire();
  }
  touche(k) {
    if (!this.ouvert) return false; const n = /^(?:Digit|Numpad)(\d)$/.exec(k);
    if (k === 'KeyE' || k === 'Enter' || k === 'NumpadEnter') this.suite(); else if (k === 'Escape') this.fermer(); else if (n) this.troquer(+n[1] - 1); return true;
  }
  // ------------------------------------------------------------------ coups de feu : la balle ne leur fait rien, mais ils protestent
  /** Habitant sur la ligne de visée, ou null. */
  viser() {
    const C = this.jeu.camera; C.updateMatrixWorld(); const o = V().setFromMatrixPosition(C.matrixWorld), d = C.getWorldDirection(V()), h2 = d.x * d.x + d.z * d.z; let m = null, mt = 40;
    for (const p of this.gens) { if (!p.corps.o.visible) continue; const t = ((p.x - o.x) * d.x + (p.z - o.z) * d.z) / (h2 || 1); if (t <= 0 || t >= mt) continue; const y = o.y + d.y * t - p.y; if (y < 0 || y > 1.85 * p.taille || Math.hypot(o.x + d.x * t - p.x, o.z + d.z * t - p.z) > 0.33) continue; if (this.monde.rayon(o, d, t - 0.35)) continue; m = p; mt = t; }
    return m;
  }
  clic(b) { if (b === 0 && this.jeu.arme.sortie && !this.jeu.outil) this.vise = this.viser(); return false; }
  protester() {
    const J = this.jeu, vise = this.vise || this.viser(); this.vise = null; const d = p => Math.hypot(p.x - J.x, p.y - J.y, p.z - J.z), proches = this.gens.filter(p => d(p) < 30).sort((a, b) => d(a) - d(b)), q = vise || proches.find(p => p.role === 'garde' && d(p) < 20) || proches[0]; if (!q) return;
    const neuf = !(this.froid[q.v] > 0); this.froid[q.v] = 25; if (vise || neuf) this.confiance[q.v] = Math.max(0, this.confiance[q.v] - (vise ? 3 : 1));
    for (const p of proches) if (p === q || (p.v === q.v && d(p) < 9)) p.peur = p === q ? 3 : 1.6;
    if (this.tCri < 1.2 || vise) this.crier(q, pris(q.r, vise ? q.C.touche : q.C.bruit)); if (this.ouvert) this.fermer();
  }
  crier(p, t) { this.cri.innerHTML = `<b>${p.nom}</b> : « ${t} »`; this.cri.hidden = false; this.tCri = 3.2; }

  // ------------------------------------------------------------------ chaque image
  maj(dt) {
    const J = this.jeu, cam = J.camera.position;
    if (this.tCri > 0 && (this.tCri -= dt) <= 0) this.cri.hidden = true; for (const k in this.froid) this.froid[k] = Math.max(0, this.froid[k] - dt);
    if (J.arme.tirs !== this.tirs) { this.tirs = J.arme.tirs; this.protester(); }
    if (this.ouvert) { const p = this.qui; if (J.mode !== 'pied' || J.transition || J.histoire?.ouvert || J.inventaire?.ouvert || Math.hypot(p.x - J.x, p.z - J.z) > 4.5) this.fermer(); else J.T.clear(); }
    for (const L of this.lieux) {
      const loin = Math.hypot(cam.x - L.x, cam.z - L.z) > 130;
      for (const p of L.gens) {
        const d = loin ? 999 : Math.hypot(cam.x - p.x, cam.y - p.y - 1, cam.z - p.z), vu = p.corps.o.visible = d < 90; p.action.w.y = -999; if (!vu) continue;
        // au loin, quelques images par seconde suffisent
        p.retard = (p.retard || 0) + dt; if (d < 40 || p.retard > 0.09) { this.animer(p, Math.min(p.retard, 0.2)); p.retard = 0; }
        p.corps.maille.castShadow = d < 35; p.action.w.set(p.x, Math.abs(J.y - p.y) < 0.9 && !this.cache(p) ? p.y + 1 : -999, p.z);
      }
    }
  }
  /** Un mur entre le joueur et lui : on ne lui parle pas à travers (les garde-corps et les étals ne comptent pas). */
  cache(p) { const J = this.jeu, dx = p.x - J.x, dy = p.y - J.y - 0.1, dz = p.z - J.z, l = Math.hypot(dx, dy, dz); return l < 2.6 && l > 0.4 && !!this.monde.rayon(V(J.x, J.y + 1.3, J.z), V(dx / l, dy / l, dz / l), l - 0.25); }
  // ------------------------------------------------------------------ sauvegarde
  etat() { return { confiance: { ...this.confiance }, connus: [...this.connus] }; }
  restaurer(e) { for (const k in this.confiance) this.confiance[k] = e.confiance?.[k] || 0; this.connus = new Set(e.connus); this.fermer(); }
}
