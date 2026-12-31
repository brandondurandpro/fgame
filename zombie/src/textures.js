// Textures PBR entièrement calculées par le GPU à partir de bruits périodiques. Aucune image n'est chargée.
// Chaque matière donne deux textures :  map = couleur (sRVB) + un canal propre à la matière ;  nra = normale xy, rugosité, occlusion.
import * as THREE from 'three';

const LIB = /* glsl */`
  uniform int uZ;   // toujours 0 : empêche le pilote de dérouler les boucles, ce qui divise le temps de compilation
  uint hs(vec2 p, float s){ uint v = uint(int(p.x)) * 1597334677u ^ uint(int(p.y)) * 3812015801u ^ uint(int(s) + 19) * 2798796415u; v = (v ^ (v >> 15u)) * 0x2c1b3c6du; v = (v ^ (v >> 12u)) * 0x297a2d39u; return v ^ (v >> 15u); }
  float rnd(vec2 p, float s){ return float(hs(p, s)) / 4294967295.0; }
  float sat(float x){ return clamp(x, 0.0, 1.0); }
  vec2 dirv(vec2 p, float s){ uint v = hs(p, s); vec2 g = vec2(float(v & 65535u), float(v >> 16u)) / 32767.5 - 1.0; return g * (1.35 - 0.42 * dot(g, g)); }
  float gn(vec2 x, vec2 per, float s){ vec2 i = floor(x), f = x - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    #define GD(o) dot(dirv(mod(i + o, per), s), f - o)
    return mix(mix(GD(vec2(0, 0)), GD(vec2(1, 0)), u.x), mix(GD(vec2(0, 1)), GD(vec2(1, 1)), u.x), u.y) * 1.45; }
  float fb(vec2 uv, vec2 p, int oct, float s){ float r = 0.0, a = 0.5, n = 0.0; for (int i = 0; i < oct + uZ; i++) { r += a * gn(uv * p, p, s + float(i) * 7.0); n += a; a *= 0.5; p *= 2.0; } return sat(0.5 + 0.62 * r / n); }
  float fb(vec2 uv, float p, int oct, float s){ return fb(uv, vec2(p), oct, s); }
  /** Bruit à crêtes : proche de 1 le long de lignes fines. */
  float ridge(vec2 uv, vec2 p, int oct, float s){ float r = 0.0, a = 0.5, n = 0.0; for (int i = 0; i < oct + uZ; i++) { r += a * (1.0 - abs(gn(uv * p, p, s + float(i) * 7.0))); n += a; a *= 0.5; p *= 2.0; } return r / n; }
  /** Voronoï périodique : F1, F2-F1, identifiant ; o = vecteur vers le centre. */
  vec3 cells(vec2 uv, vec2 p, float s, out vec2 o){ vec2 x = uv * p, i = floor(x); float d1 = 9.0, d2 = 9.0, id = 0.0; o = vec2(0.0);
    for (int n = 0; n < 9 + uZ; n++) { vec2 c = i + vec2(n % 3 - 1, n / 3 - 1), k = mod(c, p), q = c + 0.1 + 0.8 * vec2(rnd(k, s), rnd(k, s + 31.0)) - x; float d = dot(q, q); if (d < d1) { d2 = d1; d1 = d; id = rnd(k, s + 77.0); o = q; } else if (d < d2) d2 = d; }
    d1 = sqrt(d1); d2 = sqrt(d2); return vec3(d1, d2 - d1, id); }
  vec3 cells(vec2 uv, vec2 p, float s){ vec2 o; return cells(uv, p, s, o); }
  /** Facettes : chaque cellule de Voronoï est un plan incliné au hasard (roche cassée). */
  float facet(vec2 uv, vec2 p, float s){ vec2 o; vec3 v = cells(uv, p, s, o); float a = v.z * 40.0; return dot(o, vec2(cos(a), sin(a))) * 0.55 + v.z * 0.5; }
  vec3 C(float r, float g, float b){ return vec3(r, g, b) / 255.0; }
  /** Cailloux clairsemés : hauteur bombée et teinte. */
  vec2 pebbles(vec2 uv, vec2 p, float s, float keep){ vec2 o; vec3 v = cells(uv, p, s, o); float r = 0.16 + 0.22 * rnd(vec2(floor(v.z * 4096.0), 3.0), s); float k = step(1.0 - keep, fract(v.z * 7.13)); o.x *= 0.75 + 0.5 * fract(v.z * 31.0); float d = length(o) / r; return vec2(k * sqrt(max(0.0, 1.0 - d * d)) * r * 2.4, v.z); }
`;

