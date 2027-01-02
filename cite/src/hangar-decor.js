// L'habillage du hangar, dans la langue du vaisseau et de la base : charpente en treillis, tôles biseautées à joints et
// boulonnerie, baies sur la mer, passerelles à claire-voie, tuyauteries et chemins de câbles, pont roulant, postes de
// maintenance, dalle marquée et usée. Chargé et bâti après le démarrage, par tranches (voir hangar.js). Repère : centre
// au sol de la nef, y depuis la dalle, porte vers -z.
import * as THREE from 'three';
import { rng } from '../../src/util.js';
import { bruit } from './mondes/textures.js';
import { fusionner, entre, panneau, oct, T, RX, RY, RZ } from './abysses/kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { preparer, bloc, rouleau, boulon, barre, tube, transformer } from './abysses/navire/aretes.js';
import { Z } from './abysses/navire/modele.js';
import { LAMPES, eclairerHangar, lumiere } from './hangar-lumiere.js';
import { MOBILIER, POTEAUX_Z, ASCENSEUR_HANGAR, RANGEES, POSTE } from './hangar.js';

const LX = 23, LZ = 31, H = 11, FAITE = 16, FENTE = 7, PORTE = 13, HPORTE = 9.6, PARVIS = 8;
const PENTE = Math.atan2(FAITE - H, LX - FENTE), PORTEE = Math.hypot(LX + 1 - FENTE, FAITE - H);
/** Hauteur de la fibre moyenne du rampant en |x|. */
const rampant = x => H + (LX + 1 - x) * (FAITE - H) / (LX + 1 - FENTE);
const TAU = Math.PI * 2;
const TRAVEES = POTEAUX_Z.slice(0, -1).map((z, i) => (z + POTEAUX_Z[i + 1]) / 2);
const BAIE_Y0 = 6.6, BAIE_Y1 = 9.2, BAIES = [-2.35, 2.35], BAIE_W = 3.7, PASS_Y = 5.15, PASS_X = 20.7;

/** Repère d'un pan : origine o, u le long du pan, y vers le haut, la troisième direction vers l'intérieur (u × y). */
function pan(ox, oz, ux, uz, oy = 0) {
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(ux, 0, uz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-uz, 0, ux)).setPosition(ox, oy, oz);
}
const cote = (s, z, y = 0) => pan(s * LX, z, 0, s, y);                  // parois latérales
const FOND = pan(0, LZ, -1, 0), FACADE = pan(0, -LZ, 1, 0);
const R = (x0, x1, y0, y1, z0, z1, c = 0.02) => bloc(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, c);
/** Rangée de boulons de a à b. */
function rivets(a, b, n, nor, r = 0.022, zone = Z.acier) {
  const s = [];
  for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1); s.push([zone, boulon([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], nor, r)]); }
  return s;
}
/** Bandes de danger : des barreaux jaunes et noirs alternés sur une face z = z0. */
function chevrons(x0, x1, y0, y1, z0, pas = 0.34, ep = 0.012) {
  const s = [], n = Math.max(1, Math.round((x1 - x0) / pas)), w = (x1 - x0) / n, h = y1 - y0;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * w, penche = Math.min(w * 0.6, h * 0.6);
    s.push([i % 2 ? Z.noir : Z.jaune, panneau([[a, y0], [a + w, y0], [a + w + (i < n - 1 ? penche : 0), y1], [a + (i ? penche : 0), y1]], z0, ep, 0.003)]);
  }
  return s;
}

// =================================================================== le chantier, par tranches
/** Rend la main au navigateur dès qu'on a travaillé quelques millisecondes. */
function cadence(souffler) {
  let t = performance.now();
  return async () => { if (performance.now() - t < (souffler.budget?.() ?? 7)) return; await souffler(); t = performance.now(); };
}
/** Le menu détail (tubes, boulons, voyants) est à part : on ne le dessine que de près. */
function menu(t) {
  if (t[0].lisse) return true;
  for (let a = 0; a < 3; a++) { let mi = 1e9, ma = -1e9; for (const f of t) for (const p of f) { mi = Math.min(mi, p[a]); ma = Math.max(ma, p[a]); } if (ma - mi > 0.13) return false; }
  return true;
}
/**
 * Comme le chantier de kit.js, mais la préparation et la fusion sont différées et découpées, pour que le jeu continue
 * de tourner pendant qu'on bâtit.
 */
function chantierLent(cache) {
  const salles = new Map();
  const ajouter = (salle, op) => (salles.get(salle) ?? salles.set(salle, []).get(salle)).push(op);
  async function preparerPiece(solides, reprendre) {
    const lots = [[], []];
    for (const [zone, t] of solides) if (t.length) { lots[menu(t) ? 1 : 0].push(preparer(t, zone)); await reprendre(); }
    const [gros, fin] = lots.map(l => { if (l.length < 2) return l[0] ?? null; const g = mergeGeometries(l); l.forEach(x => x.dispose()); return g; });
    return { gros, fin };
  }
  return {
    piece: (cle, fabrique) => ({ cle, fabrique }),
    poser(h, m, salle) { ajouter(salle, { h, m: m.clone() }); },
    unique(solides, salle, { m = new THREE.Matrix4() } = {}) { ajouter(salle, { solides, m: m.clone() }); },
    async monter(groupe, matiere, reprendre) {
      for (const [salle, ops] of salles) {
        const lots = [[], []], uniques = [];
        for (const op of ops) {
          let g = op.h && cache.get(op.h.cle);
          if (!g) { g = await preparerPiece(op.h ? op.h.fabrique() : op.solides, reprendre); if (op.h) cache.set(op.h.cle, g); else uniques.push(g); }
          if (g.gros) lots[0].push([g.gros, op.m]);
          if (g.fin) lots[1].push([g.fin, op.m]);
          await reprendre();
        }
        for (const [k, liste] of lots.entries()) {
          // fusion par paquets de 60 000 sommets au plus
          for (let i = 0; i < liste.length;) {
            let n = 0, j = i;
            while (j < liste.length && (j === i || n + liste[j][0].attributes.position.count <= 60000)) n += liste[j++][0].attributes.position.count;
            const m = new THREE.Mesh(fusionner(liste.slice(i, j)), matiere);
            m.name = `kit ${salle}${k ? ' fin' : ''}`; if (k) m.geometry.computeBoundingBox();
            groupe.add(m); i = j;
            await reprendre();
          }
        }
        for (const g of uniques) { g.gros?.dispose(); g.fin?.dispose(); }
      }
    },
  };
}

// =================================================================== les parois latérales
/** Une tôle de soubassement (u de a à b, y 0,72 → 3,0), en quatre variantes. */
function tole(a, b, v, graine) {
  const s = [], m = (a + b) / 2, w = b - a, r = rng(graine);
  const y0 = 0.74, y1 = 3.0;
  const zone = [Z.peint, Z.plaque, Z.peint, Z.sombre][v];
  // le cadre de fond, en retrait, puis la tôle : le joint entre les deux reste dans l'ombre
  s.push([Z.noir, R(a + 0.02, b - 0.02, y0, y1, 0.0, 0.03, 0.006)]);
  const trous = v === 0 ? [oct(m - w * 0.28, 2.5, m + w * 0.28, 2.62, 0.05), oct(m - w * 0.28, 2.27, m + w * 0.28, 2.39, 0.05)] : v === 1 ? [oct(a + 0.3, 1.2, b - 0.3, 2.5, 0.12)] : [];
  s.push([zone, panneau(oct(a + 0.07, y0 + 0.05, b - 0.07, y1 - 0.05, 0.2), 0.03, 0.1, 0.028, trous)]);
  for (const x of [a + 0.18, b - 0.18]) s.push(...rivets([x, y0 + 0.24, 0.13], [x, y1 - 0.24, 0.13], 6, [0, 0, 1], 0.022));
  for (const y of [y0 + 0.14, y1 - 0.14]) s.push(...rivets([a + 0.42, y, 0.13], [b - 0.42, y, 0.13], 4, [0, 0, 1], 0.022));
  if (v === 0) {          // tôle à deux fentes, plaquette de repérage, petit voyant
    s.push([Z.meca, panneau(oct(m - w * 0.3, 1.05, m + w * 0.3, 1.9, 0.12), 0.12, 0.05, 0.015)]);
    s.push([Z.acier, R(m - 0.22, m + 0.22, 1.62, 1.76, 0.165, 0.185, 0.004)], [Z.noir, R(m - 0.18, m + 0.1, 1.67, 1.71, 0.184, 0.19, 0.002)]);
    s.push([Z.ambre, R(m + w * 0.22, m + w * 0.26, 1.15, 1.19, 0.17, 0.182, 0.003)]);
  } else if (v === 1) {   // grille de ventilation
    s.push([Z.meca, panneau(oct(a + 0.24, 1.14, b - 0.24, 2.56, 0.14), 0.1, 0.05, 0.018, [oct(a + 0.34, 1.24, b - 0.34, 2.46, 0.1)])]);
    for (let y = 1.3; y < 2.44; y += 0.115) s.push([Z.noir, transformer(R(a + 0.33, b - 0.33, -0.012, 0.012, -0.055, 0.055, 0.004), T(0, y, 0.085).multiply(RX(0.62)))]);
    s.push([Z.acier, R(m - 0.025, m + 0.025, 1.24, 2.46, 0.14, 0.17, 0.006)]);
    for (const x of [a + 0.36, b - 0.36]) for (const y of [1.2, 2.5]) s.push([Z.acier, boulon([x, y, 0.15], [0, 0, 1], 0.02)]);
  } else if (v === 2) {   // trappe de visite : charnières, poignée, verrous
    s.push([Z.plaque, panneau(oct(m - w * 0.33, 1.0, m + w * 0.33, 2.62, 0.3), 0.12, 0.06, 0.02)]);
    s.push([Z.meca, panneau(oct(m - w * 0.22, 1.18, m + w * 0.22, 2.44, 0.22), 0.17, 0.035, 0.012, [oct(m - 0.12, 2.05, m + 0.12, 2.25, 0.05)])]);
    s.push([Z.acier, barre([m - 0.2, 1.75, 0.28], [m + 0.2, 1.75, 0.28], 0.025, 10)]);
    for (const x of [m - 0.2, m + 0.2]) s.push([Z.meca, R(x - 0.03, x + 0.03, 1.72, 1.78, 0.19, 0.29, 0.008)]);
    for (const y of [1.25, 2.3]) s.push([Z.meca, rouleau(0.05, 0.22, 10, 0.012, T(m - w * 0.33, y, 0.18))]);
    s.push(...chevrons(m - w * 0.22, m + w * 0.22, 1.02, 1.14, 0.176, 0.14));
    s.push([Z.rouge, R(m + w * 0.24, m + w * 0.29, 2.4, 2.45, 0.185, 0.2, 0.003)]);
  } else {                // armoire électrique, ses voyants et ses câbles
    s.push([Z.peint, R(m - 0.62, m + 0.62, 0.95, 2.55, 0.1, 0.4, 0.05)]);
    s.push([Z.meca, panneau(oct(m - 0.52, 1.07, m + 0.02, 2.43, 0.07), 0.39, 0.03, 0.01)], [Z.meca, panneau(oct(m + 0.06, 1.07, m + 0.52, 2.43, 0.07), 0.39, 0.03, 0.01)]);
    for (const x of [m - 0.08, m + 0.14]) s.push([Z.noir, R(x, x + 0.04, 1.6, 1.9, 0.42, 0.46, 0.008)]);
    for (let i = 0; i < 5; i++) s.push([[Z.ambre, Z.cyan, Z.cyan, Z.rouge, Z.ambre][i], R(m - 0.44 + i * 0.085, m - 0.405 + i * 0.085, 2.22, 2.25, 0.42, 0.435, 0.002)]);
    s.push([Z.jaune, panneau([[m + 0.24, 1.25], [m + 0.42, 1.25], [m + 0.33, 1.42]], 0.42, 0.008, 0.002)]);
    for (let i = 0; i < 4; i++) { const x = m - 0.42 + i * 0.27 + r() * 0.08; s.push([Z.noir, tube([[x, 2.54, 0.24], [x + (r() - 0.5) * 0.2, 2.85, 0.28], [x + (r() - 0.5) * 0.3, 3.2, 0.06]], 0.025, 6, 8)]); }
    for (const x of [m - 0.54, m + 0.54]) for (const y of [1.0, 2.5]) s.push([Z.acier, boulon([x, y, 0.4], [0, 0, 1], 0.02)]);
  }
  return s;
}
/** Châssis d'une baie vitrée (centrée en u = 0), côté intérieur. */
function chassis() {
  const w = BAIE_W / 2, s = [];
  s.push([Z.meca, panneau(oct(-w - 0.16, BAIE_Y0 - 0.16, w + 0.16, BAIE_Y1 + 0.16, 0.42), -0.06, 0.24, 0.05, [oct(-w + 0.12, BAIE_Y0 + 0.12, w - 0.12, BAIE_Y1 - 0.12, 0.34)])]);
  s.push([Z.noir, panneau(oct(-w + 0.08, BAIE_Y0 + 0.08, w - 0.08, BAIE_Y1 - 0.08, 0.36), -0.3, 0.1, 0.01, [oct(-w + 0.2, BAIE_Y0 + 0.2, w - 0.2, BAIE_Y1 - 0.2, 0.28)])]);
  for (const x of [-w / 3, w / 3]) s.push([Z.sombre, R(x - 0.05, x + 0.05, BAIE_Y0 + 0.16, BAIE_Y1 - 0.16, -0.32, -0.2, 0.012)]);
  s.push([Z.meca, R(-w - 0.1, w + 0.1, BAIE_Y0 - 0.26, BAIE_Y0 - 0.14, 0.02, 0.34, 0.02)]);
  for (let x = -w + 0.2; x <= w - 0.19; x += (2 * w - 0.4) / 6) for (const y of [BAIE_Y0 - 0.02, BAIE_Y1 + 0.02]) s.push([Z.acier, boulon([x, y, 0.18], [0, 0, 1], 0.026)]);
  return s;
}
/** Tout le parement d'une travée (u ∈ [-5,1 ; 5,1]) sauf les tôles basses et les châssis. */
function traveeFixe() {
  const s = [], W = 4.75;
  // plinthe, butoir jaune sur ses consoles
  s.push([Z.sombre, R(-W, W, 0, 0.62, 0.0, 0.26, 0.05)], [Z.meca, R(-W, W, 0.62, 0.7, 0.0, 0.31, 0.02)]);
  for (let x = -4.3; x <= 4.31; x += 1.72) s.push([Z.meca, R(x - 0.06, x + 0.06, 0.28, 0.46, 0.24, 0.44, 0.015)], [Z.acier, boulon([x, 0.12, 0.26], [0, 0, 1], 0.03)]);
  s.push([Z.jaune, barre([-W, 0.38, 0.46], [W, 0.38, 0.46], 0.075, 12)]);
  // bandeau technique : fond rainuré derrière les tuyaux
  for (let i = 0; i < 4; i++) {
    const a = -W + i * W / 2, b = a + W / 2;
    s.push([Z.noir, R(a, b, 3.04, 4.95, 0.0, 0.02, 0.004)]);
    s.push([Z.ventre, panneau(oct(a + 0.05, 3.1, b - 0.05, 4.9, 0.14), 0.02, 0.07, 0.02, [oct(a + 0.35, 3.38, b - 0.35, 3.46, 0.03), oct(a + 0.35, 4.62, b - 0.35, 4.7, 0.03)])]);
    for (const x of [a + 0.18, b - 0.18]) for (const y of [3.22, 4.0, 4.78]) s.push([Z.acier, boulon([x, y, 0.09], [0, 0, 1], 0.02)]);
  }
  // allège des baies : longues tôles et bandeau lumineux sous la corniche de passerelle
  for (let i = 0; i < 3; i++) {
    const a = -W + i * W * 2 / 3, b = a + W * 2 / 3;
    s.push([Z.noir, R(a, b, 5.25, 6.34, 0.0, 0.02, 0.004)]);
    s.push([i === 1 ? Z.peint : Z.plaque, panneau(oct(a + 0.04, 5.29, b - 0.04, 6.3, 0.16), 0.02, 0.07, 0.022, [oct(a + 0.5, 5.62, b - 0.5, 5.74, 0.05), oct(a + 0.5, 5.9, b - 0.5, 5.96, 0.025)])]);
    for (const x of [a + 0.16, (a + b) / 2, b - 0.16]) for (const y of [5.42, 6.18]) s.push([Z.acier, boulon([x, y, 0.09], [0, 0, 1], 0.02)]);
  }
  // trumeaux entre les baies
  for (const [a, b] of [[-W, -4.32], [-0.42, 0.42], [4.32, W]]) {
    s.push([Z.peint, panneau(oct(a + 0.02, 6.5, b - 0.02, 9.28, 0.09), 0.0, 0.11, 0.03)]);
    s.push(...rivets([(a + b) / 2, 6.72, 0.11], [(a + b) / 2, 9.06, 0.11], 7, [0, 0, 1], 0.024));
  }
  // corniche : tôles, gorge lumineuse, nervures
  s.push([Z.sombre, R(-W, W, 9.45, 9.62, 0.0, 0.34, 0.03)], [Z.noir, R(-W, W, 9.62, 9.74, 0.0, 0.1, 0.01)], [Z.cyan, R(-W + 0.1, W - 0.1, 9.655, 9.695, 0.1, 0.115, 0.003)], [Z.meca, R(-W, W, 9.74, 9.86, 0.0, 0.26, 0.02)]);
  for (let i = 0; i < 4; i++) {
    const a = -W + i * W / 2, b = a + W / 2;
    s.push([i % 2 ? Z.peint : Z.plaque, panneau(oct(a + 0.04, 9.9, b - 0.04, 10.96, 0.2), 0.0, 0.08, 0.025)]);
    for (const x of [a + 0.2, b - 0.2]) for (const y of [10.06, 10.8]) s.push([Z.acier, boulon([x, y, 0.08], [0, 0, 1], 0.022)]);
  }
  for (let x = -W; x <= W + 0.01; x += W / 2) s.push([Z.sombre, R(x - 0.05, x + 0.05, 9.86, 11, 0.0, 0.18, 0.015)]);
  return s;
}
/** Poteau en I contre la paroi (repère : x le long de la paroi, z vers la nef depuis le nu du mur). */
function poteau() {
  const s = [];
  s.push([Z.sombre, R(-0.06, 0.06, 0, 11.2, 0.06, 0.82, 0.012)]);
  s.push([Z.peint, R(-0.3, 0.3, 0, 11.2, 0.78, 0.9, 0.03)], [Z.peint, R(-0.3, 0.3, 0, 11.2, 0.0, 0.1, 0.02)]);
  s.push([Z.meca, R(-0.44, 0.44, 0, 0.1, 0.0, 1.02, 0.025)]);
  for (const x of [-0.34, 0.34]) for (const z of [0.18, 0.94]) s.push([Z.acier, rouleau(0.05, 0.07, 6, 0.01, T(x, 0.13, z))], [Z.acier, barre([x, 0.14, z], [x, 0.24, z], 0.022, 8)]);
  // manchon de protection rayé
  s.push([Z.jaune, R(-0.33, 0.33, 0.1, 1.15, 0.86, 0.94, 0.02)]);
  for (const y of [0.22, 0.52, 0.82]) s.push([Z.noir, transformer(R(-0.31, 0.31, -0.07, 0.07, 0, 0.012, 0.003), T(0, y + 0.08, 0.942).multiply(RZ(0.5)))]);
  for (let y = 1.9; y < 11; y += 1.75) for (const c of [-1, 1]) s.push([Z.meca, R(c > 0 ? 0.06 : -0.28, c > 0 ? 0.28 : -0.06, y, y + 0.07, 0.1, 0.78, 0.012)]);
  for (let y = 1.4; y < 11; y += 0.42) for (const x of [-0.22, 0.22]) s.push([Z.acier, boulon([x, y, 0.9], [0, 0, 1], 0.022)]);
  // coffret et voyant
  s.push([Z.noir, R(-0.14, 0.14, 2.35, 2.95, 0.9, 1.0, 0.025)], [Z.meca, R(-0.1, 0.1, 2.42, 2.66, 0.99, 1.02, 0.008)], [Z.ambre, R(-0.05, 0.05, 2.76, 2.88, 1.0, 1.015, 0.004)]);
  s.push([Z.meca, R(-0.09, 0.09, 6.9, 8.5, 0.89, 0.95, 0.015)], [Z.blanc, R(-0.035, 0.035, 7.0, 8.4, 0.94, 0.965, 0.006)]);
  s.push([Z.noir, tube([[0.2, 2.35, 0.92], [0.22, 1.5, 0.94], [0.12, 1.2, 0.98]], 0.022, 6, 8)], [Z.noir, tube([[-0.15, 2.95, 0.93], [-0.19, 4.8, 0.88], [-0.12, 6.9, 0.9]], 0.02, 6, 10)]);
  return s;
}

