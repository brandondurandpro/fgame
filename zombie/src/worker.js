// Atelier en arrière-plan : calcule les maillages lourds sans figer la page.
import { buildUndead } from './models/undead.js';
import { buildRock, buildBoulder } from './models/rock.js';
import { buildHand, buildGore, buildSkull, buildCactus } from './models/bits.js';

const JOBS = { undead: j => buildUndead(j.kind, j.lod), rock: j => buildRock(j.box, j.cell), boulder: j => buildBoulder(j.seed, j.cell), hand: j => buildHand(j.pose), gore: j => buildGore(j.seed), skull: j => buildSkull(j.kind), cactus: j => buildCactus(j.kind, j.seed) };
self.onmessage = e => {
  const { id, job } = e.data;
  try { const out = JOBS[job.type](job); self.postMessage({ id, out }, Object.values(out).map(a => a.buffer)); } catch (err) { self.postMessage({ id, error: String(err.stack || err) }); }
};
self.postMessage({ ready: true });