/** [taille en m, relief en m, définition (fraction du maximum), code]. Le code remplit c (couleur sRVB), h (0-1), r (rugosité), m (canal libre). */
export const MOTIFS = {
  // bois scié et grisé : 6 planches de 20 cm sur 2,4 m ; m = endroits où la peinture tient encore
  wood: [2.4, 0.006, 1, `
    float row = floor(uv.y * 6.0), f = fract(uv.y * 6.0), sd = row * 3.0, y = f + (fb(uv, vec2(4.0, 6.0), 4, sd) - 0.5) * 0.55, kn = 0.0, kr = 0.0;
    for (int k = 0; k < 3 + uZ; k++) { vec2 q = vec2(row, float(k)); if (rnd(q, 5.0) < 0.86) continue; vec2 d = vec2((fract(uv.x - rnd(q, 3.0) + 0.5) - 0.5) * 12.0, f - 0.2 - 0.6 * rnd(q, 4.0)); float z = 0.7 + 0.9 * rnd(q, 6.0), l = length(d * vec2(0.6, 1.0)) / z, e = exp(-l * l * 30.0); y += sign(d.y) * e * 0.22; kn = max(kn, smoothstep(0.1, 0.05, l)); kr = max(kr, e); }
    float ring = fract(y * (4.0 + 5.0 * rnd(vec2(row, 1.0), 9.0))), late = smoothstep(0.55, 0.95, ring) * smoothstep(1.0, 0.96, ring);
    float fine = fb(uv, vec2(10.0, 300.0), 3, 20.0 + sd), fib = fb(uv, vec2(40.0, 720.0), 2, 41.0);
    float cr = smoothstep(0.9, 0.985, ridge(uv + vec2(0.0, (fb(uv, vec2(6.0, 12.0), 3, 50.0) - 0.5) * 0.02), vec2(3.0, 66.0), 2, 60.0)) * smoothstep(0.5, 0.68, fb(uv, vec2(4.0, 18.0), 3, 70.0));
    float edge = smoothstep(0.0, 0.035, f) * smoothstep(1.0, 0.965, f), tone = rnd(vec2(row, 2.0), 13.0), big = fb(uv, vec2(3.0, 6.0), 4, 80.0);
    vec2 np = vec2((abs(fract(uv.x + 0.02) - 0.5) - 0.47) * 2.4, (abs(f - 0.5) - 0.27) * 0.2); float nl = length(np), nail = smoothstep(0.0055, 0.0042, nl), rust = smoothstep(0.05, 0.0, abs(np.y) * (3.0 + 2.0 * fib)) * smoothstep(0.16, 0.0, abs(np.x)) * 0.55;
    c = mix(C(104., 86., 68.), C(168., 152., 132.), sat(fine * 0.75 + fib * 0.35)); c *= mix(0.78, 1.12, tone); c = mix(c, c * C(196., 168., 140.) * 1.12, smoothstep(0.35, 0.7, big)); c *= 1.0 - late * 0.3; c = mix(c, C(58., 42., 30.), sat(kn * 0.85 + kr * 0.25)); c = mix(c, C(30., 22., 17.), cr * 0.9); c *= 0.35 + 0.65 * edge; c = mix(c, C(98., 52., 28.), rust); c = mix(c, C(52., 40., 34.), nail);
    h = 0.5 + late * 0.16 + (fine - 0.5) * 0.36 + (fib - 0.5) * 0.12 - cr * 0.5 - (1.0 - edge) * 0.55 - kn * 0.1 + nail * 0.18; r = 0.8 + 0.12 * fine - kn * 0.12 - nail * 0.25;
    float pt = fb(uv, vec2(9.0, 14.0), 6, 90.0) * 0.55 + fine * 0.3 + (1.0 - late) * 0.12 - kr * 0.3; m = smoothstep(0.40, 0.47, pt - (1.0 - edge) * 0.3 - cr * 0.4);`],
  // poutre équarrie à la hache, sombre et poussiéreuse
  timber: [2.4, 0.011, 0.5, `
    float y = uv.y + (fb(uv, vec2(3.0, 3.0), 4, 0.0) - 0.5) * 0.16, ring = fract(y * 13.0), late = smoothstep(0.5, 0.95, ring) * smoothstep(1.0, 0.94, ring), fine = fb(uv, vec2(9.0, 170.0), 4, 20.0);
    float cr = smoothstep(0.87, 0.98, ridge(uv + vec2(0.0, (fb(uv, vec2(5.0), 3, 50.0) - 0.5) * 0.05), vec2(2.0, 22.0), 2, 60.0)) * smoothstep(0.42, 0.6, fb(uv, vec2(3.0, 7.0), 3, 70.0));
    vec2 o; vec3 v = cells(uv, vec2(10.0, 16.0), 7.0, o); float adze = o.x * (v.z - 0.3) * 0.9 + o.y * 0.25;
    c = mix(C(66., 48., 34.), C(132., 104., 76.), fine) * (1.0 - late * 0.32) * (0.8 + 0.3 * fb(uv, 4.0, 4, 80.0)); c = mix(c, C(22., 16., 12.), cr); c = mix(c, C(120., 108., 94.), smoothstep(0.55, 0.75, fb(uv, 6.0, 5, 99.0)) * 0.35);
    h = 0.5 + adze * 0.35 + (fine - 0.5) * 0.3 + late * 0.08 - cr * 0.6; r = 0.86; m = 0.0;`],
  // terre battue de la rue : poussière, mottes, gravillons, craquelures ; m = hauteur
  dirt: [4.0, 0.03, 1, `
    float n = fb(uv, 5.0, 6, 0.0), g = fb(uv, 70.0, 4, 30.0), gg = fb(uv, 420.0, 2, 33.0); vec2 w = uv + (vec2(fb(uv, 12.0, 3, 40.0), fb(uv, 12.0, 3, 50.0)) - 0.5) * 0.035;
    float dry = smoothstep(0.5, 0.66, fb(uv, 3.0, 4, 60.0)), ck = smoothstep(0.09, 0.0, cells(w, vec2(15.0), 3.0).y) * dry, ck2 = smoothstep(0.08, 0.0, cells(w, vec2(37.0), 5.0).y) * dry * 0.5;
    vec2 p1 = pebbles(uv, vec2(46.0), 6.0, 0.16), p2 = pebbles(uv + 0.37, vec2(110.0), 8.0, 0.3), p3 = pebbles(uv, vec2(19.0), 10.0, 0.05); float peb = max(p1.x, max(p2.x * 0.55, p3.x * 1.3)), pt = p3.x > p1.x ? p3.y : p1.y;
    c = mix(C(118., 82., 56.), C(182., 142., 104.), sat(n * 0.75 + g * 0.35)); c *= 0.82 + gg * 0.34; c = mix(c, C(196., 164., 128.), smoothstep(0.55, 0.8, n) * 0.45); c = mix(c, C(62., 42., 30.), sat(ck * 0.8 + ck2 * 0.5)); c = mix(c, mix(C(128., 108., 92.), C(176., 134., 108.), fract(pt * 9.0)) * (0.8 + g * 0.35), smoothstep(0.02, 0.12, peb) * 0.8);
    h = 0.32 + n * 0.22 + g * 0.16 + gg * 0.035 + peb * 0.55 - ck * 0.26 - ck2 * 0.12; r = 0.94 - peb * 0.12; m = h;`],
  // croûte du désert : gravier, sable soufflé, rides
  desert: [6.0, 0.045, 1, `
    float n = fb(uv, 4.0, 6, 0.0), g = fb(uv, 90.0, 4, 30.0), gg = fb(uv, 500.0, 2, 33.0), rip = 0.5 + 0.5 * sin(6.2831853 * (uv.x * 26.0 + uv.y * 9.0 + fb(uv, 6.0, 4, 20.0) * 4.0)), sandy = smoothstep(0.46, 0.62, fb(uv, 3.0, 4, 9.0));
    vec2 p1 = pebbles(uv, vec2(60.0), 6.0, 0.5), p2 = pebbles(uv + 0.37, vec2(150.0), 8.0, 0.6), p3 = pebbles(uv, vec2(22.0), 10.0, 0.16); float peb = max(max(p1.x, p2.x * 0.5) * (1.0 - sandy), p3.x * 1.5 * (1.0 - sandy * 0.7)), pt = p3.x * 1.5 > p1.x ? p3.y : p1.y;
    c = mix(C(136., 88., 58.), C(196., 148., 104.), sat(n * 0.6 + g * 0.45)) * (0.84 + gg * 0.3); c = mix(c, C(206., 162., 118.) * (0.88 + rip * 0.14), sandy * 0.7); vec3 st = mix(mix(C(120., 92., 78.), C(168., 118., 90.), fract(pt * 9.0)), C(92., 82., 78.), step(0.7, fract(pt * 23.0))); c = mix(c, st * (0.75 + g * 0.45), smoothstep(0.02, 0.14, peb) * 0.9);
    h = 0.3 + n * 0.2 + g * 0.08 + gg * 0.03 + peb * 0.5 + rip * sandy * 0.09; r = 0.93 - peb * 0.1; m = h;`],
  // roche de mine, cassée au pic : facettes imbriquées, veines de quartz, rouille ; m = hauteur
  rock: [4.0, 0.16, 1, `
    vec2 q = uv + (vec2(fb(uv, 4.0, 4, 0.0), fb(uv, 4.0, 4, 60.0)) - 0.5) * 0.12; float f1 = facet(q, vec2(5.0), 1.0), f2 = facet(q, vec2(13.0), 2.0), f3 = facet(uv, vec2(34.0), 3.0), f4 = facet(uv, vec2(90.0), 4.0), n = fb(uv, 8.0, 6, 5.0), g = fb(uv, 160.0, 3, 6.0);
    float ck = smoothstep(0.05, 0.0, cells(q, vec2(5.0), 1.0).y) * 0.8 + smoothstep(0.05, 0.0, cells(q, vec2(13.0), 2.0).y) * 0.35, vein = smoothstep(0.95, 0.99, ridge(q, vec2(3.0, 2.0), 3, 70.0)) * smoothstep(0.45, 0.6, fb(uv, 3.0, 3, 77.0)), ru = smoothstep(0.56, 0.74, fb(uv, vec2(9.0, 4.0), 5, 90.0));
    c = mix(C(74., 66., 60.), C(140., 128., 116.), sat(n * 0.55 + f2 * 0.3 + g * 0.3)); c *= 0.75 + f3 * 0.35 + f1 * 0.15; c = mix(c, C(128., 74., 42.) * (0.6 + g * 0.7), ru * 0.55); c = mix(c, C(200., 194., 182.) * (0.7 + g * 0.4), vein * 0.8); c *= 1.0 - ck * 0.55;
    h = f1 * 0.5 + f2 * 0.24 + f3 * 0.1 + f4 * 0.035 + n * 0.12 + g * 0.02 - ck * 0.1; r = 0.82 - vein * 0.35 + ru * 0.08 - f4 * 0.08; m = h;`],
  // grès rouge en bancs horizontaux (falaise, mesas)
  strata: [8.0, 0.35, 0.5, `
    float wv = (fb(uv, vec2(3.0, 4.0), 4, 0.0) - 0.5) * 0.07, y = uv.y + wv, b = floor(y * 14.0), fy = fract(y * 14.0), hard = rnd(vec2(mod(b, 14.0), 0.0), 3.0), led = fb(vec2(uv.x, y), vec2(4.0, 60.0), 4, 9.0);
    vec2 q = uv + (vec2(fb(uv, 5.0, 4, 10.0), fb(uv, 5.0, 4, 20.0)) - 0.5) * 0.08; vec3 v = cells(q, vec2(7.0, 16.0), 4.0); float f1 = facet(q, vec2(7.0, 16.0), 4.0), f2 = facet(uv, vec2(24.0, 40.0), 5.0), n = fb(uv, 10.0, 6, 5.0), g = fb(uv, 140.0, 3, 6.0), jn = smoothstep(0.94, 0.99, ridge(uv + vec2(wv, 0.0), vec2(9.0, 2.0), 2, 30.0));
    c = mix(C(126., 74., 52.), C(176., 120., 88.), hard); c = mix(c, C(202., 168., 134.), step(0.8, hard) * 0.55); c *= 0.62 + led * 0.4 + n * 0.25 + g * 0.12; c = mix(c, C(74., 42., 32.), smoothstep(0.62, 0.8, fb(uv, vec2(14.0, 2.0), 5, 40.0)) * 0.55); c *= 1.0 - jn * 0.5 - smoothstep(0.07, 0.0, v.y) * 0.3;
    h = hard * 0.35 * smoothstep(0.0, 0.2, fy) * smoothstep(1.0, 0.7, fy) + f1 * 0.28 + f2 * 0.1 + led * 0.14 + n * 0.1 + g * 0.015 - jn * 0.22; r = 0.9; m = h;`],
  // fer rouillé ; m = métallicité
  iron: [1.0, 0.0035, 0.5, `
    float n = fb(uv, 6.0, 6, 0.0), g = fb(uv, 60.0, 4, 10.0), sc = fb(uv, vec2(180.0, 8.0), 3, 20.0), ru = smoothstep(0.42, 0.62, n * 0.7 + g * 0.3), pit = smoothstep(0.35, 0.1, cells(uv, vec2(50.0), 3.0).x) * ru;
    c = mix(C(74., 72., 72.) * (0.8 + sc * 0.4), mix(C(84., 42., 24.), C(150., 78., 40.), g), ru); c *= 1.0 - pit * 0.4; h = 0.5 + ru * 0.25 * g + n * 0.15 - pit * 0.3 + sc * 0.03; r = mix(0.42 + sc * 0.15, 0.92, ru); m = (1.0 - ru) * 0.9;`],
  // tôle ondulée galvanisée, 32 ondes sur 2,4 m
  tin: [2.4, 0.02, 0.5, `
    float wv = 0.5 + 0.5 * cos(uv.x * 32.0 * 6.2831853), n = fb(uv, 5.0, 6, 0.0), g = fb(uv, 70.0, 4, 10.0), st = fb(uv, vec2(64.0, 3.0), 4, 20.0), ru = smoothstep(0.47, 0.66, n * 0.55 + st * 0.35 + (1.0 - wv) * 0.12); float seam = smoothstep(0.006, 0.0, abs(fract(uv.y * 2.0) - 0.5) - 0.0), sp = cells(uv, vec2(40.0), 6.0).z;
    c = mix(C(142., 140., 134.) * (0.8 + sp * 0.18 + g * 0.1), mix(C(92., 44., 24.), C(164., 88., 46.), g), ru); c *= 1.0 - seam * 0.6; h = wv * 0.85 + g * 0.05 * ru - seam * 0.1; r = mix(0.46, 0.9, ru); m = (1.0 - ru) * 0.85;`],
  // bardeaux de cèdre : 8 rangs décalés
  shingle: [1.6, 0.022, 1, `
    float row = floor(uv.y * 8.0), f = fract(uv.y * 8.0), x = uv.x * 12.0 + rnd(vec2(row, 0.0), 1.0) * 12.0 + (rnd(vec2(row, 9.0), 1.0)), i = mod(floor(x), 12.0), fx = fract(x); float id = rnd(vec2(i, row), 2.0), cut = (rnd(vec2(i, row), 3.0) - 0.4) * 0.16, warp = (rnd(vec2(i, row), 4.0) - 0.5) * (fx - 0.5);
    float g = fb(uv, vec2(260.0, 10.0), 4, 5.0), n = fb(uv, 5.0, 5, 6.0), gap = smoothstep(0.0, 0.05, fx) * smoothstep(1.0, 0.95, fx), body = smoothstep(cut, cut + 0.05, f), lift = 1.0 - f;
    c = mix(C(78., 66., 56.), C(152., 136., 118.), g * 0.8 + n * 0.2) * (0.62 + id * 0.55); c = mix(c, C(64., 66., 48.), smoothstep(0.6, 0.75, fb(uv, 9.0, 5, 40.0)) * 0.5); c *= mix(0.2, 1.0, gap * body) * (0.55 + 0.45 * smoothstep(1.0, 0.7, f)); h = body * (0.25 + lift * 0.6 + warp * 0.3) * gap + g * 0.09; r = 0.92; m = 0.0;`],
  // enduit d'adobe fissuré, briques crues à nu par plaques
  adobe: [3.0, 0.02, 0.5, `
    float n = fb(uv, 6.0, 6, 0.0), g = fb(uv, 90.0, 4, 10.0), row = floor(uv.y * 26.0), x = uv.x * 8.0 + mod(row, 2.0) * 0.5, fx = fract(x), fy = fract(uv.y * 26.0); float br = smoothstep(0.0, 0.05, fx) * smoothstep(1.0, 0.95, fx) * smoothstep(0.0, 0.14, fy) * smoothstep(1.0, 0.86, fy), id = rnd(vec2(mod(floor(x), 8.0), row), 4.0);
    vec2 q = uv + (n - 0.5) * 0.07; float ck = smoothstep(0.03, 0.0, cells(q, vec2(5.0), 3.0).y) * smoothstep(0.46, 0.6, fb(uv, 3.0, 4, 60.0)), off = smoothstep(0.60, 0.625, fb(uv, 3.0, 6, 80.0)), lip = off * smoothstep(0.68, 0.625, fb(uv, 3.0, 6, 80.0));
    vec3 pl = mix(C(178., 142., 106.), C(214., 186., 150.), n) * (0.88 + g * 0.2), bk = mix(C(132., 92., 64.), C(162., 118., 84.), id) * (0.7 + g * 0.45) * (0.5 + br * 0.5); c = mix(pl, bk, off); c *= 1.0 - ck * 0.6 - lip * 0.25; h = mix(0.75 + n * 0.12 + g * 0.05 - ck * 0.3, 0.2 + br * 0.3 + g * 0.1, off); r = 0.93; m = 0.0;`],
  // briques cuites et mortier
  brick: [2.0, 0.014, 0.5, `
    float row = floor(uv.y * 26.0), x = uv.x * 9.0 + mod(row, 2.0) * 0.5, fx = fract(x), fy = fract(uv.y * 26.0), id = rnd(vec2(mod(floor(x), 9.0), row), 4.0), n = fb(uv, 7.0, 6, 0.0), g = fb(uv, 80.0, 4, 10.0), w = (g - 0.5) * 0.09; float br = smoothstep(0.02, 0.07, fx + w * 0.4) * smoothstep(0.98, 0.93, fx + w * 0.4) * smoothstep(0.06, 0.2, fy + w) * smoothstep(0.94, 0.8, fy + w);
    vec3 bk = mix(C(112., 50., 36.), C(164., 84., 58.), id) * (0.65 + g * 0.55); bk = mix(bk, C(60., 40., 36.), step(0.88, id) * 0.6); c = mix(C(158., 144., 126.) * (0.65 + g * 0.5), bk, br); c = mix(c, C(196., 180., 158.), smoothstep(0.62, 0.8, n) * 0.35); h = br * (0.6 + id * 0.12) + g * 0.16; r = 0.9; m = 0.0;`],
  // toile grossière : trame et chaîne ; gris neutre, teinté par sommet
  cloth: [0.3, 0.0011, 0.5, `
    vec2 t = uv * 96.0; float over = mod(floor(t.x) + floor(t.y), 2.0), a = abs(sin(t.x * 3.14159265)), b = abs(sin(t.y * 3.14159265)), th = mix(a * (0.55 + 0.45 * b), b * (0.55 + 0.45 * a), over), n = fb(uv, 5.0, 6, 0.0), fz = fb(uv, 200.0, 3, 9.0), sl = fb(uv, vec2(96.0, 4.0), 3, 13.0) * 0.5 + fb(uv, vec2(4.0, 96.0), 3, 17.0) * 0.5;
    c = vec3(0.86) * (0.5 + 0.36 * th + 0.22 * fz) * (0.68 + n * 0.4 + (sl - 0.5) * 0.5); h = th * 0.7 + fz * 0.3; r = 0.95; m = h;`],
  // peau morte : pores, ridules, croûtes
  skin: [0.3, 0.0016, 0.5, `
    vec2 q = uv + (vec2(fb(uv, 9.0, 3, 1.0), fb(uv, 9.0, 3, 2.0)) - 0.5) * 0.05; vec3 v = cells(q, vec2(64.0), 3.0), v2 = cells(q, vec2(38.0, 60.0), 5.0); float n = fb(uv, 6.0, 6, 0.0), g = fb(uv, 120.0, 3, 9.0), pore = smoothstep(0.28, 0.05, v.x), wr = smoothstep(0.10, 0.0, v2.y) * smoothstep(0.35, 0.7, fb(uv, 7.0, 3, 71.0)), cr = smoothstep(0.6, 0.72, fb(uv, 11.0, 5, 44.0));
    c = vec3(0.8) * (0.62 + n * 0.35 + g * 0.22) * (1.0 - pore * 0.22 - wr * 0.10); c = mix(c, vec3(0.42, 0.3, 0.24), cr * 0.45); h = 0.5 + n * 0.2 + g * 0.14 - pore * 0.18 - wr * 0.12 + smoothstep(0.1, 0.4, v.y) * 0.1 + cr * 0.26 * (0.5 + g); r = 0.62 + g * 0.18 + cr * 0.12 - n * 0.1; m = cr;`],
  // cuir craquelé
  leather: [0.3, 0.0012, 0.5, `
    vec2 q = uv + (vec2(fb(uv, 8.0, 3, 1.0), fb(uv, 8.0, 3, 2.0)) - 0.5) * 0.07; vec3 v = cells(q, vec2(46.0), 3.0), v2 = cells(q, vec2(15.0), 6.0); float n = fb(uv, 5.0, 6, 0.0), g = fb(uv, 140.0, 3, 9.0), cr = smoothstep(0.14, 0.0, v.y) * 0.5 + smoothstep(0.09, 0.0, v2.y) * 0.8, sc = smoothstep(0.93, 0.98, ridge(uv, vec2(5.0, 9.0), 2, 30.0));
    c = vec3(0.8) * (0.55 + n * 0.45 + g * 0.14) * (1.0 - cr * 0.45); c = mix(c, vec3(0.95, 0.88, 0.78), sat(sc * 0.4 + smoothstep(0.62, 0.8, n) * 0.25)); h = 0.6 - cr * 0.5 + g * 0.12 - sc * 0.15; r = 0.5 + n * 0.22 + cr * 0.15 + sc * 0.15; m = 0.0;`],
  // acier bronzé des armes : rayures, traces d'usure ; m = usure (acier nu)
  steel: [0.25, 0.0002, 0.5, `
    float n = fb(uv, 5.0, 6, 0.0), g = fb(uv, 90.0, 4, 10.0), s1 = smoothstep(0.965, 0.995, ridge(uv, vec2(3.0, 40.0), 2, 30.0)), s2 = smoothstep(0.97, 0.998, ridge(uv, vec2(26.0, 9.0), 2, 36.0)), br = fb(uv, vec2(6.0, 340.0), 3, 20.0), sp = smoothstep(0.64, 0.74, fb(uv, 22.0, 5, 50.0));
    c = vec3(0.8) * (0.85 + br * 0.25); c = mix(c, vec3(0.6, 0.36, 0.2), sp * 0.55); h = 0.5 - s1 * 0.35 - s2 * 0.35 + br * 0.12 - sp * 0.2; r = 0.27 + n * 0.16 + br * 0.08 + sp * 0.4 + s1 * 0.15; m = sat(s1 * 0.8 + s2 * 0.8 + smoothstep(0.6, 0.78, n) * 0.5);`],
  // noyer huilé (crosses)
  walnut: [0.5, 0.0006, 0.5, `
    float y = uv.y + (fb(uv, vec2(2.0, 3.0), 4, 0.0) - 0.5) * 0.35, ring = fract(y * 11.0), ln = smoothstep(0.2, 0.9, ring) * smoothstep(1.0, 0.92, ring), p = smoothstep(0.62, 0.75, fb(uv, vec2(24.0, 400.0), 2, 20.0)), n = fb(uv, vec2(5.0, 30.0), 5, 30.0), d = smoothstep(0.94, 0.985, ridge(uv, vec2(7.0, 5.0), 2, 44.0));
    c = mix(C(58., 32., 18.), C(132., 80., 46.), sat(n * 0.8 + 0.3 - ln * 0.55)); c = mix(c, C(28., 16., 10.), p * 0.6); c = mix(c, C(150., 112., 78.), d * 0.4); h = 0.6 - p * 0.35 - d * 0.4 + n * 0.1; r = 0.36 + n * 0.12 + p * 0.25 + d * 0.3; m = 0.0;`],
  // gravats et boue sèche au sol de la mine
  rubble: [3.0, 0.07, 0.5, `
    float n = fb(uv, 5.0, 6, 0.0), g = fb(uv, 80.0, 4, 10.0); vec2 o; float hh = 0.0, tint = 0.0; for (int k = 0; k < 3; k++) { float p = 9.0 * pow(2.1, float(k)); p = floor(p); vec3 v = cells(uv + float(k) * 0.31, vec2(p), 3.0 + float(k), o); float keep = step(0.35 + float(k) * 0.1, fract(v.z * 5.7)), a = v.z * 30.0, bd = keep * smoothstep(0.03, 0.22, v.y) * (0.6 + dot(o, vec2(cos(a), sin(a)))) / (1.0 + float(k) * 1.2); if (bd > hh) { hh = bd; tint = v.z; } }
    c = mix(C(74., 58., 46.), C(120., 98., 80.), n) * (0.75 + g * 0.4); c = mix(c, mix(C(92., 82., 74.), C(138., 118., 100.), fract(tint * 11.0)) * (0.7 + g * 0.45), smoothstep(0.03, 0.18, hh)); h = n * 0.2 + g * 0.06 + hh * 0.75; r = 0.9 - n * 0.1; m = h;`],
  // chair : filaments, poches, veines ; m = veines
  flesh: [2.0, 0.09, 0.5, `
    vec2 q = uv + (vec2(fb(uv, 4.0, 4, 1.0), fb(uv, 4.0, 4, 2.0)) - 0.5) * 0.22; float a = ridge(q, vec2(5.0, 4.0), 5, 5.0), b = ridge(q, vec2(17.0, 13.0), 4, 15.0), n = fb(uv, 6.0, 5, 25.0), g = fb(uv, 60.0, 4, 35.0); vec3 v = cells(q, vec2(12.0), 7.0); float pock = smoothstep(0.45, 0.1, v.x) * step(0.7, v.z), vein = smoothstep(0.86, 0.97, a) , v2 = smoothstep(0.88, 0.97, b);
    c = mix(C(62., 18., 16.), C(140., 52., 42.), n); c = mix(c, C(168., 104., 82.), sat(v2 * 0.5) * n); c = mix(c, C(44., 13., 18.), vein * 0.45); c *= 0.75 + 0.5 * fb(uv, 26.0, 4, 61.0); c = mix(c, C(180., 140., 84.), pock * 0.6); c *= 0.7 + g * 0.5; h = n * 0.2 + vein * 0.5 + v2 * 0.2 + pock * 0.4 + g * 0.05; r = 0.22 + g * 0.2; m = vein;`],
  // paille
  straw: [1.0, 0.02, 0.5, `
    float s = 0.0, t = 0.0; for (int k = 0; k < 5; k++) { float a = float(k); vec2 q = k % 2 == 0 ? uv : uv.yx; q.y += (fb(uv, vec2(3.0), 2, a * 9.0) - 0.5) * 0.16; float l = ridge(q, vec2(6.0, 70.0), 1, a * 5.0), e = smoothstep(0.75, 1.0, l) * (0.5 + a * 0.12); if (e > s) { s = e; t = rnd(vec2(floor(q.y * 70.0), a), 5.0); } }
    c = mix(C(70., 50., 26.), mix(C(176., 136., 74.), C(216., 184., 116.), t), s); h = s; r = 0.9; m = 0.0;`],
};

