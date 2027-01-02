// À bord du vaisseau au mouillage, vu par le personnage : cabine, rampe, ce qui l'arrête et ce qui arrête la caméra.
// Le vaisseau a la proue vers -z ; (ox, oz) : son centre ; plancher : la hauteur du plancher de cabine.
export const CHARNIERE_Z = 3.75, BOUT_RAMPE = 6.05, PASSAGE = 1.2;

export function bordDuVaisseau(ox, oz, plancher) {
  const bx = (x, z, w, d, y1 = 3) => ({ x: ox + x, z: oz + z, hx: w / 2, hz: d / 2, a: 0, y1: plancher - 0.12 + y1 });
  const obstacles = [bx(0, -3.35, 3.6, 0.6), { x: ox, z: oz - 2.2, r: 0.36, y1: plancher - 0.12 + 2 }];
  for (const s of [-1, 1]) obstacles.push(
    bx(s * 1.72, 0.35, 0.22, 6.8),                          // flancs
    bx(s * 1.33, 1.9, 0.6, 3.5, 1.2),                       // banquettes
    bx(s * 1.08, -2.8, 0.84, 0.66, 1.4),                    // consoles latérales
    bx(s * 1.24, -1.0, 1.16, 0.18),                         // cloison
    bx(s * 1.44, 3.9, 0.58, 0.4),                           // montants de la porte
    bx(s * 1.2, (CHARNIERE_Z + BOUT_RAMPE) / 2, 0.12, BOUT_RAMPE - CHARNIERE_Z));       // bords de la rampe
  const dansCabine = (x, z) => Math.abs(x - ox) < 1.75 && z - oz > -3.1 && z - oz <= CHARNIERE_Z;
  const surRampe = (x, z) => Math.abs(x - ox) < PASSAGE && z - oz > CHARNIERE_Z && z - oz <= BOUT_RAMPE + 0.1;
  /** Hauteur du plancher de bord ou de la rampe sous (x, z), ou null. */
  const sol = (x, z) => dansCabine(x, z) ? plancher
    : surRampe(x, z) ? plancher + 0.04 - 0.14 * Math.min(1, (z - oz - CHARNIERE_Z) / (BOUT_RAMPE - CHARNIERE_Z)) : null;
  /** La caméra contre la coque : dedans quand le personnage est à bord, dehors sinon. */
  function plein(q, dedans) {
    const x = q.x - ox, z = q.z - oz, h = q.y - plancher;
    if (dedans) {
      if (z > CHARNIERE_Z) return !(Math.abs(x) < 0.95 && h > 0.12 && h < 1.95) && z < CHARNIERE_Z + 1.2;
      if (Math.abs(z + 1.0) < 0.16 && (Math.abs(x) > 0.5 || h > 1.75)) return true;
      return !(Math.abs(x) < 1.34 && h > 0.15 && h < 2.15 && z > -3.0);
    }
    return Math.abs(x) < 2.05 && h < 2.75 && h > -0.4 && z > -4.9 && z < 4.6;
  }
  return { obstacles, dansCabine, surRampe, sol, plein };
}
