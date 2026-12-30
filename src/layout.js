// Geography of the world. Units are metres. +x = east, +z = south. Sea level = 0.
// South: the sound (air station and marina waterfront). East: the ocean beach.
import { fbm, smoothstep, lerp, clamp, distSeg } from './util.js';

export const WORLD = { x0: -900, x1: 700, z0: -800, z1: 620 };
export const GROUND = 2.5;           // elevation of the built-up coastal plain

export const MARINA = { x0: -20, x1: 230, z: 232 };       // bulkheaded waterfront
export const BASE = { x0: -475, x1: -120, z0: -22, z1: 208, seawall: 208 };
export const APRON = { x0: -445, x1: -226, z0: 50, z1: 186 };
export const HELIPAD = { x: -285, z: 140, r: 15 };
export const HANGARS = [
  { x: -398, z: 28, w: 54, d: 42, h: 13, name: 'HANGAR 1' },
  { x: -322, z: 28, w: 54, d: 42, h: 13, name: 'HANGAR 2' },
];
export const TOWER = { x: -240, z: 26 };
export const POOL_HALL = { x: -152, z: 66, w: 34, d: 50, h: 9 };
export const POOL = { x0: -160, x1: -144, z0: 50, z1: 82, level: GROUND + 0.12, floor: GROUND - 2.6 };
export const HQ = { x: -152, z: 150, w: 34, d: 18 };
export const LIGHTHOUSE = { x: 500, z: 262, h: 44 };
export const BEACH_WALK_Z = [-40, -170, 90];

export const ROADS = [
  { name: 'Coast Guard Road', w: 9, line: 'double', pts: [[-900, -40], [418, -40]] },
  { name: 'Base Way', w: 7, line: 'dash', pts: [[-200, -40], [-200, 120], [-206, 132], [-222, 138], [-240, 126], [-240, 60]] },
  { name: 'Hangar Road', w: 6, line: 'none', pts: [[-200, -6], [-460, -6]] },
  { name: 'Harbor Street', w: 7, line: 'dash', pts: [[60, -40], [60, 190]] },
  { name: 'Lighthouse Road', w: 7, line: 'dash', pts: [[345, -40], [345, 150], [362, 196], [410, 222], [472, 248]] },
  { name: 'Pine Street', w: 7, line: 'dash', pts: [[-45, -125], [235, -125]], town: true },
  { name: 'Oak Street', w: 7, line: 'dash', pts: [[-45, -200], [235, -200]], town: true },
  { name: 'First Avenue', w: 7, line: 'dash', pts: [[-45, -40], [-45, -200]], town: true },
  { name: 'Second Avenue', w: 7, line: 'dash', pts: [[95, -40], [95, -200]], town: true },
  { name: 'Third Avenue', w: 7, line: 'dash', pts: [[235, -40], [235, -200]], town: true },
];

// Paved rectangles (parking lots, apron) that keep vegetation and relief away.
export const PAVED = [
  { x0: APRON.x0, x1: APRON.x1, z0: APRON.z0, z1: APRON.z1 },
  { x0: -194, x1: -140, z0: -28, z1: 30 },      // base parking
  { x0: 70, x1: 150, z0: 150, z1: 205 },        // marina parking
  { x0: 388, x1: 424, z0: -34, z1: 2 },         // beach parking
  { x0: -240, x1: -175, z0: 40, z1: 60 },
];
// Footprints that must stay flat and free of vegetation.
export const PADS = [
  ...HANGARS.map(h => ({ x0: h.x - h.w / 2 - 3, x1: h.x + h.w / 2 + 3, z0: h.z - h.d / 2 - 2, z1: h.z + h.d / 2 })),
  { x0: -175, x1: -129, z0: 36, z1: 96 }, { x0: -172, x1: -132, z0: 136, z1: 166 },
  { x0: -256, x1: -222, z0: 10, z1: 44 },
  { x0: MARINA.x0, x1: MARINA.x1, z0: 196, z1: MARINA.z },
];

// built lots along Harbor Street, the boatyard and the beach cottages
export const LOTS = [
  { x0: 30, x1: 52, z0: 2, z1: 128 }, { x0: 68, x1: 90, z0: 2, z1: 120 },
  { x0: 98, x1: 192, z0: 26, z1: 118 }, { x0: 354, x1: 382, z0: 8, z1: 142 },
];