function parois(ch) {
  const VARIANTES = [[0, 1, 2, 0], [3, 0, 0, 1], [2, 1, 3, 0], [0, 3, 1, 2], [1, 0, 2, 3], [0, 2, 0, 1]];
  const pPot = ch.piece('poteau', poteau), pFix = ch.piece('travee', traveeFixe), pCh = ch.piece('chassis', chassis);
  const W = 4.75, w = W / 2;
  for (const s of [-1, 1]) {
    TRAVEES.forEach((zc, i) => {
      const m = cote(s, zc), salle = `p${s}${i}`, var4 = VARIANTES[(i + (s > 0 ? 3 : 0)) % 6];
      ch.poser(pFix, m, salle);
      var4.forEach((v, k) => {
        const g = ch.piece(`tole${v}${k % 2}`, () => tole(-w / 2, w / 2, v, 11 + v * 7 + (k % 2)));
        ch.poser(g, m.clone().multiply(T(-W + w * (k + 0.5), 0, 0)), salle);
      });
      for (const x of BAIES) ch.poser(pCh, m.clone().multiply(T(x, 0, 0)), salle);
    });
    POTEAUX_Z.forEach((z, i) => ch.poser(pPot, cote(s, z), `p${s}${Math.min(5, i)}`));
  }
}

// =================================================================== le gros œuvre (il porte les ombres)
function grosOeuvre(ch) {
  const u = (solides, salle) => ch.unique(solides, salle);
  for (const s of [-1, 1]) {
    TRAVEES.forEach((zc, i) => {
      const m = cote(s, zc), l = [];
      const a = i === 0 ? -31 : POTEAUX_Z[i], b = i === 5 ? 31 : POTEAUX_Z[i + 1];
      const u0 = s > 0 ? a - zc : zc - b, u1 = s > 0 ? b - zc : zc - a;
      l.push([Z.sombre, R(u0, u1, 0, BAIE_Y0, -0.9, 0, 0.02)], [Z.sombre, R(u0, u1, BAIE_Y1, H, -0.9, 0, 0.02)]);
      for (const [x0, x1] of [[u0, BAIES[0] - BAIE_W / 2], [BAIES[0] + BAIE_W / 2, BAIES[1] - BAIE_W / 2], [BAIES[1] + BAIE_W / 2, u1]]) l.push([Z.sombre, R(x0, x1, BAIE_Y0, BAIE_Y1, -0.9, 0, 0.02)]);
      ch.unique(l, `g${s}`, { m });
    });
    // façade de part et d'autre de la porte
    u([[Z.sombre, R(s > 0 ? PORTE : -LX - 1, s > 0 ? LX + 1 : -PORTE, 0, H, -LZ - 1, -LZ, 0.05)]], `g${s}`);
    // le rampant, la poutre de rive de la fente
    u([[Z.sombre, bloc(PORTEE, 0.5, 2 * LZ + 2, 0, 0, 0, 0.04, 0, 0, -s * PENTE).map(t => t.map(p => [p[0] + s * (LX + 1 + FENTE) / 2, p[1] + (H + FAITE) / 2, p[2]]))]], 'toit');
    u([[Z.peint, R(s * FENTE - 0.4, s * FENTE + 0.4, FAITE - 0.7, FAITE + 0.5, -LZ - 1.2, LZ + 1.2, 0.09)]], 'toit');
  }
  u([[Z.sombre, R(-LX - 1, LX + 1, 0, H, LZ, LZ + 1, 0.05)]], 'gf');
  u([[Z.sombre, R(-PORTE, PORTE, HPORTE, H, -LZ - 1, -LZ, 0.05)]], 'gf');
  const pignon = [[-LX - 1, H], [LX + 1, H], [FENTE, FAITE], [-FENTE, FAITE]];
  for (const z0 of [-LZ - 1, LZ]) u([[Z.sombre, panneau(pignon, z0, 1, 0.04)]], 'gf');
}

// =================================================================== le fond et la façade, côté nef
function pignons(ch) {
  const pPot = ch.piece('poteau', poteau);
  // le fond : six poteaux, des tôles entre eux jusqu'aux pignons
  for (const x of [-18, -12, -6, 6, 12, 18]) ch.poser(pPot, FOND.clone().multiply(T(-x, 0, 0)), 'f');
  const tr = [[-23, -18], [-18, -12], [-12, -6], [-6, 6], [6, 12], [12, 18], [18, 23]];
  tr.forEach(([a, b], i) => {
    const w = b - a, m = FOND.clone().multiply(T(-(a + b) / 2, 0, 0));
    const h = w / 2 - 0.35, l = [];
    l.push([Z.sombre, R(-h, h, 0, 0.62, 0, 0.26, 0.05)], [Z.jaune, barre([-h, 0.38, 0.42], [h, 0.38, 0.42], 0.07, 10)]);
    for (const x of [-h + 0.4, h - 0.4]) l.push([Z.meca, R(x - 0.05, x + 0.05, 0.3, 0.45, 0.24, 0.4, 0.012)]);
    ch.unique(l, `f${i}`, { m });
    const n = Math.max(2, Math.round(2 * h / 2.4)), lt = 2 * h / n;
    for (let k = 0; k < n; k++) {
      const v = (i * 2 + k) % 4, g = ch.piece(`tf${v}${Math.round(lt * 100)}`, () => tole(-lt / 2, lt / 2, v, 31 + v));
      ch.poser(g, m.clone().multiply(T(-h + lt * (k + 0.5), 0, 0)), `f${i}`);
      // au-dessus : trois rangs de tôles jusqu'à la corniche
      const s2 = [];
      for (const [y0, y1] of [[3.1, 4.95], [5.3, 7.2], [7.3, 9.4], [9.9, 10.96]]) {
        const x0 = -h + lt * k, x1 = x0 + lt;
        s2.push([Z.noir, R(x0, x1, y0, y1, 0, 0.02, 0.004)]);
        s2.push([(k + i + Math.round(y0)) % 3 === 0 ? Z.peint : Z.plaque, panneau(oct(x0 + 0.05, y0 + 0.04, x1 - 0.05, y1 - 0.04, 0.18), 0.02, 0.07, 0.022, y1 - y0 > 1.5 ? [oct(x0 + 0.4, y0 + 0.4, x1 - 0.4, y0 + 0.52, 0.05), oct(x0 + 0.4, y1 - 0.52, x1 - 0.4, y1 - 0.4, 0.05)] : [])]);
        for (const x of [x0 + 0.18, x1 - 0.18]) for (const y of [y0 + 0.18, y1 - 0.18]) s2.push([Z.acier, boulon([x, y, 0.09], [0, 0, 1], 0.022)]);
      }
      ch.unique(s2, `f${i}`, { m });
    }
    ch.unique([[Z.sombre, R(-h, h, 9.45, 9.62, 0, 0.34, 0.03)], [Z.cyan, R(-h + 0.1, h - 0.1, 9.66, 9.7, 0.05, 0.075, 0.003)], [Z.meca, R(-h, h, 9.74, 9.86, 0, 0.26, 0.02)]], `f${i}`, { m });
  });
  // pignons, au-dessus de la corniche : tôles en quinconce, grand voyant
  for (const [m, salle] of [[FOND, 'fp'], [FACADE, 'ap']]) {
    const s = [];
    for (let j = 0; j < 3; j++) {
      const y0 = 11.15 + j * 1.6, y1 = y0 + 1.5, demi = LX - (y1 - H) / (FAITE - H) * (LX - FENTE) - 0.4;
      const n = Math.round(2 * demi / 3.4), w = 2 * demi / n;
      for (let k = 0; k < n; k++) {
        const x0 = -demi + k * w, x1 = x0 + w;
        s.push([(j + k) % 2 ? Z.peint : Z.plaque, panneau(oct(x0 + 0.06, y0, x1 - 0.06, y1, 0.34), 0, 0.09, 0.025, (j + k) % 3 ? [] : [oct(x0 + 0.5, y0 + 0.6, x1 - 0.5, y0 + 0.78, 0.07)])]);
        for (const x of [x0 + 0.34, x1 - 0.34]) for (const y of [y0 + 0.2, y1 - 0.2]) s.push([Z.acier, boulon([x, y, 0.09], [0, 0, 1], 0.026)]);
      }
      s.push([Z.sombre, R(-demi - 0.3, demi + 0.3, y1 + 0.02, y1 + 0.09, 0, 0.18, 0.015)]);
    }
    s.push([Z.meca, R(-2.8, 2.8, FAITE - 0.95, FAITE - 0.5, 0.08, 0.24, 0.05)], [Z.ambre, R(-2.5, 2.5, FAITE - 0.78, FAITE - 0.68, 0.23, 0.25, 0.005)]);
    ch.unique(s, salle, { m });
  }
  // la façade, côté nef, de chaque côté de la porte
  for (const s of [-1, 1]) {
    const m = FACADE.clone().multiply(T(s * 18.3, 0, 0)), l = [];
    l.push([Z.sombre, R(-4.6, 4.6, 0, 0.62, 0, 0.26, 0.05)], [Z.jaune, barre([-4.6, 0.38, 0.42], [4.6, 0.38, 0.42], 0.07, 10)]);
    for (const [y0, y1] of [[3.1, 4.95], [5.3, 7.4], [7.5, 9.4], [9.9, 10.96]]) for (let k = 0; k < 3; k++) {
      const x0 = -4.5 + k * 3, x1 = x0 + 3;
      l.push([Z.noir, R(x0, x1, y0, y1, 0, 0.02, 0.004)], [(k + Math.round(y0)) % 2 ? Z.peint : Z.plaque, panneau(oct(x0 + 0.05, y0 + 0.04, x1 - 0.05, y1 - 0.04, 0.2), 0.02, 0.07, 0.022)]);
      for (const x of [x0 + 0.2, x1 - 0.2]) for (const y of [y0 + 0.18, y1 - 0.18]) l.push([Z.acier, boulon([x, y, 0.09], [0, 0, 1], 0.022)]);
    }
    l.push([Z.sombre, R(-4.6, 4.6, 9.45, 9.62, 0, 0.3, 0.03)], [Z.cyan, R(-4.5, 4.5, 9.66, 9.7, 0.05, 0.075, 0.003)]);
    ch.unique(l, `a${s}`, { m });
    for (let k = 0; k < 3; k++) { const v = (k + (s > 0 ? 1 : 2)) % 4; ch.poser(ch.piece(`ta${v}`, () => tole(-1.5, 1.5, v, 51 + v)), m.clone().multiply(T(-3 + k * 3, 0, 0)), `a${s}`); }
  }
  // le cadre de la porte : montants à caissons, vérins, linteau, balises
  const l = [];
  for (const s of [-1, 1]) {
    const x = s * (PORTE + 0.6);
    l.push([Z.peint, R(x - 0.6, x + 0.6, 0, HPORTE + 0.8, -LZ - 1.45, -LZ + 0.45, 0.14)]);
    for (let y = 0.6; y < HPORTE; y += 1.5) l.push([Z.meca, R(x - 0.42, x + 0.42, y, y + 1.1, -LZ + 0.42, -LZ + 0.52, 0.04)], [Z.acier, boulon([x - 0.3, y + 0.15, -LZ + 0.52], [0, 0, 1], 0.04)], [Z.acier, boulon([x + 0.3, y + 0.95, -LZ + 0.52], [0, 0, 1], 0.04)]);
    l.push([Z.ambre, R(s * (PORTE - 0.02) - 0.04, s * (PORTE - 0.02) + 0.04, 0.9, HPORTE - 0.7, -LZ - 0.16, -LZ - 0.06, 0.01)]);
    // vérin de porte
    l.push([Z.meca, barre([s * (PORTE + 1.5), 0.5, -LZ + 0.32], [s * (PORTE + 1.5), 5.2, -LZ + 0.32], 0.17, 14)], [Z.acier, barre([s * (PORTE + 1.5), 5.2, -LZ + 0.32], [s * (PORTE + 1.5), 8.7, -LZ + 0.32], 0.09, 12)]);
    for (const y of [0.4, 5.2, 8.8]) l.push([Z.sombre, R(s * (PORTE + 1.5) - 0.27, s * (PORTE + 1.5) + 0.27, y - 0.14, y + 0.14, -LZ, -LZ + 0.55, 0.05)]);
    l.push([Z.noir, rouleau(0.2, 0.18, 12, 0.03, T(x, HPORTE + 1.25, -LZ + 0.35))], [Z.ambre, rouleau(0.16, 0.22, 12, 0.05, T(x, HPORTE + 1.45, -LZ + 0.35))]);
  }
  l.push([Z.peint, R(-PORTE - 0.2, PORTE + 0.2, HPORTE, HPORTE + 0.9, -LZ - 1.45, -LZ + 0.45, 0.14)]);
  l.push([Z.noir, R(-PORTE + 0.2, PORTE - 0.2, HPORTE - 0.06, HPORTE, -LZ - 1.2, -LZ + 0.2, 0.012)]);
  for (const x of [-9, -3, 3, 9]) l.push([Z.blanc, R(x - 0.8, x + 0.8, HPORTE - 0.09, HPORTE - 0.05, -LZ - 0.25, -LZ + 0.05, 0.008)]);
  for (let x = -PORTE + 0.5; x <= PORTE - 0.4; x += 2.5) l.push([Z.meca, R(x, x + 1.9, HPORTE + 0.16, HPORTE + 0.72, -LZ + 0.42, -LZ + 0.5, 0.04)]);
  ch.unique(l, 'ap');
  ch.unique(chevrons(-PORTE, PORTE, HPORTE + 0.9, HPORTE + 1.12, -LZ + 0.02, 0.55, 0.03), 'ap');
}

