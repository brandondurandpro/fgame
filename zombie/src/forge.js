// Réserve de workers : répartit les travaux de sculpture sur les cœurs disponibles.
import * as THREE from 'three';

export function createForge() {
  const n = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 1)), idle = [], queue = [], pending = new Map(), workers = []; let id = 0, done = 0, total = 0;
  const pump = () => { while (idle.length && queue.length) { const w = idle.pop(), q = queue.shift(); pending.set(q.id, q); w.postMessage({ id: q.id, job: q.job }); } };
  const forge = { onProgress: null, get progress() { return total ? done / total : 0; },
    run(job) { total++; return new Promise((ok, ko) => { queue.push({ id: id++, job, ok, ko }); pump(); }); }, close() { workers.forEach(w => w.terminate()); } };
  for (let i = 0; i < n; i++) { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); workers.push(w); w.onerror = e => { for (const q of [...pending.values(), ...queue]) q.ko(new Error('worker : ' + (e.message || 'échec de chargement'))); }; w.onmessage = e => { const m = e.data; if (!m.ready) { const q = pending.get(m.id); pending.delete(m.id); done++; forge.onProgress?.(done, total); m.error ? q.ko(new Error(m.error)) : q.ok(m.out); } idle.push(w); pump(); }; }
  return forge;
}
const SIZE = { position: 3, normal: 3, color: 3, aSurf: 4, aFac: 1, aLayer: 1, skinIndex: 4, skinWeight: 4, uv: 2 };
export function toGeometry(o) {
  const g = new THREE.BufferGeometry(); for (const k in o) { if (k === 'index') continue; g.setAttribute(k, k === 'skinIndex' ? new THREE.BufferAttribute(new Uint8Array(o[k]), 4) : k === 'skinWeight' || k === 'color' || k === 'aSurf' ? packed(o[k], SIZE[k], k) : new THREE.BufferAttribute(o[k], SIZE[k])); }
  g.setIndex(new THREE.BufferAttribute(o.position.length / 3 < 65536 ? new Uint16Array(o.index) : o.index, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
/** Attributs compacts : poids et couleurs sur 16 bits, surface en demi-flottants signés simulés par flottants. */
function packed(a, n, k) { if (k === 'aSurf') return new THREE.BufferAttribute(a, n); const u = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) u[i] = Math.max(0, Math.min(65535, Math.round(a[i] * (k === 'color' ? 32767 : 65535)))); if (k === 'color') for (let i = 0; i < u.length; i++) u[i] = Math.min(65535, u[i] * 2); return new THREE.BufferAttribute(u, n, true); }