export function southShore(x) {
  const natural = 224 + 16 * Math.sin(x * 0.0113) + 22 * (fbm(x * 0.008, 3.1) - 0.5);
  if (x > BASE.x0 - 40 && x < BASE.x1 + 30) {
    const t = smoothstep(BASE.x0 - 40, BASE.x0, x) * (1 - smoothstep(BASE.x1, BASE.x1 + 30, x));
    return lerp(natural, BASE.seawall, t);
  }
  const m = smoothstep(MARINA.x0 - 30, MARINA.x0, x) * (1 - smoothstep(MARINA.x1, MARINA.x1 + 30, x));
  return lerp(natural, MARINA.z, m);
}
export function eastShore(z) { return 474 + 13 * Math.sin(z * 0.0127) + 18 * (fbm(z * 0.007, 9.7) - 0.5); }

export function isBulkhead(x) {
  return (x >= BASE.x0 && x <= BASE.x1) || (x >= MARINA.x0 && x <= MARINA.x1);
}

/** Signed distance to the waterline, positive inland. */
export function shoreDist(x, z) {
  let d = Math.min(southShore(x) - z, eastShore(z) - x);
  const head = 46 + 8 * fbm(x * 0.05, z * 0.05) - Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z);
  if (x > 340 && z > 180) {
    const c = Math.min(distSeg(x, z, [345, 150], [362, 196]), distSeg(x, z, [362, 196], [410, 222]), distSeg(x, z, [410, 222], [472, 248]));
    d = Math.max(d, 15 - c + 4 * (fbm(x * 0.09, z * 0.09) - 0.5));
  }
  return Math.max(d, head);
}

export function distToRoad(x, z) {
  let best = 1e9;
  for (const r of ROADS) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const d = distSeg(x, z, r.pts[i], r.pts[i + 1]) - r.w / 2;
      if (d < best) best = d;
    }
  }
  return best;
}

export function inRect(x, z, r, m = 0) { return x >= r.x0 - m && x <= r.x1 + m && z >= r.z0 - m && z <= r.z1 + m; }
export function isBuilt(x, z, m = 0) {
  for (const r of PAVED) if (inRect(x, z, r, m)) return true;
  for (const r of PADS) if (inRect(x, z, r, m)) return true;
  for (const r of LOTS) if (inRect(x, z, r, 0)) return true;
  return false;
}

export function marshFactor(x, z) {
  const d = shoreDist(x, z);
  return smoothstep(-470, -520, x) * smoothstep(120, 70, d) * smoothstep(-10, 4, d);
}

/** Terrain elevation. */
export function heightAt(x, z) {
  if (x > POOL.x0 - 3 && x < POOL.x1 + 3 && z > POOL.z0 - 3 && z < POOL.z1 + 3) return POOL.floor - 0.6;
  const d = shoreDist(x, z);
  const bulk = isBulkhead(x) && z > 150;
  if (bulk) return d > 0 ? GROUND : -4.5 - Math.min(5, -d * 0.04);
  if (d <= 0) return Math.max(-14, d * 0.07 - 0.02 + (fbm(x * 0.06, z * 0.06) - 0.5) * 0.3);

  // Beach, then dunes on the ocean side, then the coastal plain.
  const ocean = smoothstep(330, 400, x);
  let h = lerp(Math.min(GROUND, d * 0.11), Math.min(1.7, d * 0.05), ocean);
  const noise = fbm(x * 0.045, z * 0.045);
  if (ocean > 0) {
    const dune = smoothstep(20, 40, d) * (1 - smoothstep(52, 82, d));
    h += ocean * dune * (1.2 + 5 * noise * noise);
    h = lerp(h, GROUND, ocean * smoothstep(60, 90, d));
  }
  // natural undulation, suppressed near anything built
  const flat = Math.min(smoothstep(2, 22, distToRoad(x, z)), isBuilt(x, z, 8) ? 0 : 1);
  const town = (x > -70 && x < 262 && z > -235 && z < -30) ? 0 : 1;
  const inland = smoothstep(25, 90, d);
  h += (fbm(x * 0.018, z * 0.018) - 0.5) * 1.6 * flat * town * inland;
  h += smoothstep(-260, -560, z) * 14 * fbm(x * 0.006, z * 0.006) * flat;
  // marsh: ground close to sea level with shallow pools
  const m = marshFactor(x, z);
  if (m > 0) h = lerp(h, 0.18 + (fbm(x * 0.09, z * 0.09) - 0.52) * 1.7, m);
  // lighthouse mound
  const l = Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z);
  if (l < 46) h = lerp(3.2, h, smoothstep(22, 46, l));
  return clamp(h, -14, 30);
}