// =================================================================== la charpente du toit et ses lampes
/** Ferme en treillis sous le rampant, pour le côté +x (le côté -x en est le miroir). */
function ferme() {
  const s = [], a = 22.5, b = 7.35, haut = x => rampant(x) - 0.72, bas = x => rampant(x) - 1.72;
  const P = (x, y, z = 0) => [x, y, z];
  for (const z of [-0.11, 0.11]) {
    s.push([Z.peint, entre(P(a, haut(a), z), P(b, haut(b), z), 0.2, 0.09, 0.022, 0.1)]);
    s.push([Z.peint, entre(P(a, bas(a), z), P(b, bas(b), z), 0.18, 0.09, 0.022, 0.1)]);
  }
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const x = a + (b - a) * i / n, x2 = a + (b - a) * (i + 1) / n;
    s.push([Z.meca, entre(P(x, bas(x)), P(x, haut(x)), 0.13, 0.11, 0.022)]);
    if (i < n) s.push([Z.meca, i % 2 ? entre(P(x, bas(x)), P(x2, haut(x2)), 0.11, 0.09, 0.018) : entre(P(x, haut(x)), P(x2, bas(x2)), 0.11, 0.09, 0.018)]);
    for (const [y, d] of [[haut(x), -0.06], [bas(x), 0.06]]) {
      s.push([Z.sombre, panneau(oct(x - 0.24, y + d - 0.16, x + 0.24, y + d + 0.16, 0.08), -0.17, 0.34, 0.012)]);
      for (const z of [-0.17, 0.17]) for (const dx of [-0.13, 0.13]) s.push([Z.acier, boulon([x + dx, y + d, z], [0, 0, Math.sign(z)], 0.028)]);
    }
  }
  // le jarret, au pied
  s.push([Z.peint, panneau([[a, bas(a) + 0.1], [a, bas(a) - 1.5], [a - 2.6, bas(a - 2.6)]], -0.08, 0.16, 0.025, [[[a - 0.35, bas(a) - 0.2], [a - 0.35, bas(a) - 0.8], [a - 1.3, bas(a - 1.3) - 0.2]]])]);
  // chemin de câbles le long de la membrure basse
  s.push([Z.noir, tube([P(a - 0.2, bas(a) - 0.16, 0.17), P((a + b) / 2, bas((a + b) / 2) - 0.22, 0.18), P(b + 0.3, bas(b) - 0.14, 0.17)], 0.035, 6, 16)]);
  return s;
}
function toiture(ch) {
  const g = ch.piece('ferme', ferme), miroir = new THREE.Matrix4().makeScale(-1, 1, 1);
  POTEAUX_Z.forEach((z, i) => { ch.poser(g, T(0, 0, z), `t${i}`); ch.poser(g, T(0, 0, z).multiply(miroir), `t${i}`); });
  const angle = s => RZ(-s * PENTE);
  const surPente = (s, x, dy) => T(s * x, rampant(x) + dy, 0).multiply(angle(s));
  for (const s of [-1, 1]) {
    // les pannes en I, d'un pignon à l'autre
    for (const x of [21.4, 17.9, 14.4, 10.9, 8.2]) ch.unique([
      [Z.meca, R(-0.04, 0.04, -0.13, 0.13, -LZ, LZ, 0.008)], [Z.sombre, R(-0.13, 0.13, 0.12, 0.17, -LZ, LZ, 0.012)], [Z.sombre, R(-0.13, 0.13, -0.17, -0.12, -LZ, LZ, 0.012)],
    ], `tp${s}`, { m: surPente(s, x, -0.52) });
    // le bac du toit : des caissons emboutis, boulonnés, entre les pannes
    const pas = 3.25;
    TRAVEES.forEach((zc, i) => {
      const l = (i === 0 || i === 5 ? 10.4 : 10.2) / 3;
      for (let j = 0; j < 5; j++) {
        const x = 9 + j * pas;
        for (let k = 0; k < 3; k++) {
          const v = (i + j * 2 + k) % 5;
          const piece = ch.piece(`caisson${v}`, () => {
            const a = 1.56, b = l / 2 - 0.08, plat = t => transformer(t, RX(Math.PI / 2));
            const c = [[v === 0 ? Z.laque : v < 3 ? Z.peint : Z.ventre, plat(panneau(oct(-a, -b, a, b, 0.3), 0, 0.09, 0.03, v === 4 ? [oct(-1.1, -0.9, 1.1, 0.9, 0.2)] : []))]];
            if (v === 4) { for (let y = -0.8; y <= 0.81; y += 0.2) c.push([Z.noir, R(-1.12, 1.12, 0.0, 0.04, y - 0.05, y + 0.05, 0.006)]); }
            else c.push([v % 2 ? Z.plaque : Z.sombre, plat(panneau(oct(-a * 0.7, -b * 0.62, a * 0.7, b * 0.62, 0.22), 0.07, 0.05, 0.015))]);
            for (const px of [-a + 0.18, a - 0.18]) for (const pz of [-b + 0.18, 0, b - 0.18]) c.push([Z.acier, boulon([px, -0.09, pz], [0, -1, 0], 0.03)]);
            return c;
          });
          ch.poser(piece, surPente(s, x, -0.27).multiply(T(0, 0, zc + (k - 1) * l)), `tc${s}${i}`);
        }
      }
    });
    // contreventement en croix dans les travées d'extrémité
    for (const i of [1, 4]) {
      const a = POTEAUX_Z[i], b = POTEAUX_Z[i + 1], l = [];
      for (const [x0, x1] of [[22, 14.4], [14.4, 7.6]]) for (const [za, zb] of [[a, b], [b, a]]) l.push([Z.acier, barre([s * x0, rampant(x0) - 0.75, za], [s * x1, rampant(x1) - 0.75, zb], 0.035, 6)]);
      ch.unique(l, `tp${s}`);
    }
    // sous la poutre de rive : treillis, gorge lumineuse, projecteurs
    const r = [[Z.sombre, R(s * 6.75 - 0.09, s * 6.75 + 0.09, 14.25, 14.45, -LZ, LZ, 0.02)]];
    for (let z = -LZ; z < LZ - 0.5; z += 1.7) r.push([Z.meca, entre([s * 6.75, 14.4, z], [s * 6.75, 15.35, z + 0.85], 0.08, 0.08, 0.012)], [Z.meca, entre([s * 6.75, 15.35, z + 0.85], [s * 6.75, 14.4, z + 1.7], 0.08, 0.08, 0.012)]);
    r.push([Z.cyan, R(s * 6.56 - 0.02, s * 6.56 + 0.02, 15.45, 15.6, -LZ, LZ, 0.004)]);
    ch.unique(r, `tp${s}`);
  }
  // les lampes : cloches à ailettes suspendues
  const cloche = ch.piece('cloche', () => {
    const l = [[Z.noir, rouleau(0.22, 0.34, 10, 0.06, T(0, 0.4, 0))], [Z.meca, rouleau(0.56, 0.24, 10, 0.1, T(0, 0.14, 0))], [Z.bronze, rouleau(0.62, 0.06, 10, 0.018, T(0, 0, 0))], [Z.blanc, rouleau(0.4, 0.04, 10, 0.01, T(0, -0.04, 0))]];
    for (let k = 0; k < 10; k++) { const a = k * TAU / 10; l.push([Z.meca, bloc(0.035, 0.3, 0.2, Math.cos(a) * 0.3, 0.36, Math.sin(a) * 0.3, 0.008, 0, -a)]); }
    return l;
  });
  LAMPES.forEach(([x, y, z], i) => {
    if (y > 8) {
      ch.poser(cloche, T(x, y + 0.08, z), 'tl');
      const attache = Math.abs(x) < 7 ? 15.3 : rampant(Math.abs(x)) - 0.65;
      ch.unique([[Z.noir, barre([x, y + 0.6, z], [x, attache, z], 0.03, 6)], [Z.noir, tube([[x + 0.12, y + 0.55, z], [x + 0.35, y + 1.4, z + 0.1], [x + 0.06, attache, z]], 0.02, 5, 8)], [Z.meca, R(x - 0.2, x + 0.2, attache - 0.12, attache, z - 0.2, z + 0.2, 0.03)]], 'tl');
    } else ch.unique([[Z.meca, R(x - 0.16, x + 0.16, y + 0.2, y + 0.5, z - 1.1, z + 1.1, 0.05)], [Z.ambre, R(x - 0.08, x + 0.08, y + 0.15, y + 0.21, z - 0.95, z + 0.95, 0.01)], ...[-0.9, 0.9].map(d => [Z.noir, barre([x, y + 0.5, z + d], [x, PASS_Y - 0.2, z + d], 0.02, 6)])], 'tl');
  });
}

// =================================================================== passerelles, échelles, tuyaux, câbles
const LONG_SEG = 2.55;
/** Un tronçon de passerelle : u le long, z vers la nef depuis le mur (0,05 → 2,3). */
function troncon(console_) {
  const s = [], L = LONG_SEG / 2, Y = PASS_Y;
  for (let x = -L + 0.06; x < L; x += 0.128) s.push([Z.meca, R(x - 0.018, x + 0.018, Y - 0.05, Y, 0.16, 2.22, 0.006)]);
  for (const z of [0.5, 1.2, 1.86]) s.push([Z.sombre, R(-L, L, Y - 0.08, Y - 0.04, z - 0.02, z + 0.02, 0.005)]);
  for (const z of [0.1, 2.26]) {
    s.push([Z.peint, R(-L, L, Y - 0.26, Y + 0.01, z - 0.05, z + 0.05, 0.015)]);
    s.push(...rivets([-L + 0.2, Y - 0.14, z + (z > 1 ? 0.05 : -0.05)], [L - 0.2, Y - 0.14, z + (z > 1 ? 0.05 : -0.05)], 6, [0, 0, z > 1 ? 1 : -1], 0.018));
  }
  // garde-corps
  for (const x of [-L, 0]) s.push([Z.sombre, R(x - 0.028, x + 0.028, Y, Y + 1.1, 2.23, 2.29, 0.012)], [Z.meca, R(x - 0.06, x + 0.06, Y - 0.16, Y + 0.02, 2.28, 2.34, 0.012)]);
  s.push([Z.jaune, barre([-L, Y + 1.12, 2.26], [L, Y + 1.12, 2.26], 0.036, 10)], [Z.acier, barre([-L, Y + 0.6, 2.26], [L, Y + 0.6, 2.26], 0.022, 8)], [Z.sombre, R(-L, L, Y, Y + 0.13, 2.25, 2.28, 0.006)]);
  if (console_) {
    s.push([Z.peint, entre([-L, Y - 1.35, 0.14], [-L, Y - 0.18, 1.85], 0.1, 0.1, 0.022)], [Z.sombre, R(-L - 0.05, -L + 0.05, Y - 0.24, Y - 0.12, 0.05, 2.2, 0.015)]);
    s.push([Z.meca, R(-L - 0.14, -L + 0.14, Y - 1.55, Y - 1.15, 0.0, 0.12, 0.025)], [Z.acier, boulon([-L - 0.08, Y - 1.25, 0.12], [0, 0, 1], 0.026)], [Z.acier, boulon([-L + 0.08, Y - 1.45, 0.12], [0, 0, 1], 0.026)]);
  }
  return s;
}
function passerelles(ch) {
  const g = ch.piece('troncon', () => troncon(true)), g2 = ch.piece('troncon2', () => troncon(false));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 24; i++) ch.poser(i % 2 ? g2 : g, cote(s, -30.6 + LONG_SEG * (i + 0.5)), `c${s}${i >> 3}`);
  }
  for (let i = 0; i < 16; i++) {                                // le long du fond
    const x = -20.4 + LONG_SEG * (i + 0.5);
    if (Math.abs(x) > 5) ch.poser(i % 2 ? g2 : g, FOND.clone().multiply(T(-x, 0, 0)), `cf${i >> 2}`);
  }
  // échelles à crinoline dans les coins du fond
  for (const s of [-1, 1]) {
    const l = [], x = s * 22.35, z = 28.4;
    for (const d of [-0.27, 0.27]) l.push([Z.jaune, barre([x, 0, z + d], [x, PASS_Y + 1.15, z + d], 0.032, 8)]);
    for (let y = 0.3; y < PASS_Y; y += 0.28) l.push([Z.acier, barre([x, y, z - 0.27], [x, y, z + 0.27], 0.018, 6)]);
    for (let y = 2.4; y <= PASS_Y + 1; y += 0.75) l.push([Z.meca, tube([[x, y, z - 0.3], [x - s * 0.5, y, z - 0.44], [x - s * 0.78, y, z], [x - s * 0.5, y, z + 0.44], [x, y, z + 0.3]], 0.022, 6, 16)]);
    for (const a of [-0.4, 0, 0.4]) l.push([Z.meca, barre([x - s * (a ? 0.6 : 0.78), 2.4, z + a], [x - s * (a ? 0.6 : 0.78), PASS_Y + 0.9, z + a], 0.014, 5)]);
    ch.unique(l, `c${s}2`);
  }
}
function reseaux(ch) {
  const u = (s, salle) => ch.unique(s, salle), r = rng(77);
  for (const s of [-1, 1]) {
    const m = cote(s, 0), l = [], z0 = -30.7, z1 = 30.7;
    // trois conduites : calorifugée, bronze, jaune
    for (const [y, ray, zone, prof] of [[3.48, 0.17, Z.acier, 0.34], [3.94, 0.095, Z.bronze, 0.3], [4.24, 0.062, Z.jaune, 0.26]]) {
      l.push([zone, barre([z0, y, prof], [z1, y, prof], ray, 12)]);
      for (let x = z0 + 1.2; x < z1; x += 2.55) l.push([Z.meca, rouleau(ray * 1.28, 0.08, 12, 0.016, T(x, y, prof).multiply(RZ(Math.PI / 2)))], [Z.sombre, R(x + 0.5, x + 0.58, y - ray - 0.04, y + ray + 0.04, 0.09, prof + ray * 0.5, 0.01)]);
    }
    // vannes à volant rouge, manomètres
    for (const x of [-23, -7.5, 9, 24]) {
      l.push([Z.meca, R(x - 0.14, x + 0.14, 3.28, 3.68, 0.2, 0.56, 0.06)], [Z.acier, barre([x, 3.48, 0.5], [x, 3.48, 0.72], 0.03, 8)]);
      l.push([Z.orange, transformer(tube(Array.from({ length: 13 }, (_, k) => [Math.cos(k * TAU / 12) * 0.2, Math.sin(k * TAU / 12) * 0.2, 0]), 0.022, 6, 24), T(x, 3.48, 0.72))]);
      for (let k = 0; k < 3; k++) l.push([Z.meca, barre([x, 3.48, 0.72], [x + Math.cos(k * TAU / 3) * 0.2, 3.48 + Math.sin(k * TAU / 3) * 0.2, 0.72], 0.014, 5)]);
      l.push([Z.acier, rouleau(0.11, 0.08, 14, 0.015, T(x + 0.5, 4.02, 0.46).multiply(RX(Math.PI / 2)))], [Z.laque, rouleau(0.085, 0.02, 14, 0.003, T(x + 0.5, 4.02, 0.51).multiply(RX(Math.PI / 2)))]);
    }
    // chemin de câbles, câbles affaissés
    for (const d of [0.14, 0.52]) l.push([Z.meca, R(z0, z1, 4.55, 4.66, d - 0.015, d + 0.015, 0.004)]);
    for (let x = z0 + 0.2; x < z1; x += 0.5) l.push([Z.meca, R(x - 0.025, x + 0.025, 4.55, 4.575, 0.14, 0.52, 0.004)]);
    for (const [d, ray, zone] of [[0.2, 0.035, Z.noir], [0.28, 0.028, Z.noir], [0.36, 0.04, Z.noir], [0.45, 0.016, Z.jaune]]) {
      const pts = [];
      for (let i = 0; i <= 24; i++) pts.push([z0 + (z1 - z0) * i / 24, 4.6 + (r() - 0.5) * 0.025, d + (r() - 0.5) * 0.04]);
      l.push([zone, tube(pts, ray, 6, 120)]);
    }
    // descentes de câbles jusqu'au sol, à côté des postes
    for (const x of [-17.5, -3.9, 9.6, 23]) for (let k = 0; k < 3; k++) {
      const a = x + k * 0.13;
      l.push([Z.noir, tube([[a, 4.55, 0.3], [a + (r() - 0.5) * 0.2, 3.9, 0.62], [a + (r() - 0.5) * 0.3, 2.6, 0.3], [a, 1.4, 0.24], [a + (r() - 0.5) * 0.5, 0.12, 0.6]], 0.022 + r() * 0.015, 6, 20)]);
    }
    ch.unique(l, `r${s}`, { m });
    // la grande gaine de ventilation, sous la corniche
    const x = s * 21.55, v = [[Z.peint, rouleau(0.46, 61, 8, 0.05, T(x, 10.86, 0).multiply(RX(Math.PI / 2)))]];
    for (let z = -30; z <= 30; z += 2.55) v.push([Z.meca, rouleau(0.52, 0.12, 8, 0.03, T(x, 10.86, z).multiply(RX(Math.PI / 2)))]);
    for (const z of [-25.4, -15.2, -5, 5.2, 15.4]) {
      v.push([Z.meca, R(x - 0.3, x + 0.3, 10.29, 10.47, z - 0.5, z + 0.5, 0.05)]);
      for (let k = -3; k <= 3; k++) v.push([Z.noir, R(x - 0.26, x + 0.26, 10.24, 10.29, z + k * 0.13 - 0.035, z + k * 0.13 + 0.035, 0.008)]);
    }
    u(v, `r${s}`);
  }
}

