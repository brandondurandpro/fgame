// Carte de normales de la houle, calculée.
import * as THREE from 'three';
import { rng } from '../../src/util.js';

/** Somme d'ondes à fréquences entières : la carte se répète sans couture. */
export function houle(N = 512) {
  const r = rng(5), ondes = [];
  for (let i = 0; i < 48; i++) {
    const a = r() * Math.PI * 2, f = 3 + r() ** 2 * 40, kx = Math.round(Math.cos(a) * f), ky = Math.round(Math.sin(a) * f);
    if (kx || ky) ondes.push([kx, ky, r() * 7, 0.3 / Math.hypot(kx, ky)]);
  }
  const data = new Uint8Array(N * N * 4);
  for (let j = 0, n = 0; j < N; j++) for (let i = 0; i < N; i++, n += 4) {
    let dx = 0, dy = 0;
    for (const [kx, ky, ph, a] of ondes) { const d = a * Math.cos((kx * i + ky * j) / N * Math.PI * 2 + ph); dx += d * kx; dy += d * ky; }
    dx *= 0.42; dy *= 0.42; const l = Math.hypot(dx, dy, 1);
    data[n] = (-dx / l * 0.5 + 0.5) * 255; data[n + 1] = (-dy / l * 0.5 + 0.5) * 255; data[n + 2] = (1 / l * 0.5 + 0.5) * 255; data[n + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
