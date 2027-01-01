// Plan de Néréide : contours des jetées en coordonnées monde [x, z]. La caméra de départ regarde vers -z.
import { distSeg } from '../../src/util.js';

const RAD = Math.PI / 180;
/** Point à la distance r dans la direction a (degrés, 90 = vers le spectateur), décalé de s sur le côté. */
export const TOUR = -13;   // tout le plan est tourné, pour que la vue de départ ne soit pas symétrique
export const pol = (a, r, s = 0) => { const c = Math.cos((a + TOUR) * RAD), n = Math.sin((a + TOUR) * RAD); return [c * r - n * s, n * r + c * s]; };
const bras = (a, pts) => pts.map(([r, s]) => pol(a, r, s));

// les six bras : direction, hauteur du pont, contour [distance au centre, écart latéral]
export const BRAS = [
  { a: 94, h: 17, pts: [[150, -55], [330, -55], [375, -92], [500, -92], [555, -150], [680, -138], [765, -62], [765, 14], [695, 38], [722, 112], [630, 150], [540, 92], [410, 92], [370, 55], [150, 55]] },
  { a: 153, h: 15.5, pts: [[160, -62], [420, -44], [455, -82], [600, -72], [655, -128], [748, -116], [835, -42], [815, 36], [742, 58], [730, 134], [612, 122], [560, 68], [330, 62], [285, 100], [160, 82]] },
  { a: 204, h: 18, pts: [[170, -70], [320, -60], [350, -130], [470, -150], [540, -90], [660, -80], [735, -20], [735, 45], [640, 90], [520, 80], [470, 125], [370, 110], [340, 60], [170, 70]] },
  { a: 262, h: 16, pts: [[150, -60], [420, -50], [470, -105], [590, -90], [650, 0], [590, 90], [470, 105], [420, 50], [150, 60]] },
  { a: 320, h: 16.5, pts: [[170, -58], [360, -58], [400, -110], [540, -120], [590, -55], [720, -50], [800, 10], [760, 75], [610, 70], [550, 130], [420, 120], [370, 58], [170, 72]] },
  { a: 29, h: 18.5, pts: [[160, -78], [300, -56], [430, -58], [470, -125], [590, -135], [645, -62], [745, -72], [815, -18], [815, 44], [720, 96], [600, 78], [550, 135], [440, 130], [390, 62], [160, 66]] },
].map(b => ({ ...b, poly: bras(b.a, b.pts) }));

/** Passerelle large le long d'une ligne brisée. */
function ruban(line, w) {
  const side = sign => line.map((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
    return [p[0] - dz / l * w / 2 * sign, p[1] + dx / l * w / 2 * sign];
  });
  return [...side(1), ...side(-1).reverse()];
}

// liaisons extérieures : elles ferment les bassins
export const LIENS = [
  { h: 9, poly: ruban([pol(94, 545, 40), pol(108, 592), pol(132, 615), pol(153, 545, -40)], 66) },
  { h: 10, poly: ruban([pol(29, 535, 50), pol(52, 590), pol(72, 585), pol(94, 545, -50)], 74) },
  { h: 9.5, poly: ruban([pol(153, 500, 30), pol(179, 565), pol(204, 500, -30)], 62) },
  { h: 10.5, poly: ruban([pol(320, 520, 40), pol(346, 600), pol(8, 600), pol(29, 530, -40)], 78) },
  { h: 9.8, poly: ruban([pol(204, 480, 40), pol(233, 500), pol(262, 470, -40)], 56) },
];

/** Polygone régulier irrégulier : rayons donnés tous les 360/n degrés. */
const etoile = (a0, radii, x = 0, z = 0) => radii.map((r, i) => { const p = pol(a0 + i * 360 / radii.length, r); return [x + p[0], z + p[1]]; });

export const PLATEFORMES = [
  { h: 24, poly: etoile(8, [250, 215, 245, 230, 262, 220, 240, 218, 252, 225]) },          // le moyeu
  { h: 12.5, poly: etoile(15, [82, 82, 82, 82, 82, 82], ...pol(131, 636)) },                // héliport avant gauche
  { h: 13.5, poly: etoile(0, [66, 66, 66, 66, 66, 66, 66, 66], ...pol(181, 606)) },         // tambour ouest
  { h: 13, poly: etoile(30, [92, 70, 92, 70, 92, 70], ...pol(357, 640)) },                  // nœud est
  { h: 12, poly: etoile(0, [58, 58, 58, 58, 58], ...pol(62, 628)) },
];

export const TERRASSES = [
  { h: 35, poly: etoile(26, [165, 150, 170, 145, 162, 152, 168, 148]) },
  { h: 47, poly: etoile(0, [92, 92, 92, 92, 92, 92, 92, 92]) },
];

export function dedans(x, z, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
export const bord = (x, z, poly) => poly.reduce((d, p, i) => Math.min(d, distSeg(x, z, p, poly[(i + 1) % poly.length])), 1e9);

/** Décale un contour vers l'intérieur (d > 0) ou l'extérieur (d < 0) sans le retourner. */
export function decale(poly, d) {
  const n = poly.length;
  let area = 0; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const s = Math.sign(area);
  const normal = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [-dz / l * s, dx / l * s]; };
  const out = poly.map((p, i) => {
    const u = normal(poly[(i + n - 1) % n], p), v = normal(p, poly[(i + 1) % n]), k = d / Math.max(0.35, 1 + u[0] * v[0] + u[1] * v[1]);
    return [p[0] + (u[0] + v[0]) * k, p[1] + (u[1] + v[1]) * k];
  });
  const flipped = out.some((p, i) => { const q = out[(i + 1) % n], a = poly[i], b = poly[(i + 1) % n]; return (q[0] - p[0]) * (b[0] - a[0]) + (q[1] - p[1]) * (b[1] - a[1]) <= 0; });
  return flipped && Math.abs(d) > 2 ? decale(poly, d * 0.6) : out;
}