// =================================================================== le pont roulant
function pontRoulant(ch) {
  const l = [], X = 21.25, zc = 22.4;
  for (const s of [-1, 1]) {
    const r = [[Z.sombre, R(s * X - 0.07, s * X + 0.07, 9.05, 9.5, -30.6, 30.6, 0.012)], [Z.meca, R(s * X - 0.2, s * X + 0.2, 9.49, 9.57, -30.6, 30.6, 0.015)], [Z.meca, R(s * X - 0.2, s * X + 0.2, 9.0, 9.07, -30.6, 30.6, 0.015)], [Z.acier, R(s * X - 0.04, s * X + 0.04, 9.57, 9.63, -30.6, 30.6, 0.008)]];
    for (const z of POTEAUX_Z) r.push([Z.peint, R(Math.min(s * (X - 0.2), s * 22.2), Math.max(s * (X - 0.2), s * 22.2), 8.72, 9.0, z - 0.12, z + 0.12, 0.03)], [Z.peint, entre([s * 22.15, 8.0, z], [s * (X + 0.05), 8.75, z], 0.14, 0.14, 0.022)]);
    ch.unique(r, `pr${s}`);
  }
  for (const dz of [-0.5, 0.5]) {
    const z = zc + dz;
    l.push([Z.jaune, R(-X, X, 9.86, 10.42, z - 0.12, z + 0.12, 0.04)], [Z.meca, R(-X, X, 10.42, 10.48, z - 0.18, z + 0.18, 0.015)], [Z.meca, R(-X, X, 9.8, 9.86, z - 0.18, z + 0.18, 0.015)]);
    for (let x = -X + 1.2; x < X; x += 1.6) l.push([Z.sombre, R(x - 0.035, x + 0.035, 9.88, 10.4, z - 0.15, z + 0.15, 0.012)]);
    for (let x = -X + 0.4; x < X; x += 0.8) l.push([Z.acier, boulon([x, 9.94, z + Math.sign(dz) * 0.12], [0, 0, Math.sign(dz)], 0.026)]);
    for (const x of [-14, -7, 7, 14]) l.push(...chevrons(x - 0.8, x + 0.8, 9.94, 10.34, dz > 0 ? z + 0.12 : z - 0.135, 0.28, 0.015));
  }
  for (const s of [-1, 1]) {
    l.push([Z.peint, R(s * X - 0.4, s * X + 0.4, 9.78, 10.36, zc - 1.1, zc + 1.1, 0.1)]);
    for (const d of [-0.75, 0.75]) l.push([Z.noir, rouleau(0.22, 0.6, 14, 0.04, T(s * X, 9.82, zc + d).multiply(RZ(Math.PI / 2)))]);
    l.push([Z.ambre, rouleau(0.09, 0.14, 10, 0.03, T(s * (X - 0.6), 10.56, zc))]);
  }
  // chariot, treuil, câbles, moufle et crochet
  const xc = 10.4;
  l.push([Z.meca, R(xc - 0.9, xc + 0.9, 9.52, 9.86, zc - 0.75, zc + 0.75, 0.08)], [Z.peint, R(xc - 0.55, xc + 0.55, 9.15, 9.52, zc - 0.5, zc + 0.5, 0.12)], [Z.noir, rouleau(0.26, 0.9, 16, 0.05, T(xc, 9.2, zc).multiply(RX(Math.PI / 2)))]);
  l.push([Z.blanc, R(xc - 0.18, xc + 0.18, 9.12, 9.16, zc + 0.3, zc + 0.44, 0.008)]);
  for (const dx of [-0.14, 0.14]) for (const dz of [-0.08, 0.08]) l.push([Z.noir, barre([xc + dx, 9.15, zc + dz], [xc + dx * 0.6, 6.55, zc + dz], 0.016, 5)]);
  l.push([Z.jaune, R(xc - 0.3, xc + 0.3, 6.05, 6.6, zc - 0.17, zc + 0.17, 0.11)], [Z.acier, barre([xc, 6.05, zc], [xc, 5.75, zc], 0.06, 10)]);
  l.push(...chevrons(xc - 0.26, xc + 0.26, 6.16, 6.34, zc + 0.17, 0.13, 0.012));
  l.push([Z.acier, tube([[xc, 5.78, zc], [xc + 0.2, 5.6, zc], [xc + 0.1, 5.38, zc], [xc - 0.12, 5.44, zc]], 0.05, 8, 16)]);
  // boîte à boutons pendante
  l.push([Z.noir, tube([[xc + 0.8, 9.5, zc], [xc + 1.15, 6.0, zc + 0.2], [xc + 1.05, 3.3, zc]], 0.018, 5, 20)], [Z.jaune, R(xc + 0.96, xc + 1.14, 2.95, 3.3, zc - 0.07, zc + 0.07, 0.03)]);
  ch.unique(l, 'pr0');
}

// =================================================================== la cabine de contrôle et l'ascenseur
function cabineEtAscenseur(ch, ecrans) {
  const z0 = 28.25, Y = PASS_Y, l = [];
  l.push([Z.peint, R(-5.2, 5.2, Y - 0.35, Y, z0, LZ, 0.08)], [Z.peint, R(-5.2, 5.2, 8.25, 8.65, z0, LZ, 0.1)]);
  for (const x of [-5.1, -3.05, -1.02, 1.02, 3.05, 5.1]) l.push([Z.meca, entre([x, Y, z0 + 0.3], [x, 8.25, z0 + 0.06], 0.14, 0.14, 0.03)]);
  l.push([Z.meca, R(-5.15, 5.15, Y, Y + 0.85, z0 + 0.14, z0 + 0.34, 0.05)], [Z.sombre, R(-5.15, 5.15, Y + 0.85, Y + 0.93, z0 + 0.06, z0 + 0.4, 0.02)]);
  for (const s of [-1, 1]) l.push([Z.sombre, R(s * 5.08 - 0.06, s * 5.08 + 0.06, Y, 8.25, z0 + 0.6, LZ, 0.02)]);
  for (let x = -4.6; x <= 4.7; x += 1.15) l.push([Z.sombre, panneau(oct(x - 0.46, Y + 0.16, x + 0.46, Y + 0.7, 0.12), 0, 0.05, 0.012).map(t => t.map(p => [p[0], p[1], p[2] + z0 + 0.09]))], [Z.acier, boulon([x - 0.34, Y + 0.28, z0 + 0.09], [0, 0, -1], 0.024)], [Z.acier, boulon([x + 0.34, Y + 0.58, z0 + 0.09], [0, 0, -1], 0.024)]);
  // pupitres, écrans (cadres), sièges
  l.push([Z.meca, R(-4.6, 4.6, Y + 0.75, Y + 0.86, z0 + 0.55, z0 + 1.15, 0.04)]);
  for (const x of [-3, 0, 3]) {
    l.push([Z.noir, R(x - 1.05, x + 1.05, Y + 1.2, Y + 2.45, LZ - 0.16, LZ - 0.06, 0.04)]);
    l.push([Z.sombre, R(x - 0.3, x + 0.3, Y + 0.45, Y + 0.55, z0 + 1.35, z0 + 1.9, 0.04)], [Z.sombre, R(x - 0.3, x + 0.3, Y + 0.55, Y + 1.25, z0 + 1.8, z0 + 1.92, 0.04)], [Z.acier, barre([x, Y, z0 + 1.6], [x, Y + 0.45, z0 + 1.6], 0.05, 8)]);
    ecrans.push([x, Y + 1.825, LZ - 0.17, Math.PI, 1.95, 1.12, x === 0 ? 'carte' : 'diag']);
  }
  for (let i = 0; i < 40; i++) l.push([[Z.cyan, Z.cyan, Z.ambre, Z.laque][i % 4], R(-4.4 + i * 0.22, -4.32 + i * 0.22, Y + 0.86, Y + 0.875, z0 + 0.7, z0 + 0.8, 0.002)]);
  for (const x of [-3.5, 0, 3.5]) l.push([Z.blanc, R(x - 0.8, x + 0.8, 8.22, 8.25, z0 + 0.9, z0 + 1.15, 0.006)]);
  l.push(...chevrons(-5.2, 5.2, Y - 0.3, Y - 0.08, z0 - 0.012, 0.4, 0.012));
  for (const x of [-5, 5]) l.push([Z.peint, entre([x, Y - 2.2, LZ - 0.1], [x, Y - 0.3, z0 + 0.4], 0.2, 0.2, 0.04)]);
  ch.unique(l, 'fc');
  // l'ascenseur : couronnes, poteaux guides, machinerie, câbles
  const A = ASCENSEUR_HANGAR, a = [];
  const couronne = (r, y, ep, h, zone, n = 16) => {
    for (let k = 0; k < n; k++) {
      const u = k * TAU / n, v = (k + 1) * TAU / n;
      a.push([zone, entre([A.x + Math.sin(u) * r, y, A.z + Math.cos(u) * r], [A.x + Math.sin(v) * r, y, A.z + Math.cos(v) * r], ep, h, 0.015, ep * 0.5)]);
    }
  };
  couronne(1.72, 0.05, 0.26, 0.09, Z.meca); couronne(1.46, 0.105, 0.05, 0.035, Z.cyan, 32);
  couronne(1.72, 3.22, 0.28, 0.3, Z.peint); couronne(1.6, 3.04, 0.08, 0.05, Z.blanc, 32); couronne(1.72, 3.46, 0.16, 0.1, Z.meca);
  for (const u of [0.9, 2.3, 4.0, 5.4]) {
    const x = A.x + Math.sin(u) * 1.7, z = A.z + Math.cos(u) * 1.7;
    a.push([Z.peint, barre([x, 0, z], [x, 3.2, z], 0.095, 10)], [Z.acier, barre([x, 3.5, z], [x * 0.6, PASS_Y + 2.5, A.z + (z - A.z) * 0.5], 0.03, 6)]);
    for (const y of [0.16, 1.1, 2.9]) a.push([Z.meca, rouleau(0.14, 0.12, 10, 0.025, T(x, y, z))]);
    a.push([Z.cyan, R(x - 0.015, x + 0.015, 1.25, 2.75, z - 0.11, z - 0.09, 0.004)]);
  }
  for (let k = 0; k < 24; k++) a.push([Z.acier, boulon([A.x + Math.sin(k * TAU / 24) * 1.72, 0.1, A.z + Math.cos(k * TAU / 24) * 1.72], [0, 1, 0], 0.028)]);
  a.push([Z.meca, R(A.x - 0.6, A.x + 0.6, 3.4, 3.85, A.z - 0.45, A.z + 0.45, 0.12)], [Z.noir, rouleau(0.3, 0.8, 14, 0.05, T(A.x, 4.05, A.z).multiply(RZ(Math.PI / 2)))], [Z.sombre, R(A.x - 1.6, A.x + 1.6, 3.42, 3.56, A.z - 0.08, A.z + 0.08, 0.02)], [Z.sombre, R(A.x - 0.08, A.x + 0.08, 3.4, 3.54, A.z - 1.6, A.z + 1.6, 0.02)]);
  ch.unique(a, 'asc');
}