/** Matières de la prison, peintes seulement quand on y joue. */
export const MOTIFS_PRISON = {
  // pierre de taille à face éclatée, lits de 50 cm, coulures noires ; m = hauteur
  ashlar: [4.0, 0.045, 1, `
    float row = floor(uv.y * 8.0), sh = mod(row, 2.0) * 0.5 + (rnd(vec2(row, 1.0), 3.0) - 0.5) * 0.24, x = uv.x * 4.0 + sh, fx = fract(x), fy = fract(uv.y * 8.0), id = rnd(vec2(mod(floor(x), 4.0), row), 4.0), n = fb(uv, 6.0, 6, 0.0), g = fb(uv, 110.0, 4, 10.0), w = (fb(uv, 40.0, 3, 15.0) - 0.5) * 0.05;
    float ex = min(fx, 1.0 - fx) + w * 0.5, ey = min(fy, 1.0 - fy) * 0.5 + w * 0.5, e = min(ex, ey), br = smoothstep(0.010, 0.022, e), mar = smoothstep(0.02, 0.075, e); vec2 q = uv + (vec2(fb(uv, 9.0, 3, 20.0), fb(uv, 9.0, 3, 21.0)) - 0.5) * 0.05; float f1 = facet(q, vec2(14.0), 5.0), f2 = facet(uv, vec2(44.0), 6.0), pit = smoothstep(0.3, 0.05, cells(uv, vec2(70.0), 7.0).x) * step(0.6, fb(uv, 12.0, 3, 8.0));
    float run = smoothstep(0.50, 0.74, fb(uv, vec2(30.0, 2.0), 5, 40.0)), moss = smoothstep(0.58, 0.72, fb(uv, 7.0, 5, 60.0)) * smoothstep(0.3, 0.7, g + (1.0 - br) * 0.4);
    vec3 st = mix(C(112., 104., 92.), C(164., 152., 132.), id * 0.6 + n * 0.4) * (0.68 + f1 * 0.26 + f2 * 0.16 + g * 0.22); c = mix(C(96., 90., 80.) * (0.55 + g * 0.6), st, br); c = mix(c, C(44., 42., 40.) * (0.7 + g * 0.6), run * 0.55); c = mix(c, C(62., 66., 44.) * (0.6 + g * 0.7), moss * 0.4); c *= 1.0 - pit * 0.35;
    h = br * (0.35 + mar * (0.22 + f1 * 0.26 + f2 * 0.07)) + g * 0.04 + n * 0.05 - pit * 0.08; r = 0.9 - run * 0.12; m = h;`],
  // lait de chaux sur enduit gris, cloqué et tombé par plaques, auréoles d'humidité, briques à nu
  plaster: [3.0, 0.012, 1, `
    float n = fb(uv, 5.0, 6, 0.0), g = fb(uv, 120.0, 4, 10.0), b = fb(uv, 4.0, 7, 80.0), b2 = fb(uv, 9.0, 6, 85.0), k = b * 0.7 + b2 * 0.3, off = smoothstep(0.565, 0.575, k), deep = smoothstep(0.655, 0.67, k), lip = off * smoothstep(0.60, 0.568, k);
    float row = floor(uv.y * 39.0), x = uv.x * 13.0 + mod(row, 2.0) * 0.5, fx = fract(x), fy = fract(uv.y * 39.0), id = rnd(vec2(mod(floor(x), 13.0), row), 4.0), br = smoothstep(0.02, 0.08, fx) * smoothstep(0.98, 0.92, fx) * smoothstep(0.07, 0.2, fy) * smoothstep(0.93, 0.8, fy);
    vec2 q = uv + (n - 0.5) * 0.06; float ck = smoothstep(0.022, 0.0, cells(q, vec2(6.0), 3.0).y) * smoothstep(0.48, 0.6, fb(uv, 3.0, 4, 60.0)), run = smoothstep(0.52, 0.74, fb(uv, vec2(18.0, 2.0), 5, 40.0)), halo = fb(uv, 3.0, 5, 45.0), ring = smoothstep(0.03, 0.0, abs(halo - 0.60)) + smoothstep(0.60, 0.7, halo) * 0.5, scr = smoothstep(0.965, 0.995, ridge(uv, vec2(9.0, 14.0), 2, 30.0)) * smoothstep(0.5, 0.65, fb(uv, 5.0, 3, 31.0));
    vec3 lime = mix(C(172., 168., 152.), C(206., 202., 186.), n) * (0.86 + g * 0.2), ren = mix(C(112., 104., 92.), C(140., 130., 114.), n) * (0.75 + g * 0.45), bk = mix(C(104., 52., 38.), C(146., 78., 56.), id) * (0.6 + g * 0.55); bk = mix(C(120., 110., 96.) * (0.6 + g * 0.5), bk, br);
    c = mix(mix(lime, ren, off), bk, deep); c = mix(c, C(118., 92., 54.), sat(ring) * 0.42 * (1.0 - deep)); c = mix(c, C(62., 58., 46.), run * 0.45); c *= 1.0 - ck * 0.55 - lip * 0.25 - scr * 0.35; h = mix(mix(0.82 + n * 0.05 + g * 0.03, 0.55 + g * 0.08, off), 0.12 + br * 0.28 + g * 0.08, deep) - ck * 0.2 - scr * 0.12; r = 0.86 - run * 0.2; m = 0.0;`],
  // dalles usées par les pas, joints noirs de crasse
  flags: [3.2, 0.016, 1, `
    float row = floor(uv.y * 6.0), x = uv.x * 4.0 + rnd(vec2(row, 0.0), 1.0) * 4.0, fx = fract(x), fy = fract(uv.y * 6.0), id = rnd(vec2(mod(floor(x), 4.0), row), 2.0), n = fb(uv, 7.0, 6, 0.0), g = fb(uv, 110.0, 4, 10.0), w = (fb(uv, 30.0, 3, 15.0) - 0.5) * 0.035, e = min(min(fx, 1.0 - fx) * 0.8, min(fy, 1.0 - fy) * 0.533) + w * 0.4, sl = smoothstep(0.006, 0.026, e);
    float ck = smoothstep(0.03, 0.0, cells(uv + (n - 0.5) * 0.08, vec2(5.0), 3.0).y) * step(0.62, id), wear = fb(uv, 4.0, 5, 30.0), spill = smoothstep(0.60, 0.70, fb(uv, 5.0, 6, 50.0)); vec2 p = pebbles(uv, vec2(60.0), 6.0, 0.08);
    c = mix(C(84., 80., 74.), C(134., 126., 114.), id * 0.55 + n * 0.45) * (0.75 + g * 0.35); c = mix(C(30., 27., 24.) * (0.7 + g * 0.6), c, sl); c = mix(c, C(40., 34., 28.), spill * 0.6); c *= 1.0 - ck * 0.6; c = mix(c, C(110., 98., 84.) * (0.8 + g * 0.3), smoothstep(0.03, 0.15, p.x) * 0.7);
    h = sl * (0.5 + (id - 0.5) * 0.14 + (fx - 0.5) * (id - 0.5) * 0.12) + n * 0.07 + g * 0.05 - ck * 0.18 + p.x * 0.4; r = mix(0.88, 0.52 + g * 0.22, sl * smoothstep(0.35, 0.65, wear)) - spill * 0.2; m = h;`],
};

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Petit atelier de dessin GPU : `paint(code, taille)` renvoie une cible de rendu remplie par un shader. */
export function createPainter(renderer, aniso) {
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
  const target = (w, h, o) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: aniso, ...o });
  const material = (fragmentShader, uniforms = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv;\n' + LIB + fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const draw = (m, rt) => { quad.material = m; const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(prev); };
  return { target, material, draw,
    paint(code, w, h = w, o = {}) { const rt = target(w, h, o), m = material(code); draw(m, rt); m.dispose(); return rt.texture; },
    /** Compile en parallèle toutes les matières données, sans bloquer la page. */
    async warm(mats) { const s = new THREE.Scene(); for (const m of mats) { const q = new THREE.Mesh(quad.geometry, m); q.frustumCulled = false; s.add(q); } const rt = target(4, 4); renderer.setRenderTarget(rt); await renderer.compileAsync(s, cam); renderer.setRenderTarget(null); rt.dispose(); } };
}

