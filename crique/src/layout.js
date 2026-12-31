// Géographie : une petite île, une anse au sud, une colline au nord. +x est, +z sud, mer = 0.
import { fbm, smoothstep, lerp, clamp, distSeg } from '../../src/util.js';

export const WORLD = { x0: -180, x1: 180, z0: -160, z1: 150 };
export const POOL = { x0: 9000, x1: 9001, z0: 9000, z1: 9001, level: 0 };   // requis par ocean.js
export const GROUND = 2;
export const QUAY = { x: 46, z: 36 };
export const CHURCH = { x: 0, z: -66, y: 10 };
export const LIGHT = { x: 98, z: 16 };
export const PLAZA = { x: 0, z: -6, r: 15 };

export const PATHS = [
  { w: 6.5, pts: [[0, 34], [0, -6]] },
  { w: 5.5, pts: [[-78, -6], [72, -6]] },
  { w: 3.6, pts: [[0, -6], [0, -30], [-9, -42], [4, -52], [0, -60]] },
  { w: 3, pts: [[72, -6], [86, 4], [98, 14]] },
  { w: 3, pts: [[-78, -6], [-86, 12], [-90, 28]] },
  { w: 3.2, pts: [[-34, -6], [-34, 28]] },
  { w: 3.2, pts: [[34, -6], [34, 28]] },
  { w: 3, pts: [[72, -6], [72, 16]] },
];
export const HELIPAD = { x: 72, z: 24, r: 8, y: 2.3 };
/** Îlots au large : but de promenade en hélicoptère. Le premier porte une aire de pose. */
export const ISLETS = [
  { x: 430, z: 330, r: 92, h: 30, pad: true }, { x: -470, z: 210, r: 105, h: 44 }, { x: 560, z: -230, r: 130, h: 62 },
  { x: -330, z: -480, r: 90, h: 34 }, { x: 60, z: 560, r: 46, h: 40 }, { x: 130, z: 600, r: 26, h: 27 },
];
const PADH = 9;
export const ISLETPAD = { x: ISLETS[0].x, z: ISLETS[0].z, y: PADH + 0.3, r: 8 };
export const OUTER = 900;                                                    // demi-côté de la carte d'altitude du large

function coast(x, z) {
  const d = (1 - Math.hypot(x / 118, (z + 8) / 92)) * 92 + (fbm(x * 0.045, z * 0.045) - 0.5) * 11;
  return Math.max(d, 17 - Math.hypot(x - LIGHT.x, z - LIGHT.z) + (fbm(x * 0.2, z * 0.2) - 0.5) * 5);
}
export function shoreDist(x, z) {
  const d = coast(x, z), ax = Math.abs(x);
  if (ax < QUAY.x) return z > QUAY.z ? Math.min(d, -Math.min(z - QUAY.z, QUAY.x - ax)) : d;
  // de part et d'autre du bassin, la rive descend en pente douce vers l'eau
  const b = Math.hypot(ax - QUAY.x, Math.max(QUAY.z - z, 0));
  return b > 40 ? d : Math.min(d, b * 1.2 - 3 + (fbm(x * 0.13, z * 0.13) - 0.5) * 9 * smoothstep(0, 9, b));
}

export function distToPath(x, z) {
  let best = 1e9;
  for (const p of PATHS) for (let i = 0; i < p.pts.length - 1; i++) best = Math.min(best, distSeg(x, z, p.pts[i], p.pts[i + 1]) - p.w / 2);
  return best;
}
export const isQuay = (x, z) => Math.abs(x) < QUAY.x + 4 && z > 24 && z <= QUAY.z + 0.01;
export const isPaved = (x, z) => isQuay(x, z) || Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r || distToPath(x, z) < 0;

function isletHeight(x, z) {
  let h = -14;
  for (const s of ISLETS) {
    const q = Math.hypot(x - s.x, z - s.z) / s.r;
    if (q > 1.7) continue;
    const n = fbm(x * 0.028 + s.r, z * 0.028, 5), k = q + (n - 0.5) * 0.55;
    let y = k < 1 ? s.h * Math.pow(smoothstep(1, 0.12, k), 0.8) * (0.55 + n * 0.9) + smoothstep(1, 0.93, k) * 2.2 - 0.3 : -(k - 1) * s.r * 0.22 - 0.3;
    if (s.pad) y = lerp(PADH, y, smoothstep(10, 22, q * s.r));
    h = Math.max(h, y);
  }
  return h;
}

export function heightAt(x, z) {
  if (x < WORLD.x0 || x > WORLD.x1 || z < WORLD.z0 || z > WORLD.z1) return Math.max(clamp(coast(x, z) * 0.13 - 0.05, -11, -1), isletHeight(x, z));
  const ax = Math.abs(x);
  if (ax < QUAY.x + 0.5 && z > 20) return z <= QUAY.z ? GROUND : Math.min(Math.max(-4, -0.42 - Math.max(0, QUAY.x - ax) * 0.5), Math.max(-11, coast(x, z) * 0.13 - 0.05));
  const d = shoreDist(x, z);
  if (d <= 0) return Math.max(-11, d * 0.13 - 0.05);
  let h = Math.min(GROUND, d * 0.14);
  h += smoothstep(-30, -62, z) * 8 * smoothstep(92, 36, Math.abs(x)) * smoothstep(6, 30, d);
  const flat = smoothstep(0, 5, distToPath(x, z));
  h += (fbm(x * 0.07, z * 0.07) - 0.5) * 1.1 * flat * smoothstep(12, 30, d) * smoothstep(-24, -40, z);
  const c = Math.hypot(x - CHURCH.x, z - CHURCH.z);
  h = lerp(CHURCH.y, h, smoothstep(13, 24, c));
  if (Math.hypot(x - LIGHT.x, z - LIGHT.z) < 12) h = lerp(3, h, smoothstep(6, 12, Math.hypot(x - LIGHT.x, z - LIGHT.z)));
  h = lerp(GROUND, h, smoothstep(HELIPAD.r + 1, HELIPAD.r + 7, Math.hypot(x - HELIPAD.x, z - HELIPAD.z)));
  return clamp(h, -11, 14);
}