// =================================================================== les postes de maintenance et le matériel
/** Chaque meuble est décrit autour de l'origine : x le long de la paroi, z vers la nef. */
const MEUBLES = {
  etabli(r) {
    const s = [[Z.acier, R(-1.65, 1.65, 0.92, 1.0, -0.45, 0.45, 0.025)], [Z.meca, R(-1.66, 1.66, 0.87, 0.92, -0.46, 0.46, 0.012)], [Z.noir, R(-1.6, 1.6, 1.5, 2.6, -0.62, -0.56, 0.02)]];
    for (const x of [-1.58, -0.55, 0.55, 1.58]) s.push([Z.sombre, R(x - 0.045, x + 0.045, 0, 0.87, -0.4, 0.4, 0.018)]);
    for (const x of [-1.07, 1.07]) for (let k = 0; k < 3; k++) s.push([Z.peint, R(x - 0.46, x + 0.46, 0.1 + k * 0.26, 0.34 + k * 0.26, 0.34, 0.42, 0.02)], [Z.acier, barre([x - 0.18, 0.28 + k * 0.26, 0.45], [x + 0.18, 0.28 + k * 0.26, 0.45], 0.012, 6)]);
    for (const x of [-1.5, 1.5]) s.push([Z.sombre, R(x - 0.04, x + 0.04, 1.0, 2.62, -0.62, -0.54, 0.012)]);
    for (let x = -1.42; x <= 1.43; x += 0.22) {
      const h = 0.25 + r() * 0.42, y = 2.4;
      s.push([Z.acier, barre([x, y - h, -0.53], [x, y, -0.53], 0.012 + r() * 0.012, 6)], [[Z.meca, Z.bronze, Z.jaune, Z.orange][r() * 4 | 0], R(x - 0.05, x + 0.05, y - h - 0.07, y - h + 0.02, -0.56, -0.5, 0.012)]);
      if (r() < 0.4) s.push([Z.acier, tube([[x - 0.07, y - h - 0.2, -0.53], [x, y - h - 0.27, -0.53], [x + 0.07, y - h - 0.2, -0.53]], 0.018, 6, 8)]);
    }
    s.push([Z.meca, R(1.17, 1.43, 1.0, 1.14, 0.1, 0.3, 0.035)], [Z.meca, R(1.39, 1.46, 1.1, 1.27, 0.09, 0.31, 0.018)], [Z.meca, R(1.21, 1.28, 1.1, 1.27, 0.09, 0.31, 0.018)], [Z.acier, barre([1.46, 1.15, 0.2], [1.68, 1.15, 0.2], 0.018)]);
    s.push([Z.orange, R(-1.4, -0.95, 1.0, 1.2, -0.2, 0.12, 0.05)], [Z.noir, R(-1.28, -1.07, 1.2, 1.24, -0.06, -0.02, 0.01)]);
    for (let k = 0; k < 7; k++) s.push([[Z.bronze, Z.acier, Z.meca][k % 3], rouleau(0.04 + r() * 0.07, 0.05 + r() * 0.13, 10, 0.012, T(-0.7 + k * 0.24 + r() * 0.1, 1.08, -0.1 + r() * 0.35))]);
    s.push([Z.peint, R(-0.75, 0.75, 2.68, 2.78, -0.62, -0.36, 0.03)], [Z.blanc, R(-0.65, 0.65, 2.66, 2.685, -0.52, -0.42, 0.004)]);
    return s;
  },
  console(r, ecrans) {
    const s = [[Z.meca, R(-1.1, 1.1, 0, 0.12, -0.45, 0.4, 0.03)], [Z.peint, R(-0.95, -0.55, 0.12, 0.9, -0.3, 0.2, 0.05)], [Z.peint, R(0.55, 0.95, 0.12, 0.9, -0.3, 0.2, 0.05)]];
    s.push([Z.sombre, transformer(R(-1.15, 1.15, -0.05, 0.05, -0.38, 0.38, 0.03), T(0, 0.98, 0.04).multiply(RX(0.22)))]);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) { const x = -0.9 + i * 0.13; s.push([(i * 3 + j) % 7 === 0 ? Z.ambre : Z.laque, transformer(R(-0.04, 0.04, 0, 0.018, -0.035, 0.035, 0.005), T(x, 1.05, 0.04).multiply(RX(0.22)).multiply(T(0, 0, (j - 1) * 0.11 + 0.06)))]); }
    s.push([Z.noir, transformer(R(0.35, 1.0, 0, 0.012, -0.28, 0.22, 0.004), T(0, 1.05, 0.04).multiply(RX(0.22)))]);
    s.push([Z.acier, barre([0, 0.95, -0.28], [0, 1.75, -0.36], 0.05, 10)], [Z.noir, R(-0.88, 0.88, 1.52, 2.52, -0.44, -0.34, 0.05)], [Z.meca, R(-0.3, 0.3, 1.75, 2.15, -0.52, -0.44, 0.06)]);
    ecrans.push([0, 2.02, -0.33, 0, 1.62, 0.86, 'diag']);
    // tabouret, tour de calcul et ses câbles
    s.push([Z.noir, rouleau(0.22, 0.09, 14, 0.035, T(-1.45, 0.62, 0.3))], [Z.acier, barre([-1.45, 0.05, 0.3], [-1.45, 0.6, 0.3], 0.035, 8)], [Z.meca, rouleau(0.26, 0.05, 14, 0.012, T(-1.45, 0.03, 0.3))]);
    s.push([Z.peint, R(1.3, 1.75, 0, 1.25, -0.4, 0.2, 0.04)]);
    for (let y = 0.2; y < 1.1; y += 0.16) s.push([Z.noir, R(1.36, 1.69, y, y + 0.08, 0.195, 0.215, 0.008)], [(y * 7 | 0) % 2 ? Z.cyan : Z.ambre, R(1.62, 1.65, y + 0.1, y + 0.125, 0.2, 0.215, 0.002)]);
    for (let k = 0; k < 3; k++) s.push([Z.noir, tube([[1.4 + k * 0.1, 0.9, -0.42], [1.2 + k * 0.1, 0.2, -0.55], [0.6, 0.03, -0.5 - k * 0.04], [0.1, 0.3, -0.38], [0, 1.0, -0.3]], 0.02, 5, 20)]);
    return s;
  },
  chariot(r) {
    const s = [];
    for (const [x, w, h, zone] of [[-1.0, 1.15, 1.15, Z.orange], [0.35, 0.85, 0.95, Z.jaune]]) {
      s.push([zone, R(x - w / 2, x + w / 2, 0.2, h, -0.32, 0.32, 0.04)], [Z.acier, R(x - w / 2 - 0.03, x + w / 2 + 0.03, h, h + 0.05, -0.35, 0.35, 0.015)]);
      for (let y = 0.28; y < h - 0.12; y += 0.17) s.push([Z.noir, R(x - w / 2 + 0.05, x + w / 2 - 0.05, y, y + 0.015, 0.32, 0.328, 0.003)], [Z.acier, barre([x - w * 0.32, y + 0.11, 0.345], [x + w * 0.32, y + 0.11, 0.345], 0.012, 6)]);
      for (const a of [-1, 1]) for (const b of [-1, 1]) s.push([Z.noir, rouleau(0.09, 0.07, 12, 0.018, T(x + a * (w / 2 - 0.1), 0.09, b * 0.24).multiply(RX(Math.PI / 2)))], [Z.meca, R(x + a * (w / 2 - 0.1) - 0.05, x + a * (w / 2 - 0.1) + 0.05, 0.12, 0.2, b * 0.24 - 0.06, b * 0.24 + 0.06, 0.012)]);
      for (let k = 0; k < 4; k++) s.push([[Z.acier, Z.meca, Z.noir][k % 3], barre([x - w / 2 + 0.15 + r() * 0.2, h + 0.08, -0.2 + k * 0.12], [x + r() * 0.3, h + 0.08, -0.22 + k * 0.13], 0.018 + r() * 0.015, 8)]);
    }
    // chandelle et cric
    for (const x of [1.25, 1.6]) {
      s.push([Z.meca, R(x - 0.16, x + 0.16, 0, 0.05, -0.16, 0.16, 0.012)], [Z.jaune, barre([x, 0.4, 0], [x, 0.72, 0], 0.045, 8)], [Z.acier, R(x - 0.08, x + 0.08, 0.72, 0.78, -0.08, 0.08, 0.015)]);
      for (let k = 0; k < 4; k++) s.push([Z.jaune, barre([x + Math.cos(k * TAU / 4 + 0.78) * 0.17, 0.05, Math.sin(k * TAU / 4 + 0.78) * 0.17], [x, 0.44, 0], 0.028, 6)]);
    }
    return s;
  },
  caisses(r) {
    const s = [];
    const caisse = (x, y, z, w, h, ry, zone) => {
      const m = T(x, y, z).multiply(RY(ry)), c = [[zone, R(-w / 2 + 0.03, w / 2 - 0.03, 0.02, h - 0.03, -w / 2 + 0.03, w / 2 - 0.03, 0.02)]];
      for (const a of [-1, 1]) for (const b of [-1, 1]) c.push([Z.meca, R(a * (w / 2 - 0.045) - 0.045, a * (w / 2 - 0.045) + 0.045, 0, h, b * (w / 2 - 0.045) - 0.045, b * (w / 2 - 0.045) + 0.045, 0.022)], [Z.acier, boulon([a * (w / 2 - 0.045), 0.07, b * w / 2], [0, 0, b], 0.018)], [Z.acier, boulon([a * (w / 2 - 0.045), h - 0.07, b * w / 2], [0, 0, b], 0.018)]);
      for (const yy of [0.05, h - 0.05]) for (const b of [-1, 1]) c.push([Z.meca, R(-w / 2 + 0.08, w / 2 - 0.08, yy - 0.045, yy + 0.045, b * (w / 2 - 0.03) - 0.03, b * (w / 2 - 0.03) + 0.03, 0.015)], [Z.meca, R(b * (w / 2 - 0.03) - 0.03, b * (w / 2 - 0.03) + 0.03, yy - 0.045, yy + 0.045, -w / 2 + 0.08, w / 2 - 0.08, 0.015)]);
      for (const b of [-1, 1]) c.push([zone === Z.peint ? Z.plaque : Z.peint, panneau(oct(-w * 0.32, 0.18, w * 0.32, h - 0.18, 0.08), b > 0 ? w / 2 - 0.035 : -w / 2, 0.035, 0.01)], [Z.noir, R(-w * 0.13, w * 0.13, h * 0.66, h * 0.72, b * (w / 2 + 0.012) - 0.025, b * (w / 2 + 0.012) + 0.025, 0.012)], [Z.jaune, R(-w * 0.15, w * 0.15, h * 0.32, h * 0.4, b * (w / 2 + 0.003) - 0.004, b * (w / 2 + 0.003) + 0.004, 0.002)]);
      for (const [zz, t] of c) s.push([zz, transformer(t, m)]);
    };
    caisse(-0.7, 0, 0, 1.2, 0.9, (r() - 0.5) * 0.3, Z.peint); caisse(0.65, 0, -0.1, 1.05, 0.8, (r() - 0.5) * 0.4, Z.sombre);
    caisse(-0.6, 0.91, 0.02, 0.9, 0.65, (r() - 0.5) * 0.6, Z.sombre);
    if (r() > 0.4) caisse(0.7, 0.81, -0.1, 0.7, 0.55, (r() - 0.5) * 0.7, Z.peint);
    for (const x of [1.5, 1.72]) s.push([Z.jaune, R(x - 0.09, x + 0.09, 0, 0.44, 0.05, 0.42, 0.04)], [Z.noir, R(x - 0.05, x + 0.05, 0.44, 0.48, 0.2, 0.26, 0.012)]);
    return s;
  },
  futs(r) {
    const s = [[Z.meca, R(-1.5, 1.5, 0.08, 0.13, -0.6, 0.6, 0.012)]];
    for (let x = -1.45; x <= 1.46; x += 0.13) s.push([Z.sombre, R(x - 0.025, x + 0.025, 0.13, 0.17, -0.58, 0.58, 0.006)]);
    for (const z of [-0.55, 0.55]) s.push([Z.jaune, R(-1.52, 1.52, 0, 0.16, z - 0.06, z + 0.06, 0.018)]);
    for (const [x, z] of [[-1.05, -0.22], [-0.38, -0.2], [0.3, -0.24], [-0.72, 0.3], [0.95, -0.15], [0.62, 0.28]]) {
      const zone = [Z.peint, Z.sombre, Z.orange, Z.jaune, Z.bronze][r() * 5 | 0];
      s.push([zone, rouleau(0.3, 0.92, 16, 0.045, T(x, 0.63, z))]);
      for (const y of [0.18, 0.45, 0.8, 1.08]) s.push([Z.meca, rouleau(0.315, 0.035, 16, 0.01, T(x, y, z))]);
      s.push([Z.acier, rouleau(0.05, 0.04, 8, 0.01, T(x + 0.14, 1.11, z + 0.06))], [Z.noir, R(x - 0.11, x + 0.11, 0.55, 0.72, z + 0.29, z + 0.312, 0.004)]);
    }
    return s;
  },
  gaz(r) {
    const s = [[Z.meca, R(-1.5, 0.1, 0, 0.08, -0.42, 0.1, 0.02)], [Z.sombre, R(-1.5, -1.42, 0.08, 1.35, -0.42, -0.34, 0.012)], [Z.sombre, R(0.02, 0.1, 0.08, 1.35, -0.42, -0.34, 0.012)], [Z.sombre, R(-1.5, 0.1, 1.28, 1.35, -0.42, -0.34, 0.012)]];
    for (let k = 0; k < 4; k++) {
      const x = -1.27 + k * 0.4, zone = [Z.peint, Z.orange, Z.peint, Z.laque][k];
      s.push([zone, rouleau(0.16, 1.35, 14, 0.07, T(x, 0.76, -0.15))], [Z.acier, rouleau(0.05, 0.14, 8, 0.012, T(x, 1.5, -0.15))], [Z.noir, R(x - 0.1, x + 0.1, 1.54, 1.6, -0.18, -0.12, 0.012)], [Z.jaune, rouleau(0.163, 0.13, 14, 0.004, T(x, 1.15, -0.15))]);
    }
    s.push([Z.noir, tube([[-1.4, 1.0, 0.03], [-0.7, 0.93, 0.05], [0.05, 1.0, 0.03]], 0.014, 5, 10)]);
    // dévidoir
    s.push([Z.peint, R(0.55, 0.65, 0, 1.05, -0.35, 0.25, 0.02)], [Z.peint, R(1.45, 1.55, 0, 1.05, -0.35, 0.25, 0.02)], [Z.meca, rouleau(0.22, 0.86, 14, 0.04, T(1.05, 0.72, -0.05).multiply(RZ(Math.PI / 2)))]);
    for (const x of [0.64, 1.46]) s.push([Z.acier, rouleau(0.44, 0.04, 16, 0.012, T(x, 0.72, -0.05).multiply(RZ(Math.PI / 2)))]);
    for (let k = 0; k < 11; k++) { const x = 0.72 + k * 0.066; s.push([Z.noir, tube(Array.from({ length: 13 }, (_, i) => [x + i * 0.0055, 0.72 + Math.sin(i * TAU / 12) * 0.3, -0.05 + Math.cos(i * TAU / 12) * 0.3]), 0.034, 6, 20)]); }
    s.push([Z.noir, tube([[1.4, 0.45, 0.1], [1.5, 0.05, 0.5], [1.0, 0.035, 0.8], [0.3, 0.035, 0.6]], 0.034, 6, 20)], [Z.bronze, barre([0.3, 0.035, 0.6], [0.05, 0.035, 0.55], 0.05, 8)]);
    return s;
  },
  // le groupe de parc, auprès d'un vaisseau
  groupe() {
    const s = [[Z.jaune, R(-0.75, 0.75, 0.3, 1.05, -0.45, 0.45, 0.09)], [Z.meca, R(-0.8, 0.8, 0.22, 0.32, -0.48, 0.48, 0.025)], [Z.sombre, R(-0.66, 0.1, 1.05, 1.2, -0.38, 0.38, 0.05)]];
    for (const a of [-0.52, 0.52]) for (const b of [-0.46, 0.46]) s.push([Z.noir, rouleau(0.2, 0.14, 16, 0.045, T(a, 0.2, b).multiply(RX(Math.PI / 2)))], [Z.acier, rouleau(0.08, 0.16, 10, 0.015, T(a, 0.2, b).multiply(RX(Math.PI / 2)))]);
    for (let y = 0.46; y < 0.92; y += 0.075) s.push([Z.noir, R(-0.62, -0.08, y, y + 0.032, 0.445, 0.46, 0.006)]);
    s.push([Z.meca, panneau(oct(0.08, 0.5, 0.66, 0.95, 0.06), 0.44, 0.03, 0.01)], [Z.cyan, R(0.18, 0.42, 0.74, 0.86, 0.47, 0.476, 0.003)], [Z.ambre, R(0.5, 0.56, 0.8, 0.86, 0.47, 0.48, 0.003)], [Z.rouge, rouleau(0.045, 0.04, 10, 0.012, T(0.52, 0.62, 0.48).multiply(RX(Math.PI / 2)))]);
    s.push([Z.acier, barre([0.8, 0.55, -0.3], [1.15, 0.75, -0.3], 0.022, 8)], [Z.acier, barre([0.8, 0.55, 0.3], [1.15, 0.75, 0.3], 0.022, 8)], [Z.noir, barre([1.15, 0.75, -0.34], [1.15, 0.75, 0.34], 0.032, 8)]);
    s.push([Z.noir, rouleau(0.07, 0.16, 8, 0.02, T(0.45, 1.12, 0.1))], [Z.ambre, rouleau(0.055, 0.08, 8, 0.02, T(0.45, 1.24, 0.1))]);
    return s;
  },
};
function postes(ch, ecrans) {
  const r = rng(137);
  MOBILIER.forEach(([type, x, z, , , , cap], i) => {
    const m = T(x, 0, z).multiply(RY(cap)), avant = [];
    const solides = MEUBLES[type](r, avant);
    ch.unique(solides, `m${i}`, { m });
    const p = new THREE.Vector3();
    for (const [ex, ey, ez, ry, w, h, genre] of avant) { p.set(ex, ey, ez).applyMatrix4(m); ecrans.push([p.x, p.y, p.z, cap + ry, w, h, genre]); }
  });
  // les câbles de parc, du groupe au flanc du vaisseau, à plat sur la dalle
  for (const [type, x, z] of MOBILIER) {
    if (type !== 'groupe') continue;
    const s = Math.sign(x), zr = RANGEES.reduce((b, [rx, rz]) => Math.sign(rx) === s && Math.abs(rz - z) < Math.abs(b - z) ? rz : b, 1e3);
    for (const [d, ray, zone] of [[0, 0.05, Z.noir], [0.16, 0.03, Z.jaune]]) {
      ch.unique([[zone, tube([[x - s * 0.55, 0.62, z + d], [x - s * 0.75, 0.06, z - 0.5 + d], [s * 18.25, ray, z + (zr - z) * 0.35 + d * 2], [s * 17.9, ray, zr + 0.8 + d], [s * 17.45, 0.35, zr + 0.7 + d], [s * 17.1, 0.85, zr + 0.7 + d]], ray, 7, 36)]], `mc${s}`);
    }
  }
  // cales devant les patins, et plots de balisage autour des emplacements
  for (const [x, z] of [...RANGEES]) {
    const s = [];
    for (const a of [-1.75, 1.75]) for (const b of [-2.6, 2.6]) s.push([Z.jaune, panneau([[-0.22, 0], [0.22, 0], [0.04, 0.2], [-0.04, 0.2]], -0.14, 0.28, 0.02).map(t => t.map(p => [p[0] + x + a, p[1], p[2] + z + b]))]);
    for (const a of [-4, 4]) for (const b of [-5.6, 6.2]) s.push([Z.meca, rouleau(0.09, 0.06, 10, 0.015, T(x + a, 0.03, z + b))], [Z.cyan, rouleau(0.05, 0.03, 10, 0.008, T(x + a, 0.065, z + b))]);
    ch.unique(s, `mc${Math.sign(x)}`);
  }
  // balisage encastré de l'allée centrale, de la porte au poste
  const l = [];
  for (let z = -38.4; z < -14; z += 1.6) for (const x of [-6.6, 6.6]) l.push([Z.meca, R(x - 0.11, x + 0.11, 0, 0.015, z - 0.22, z + 0.22, 0.004)], [z < -31 ? Z.ambre : Z.cyan, R(x - 0.04, x + 0.04, 0.012, 0.022, z - 0.15, z + 0.15, 0.003)]);
  ch.unique(l, 'mb');
}

