// Worker : relief du terrain et sculpture du personnage, hors du fil principal.
import { bande, anneau } from './relief.js';
import { sculpter } from './corps.js';
const T = { relief: m => { const v = bande(m.N, m.j0, m.j1); return [{ v }, [v.buffer]]; }, anneau: m => { const v = anneau(m.na, m.i0, m.i1); return [{ v }, [v.buffer]]; }, corps: m => { const o = sculpter(m); return [o, Object.values(o).map(a => a.buffer)]; } };
self.onmessage = e => { try { const [out, tr] = T[e.data.type](e.data); self.postMessage({ id: e.data.id, out }, tr); } catch (err) { self.postMessage({ id: e.data.id, erreur: String(err.stack || err) }); } };
