// Chapitre 1 : Perdition et la mine n° 9. Assemble le décor et dit au moteur ce qui lui est propre.
import { NEST, PLAN } from './layout.js';
import { buildTown } from './town.js';
import { buildTerrain, buildScatter } from './terrain.js';
import { buildRockMeshes, buildMine } from './mine.js';
import { Game } from './game.js';
import { VIEWS } from './views.js';
import { G } from './materials.js';

export const lieu = {
  id: 'ville', mort: 'Tu es resté à Perdition', titre: 'I. La veine n° 9', accroche: 'Perdition, Texas. Neuf jours que le télégraphe ne répond plus.', plan: PLAN, nest: NEST, motifs: {}, views: VIEWS, Game, chaud: ['marcheur', 'contremaitre', -50, 1],
  kinds: ['cowboy', 'mineur', 'femme', 'maigre', 'gros', 'notable', 'contremaitre'], etapes: ['On cloue les planches', 'Le vent se lève', 'On monte la ville', 'On creuse la veine n° 9'],
  avant() {},
  async build({ scene, M, T, world, forge, quality, phase, sky }) {
    const base = scene.children.length, scatter = buildScatter(scene, M, world, forge, quality), town = buildTown(scene, M, T, world, quality); buildTerrain(scene, M, quality); await phase(this.etapes[3]);
    const cut = scene.children.length, rock = buildRockMeshes(scene, M, forge, quality), mine = buildMine(scene, M, T, world), mineKids = scene.children.slice(cut); await rock; const rocks = scene.children.filter(o => o.name === 'roche'); await scatter;
    const deep = [...mineKids.filter(o => o.userData.zone !== 'entree' && !mine.signs.includes(o)), ...rocks.filter(o => o.userData.mine && o.geometry.boundingBox.min.x > 87)], skyside = scene.children.slice(base).filter(o => !deep.includes(o) && !mineKids.includes(o) && !rocks.includes(o));
    return { town, mine, corpses: [...town.corpses, ...mine.corpses], hang: town.spots.hang || [],
      /** Ne dessine que le côté utile de la falaise ; renvoie faux quand le désert est caché. */
      vis(x) { const inD = x > 98, out = x < 42; for (const o of deep) o.visible = !out; for (const o of skyside) o.visible = !inD; sky.sun.shadow.autoUpdate = !inD; return !inD; },
      pulse(game, audio) { if (game.player.pos.x > 160 && game.state === 'play' && !game.heart.dead) audio.play('beat', 0, mine.spots.heart.position); }, image() { mine.spots.heart.scale.setScalar(1 + G.gPulse.value * 0.07); } };
  },
  fin: { titre: 'La veine n° 9 est scellée', texte: 'La montagne s’est refermée sur eux. Personne ne rouvrira la mine.' },
};