// =================================================================== le dehors
function dehors(ch) {
  // parois latérales : bardage à tôles, encadrement des baies, contreforts
  const panneauExt = v => () => {
    const w = 4.75, s = [];
    const rangs = [[0.1, 2.1], [2.2, 4.3], [4.4, 6.4]];
    for (const [i, [y0, y1]] of rangs.entries()) {
      s.push([(i + v) % 3 === 0 ? Z.plaque : Z.peint, panneau(oct(-w / 2 + 0.05, y0, w / 2 - 0.05, y1, 0.34), 0, 0.14, 0.04, (i + v) % 2 ? [oct(-1.3, y0 + 0.5, 1.3, y0 + 0.72, 0.09), oct(-1.3, y1 - 0.72, 1.3, y1 - 0.5, 0.09)] : [])]);
      for (const x of [-w / 2 + 0.28, w / 2 - 0.28]) for (const y of [y0 + 0.22, y1 - 0.22]) s.push([Z.acier, boulon([x, y, 0.14], [0, 0, 1], 0.05)]);
    }
    s.push([Z.peint, panneau(oct(-w / 2 + 0.05, 9.45, w / 2 - 0.05, 10.9, 0.3), 0, 0.12, 0.035)]);
    return s;
  };
  const cadre = () => [[Z.sombre, panneau(oct(-BAIE_W / 2 - 0.2, BAIE_Y0 - 0.2, BAIE_W / 2 + 0.2, BAIE_Y1 + 0.2, 0.5), -0.02, 0.24, 0.06, [oct(-BAIE_W / 2 + 0.16, BAIE_Y0 + 0.16, BAIE_W / 2 - 0.16, BAIE_Y1 - 0.16, 0.34)])]];
  for (const s of [-1, 1]) {
    // repère du dehors : la paroi en |x| = 24, la troisième direction vers l'extérieur
    const face = z => pan(s * (LX + 0.9), z, 0, -s);
    TRAVEES.forEach((zc, i) => {
      for (const k of [-1, 1]) ch.poser(ch.piece(`ext${(i + (k > 0 ? 1 : 0)) % 2}`, panneauExt((i + (k > 0 ? 1 : 0)) % 2)), face(zc + k * 2.4), `x${s}`);
      for (const x of BAIES) ch.poser(ch.piece('cadreExt', cadre), face(zc + x), `x${s}`);
    });
    const c = [];
    for (const z of POTEAUX_Z) {
      c.push([Z.peint, R(s * 24 - 0.1, s * 24.75 + 0.1, 0, H - 1.6, z - 0.42, z + 0.42, 0.14)], [Z.meca, R(s * 24.4 - 0.55, s * 24.4 + 0.55, 0, 0.5, z - 0.6, z + 0.6, 0.1)]);
      c.push([Z.blanc, R(s * 24.86 - 0.02, s * 24.86 + 0.02, 6.4, 8.4, z - 0.07, z + 0.07, 0.006)]);
    }
    c.push([Z.sombre, R(s * 24.15 - 0.3, s * 24.15 + 0.3, 10.9, 11.3, -LZ - 1, LZ + 1, 0.07)], [Z.cyan, R(s * 24.46 - 0.02, s * 24.46 + 0.02, 11.05, 11.15, -LZ - 1, LZ + 1, 0.004)]);
    ch.unique(c, `x${s}`);
    // sur le toit : tôles à joints debout, trappes, groupes de ventilation, feux
    const angle = RZ(-s * PENTE), sur = (x, dy, z) => T(s * x, rampant(x) + dy, z).multiply(angle);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
      const v = (i * 2 + j + (s > 0 ? 1 : 0)) % 4;
      const g = ch.piece(`tuile${v}`, () => {
        const a = 2.6, b = 4.9, plat = t => transformer(t, RX(-Math.PI / 2));
        const c2 = [[v === 2 ? Z.plaque : Z.peint, plat(panneau(oct(-a, -b, a, b, 0.4), 0, 0.09, 0.03))]];
        if (v === 0) { for (let x = -a + 0.5; x < a; x += 0.62) c2.push([Z.sombre, R(x - 0.03, x + 0.03, 0.09, 0.17, -b + 0.35, b - 0.35, 0.012)]); }
        else if (v === 1) { c2.push([Z.sombre, plat(panneau(oct(-1.6, -3.2, 1.6, 3.2, 0.3), 0.08, 0.1, 0.03))]); for (let z = -2.6; z < 2.7; z += 0.52) c2.push([Z.noir, R(-1.3, 1.3, 0.18, 0.22, z - 0.1, z + 0.1, 0.012)]); }
        else if (v === 2) c2.push([Z.meca, R(-1.2, 1.2, 0.09, 0.62, -1.9, 0.4, 0.14)], [Z.noir, rouleau(0.7, 0.08, 16, 0.02, T(0, 0.66, -0.75))], [Z.acier, R(-0.68, 0.68, 0.69, 0.73, -0.8, -0.7, 0.012)], [Z.acier, R(-0.05, 0.05, 0.69, 0.73, -1.43, -0.07, 0.012)], [Z.sombre, R(-0.8, 0.8, 0.09, 0.4, 1.4, 3.3, 0.1)], [Z.bronze, barre([0.95, 0.24, 0.4], [0.95, 0.24, 4.2], 0.12, 10)]);
        else c2.push([Z.plaque, plat(panneau(oct(-2.0, -4.2, 2.0, -0.3, 0.5), 0.08, 0.06, 0.02))], [Z.plaque, plat(panneau(oct(-2.0, 0.3, 2.0, 4.2, 0.5), 0.08, 0.06, 0.02))]);
        for (const x of [-a + 0.3, a - 0.3]) for (let z = -b + 0.35; z < b; z += 1.35) c2.push([Z.acier, boulon([x, 0.09, z], [0, 1, 0], 0.05)]);
        return c2;
      });
      ch.poser(g, sur(10.4 + j * 5.35, 0.27, -25.6 + i * 10.25), `xt${s}`);
    }
    const r = [];
    for (let z = -LZ; z <= LZ; z += 4) r.push([Z.meca, R(s * FENTE - 0.5, s * FENTE + 0.5, FAITE + 0.5, FAITE + 0.72, z - 0.16, z + 0.16, 0.05)], [Z.ambre, R(s * FENTE - 0.07, s * FENTE + 0.07, FAITE + 0.72, FAITE + 0.82, z - 0.07, z + 0.07, 0.02)]);
    r.push([Z.acier, R(s * (FENTE + 0.62) - 0.05, s * (FENTE + 0.62) + 0.05, FAITE + 0.2, FAITE + 0.3, -LZ, LZ, 0.012)]);
    ch.unique(r, `xt${s}`);
  }
  // antennes, mâts et feux aux angles du fond
  const a = [];
  for (const x of [-20, 20]) {
    a.push([Z.meca, R(x - 0.6, x + 0.6, 11, 12.4, 31.2, 31.9, 0.1)], [Z.acier, barre([x, 12.4, 31.55], [x, 17.5, 31.55], 0.07, 8)], [Z.rouge, rouleau(0.11, 0.2, 8, 0.04, T(x, 17.6, 31.55))]);
    for (const y of [14, 15.4, 16.6]) a.push([Z.acier, barre([x - 0.6, y, 31.55], [x + 0.6, y, 31.55], 0.03, 6)]);
  }
  // façade et fond : grandes tôles
  for (const s of [-1, 1]) for (const [y0, y1] of [[0.2, 3.6], [3.8, 7.2], [7.4, 10.8]]) for (let k = 0; k < 2; k++) {
    const x0 = s > 0 ? 14.4 + k * 4.75 : -23.9 + k * 4.75, x1 = x0 + 4.65;
    a.push([k ? Z.peint : Z.plaque, panneau(oct(x0, y0, x1, y1, 0.5), -LZ - 1.12, 0.14, 0.04)]);
    for (const x of [x0 + 0.35, x1 - 0.35]) for (const y of [y0 + 0.3, y1 - 0.3]) a.push([Z.acier, boulon([x, y, -LZ - 1.12], [0, 0, -1], 0.05)]);
  }
  for (let k = 0; k < 10; k++) for (const [y0, y1] of [[0.2, 5.4], [5.6, 10.8]]) {
    const x0 = -23.9 + k * 4.78, x1 = x0 + 4.68;
    a.push([(k + (y0 > 1)) % 2 ? Z.peint : Z.plaque, panneau(oct(x0, y0, x1, y1, 0.6), LZ + 0.98, 0.14, 0.04)]);
    for (const x of [x0 + 0.4, x1 - 0.4]) for (const y of [y0 + 0.4, y1 - 0.4]) a.push([Z.acier, boulon([x, y, LZ + 1.12], [0, 0, 1], 0.05)]);
  }
  // les pignons, au-dessus de la porte et du fond : tôles boulonnées, bandeau et grille d'aération
  for (const [z, n] of [[-LZ - 1.12, -1], [LZ + 0.98, 1]]) {
    const zf = n < 0 ? z : z + 0.14;
    for (const [j, [y0, y1]] of [[H + 0.35, H + 2.45], [H + 2.65, FAITE - 0.25]].entries()) {
      const demi = LX - (y1 - H) / (FAITE - H) * (LX - FENTE) - 0.1, nb = Math.max(2, Math.round(2 * demi / 4.2)), w = 2 * demi / nb;
      for (let k = 0; k < nb; k++) {
        const x0 = -demi + k * w + 0.07, x1 = x0 + w - 0.14;
        a.push([(j + k) % 2 ? Z.peint : Z.plaque, panneau(oct(x0, y0, x1, y1, 0.45), z, 0.14, 0.04, (j + k) % 3 === 1 ? [oct(x0 + 0.7, y0 + 0.7, x1 - 0.7, y0 + 0.92, 0.09), oct(x0 + 0.7, y1 - 0.92, x1 - 0.7, y1 - 0.7, 0.09)] : [])]);
        for (const x of [x0 + 0.3, x1 - 0.3]) for (const y of [y0 + 0.28, y1 - 0.28]) a.push([Z.acier, boulon([x, y, zf], [0, 0, n], 0.05)]);
      }
    }
    a.push([Z.sombre, R(-LX - 1, LX + 1, H + 0.02, H + 0.24, z - 0.04, z + 0.2, 0.05)]);
  }
  // le parvis : bornes éclairées
  for (const s of [-1, 1]) for (let z = -LZ - PARVIS + 1; z < -LZ - 1.5; z += 2) a.push([Z.sombre, R(s * 22.6 - 0.12, s * 22.6 + 0.12, 0, 1.05, z - 0.12, z + 0.12, 0.04)], [Z.ambre, R(s * 22.6 - 0.07, s * 22.6 + 0.07, 1.05, 1.13, z - 0.07, z + 0.07, 0.02)]);
  for (const s of [-1, 1]) a.push([Z.jaune, barre([s * 22.6, 0.92, -LZ - PARVIS + 1], [s * 22.6, 0.92, -LZ - 2], 0.05, 8)]);
  for (let x = -12; x <= 12; x += 3) a.push([Z.meca, R(x - 0.45, x + 0.45, 0, 0.06, -LZ - PARVIS - 0.55, -LZ - PARVIS - 0.1, 0.015)], [Z.ambre, R(x - 0.3, x + 0.3, 0.055, 0.085, -LZ - PARVIS - 0.42, -LZ - PARVIS - 0.22, 0.006)]);
  ch.unique(a, 'xf');
}

