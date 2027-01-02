// Textures peintes par code pour les mondes : relief → normales, usure du métal, pierre, bruit périodique.
// Les toiles sont gardées en mémoire ; chaque appel crée de nouvelles THREE.Texture, libérables avec leur monde.
import * as THREE from 'three';
import { rng, clamp } from '../../../src/util.js';

const cache = new Map();
export const toile = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export function texture(canvas, { srgb = false, repete = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

/** Bruit fractal périodique (se répète sans couture), valeurs dans [0, 1]. */
export function bruit(N, freq, oct, graine) {
  const out = new Float32Array(N * N), r = rng(graine);
  let somme = 0;
  for (let o = 0, f = freq, a = 1; o < oct; o++, f *= 2, a *= 0.55) {
    somme += a;
    const g = Float32Array.from({ length: f * f }, () => r());
    for (let j = 0; j < N; j++) {
      const y = j / N * f, y0 = y | 0, y1 = (y0 + 1) % f, ty = y - y0, sy = ty * ty * (3 - 2 * ty);
      for (let i = 0; i < N; i++) {
        const x = i / N * f, x0 = x | 0, x1 = (x0 + 1) % f, tx = x - x0, sx = tx * tx * (3 - 2 * tx);
        const h = g[y0 * f + x0] + (g[y0 * f + x1] - g[y0 * f + x0]) * sx, b = g[y1 * f + x0] + (g[y1 * f + x1] - g[y1 * f + x0]) * sx;
        out[j * N + i] += a * (h + (b - h) * sy);
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= somme;
  return out;
}

/** Toile de gris tirée d'un tableau de valeurs [0, 1]. */
function grise(N, f) {
  const c = toile(N), g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  for (let i = 0, n = 0; i < N * N; i++, n += 4) { const v = clamp(f(i), 0, 1) * 255; d[n] = d[n + 1] = d[n + 2] = v; d[n + 3] = 255; }
  g.putImageData(img, 0, 0);
  return c;
}

/** Carte de normales d'un champ de hauteurs périodique. */
export function normales(N, h, force) {
  const c = toile(N), g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  const at = (i, j) => h[((j + N) % N) * N + (i + N) % N];
  for (let j = 0, n = 0; j < N; j++) for (let i = 0; i < N; i++, n += 4) {
    const dx = (at(i + 1, j) - at(i - 1, j)) * force, dy = (at(i, j + 1) - at(i, j - 1)) * force, l = Math.hypot(dx, dy, 1);
    d[n] = (-dx / l * 0.5 + 0.5) * 255; d[n + 1] = (dy / l * 0.5 + 0.5) * 255; d[n + 2] = (1 / l * 0.5 + 0.5) * 255; d[n + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function preparer(nom, peindre) { let v = cache.get(nom); if (!v) cache.set(nom, v = peindre()); return v; }

/** Métal usé : grain, rayures fines, piqûres et nuages de patine. { map, normalMap, roughnessMap } */
export function usure(aniso = 8) {
  const t = preparer('usure', () => {
    const N = 1024, r = rng(41), grain = bruit(N, 256, 2, 3), nuage = bruit(N, 6, 5, 9), taches = bruit(N, 24, 4, 17);
    const ray = toile(N), g = ray.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.lineCap = 'round';
    for (let i = 0; i < 900; i++) {
      const x = r() * N, y = r() * N, a = r() * Math.PI * 2, l = 6 + r() ** 3 * 140;
      g.strokeStyle = `rgba(255,255,255,${0.15 + r() * 0.55})`; g.lineWidth = 0.6 + r() ** 4 * 1.8;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l / 2 + (r() - 0.5) * 8, y + Math.sin(a) * l / 2, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    const R = g.getImageData(0, 0, N, N).data, h = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) h[i] = grain[i] * 0.22 - R[i * 4] / 255 * 0.3 + nuage[i] * 0.5 - Math.max(0, taches[i] - 0.68) * 1.6;
    return {
      map: grise(N, i => 0.9 + (nuage[i] - 0.5) * 0.2 + (taches[i] - 0.5) * 0.08 + R[i * 4] / 255 * 0.22 + (grain[i] - 0.5) * 0.07),
      normalMap: normales(N, h, 2.2),
      roughnessMap: grise(N, i => 0.9 + (taches[i] - 0.5) * 0.35 + (nuage[i] - 0.5) * 0.2 - R[i * 4] / 255 * 0.4),
    };
  });
  return { map: texture(t.map, { srgb: true, aniso }), normalMap: texture(t.normalMap, { aniso }), roughnessMap: texture(t.roughnessMap, { aniso }) };
}

/** Pierre érodée en assises, teinte neutre claire (à multiplier par une couleur). { map, normalMap } */
export function pierre(aniso = 8, assises = true) {
  const t = preparer('pierre' + assises, () => {
    const N = 1024, r = rng(8), gros = bruit(N, 5, 5, 21), fin = bruit(N, 128, 3, 4), strie = bruit(N, 12, 5, 33);
    const j = toile(N), g = j.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, N, N);
    if (assises) for (let k = 0; k < 8; k++) {
      g.fillStyle = '#222'; g.fillRect(0, k * 128, N, 4);
      for (let x = r() * 200; x < N; x += 180 + r() * 220) g.fillRect(x, k * 128, 4, 128);
    }
    g.strokeStyle = '#555';
    for (let i = 0; i < 70; i++) {
      let x = r() * N, y = r() * N; g.lineWidth = 0.7 + r() * 2.2; g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 7; s++) { x += (r() - 0.5) * 40; y += r() * 26; g.lineTo(x, y); } g.stroke();
    }
    const J = g.getImageData(0, 0, N, N).data;
    const h = Float32Array.from({ length: N * N }, (_, i) => gros[i] * 1.2 + fin[i] * 0.25 + J[i * 4] / 255 * 0.5 - Math.max(0, 0.42 - strie[i]) * 2);
    return { map: grise(N, i => (0.8 + (gros[i] - 0.5) * 0.7 + (fin[i] - 0.5) * 0.25 + (strie[i] - 0.5) * 0.3) * (0.55 + 0.45 * J[i * 4] / 255)), normalMap: normales(N, h, 3) };
  });
  return { map: texture(t.map, { srgb: true, aniso }), normalMap: texture(t.normalMap, { aniso }) };
}

/** Tache ronde douce pour les particules et les ombres de contact. */
export function pastille(couleur = '255,255,255') {
  const c = toile(64), g = c.getContext('2d'), d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  d.addColorStop(0, `rgba(${couleur},1)`); d.addColorStop(0.4, `rgba(${couleur},0.6)`); d.addColorStop(1, `rgba(${couleur},0)`);
  g.fillStyle = d; g.fillRect(0, 0, 64, 64);
  return texture(c, { srgb: true, repete: false });
}

/** Libère tout ce qu'un objet porte : géométries, matières, textures, instances et cartes d'ombre. */
export function liberer(racine) {
  const vus = new Set(), jeter = x => { if (x && !vus.has(x)) { vus.add(x); x.dispose(); } };
  racine.traverse(o => {
    jeter(o.geometry);
    for (const m of [o.material].flat()) {
      if (!m) continue;
      for (const v of Object.values(m)) if (v?.isTexture) jeter(v);
      if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u.value?.isTexture) jeter(u.value);
      jeter(m);
    }
    if (o.isInstancedMesh) o.dispose();
    if (o.isLight) o.shadow?.map?.dispose();
  });
}