export async function makeTextures(painter, S, more = {}) {
  const out = {}, jobs = Object.entries({ ...MOTIFS, ...more }).map(([name, [metres, relief, frac, code]]) => ({ name, metres, relief, size: Math.max(512, S * frac), mat: painter.material(`layout(location = 1) out highp vec4 oHigh; void main(){ vec2 uv = vUv; vec3 c = vec3(0.5); float h = 0.5, r = 0.9, m = 0.0; ${code}
    gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(2.2)), clamp(m, 0.0, 1.0)); oHigh = vec4(h, clamp(r, 0.04, 1.0), 0.0, 1.0); }`) }));
  const both = size => { const rt = painter.target(size, size, { count: 2 }), [a, b] = rt.textures; a.colorSpace = THREE.SRGBColorSpace; b.type = THREE.HalfFloatType; b.generateMipmaps = false; b.minFilter = THREE.LinearFilter; b.anisotropy = 1; return rt; };
  // normale + rugosité + occlusion tirées de la carte de hauteur
  const nra = painter.material(`uniform sampler2D tH; uniform float uK, uT; float H(vec2 o){ return textureLod(tH, vUv + o * uT, 0.0).r; }
    void main(){ vec2 a = textureLod(tH, vUv, 0.0).rg; vec2 g = vec2(H(vec2(-1, 0)) - H(vec2(1, 0)), H(vec2(0, -1)) - H(vec2(0, 1))) * uK; vec3 n = normalize(vec3(g, 1.0)); float s = 0.0;
      for (int i = 0; i < 16; i++) { float t = float(i) * 2.39996, r = 1.5 + float(i) * 2.5; s += clamp((H(vec2(cos(t), sin(t)) * r) - a.x) * uK * 1.6 / r, 0.0, 1.0); }
      gl_FragColor = vec4(n.xy * 0.5 + 0.5, a.y, clamp(1.0 - s / 16.0 * 2.2, 0.0, 1.0)); }`, { tH: { value: null }, uK: { value: 1 }, uT: { value: 1 } });
  for (const { name, metres, relief, size, mat } of jobs) {
    const rt = both(size), N = painter.target(size, size); painter.draw(mat, rt);
    nra.uniforms.tH.value = rt.textures[1]; nra.uniforms.uK.value = relief * size / metres / 2; nra.uniforms.uT.value = 1 / size; painter.draw(nra, N);
    mat.dispose(); out[name] = { map: rt.textures[0], nra: N.texture, metres }; await new Promise(r => setTimeout(r, 0));
  }
  nra.dispose(); return out;
}