// =================================================================== vitres, écrans, enseignes
function vitres(groupe) {
  const pts = [];
  for (const s of [-1, 1]) for (const zc of TRAVEES) for (const x of BAIES) pts.push([s * (LX + 0.27), (BAIE_Y0 + BAIE_Y1) / 2, zc + s * x, -s * Math.PI / 2, BAIE_W - 0.2, BAIE_Y1 - BAIE_Y0 - 0.2]);
  for (const x of [-4.1, -2.05, 0, 2.05, 4.1]) pts.push([x, 6.9, 28.42, Math.PI, 1.9, 1.9]);
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x8fb9c9, roughness: 0.06, metalness: 0.85, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }), pts.length);
  const o = new THREE.Object3D();
  pts.forEach(([x, y, z, ry, w, h], i) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(w, h, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.computeBoundingSphere(); groupe.add(m);
}

/** Un atlas : les écrans et les enseignes tiennent dans une seule texture et un seul appel de dessin. */
function affichages(groupe, ecrans) {
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), r = rng(19), cases = new Map();
  let y = 0;
  const reserver = (nom, w, h, peindre) => { g.save(); g.translate(0, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); peindre(w, h); g.restore(); cases.set(nom, [0, y, w, h]); y += h + 2; };
  reserver('diag', 384, 204, (w, h) => {
    g.fillStyle = '#031318'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(80,210,230,.25)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    g.strokeStyle = '#7fe6f4'; g.lineWidth = 2.5;
    g.beginPath(); g.ellipse(118, 112, 40, 70, 0, 0, 7); g.stroke(); g.strokeRect(60, 96, 20, 62); g.strokeRect(156, 96, 20, 62);
    g.fillStyle = '#d8f6f8'; g.font = 'bold 18px system-ui, sans-serif'; g.fillText('LE CAURI · DIAGNOSTIC', 14, 26);
    g.font = '12px system-ui, sans-serif';
    ['Nacelles', 'Étanchéité', 'Batteries', 'Rampe', 'Projecteurs'].forEach((t, i) => { const yy = 60 + i * 28, v = 0.55 + r() * 0.45; g.fillStyle = '#d8f6f8'; g.fillText(t, 210, yy); g.fillStyle = '#123a40'; g.fillRect(288, yy - 10, 80, 10); g.fillStyle = v < 0.7 ? '#ffb347' : '#5fe8c0'; g.fillRect(288, yy - 10, 80 * v, 10); });
  });
  reserver('carte', 384, 220, (w, h) => {
    g.fillStyle = '#04141c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2f9fb8'; g.lineWidth = 1.5;
    for (let i = 1; i < 6; i++) { g.beginPath(); g.arc(w * 0.4, h * 0.55, i * 22, 0, 7); g.stroke(); }
    for (let i = 0; i < 26; i++) { g.fillStyle = i % 5 ? '#6fd6ea' : '#ffb347'; g.fillRect(40 + r() * 230, 40 + r() * 150, 3 + r() * 14, 3 + r() * 8); }
    g.fillStyle = '#d8f6f8'; g.font = 'bold 18px system-ui, sans-serif'; g.fillText('TRAFIC · NÉRÉIDE', 12, 24);
    g.font = '11px ui-monospace, monospace';
    for (let i = 0; i < 9; i++) g.fillText(`CAURI ${String(i + 1).padStart(2, '0')}  ${i === 0 ? 'POSTE' : 'QUAI '}  ${(70 + r() * 30) | 0} %`, 262, 48 + i * 18);
  });
  const peint = (nom, texte, w, h, taille, { fond = '#b88a18', encre = '#14161a', sous = '' } = {}) => reserver(nom, w, h, () => {
    g.fillStyle = fond; g.fillRect(0, 0, w, h); g.strokeStyle = encre; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18);
    g.fillStyle = encre; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${taille}px system-ui, sans-serif`;
    g.fillText(texte, w / 2, sous ? h * 0.42 : h * 0.53, w - 40);
    if (sous) { g.font = `${taille * 0.36}px system-ui, sans-serif`; g.fillText(sous, w / 2, h * 0.78, w - 40); }
    // la peinture s'écaille
    for (let i = 0; i < w * h / 160; i++) { g.fillStyle = `rgba(40,40,36,${r() * 0.55})`; g.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 2.5); }
  });
  peint('nom', 'HANGAR DES CAURIS', 768, 104, 62, { fond: '#1a2024', encre: '#d9d5c4' });
  for (const t of ['A1', 'A2', 'A3', 'A4']) peint(t, t, 128, 100, 66, { fond: '#1a2024', encre: '#e0a93a' });
  for (const t of ['B1', 'B2']) peint(t, t, 128, 100, 66, { fond: '#1a2024', encre: '#e0a93a' });
  peint('B3', 'B3', 128, 100, 66, { fond: '#1a2024', encre: '#e0a93a' }); peint('B4', 'B4', 128, 100, 66, { fond: '#1a2024', encre: '#e0a93a' });
  peint('danger', 'HAUTE TENSION', 320, 96, 34, { sous: 'Coupez avant d’ouvrir' });
  peint('decollage', 'AIRE DE DÉCOLLAGE', 448, 96, 38, { sous: 'Restez derrière la ligne jaune', fond: '#8f2f1c', encre: '#efe6d6' });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const plans = [...ecrans];
  // les enseignes : [x, y, z, ry, largeur, hauteur, case]
  plans.push([0, 12.2, LZ - 0.12, Math.PI, 11, 1.5, 'nom'], [0, HPORTE + 0.45, -LZ + 0.52, 0, 6.5, 0.72, 'nom'], [0, HPORTE + 0.45, -LZ - 1.47, Math.PI, 6.5, 0.72, 'nom']);
  for (const s of [-1, 1]) RANGEES.filter(p => Math.sign(p[0]) === s).forEach(([, z], i) => plans.push([s * (LX - 0.14), 5.8, z, -s * Math.PI / 2, 1.15, 0.86, `${s < 0 ? 'A' : 'B'}${i + 1}`]));
  for (const s of [-1, 1]) plans.push([s * (LX - 0.14), 2.1, -30, -s * Math.PI / 2, 1.1, 0.34, 'danger'], [s * (PORTE + 3.2), 2.3, -LZ + 0.16, 0, 2.8, 0.6, 'decollage']);
  const pos = [], uv = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), HAUT = new THREE.Vector3(0, 1, 0);
  for (const [x, yy, z, ry, w, h, nom] of plans) {
    const [cx, cy, cw, ch] = cases.get(nom);
    q.setFromAxisAngle(HAUT, ry);
    const coins = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    for (const [a, b] of coins) {
      v.set(a * w / 2, b * h / 2, 0).applyQuaternion(q); pos.push(v.x + x, v.y + yy, v.z + z);
      uv.push((cx + (a + 1) / 2 * cw) / N, 1 - (cy + (1 - (b + 1) / 2) * ch) / N);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, color: 0xc8c8c8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  groupe.add(m);
}

// =================================================================== la dalle
/** Tuile de 4 m : RG = pente (normale), B = teinte, A = rugosité. Quatre plaques, joints, vis, larmé, rayures. */
async function tuileSol(N, souffler) {
  const reprendre = cadence(souffler);
  const h = new Float32Array(N * N), teinte = new Float32Array(N * N), rug = new Float32Array(N * N), r = rng(23);
  const n2 = N / 2, a = bruit(n2, 8, 5, 61); await souffler();
  const b = bruit(n2, 64, 3, 62), M = N / 4;                                // M : pixels par mètre
  await souffler();
  const ech = (j, k) => (j >> 1) * n2 + (k >> 1);
  for (let j = 0, i = 0; j < N; j++, await reprendre()) for (let k = 0; k < N; k++, i++) {
    const x = k / M, z = j / M, px = x % 2, pz = z % 2, plaque = (x / 2 | 0) + 2 * (z / 2 | 0);
    const bord = Math.min(px, 2 - px, pz, 2 - pz);                          // distance au joint
    const u0 = a[ech(j, k)] - 0.5, u1 = b[ech(j, k)] - 0.5;
    let hh = u0 * 0.0016 + u1 * 0.0009, t = 0.78 + u0 * 0.55 + u1 * 0.3, ro = 0.6 + u0 * 0.5 + u1 * 0.2;
    t *= [1, 0.86, 1.1, 0.94][plaque];
    if (bord < 0.014) { hh -= 0.008; t *= 0.28; ro = 0.9; }
    else if (bord < 0.03) { hh -= 0.008 * (1 - (bord - 0.014) / 0.016); t *= 1.12; ro -= 0.16; }     // chanfrein poli
    for (const cx of [0.11, 1.89]) for (const cz of [0.11, 1.89, 1.0]) {
      const d = Math.hypot(px - cx, pz - cz);
      if (d < 0.034) { hh += d < 0.018 ? 0.002 : -0.005; t *= d < 0.018 ? 1.35 : 0.4; ro = d < 0.018 ? 0.34 : 0.85; }
    }
    if (plaque === 1 && bord > 0.17) {            // tôle larmée
      const u = (x + z) * 11, w = (x - z) * 11, cu = Math.floor(u), cw = Math.floor(w), fu = u - cu - 0.5, fw = w - cw - 0.5;
      const e = (cu + cw) & 1 ? Math.hypot(fu * 1.1, fw * 3.4) : Math.hypot(fu * 3.4, fw * 1.1);
      if (e < 0.5) { const k2 = Math.min(1, (0.5 - e) * 4); hh += 0.0032 * k2; t *= 1 + 0.22 * k2; ro -= 0.22 * k2; }
    }
    h[i] = hh; teinte[i] = t; rug[i] = ro;
  }
  await souffler();
  for (let n = 0; n < 900; n++) {                 // rayures
    let x = r() * N, y = r() * N; const an = r() * TAU, l = 6 + r() * r() * 160, clair = 0.1 + r() * 0.3;
    for (let s = 0; s < l; s++) {
      x += Math.cos(an); y += Math.sin(an);
      const i = (((y | 0) % N + N) % N) * N + ((x | 0) % N + N) % N, f = Math.sin(s / l * Math.PI);
      teinte[i] += clair * f; rug[i] -= 0.22 * f; h[i] -= 0.0004 * f;
    }
  }
  const data = new Uint8Array(N * N * 4), pas = 4 / N;
  const o = v => Math.max(0, Math.min(255, v * 255));
  await souffler();
  for (let j = 0, i = 0; j < N; j++, await reprendre()) for (let k = 0; k < N; k++, i++) {
    const dx = (h[j * N + (k + 1) % N] - h[j * N + (k + N - 1) % N]) / (2 * pas), dz = (h[((j + 1) % N) * N + k] - h[((j + N - 1) % N) * N + k]) / (2 * pas);
    data[i * 4] = o(-dx * 0.55 + 0.5); data[i * 4 + 1] = o(-dz * 0.55 + 0.5); data[i * 4 + 2] = o(teinte[i] * 0.5); data[i * 4 + 3] = o(rug[i]);
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
const SOL_X = LX, SOL_Z0 = -LZ - PARVIS, SOL_Z1 = LZ;
/** Les marquages (couleur et couverture). */
function peinture(k) {
  const c = document.createElement('canvas'); c.width = 2 * SOL_X * k; c.height = (SOL_Z1 - SOL_Z0) * k;
  const g = c.getContext('2d'), X = x => (x + SOL_X) * k, Zz = z => (z - SOL_Z0) * k;
  const JAUNE = '#c09022', BLANC = '#a9ada4', ROUGE = '#8f2f1c', CYAN = '#3aa8b8';
  const trait = (pts, coul, l, tirets) => { g.strokeStyle = coul; g.lineWidth = l * k; g.setLineDash(tirets ? tirets.map(v => v * k) : []); g.beginPath(); pts.forEach(([x, z], i) => i ? g.lineTo(X(x), Zz(z)) : g.moveTo(X(x), Zz(z))); g.stroke(); };
  const rect = (x0, z0, x1, z1, coul, l) => trait([[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]], coul, l);
  const raye = (x0, z0, x1, z1, fond = JAUNE) => {
    g.save(); g.beginPath(); g.rect(X(x0), Zz(z0), (x1 - x0) * k, (z1 - z0) * k); g.clip();
    g.fillStyle = fond; g.fillRect(X(x0), Zz(z0), (x1 - x0) * k, (z1 - z0) * k);
    g.strokeStyle = '#15161a'; g.lineWidth = 0.35 * k; g.setLineDash([]);
    const h = Math.max(x1 - x0, z1 - z0);
    for (let d = -h; d < 2 * h; d += 0.95) { g.beginPath(); g.moveTo(X(x0 + d), Zz(z0)); g.lineTo(X(x0 + d - h), Zz(z0 + h)); g.stroke(); }
    g.restore();
  };
  const texte = (t, x, z, taille, coul, angle = 0) => { g.save(); g.translate(X(x), Zz(z)); g.rotate(angle); g.fillStyle = coul; g.font = `bold ${taille * k}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 0); g.restore(); };
  // les emplacements : cadre, coins, numéro, ligne de guidage
  for (const s of [-1, 1]) RANGEES.filter(p => Math.sign(p[0]) === s).forEach(([x, z], i) => {
    rect(x - 4, z - 5.6, x + 4, z + 6.2, JAUNE, 0.18);
    for (const a of [-1, 1]) for (const b of [-1, 1]) trait([[x + a * 3.6, z + (b < 0 ? -4.2 : 4.8)], [x + a * 3.6, z + (b < 0 ? -5.2 : 5.8)], [x + a * 2.6, z + (b < 0 ? -5.2 : 5.8)]], BLANC, 0.1);
    texte(`${s < 0 ? 'A' : 'B'}${i + 1}`, x - s * 5.1, z, 1.35, JAUNE, s * Math.PI / 2);
    trait([[x - s * 4, z], [s * 8, z], [s * 6.9, z + 1]], BLANC, 0.07, [0.6, 0.4]);
  });
  // le poste : cercle d'appontage, croix, axe de sortie
  rect(POSTE.x - 4.2, POSTE.z - 5.8, POSTE.x + 4.2, POSTE.z + 7, JAUNE, 0.22);
  g.setLineDash([]);
  for (const [ray, coul, l] of [[5.4, BLANC, 0.14], [5.75, BLANC, 0.05]]) { g.strokeStyle = coul; g.lineWidth = l * k; g.beginPath(); g.arc(X(POSTE.x), Zz(POSTE.z + 0.4), ray * k, 0, TAU); g.stroke(); }
  trait([[0, -38], [0, -14.4]], JAUNE, 0.14);
  for (let z = -35; z < -15; z += 4) { g.fillStyle = JAUNE; g.beginPath(); g.moveTo(X(0), Zz(z - 0.8)); g.lineTo(X(0.75), Zz(z + 0.25)); g.lineTo(X(0.3), Zz(z + 0.25)); g.lineTo(X(0), Zz(z - 0.15)); g.lineTo(X(-0.3), Zz(z + 0.25)); g.lineTo(X(-0.75), Zz(z + 0.25)); g.fill(); }
  texte('01', 0, -15.1, 1.5, BLANC);
  // les couloirs de circulation : bords, passages piétons
  for (const x of [-7.4, 7.4]) trait([[x, -30], [x, 29]], BLANC, 0.14, [2, 1.2]);
  for (const x of [-19.9, 19.9]) trait([[x, -30], [x, 27]], JAUNE, 0.12);
  for (const x of [-22.4, 22.4]) trait([[x, -30], [x, 27]], JAUNE, 0.12);
  for (let x = -6.6; x <= 6.7; x += 1.1) { g.fillStyle = BLANC; g.fillRect(X(x - 0.3), Zz(17), 0.6 * k, 2.6 * k); }
  // l'ascenseur
  g.setLineDash([]);
  for (const [ray, coul, l] of [[2.7, CYAN, 0.14], [3.1, JAUNE, 0.2]]) { g.strokeStyle = coul; g.lineWidth = l * k; g.beginPath(); g.arc(X(ASCENSEUR_HANGAR.x), Zz(ASCENSEUR_HANGAR.z), ray * k, 0, TAU); g.stroke(); }
  texte('ASCENSEUR · TOUR', 0, 20.9, 0.62, BLANC);
  // le seuil de la porte et le parvis
  raye(-PORTE, -LZ - 0.9, PORTE, -LZ + 0.5);
  rect(-11, -LZ - PARVIS + 0.8, 11, -LZ - 1.6, BLANC, 0.16);
  texte('DÉCOLLAGE · NE PAS STATIONNER', 0, -LZ + 1.6, 0.85, ROUGE);
  trait([[-PORTE, -LZ + 2.6], [PORTE, -LZ + 2.6]], ROUGE, 0.16);
  // zones interdites devant les armoires et les échelles
  for (const s of [-1, 1]) { raye(s > 0 ? 20.4 : -22.9, 27.7, s > 0 ? 22.9 : -20.4, 29.2); raye(s > 0 ? 22.35 : -22.95, -28, s > 0 ? 22.95 : -22.35, -23); }
  return c;
}
/** R : huile et cambouis, V : crasse, B : peinture arrachée. */
function salissures(k) {
  const c = document.createElement('canvas'); c.width = 2 * SOL_X * k; c.height = (SOL_Z1 - SOL_Z0) * k;
  const g = c.getContext('2d'), X = x => (x + SOL_X) * k, Zz = z => (z - SOL_Z0) * k, r = rng(29);
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'lighter';
  const tache = (x, z, ray, rgb, a) => {
    const d = g.createRadialGradient(X(x), Zz(z), 0, X(x), Zz(z), ray * k);
    d.addColorStop(0, `rgba(${rgb},${a})`); d.addColorStop(0.6, `rgba(${rgb},${a * 0.65})`); d.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = d; g.beginPath(); g.arc(X(x), Zz(z), ray * k, 0, TAU); g.fill();
  };
  // sous les vaisseaux : des coulures d'huile, des éclaboussures
  for (const [x, z] of [...RANGEES, [POSTE.x, POSTE.z]]) for (let i = 0; i < 16; i++) {
    const gros = i < 3, px = x + (r() - 0.5) * (gros ? 4.4 : 7), pz = z + (r() - 0.35) * (gros ? 7 : 11);
    tache(px, pz, gros ? 0.35 + r() * 0.7 : 0.05 + r() * 0.16, '255,0,0', gros ? 0.75 : 0.9);
    if (gros) for (let j = 0; j < 14; j++) tache(px + (r() - 0.5) * 2.4, pz + (r() - 0.5) * 2.4, 0.03 + r() * 0.08, '255,0,0', 0.8);
  }
  for (const [, x, z] of MOBILIER) for (let i = 0; i < 5; i++) tache(x + (r() - 0.5) * 3, z + (r() - 0.5) * 3, 0.1 + r() * 0.35, '255,0,0', 0.6);
  // la crasse : nuages partout, plus dense contre les parois et sur les passages
  for (let i = 0; i < 700; i++) tache((r() - 0.5) * 2 * SOL_X, SOL_Z0 + r() * (SOL_Z1 - SOL_Z0), 0.4 + r() * r() * 3.5, '0,255,0', 0.06 + r() * 0.16);
  for (let i = 0; i < 500; i++) { const s = r() < 0.5 ? -1 : 1; tache(s * (SOL_X - r() * r() * 2.4), SOL_Z0 + 8 + r() * 62, 0.2 + r() * 0.8, '0,255,0', 0.22); }
  // traces de pneus des chariots, du poste à la porte et le long des allées
  g.lineCap = 'round';
  for (let i = 0; i < 44; i++) {
    const x0 = (r() - 0.5) * 16, z0 = -34 + r() * 60, x1 = x0 + (r() - 0.5) * 20, z1 = z0 + (r() - 0.5) * 26;
    for (const d of [0, 0.75]) {
      g.strokeStyle = `rgba(0,${150 + r() * 100 | 0},0,${0.1 + r() * 0.22})`; g.lineWidth = (0.09 + r() * 0.08) * k;
      g.beginPath(); g.moveTo(X(x0 + d), Zz(z0)); g.quadraticCurveTo(X((x0 + x1) / 2 + 5 * (r() - 0.5) + d), Zz(z0), X(x1 + d), Zz(z1)); g.stroke();
    }
  }
  // peinture arrachée : éclats et passages répétés
  for (let i = 0; i < 9000; i++) { const x = (r() - 0.5) * 2 * SOL_X, z = SOL_Z0 + r() * (SOL_Z1 - SOL_Z0); g.fillStyle = `rgba(0,0,255,${0.3 + r() * 0.6})`; g.fillRect(X(x), Zz(z), (0.02 + r() * r() * 0.22) * k, (0.02 + r() * r() * 0.16) * k); }
  for (let i = 0; i < 180; i++) tache((r() - 0.5) * 2 * SOL_X, SOL_Z0 + r() * (SOL_Z1 - SOL_Z0), 0.4 + r() * 1.4, '0,0,255', 0.25 + r() * 0.35);
  return c;
}

