// Répartit les travaux longs entre plusieurs workers.
export function creerAtelier() {
  const nb = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 1)), libres = [], file = [], attente = new Map(), tous = []; let id = 0;
  const avancer = () => { while (libres.length && file.length) { const w = libres.pop(), q = file.shift(); attente.set(q.id, q); w.postMessage({ ...q.m, id: q.id }); } };
  for (let i = 0; i < nb; i++) { const w = new Worker(new URL('./atelier.js', import.meta.url), { type: 'module' }); tous.push(w); libres.push(w); w.onmessage = e => { const q = attente.get(e.data.id); attente.delete(e.data.id); libres.push(w); avancer(); if (e.data.erreur) q.ko(new Error(e.data.erreur)); else q.ok(e.data.out); }; w.onerror = e => { for (const q of [...attente.values(), ...file]) q.ko(new Error('worker : ' + (e.message || 'échec de chargement'))); }; }
  return { nb, faire: m => new Promise((ok, ko) => { file.push({ id: id++, m, ok, ko }); avancer(); }), fermer: () => tous.forEach(w => w.terminate()) };
}
