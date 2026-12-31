// Chapitre 2 : le pénitencier de Dolores, une nuit d'orage. Assemble le décor et dit au moteur ce qui lui est propre.
import { buildScatter } from '../terrain.js';
import { MOTIFS_PRISON } from '../textures.js';
import { setNight } from '../sky.js';
import { PLAN, MUR, VOIE, QUAI, PHARE, ground, inBloc } from './plan.js';
import { buildBloc } from './bloc.js';
import { buildSol, buildCour } from './cour.js';
import { buildTrain } from './train.js';
import { buildPluie, buildPhare } from './pluie.js';
import { Evasion } from './evasion.js';

const VIEWS = {
  cellule: { cam: [[-23.4, 7.75, 8.0], [-22.6, 7.4, 4.0]], exp: 2.6 }, coursive: { cam: [[-21.4, 7.75, 4.8], [-4, 6.6, 3.6]], exp: 2.6 }, nef: { cam: [[-33.6, 1.8, 0.4], [-6, 4.4, 0]], exp: 2.6 }, nef2: { cam: [[-3.0, 4.75, -5.2], [-26, 2.5, 1.5]], exp: 2.6 }, poste: { cam: [[-1.1, 1.75, 5.0], [-4.6, 1.0, 6.4]], exp: 2.5 }, haut: { cam: [[-5.0, 7.8, -2.0], [-30, 1.5, 2]], exp: 2.6 },
  cour: { cam: [[2.6, 1.7, 0.6], [46, 4.6, -1]], exp: 1.7 }, cour2: { cam: [[40, 1.7, 3], [0, 5.5, -2]], exp: 1.7 }, potence: { cam: [[13.5, 1.6, 5.5], [24, 3.8, -1]], exp: 1.7 }, armurerie: { cam: [[13.6, 1.6, -14.5], [12.2, 1.5, -24]], exp: 1.7 }, rateliers: { cam: [[13.6, 1.65, -23.6], [11.8, 1.15, -27]], exp: 2.1 }, chaufferie: { cam: [[27.6, 1.7, 18.6], [32, 1.7, 24.2]], exp: 1.7 }, linge: { cam: [[-12, 1.6, 16], [-32, 2, 15.5]], exp: 1.7 }, tombes: { cam: [[-3, 1.8, -15], [-30, 0.8, -22]], exp: 1.7 }, porte: { cam: [[36, 1.7, -3], [48, 4, 0.4]], exp: 1.7 }, quai: { cam: [[62, 1.9, 3], [80, 2.2, -8]], exp: 1.7 }, loco: { cam: [[71, 1.8, -34], [80, 2.4, -26]], exp: 1.7 }, wagon: { cam: [[75.2, 2.5, -4.0], [80, 2.4, -4.2]], exp: 1.7 }, dessus: { cam: [[-20, 46, 62], [16, 0, 0]], exp: 2.6 }, face: { cam: [[10.9, 1.62, 3.0], [8.4, 1.5, 1.2]], fov: 40, exp: 1.7 },
};
export const lieu = {
  id: 'prison', mort: 'Personne ne sort de Dolores', titre: 'II. L’évasion', accroche: 'Pénitencier de Dolores, trois jours après la mine. Une cellule, un surin, et un train à 4 h 10.', plan: PLAN, motifs: MOTIFS_PRISON, views: VIEWS, Game: Evasion, chaud: ['forcat', 'bourreau', 8, 2],
  kinds: ['bagnard', 'gardien', 'maigre', 'gros', 'bourreau'], etapes: ['On scelle les barreaux', 'L’orage arrive', 'On dresse la potence'],
  avant: setNight,
  async build({ scene, M, T, world, forge, quality, sky, lights }) {
    const libre = (x, z, m) => { const d = Math.max(MUR.x0 - x, x - MUR.x1 - 1, MUR.z0 - z, z - MUR.z1); return d > 2.2 + m && !(Math.abs(z) < 4.2 + m && x < QUAI.x0 + 1 && x > 40) && Math.abs(x - VOIE) > 2.6 + m && !(x > QUAI.x0 - 1.8 - m && x < QUAI.x1 + 1 && z > QUAI.z0 - m && z < QUAI.z1 + m); };
    const semis = buildScatter(scene, M, world, forge, quality, { libre, ground, cx: 62, k: 0.6 }); buildSol(scene, M, quality);
    const bloc = buildBloc(scene, M, world), cour = buildCour(scene, M, T, world), train = buildTrain(scene, M, world); await semis;
    const pluie = buildPluie(scene, quality), phare = buildPhare(scene, M, PHARE); world.updaters.push(dt => { train.update(dt); phare.update(dt); });
    // de l'intérieur du bloc, on ne dessine pas ce que ses murs cachent
    const loin = scene.children.filter(o => ['conduite', 'potence', 'armurerie', 'chaufferie', 'dehors'].includes(o.name)); return { bloc, cour, train, phare, pluie, corpses: [...bloc.corps, ...cour.corps], hang: cour.spots.hang || [],
      vis(x, z) { const d = inBloc(x, z, -0.2) && !bloc.grande.open; for (const o of loin) o.visible = !d; train.g.visible = !d && x > 20; phare.cone.visible = phare.on && !d; return !d; },
      image(dt, t, camera) { pluie.update(camera, lights.slots); void sky; } };
  },
  fin: { titre: 'Le train de 4 h 10', texte: 'Dolores brûle derrière toi. La voie file vers le nord, et personne ne siffle ton nom.' },
};