// ------------------------------------------------------------------ l'occlusion et les ombres des lampes, cuites une fois
/** Les volumes qui font de l'ombre à la dalle : [x0, y0, z0, x1, y1, z1]. */
function occultants() {
  const b = [];
  for (const [x, z] of RANGEES) b.push([x - 1.85, 0.16, z - 4.5, x + 1.85, 2.7, z + 4.4], [x - 2.75, 0.55, z + 0.1, x + 2.75, 1.9, z + 4.5]);
  for (const s of [-1, 1]) b.push([s > 0 ? PASS_X : -LX, PASS_Y - 0.2, -LZ, s > 0 ? LX : -PASS_X, PASS_Y, LZ]);
  b.push([-20.7, PASS_Y - 0.2, 28.7, 20.7, PASS_Y, LZ], [-5.2, PASS_Y - 0.4, 28.2, 5.2, PASS_Y, LZ]);
  for (const [, x, z, hx, hz, h] of MOBILIER) b.push([x - hx, 0.05, z - hz, x + hx, h, z + hz]);
  return b;
}
/** Calculée par le processeur, par tranches : un nuanceur à si longues boucles figerait l'image à sa compilation. */
async function cuire(q, reprendre) {
  const boites = occultants(), n = boites.length, W = q === 'low' ? 138 : 196, H2 = Math.round(W * (SOL_Z1 - SOL_Z0) / (2 * SOL_X));
  const data = new Uint8Array(W * H2 * 4), lampes = LAMPES.map(l => ({ x: l[0], y: l[1], z: l[2], r2: l[3] * l[3], force: (l[4] + l[5] + l[6]) / 3, cone: l[7] }));
  const ECARTS = Array.from({ length: 4 }, (_, s) => { const an = s * 2.4 + 0.7, ray = 0.3 + 0.24 * s; return [Math.cos(an) * ray, Math.sin(an) * ray]; });
  const coupe = (ox, oy, oz, dx, dy, dz) => {                  // le segment o → o + d traverse-t-il une boîte ?
    const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
    for (let i = 0; i < n; i++) {
      const b = boites[i];
      let a = (b[0] - ox) * ix, c = (b[3] - ox) * ix, t0 = a < c ? a : c, t1 = a < c ? c : a;
      a = (b[1] - oy) * iy; c = (b[4] - oy) * iy; t0 = Math.max(t0, a < c ? a : c); t1 = Math.min(t1, a < c ? c : a);
      if (t1 < t0) continue;
      a = (b[2] - oz) * iz; c = (b[5] - oz) * iz; t0 = Math.max(t0, a < c ? a : c); t1 = Math.min(t1, a < c ? c : a);
      if (t1 > (t0 > 0 ? t0 : 0) && t0 < 1) return true;
    }
    return false;
  };
  const doux = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let j = 0, k = 0; j < H2; j++) {
    const pz = SOL_Z0 + (j + 0.5) / H2 * (SOL_Z1 - SOL_Z0);
    for (let i = 0; i < W; i++, k += 4) {
      const px = -SOL_X + (i + 0.5) / W * 2 * SOL_X;
      let vu = 0, tout = 1e-4;
      for (const L of lampes) {
        const dx = L.x - px, dy = L.y - 0.03, dz = L.z - pz, l2 = dx * dx + dy * dy + dz * dz;
        if (l2 >= L.r2) continue;
        const ly = dy / Math.sqrt(l2), f = 1 - l2 / L.r2, att = f * f / (1 + l2 * 0.045) * (1 + (doux(0.15, 0.85, ly) - 1) * L.cone) * ly * L.force;
        if (att < 6e-3) continue;
        let v = 0;
        for (const [ex, ez] of ECARTS) if (!coupe(px, 0.03, pz, dx + ex, dy, dz + ez)) v++;
        vu += att * v / ECARTS.length; tout += att;
      }
      let ao = 1;
      for (const b of boites) {
        if (b[1] > 1) continue;
        const ex = Math.abs(px - (b[0] + b[3]) / 2) - (b[3] - b[0]) / 2, ez = Math.abs(pz - (b[2] + b[5]) / 2) - (b[5] - b[2]) / 2;
        if (ex > 1.6 || ez > 1.6) continue;
        const d = Math.hypot(Math.max(ex, 0), Math.max(ez, 0)) + Math.min(Math.max(ex, ez), 0), haut = Math.min(b[4] - b[1], 2.4);
        ao *= 1 - 0.62 * (1 - Math.min(b[1], 1) * 0.5) * (1 - doux(-0.7, 0.25 + haut * 0.45, d));
        ao *= 1 - 0.3 * (1 - doux(-0.05, 0.22, d));
      }
      const mur = pz < -LZ ? 9 : Math.min(LX - Math.abs(px), LZ - pz);
      ao *= 0.45 + 0.55 * doux(0, 2, mur);
      data[k] = vu / tout * 255; data[k + 1] = Math.max(0, Math.min(1, ao)) * 255; data[k + 3] = 255;
    }
    await reprendre();
  }
  const t = new THREE.DataTexture(data, W, H2);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

async function dalle(renderer, q, souffler) {
  const k = q === 'low' ? 18 : 30;
  const detail = await tuileSol(q === 'low' ? 512 : 1024, souffler); await souffler();
  const tp = new THREE.CanvasTexture(peinture(k)); await souffler();
  const ts = new THREE.CanvasTexture(salissures(k)); await souffler();
  for (const t of [tp, ts]) { t.anisotropy = 8; t.flipY = false; }
  tp.colorSpace = THREE.SRGBColorSpace;
  const cuit = await cuire(q, cadence(souffler));
  renderer.initTexture(cuit); renderer.initTexture(detail); renderer.initTexture(tp); await souffler(); renderer.initTexture(ts); await souffler();
  const uPoste = { value: 1 };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1, envMapIntensity: 0.9 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uDetailSol: { value: detail }, uPeint: { value: tp }, uSale: { value: ts } });
    s.vertexShader = 'varying vec3 vSol;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSol = position;');
    s.fragmentShader = `uniform sampler2D uDetailSol, uPeint, uSale; uniform mat3 normalMatrix; varying vec3 vSol;
      float solRug, solMetal; vec2 solPente;
      float solH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    ` + s.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 mac = vec2((vSol.x + ${SOL_X.toFixed(1)}) / ${(2 * SOL_X).toFixed(1)}, (vSol.z - (${SOL_Z0.toFixed(1)})) / ${(SOL_Z1 - SOL_Z0).toFixed(1)});
        vec4 d = texture2D(uDetailSol, vSol.xz / 4.0), grand = texture2D(uDetailSol, vSol.zx / 23.0 + 0.37), fin = texture2D(uDetailSol, vSol.xz / 1.13 + 0.21);
        vec4 p = texture2D(uPeint, mac), sale = texture2D(uSale, mac);
        vec2 cel = floor(vSol.xz / 2.0);
        float h = solH(cel);
        vec3 base = vec3(0.23, 0.225, 0.208) * d.b * 2.0 * (0.74 + 0.5 * h) * (0.8 + 0.4 * grand.b);
        base = mix(base, base * vec3(1.12, 1.0, 0.86), step(0.72, solH(cel + 7.3)));
        solRug = d.a * 0.9 + (h - 0.5) * 0.2 + (fin.a - 0.6) * 0.25; solMetal = 0.38;
        solPente = (d.rg - 0.5) * 2.0;
        // la peinture : écaillée, éclats, usure des passages
        float reste = p.a * clamp(1.0 - sale.b * 1.25 - smoothstep(0.62, 0.9, fin.b + (1.0 - d.a) * 0.5) * 0.75 - sale.g * 0.35, 0.0, 1.0);
        base = mix(base, p.rgb * (0.55 + 0.6 * d.b), reste);
        solRug = mix(solRug, 0.48 + (fin.a - 0.6) * 0.4, reste); solMetal *= 1.0 - reste;
        // crasse, puis huile (sombre et luisante)
        float crasse = clamp(sale.g * (0.55 + grand.a * 0.9), 0.0, 1.0);
        base = mix(base, vec3(0.022, 0.018, 0.013), crasse * 0.72); solRug += crasse * 0.18; solMetal *= 1.0 - crasse * 0.6;
        float huile = smoothstep(0.12, 0.6, sale.r * (0.75 + fin.b * 0.7));
        base *= 1.0 - huile * 0.72; solRug = mix(solRug, 0.13, huile); solPente *= 1.0 - huile * 0.6;
        // caniveaux à grille de part et d'autre de l'allée
        float cx = abs(abs(vSol.x) - 10.4);
        if (cx < 0.24 && vSol.z > -30.0 && vSol.z < 28.0) {
          float fente = step(0.5, fract(vSol.z * 11.0)) * step(cx, 0.17);
          base = mix(vec3(0.16, 0.16, 0.15) * d.b * 1.6, vec3(0.004), fente); solRug = mix(0.4, 0.9, fente); solMetal = 0.7 * (1.0 - fente);
          solPente = vec2(step(0.2, cx) * sign(abs(vSol.x) - 10.4) * sign(vSol.x), 0.0);
        }
        diffuseColor.rgb = base;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(solRug, 0.1, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(solMetal, 0.0, 1.0);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normalMatrix * vec3(solPente.x, 1.0, solPente.y));');
  };
  mat.customProgramCacheKey = () => 'dalle';
  eclairerHangar(mat, {
    cle: 'dalle', uniforms: { uCuit: { value: cuit }, uPoste },
    decl: 'uniform sampler2D uCuit; uniform float uPoste; vec2 lpCuit;',
    // l'occlusion cuite : ciel et soleil sous les vaisseaux ; le vaisseau du poste va et vient, son ombre est à part
    ambiance: `
      {
        lpCuit = texture2D(uCuit, vec2((vSol.x + ${SOL_X.toFixed(1)}) / ${(2 * SOL_X).toFixed(1)}, (vSol.z - (${SOL_Z0.toFixed(1)})) / ${(SOL_Z1 - SOL_Z0).toFixed(1)})).rg;
        vec2 e = abs(vSol.xz - vec2(${POSTE.x.toFixed(1)}, ${POSTE.z.toFixed(1)})) - vec2(1.9, 4.4);
        float dp = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0), poste = uPoste * (1.0 - smoothstep(-0.9, 1.5, dp));
        lpCuit.g *= 1.0 - 0.72 * poste; lpCuit.r *= 1.0 - 0.6 * poste;
        reflectedLight.indirectDiffuse *= lpCuit.g; reflectedLight.indirectSpecular *= lpCuit.g;
        reflectedLight.directDiffuse *= 0.35 + 0.65 * lpCuit.g;
      }`,
    diff: '(0.08 + 0.92 * lpCuit.r) * (0.45 + 0.55 * lpCuit.g)', spec: 'lpCuit.r * lpCuit.g',
  });
  const geo = new THREE.PlaneGeometry(2 * SOL_X, SOL_Z1 - SOL_Z0).rotateX(-Math.PI / 2).translate(0, 0.004, (SOL_Z0 + SOL_Z1) / 2);
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true; m.name = 'dalle';
  return { maillage: m, uPoste };
}

// =================================================================== l'assemblage
/**
 * groupe : un groupe placé sur la dalle, dans le repère du hangar. matiere : la matière de la charpente.
 * Renvoie { fins, uPoste } : les menus détails (à masquer de loin) et la présence du vaisseau au poste.
 */
export async function batirDecor({ groupe, renderer, q, matiere, souffler }) {
  const ecrans = [], fins = [], loin = [], cache = new Map(), reprendre = cadence(souffler);
  const lot = async (remplir, { ombre = false, rang = -4, portee = 0 } = {}) => {
    const ch = chantierLent(cache);
    remplir(ch);
    await souffler();
    const g = new THREE.Group(); await ch.monter(g, matiere, reprendre);
    for (const m of g.children) {
      m.castShadow = ombre; m.receiveShadow = true; m.matrixAutoUpdate = false; m.layers.set(5); m.renderOrder = m.userData.rang = rang;
      if (m.name.endsWith('fin')) { fins.push(m); if (q === 'low') m.userData.portee = 9; }
      else if (portee) { m.geometry.computeBoundingBox(); m.userData.loin = portee; loin.push(m); }
    }
    if (g.children.length) groupe.add(...g.children);
    await souffler();
  };
  // Tout est sur le calque 5, que le miroir de la mer ignore (son reflet ne s'y verrait pas, et ses nuanceurs lourds
  // seraient à compiler deux fois). Le rang fait dessiner le hangar avant la ville, et le détail avant ce qu'il
  // recouvre : on ne calcule pas deux fois le même pixel.
  await lot(grosOeuvre, { ombre: true, rang: -3 });
  await lot(dehors, { rang: -2 });
  await lot(parois);
  await lot(pignons);
  await lot(toiture, { portee: 90 });
  await lot(passerelles, { portee: 100 });
  await lot(reseaux, { portee: 75 });
  await lot(ch => { pontRoulant(ch); cabineEtAscenseur(ch, ecrans); });
  await lot(ch => postes(ch, ecrans), { portee: 120 });
  for (const g of cache.values()) { g.gros?.dispose(); g.fin?.dispose(); }
  vitres(groupe);
  affichages(groupe, ecrans);
  for (const m of groupe.children) m.layers.set(5);
  await souffler();
  const d = await dalle(renderer, q, souffler);
  d.maillage.renderOrder = d.maillage.userData.rang = -3; d.maillage.layers.set(5);
  groupe.add(d.maillage);
  return { fins, loin, uPoste: d.uPoste };
}
