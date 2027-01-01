// Textures entièrement calculées : tôles du pont et carte de normales de la houle.
import * as THREE from 'three';
import { rng } from '../../src/util.js';

/** Plaques métalliques claires (la teinte vient du matériau), joints sombres, trappes et nervures. */
export function toles(size, aniso) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), r = rng(12), k = size / 1024;
  g.fillStyle = '#c4c4c4'; g.fillRect(0, 0, size, size);
  const cut = (x, y, w, h, n) => {
    if (n > 0 && (n > 3 || r() < 0.75)) {
      const t = 0.3 + r() * 0.4;
      if (w > h) { cut(x, y, w * t, h, n - 1); cut(x + w * t, y, w * (1 - t), h, n - 1); } else { cut(x, y, w, h * t, n - 1); cut(x, y + h * t, w, h * (1 - t), n - 1); }
      return;
    }
    const v = 150 + r() * 95 | 0;
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x * k, y * k, w * k, h * k);
    g.strokeStyle = '#4a4a4a'; g.lineWidth = 3 * k; g.strokeRect(x * k, y * k, w * k, h * k);
    if (r() < 0.25) { g.fillStyle = '#6a6a6a'; for (let i = 12; i < (w > h ? w : h) - 12; i += 14) w > h ? g.fillRect((x + i) * k, (y + 8) * k, 5 * k, (h - 16) * k) : g.fillRect((x + 8) * k, (y + i) * k, (w - 16) * k, 5 * k); }
    else if (r() < 0.2) { g.fillStyle = '#565656'; g.fillRect((x + w * 0.2) * k, (y + h * 0.2) * k, w * 0.35 * k, h * 0.35 * k); }
  };
  cut(0, 0, 1024, 1024, 7);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  return t;
}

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
