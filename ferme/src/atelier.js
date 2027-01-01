// Worker : relief du terrain et sculpture du personnage, hors du fil principal.
import { bande, anneau, bandeVille } from './relief.js';
import { sculpter } from './corps.js';
import { KINDS, buildUndead } from '../../zombie/src/models/undead.js';
import { sculpterAnimal } from './animaux.js';
const T = { animal: m => { const o = sculpterAnimal(m.nom); return [o, Object.values(o).map(a => a.buffer)]; }, mort: m => { KINDS[m.nom] = m.K; const o = buildUndead(m.nom, m.lod), v = {}; for (const k in o) v[k] = ArrayBuffer.isView(o[k]) ? o[k] : k === 'index' ? Uint32Array.from(o[k]) : Float32Array.from(o[k]); return [v, Object.values(v).map(a => a.buffer)]; }, ville: m => { const v = bandeVille(m.N, m.j0, m.j1); return [{ v }, [v.buffer]]; }, relief: m => { const v = bande(m.N, m.j0, m.j1); return [{ v }, [v.buffer]]; }, anneau: m => { const v = anneau(m.na, m.i0, m.i1); return [{ v }, [v.buffer]]; }, corps: m => { const o = sculpter(m); return [o, Object.values(o).map(a => a.buffer)]; } };
self.onmessage = e => { try { const [out, tr] = T[e.data.type](e.data); self.postMessage({ id: e.data.id, out }, tr); } catch (err) { self.postMessage({ id: e.data.id, erreur: String(err.stack || err) }); } };
