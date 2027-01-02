// La tenue d'expédition du personnage, taillée à l'exécution sur le corps du modèle chargé (rien n'en est enregistré) :
// les vêtements sont des coques découpées dans le maillage du corps, décollées et lissées comme de l'étoffe, avec les
// mêmes poids de squelette ; la peau cachée dessous est retirée, elle ne peut donc pas traverser en mouvement.
// Tout est mesuré dans l'espace du modèle au repos (debout, 2 m, pieds à y = 0, face vers +z ; 1 cm ≈ 0,011).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, smoothstep, noise2 } from '../../src/util.js';

const OLIVE = 0x57563f, OLIVE_S = 0x444331, NOIR = 0x1b1d20, PLAQUE = 0x25282d, CUIR = 0x17171a, SEMELLE = 0x0c0c0d, SANGLE = 0x141517, METAL = 0x8b9098, VOYANT = 0x3fd8f5;
export const EPAISSEUR_SEMELLE = 0.02;
const LE_LONG = (a, b, p) => { const d = b.clone().sub(a); return p.clone().sub(a).dot(d) / d.lengthSq(); };

/** corps : le SkinnedMesh du modèle ; os : nom court → Bone (au repos). Rend la géométrie de la tenue et l'index de peau visible. */
export function tailler(corps, os) {
  const geo = corps.geometry, nb = geo.attributes.position.count, noms = new Map(corps.skeleton.bones.map((b, i) => [b, i]));
  const J = n => os[n].getWorldPosition(new THREE.Vector3()), no = n => noms.get(os[n]);

  // --- soudure : le modèle dédouble ses sommets aux coutures de texture, la coque s'y ouvrirait ---
  const vu = new Map(), vers = new Int32Array(nb), P = [], poids = [], v = new THREE.Vector3();
  const SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight;
  for (let i = 0; i < nb; i++) {
    corps.getVertexPosition(i, v).applyMatrix4(corps.matrixWorld);
    const cle = `${Math.round(v.x * 2e4)},${Math.round(v.y * 2e4)},${Math.round(v.z * 2e4)}`;
    let k = vu.get(cle);
    if (k === undefined) {
      vu.set(cle, k = P.length); P.push(v.clone());
      const w = new Map();
      for (let q = 0; q < 4; q++) { const x = SW.getComponent(i, q); if (x > 0) w.set(SI.getComponent(i, q), (w.get(SI.getComponent(i, q)) || 0) + x); }
      poids.push(w);
    }
    vers[i] = k;
  }
  const source = geo.index.array, tris = [];
  for (let i = 0; i < source.length; i += 3) { const a = vers[source[i]], b = vers[source[i + 1]], c = vers[source[i + 2]]; if (a !== b && b !== c && a !== c) tris.push(a, b, c); }
  const n = P.length;
  const normales = pos => {
    const N = pos.map(() => new THREE.Vector3()), e = new THREE.Vector3(), f = new THREE.Vector3();
    for (let i = 0; i < tris.length; i += 3) {
      const a = tris[i], b = tris[i + 1], c = tris[i + 2];
      e.subVectors(pos[c], pos[b]); f.subVectors(pos[a], pos[b]); e.cross(f);
      N[a].add(e); N[b].add(e); N[c].add(e);
    }
    return N.map(x => x.normalize());
  };
  const N = normales(P);
  const voisins = Array.from({ length: n }, () => new Set());
  for (let i = 0; i < tris.length; i += 3) for (let q = 0; q < 3; q++) { const a = tris[i + q], b = tris[i + (q + 1) % 3]; voisins[a].add(b); voisins[b].add(a); }
  const listes = voisins.map(s => [...s]);

  // part de chaque sommet tenue par un bras ou une main
  const desBras = new Set(), desDoigts = new Set();
  for (const [nom, b] of Object.entries(os)) { if (/(Arm|Hand)/.test(nom)) desBras.add(noms.get(b)); if (/Hand/.test(nom)) desDoigts.add(noms.get(b)); }
  const part = (k, jeu) => { let s = 0; for (const [b, w] of poids[k]) if (jeu.has(b)) s += w; return s; };
  const bras = P.map((p, k) => part(k, desBras) > 0.5 || (Math.abs(p.x) > 0.31 && p.y > 0.8));

  // --- les bras : épaule, coude, poignet de chaque côté ---
  const cote = p => p.x > 0 ? 'Left' : 'Right';
  const J2 = {};
  for (const c of ['Left', 'Right']) J2[c] = { coude: J(c + 'ForeArm'), poignet: J(c + 'Hand'), paume: J(c + 'HandMiddle1'), genou: J(c + 'Leg') };
  /** position le long de l'avant-bras : 0 au coude, 1 au poignet */
  const avantBras = p => { const j = J2[cote(p)]; return LE_LONG(j.coude, j.poignet, p); };

  // --- les champs : positifs là où le vêtement existe ---
  const col = p => 1.668 - (p.z + 0.03) * 0.3;                              // hauteur de l'encolure
  const champCol = p => Math.min(Math.max(col(p) - p.y, Math.hypot(p.x, p.z + 0.03) - 0.125), 1.715 - p.y);
  const champHabit = (p, k) => {
    if (bras[k]) { const j = J2[cote(p)], L = j.coude.distanceTo(j.poignet); return Math.min(champCol(p), (0.95 - avantBras(p)) * L); }
    return Math.min(champCol(p), p.y - 0.27);
  };

  // --- l'enveloppe d'étoffe : décollée du corps, puis lissée sans jamais y rentrer (le nombril, les muscles s'effacent) ---
  const mini = P.map((p, k) => {
    if (bras[k]) return 0.009 + 0.004 * smoothstep(1.35, 1.2, p.y);
    let d = 0.012;
    d += 0.008 * smoothstep(1.42, 1.25, p.y) * smoothstep(1.0, 1.15, p.y);     // le buste tombe un peu ample à la taille
    d += 0.008 * smoothstep(0.85, 0.55, p.y);                                   // le bas du pantalon aussi
    return d;
  });
  const lisse = P.map((p, k) => champHabit(p, k) > -0.06);
  // la direction du décollement : la normale du corps, un peu adoucie. Chaque sommet ne bouge que le long d'elle :
  // aucun ne glisse sur le côté, les découpes restent nettes et la surface ne se replie pas
  let D = N;
  for (let tour = 0; tour < 4; tour++) D = D.map((d, k) => { const s = d.clone(); for (const q of listes[k]) s.add(D[q]); return s.normalize(); });
  const h = Float64Array.from(mini), m = new THREE.Vector3();
  let C = P.map((p, k) => p.clone().addScaledVector(D[k], h[k]));
  for (let tour = 0; tour < 40; tour++) {
    for (let k = 0; k < n; k++) {
      if (!lisse[k]) continue;
      m.set(0, 0, 0); for (const q of listes[k]) m.add(C[q]); m.divideScalar(listes[k].length);
      h[k] = clamp(h[k] + m.sub(C[k]).dot(D[k]) * 0.8, mini[k], mini[k] + 0.035);
      C[k].copy(P[k]).addScaledVector(D[k], h[k]);
    }
  }
  // devant du pantalon : un pan d'étoffe tendu du ventre à l'entrejambe, le relief du corps s'y efface
  // (il peut passer sous la peau : elle est retirée à cet endroit)
  let ventre = -1; for (let k = 0; k < n; k++) if (!bras[k] && Math.abs(P[k].x) < 0.04 && P[k].y > 1.11 && P[k].y < 1.17) ventre = Math.max(ventre, C[k].z);
  C.forEach((p, k) => {
    const q = P[k]; if (bras[k] || q.z < -0.005) return;
    const w = smoothstep(0.135, 0.05, Math.abs(q.x)) * smoothstep(0.86, 0.95, q.y) * smoothstep(1.16, 1.09, q.y) * smoothstep(-0.3, 0.2, N[k].z);
    const z = ventre - 0.045 * clamp((1.13 - q.y) / 0.19, 0, 1.2) - 1.4 * q.x * q.x;
    p.z += (z - p.z) * w;
  });
  const CN = normales(C);
  // quelques plis aux articulations
  C = C.map((p, k) => {
    const q = P[k]; let a = 0;
    const g = (d, l) => Math.exp(-((d / l) ** 2));
    if (bras[k]) { const e = J2[cote(q)].coude; a += 0.0045 * g(q.distanceTo(e), 0.09) * Math.sin((q.y - e.y) * 190 + q.z * 60); }
    else {
      a += 0.005 * g(q.y - 0.59, 0.085) * Math.sin(q.y * 170 + Math.sin(q.x * 50 + q.z * 40) * 2);
      a += 0.004 * g(q.y - 0.36, 0.05) * Math.sin(q.y * 240 + q.x * 40 + q.z * 50);
      a += 0.003 * g(q.y - 1.22, 0.07) * Math.sin(q.y * 190 + Math.sin(q.x * 30) * 3);
    }
    a += (noise2(q.x * 60 + q.z * 37, q.y * 45) - 0.5) * 0.0035;
    return p.clone().addScaledVector(CN[k], a);
  });

  // --- le tampon de sortie ---
  const S = { pos: [], nor: [], si: [], sw: [], col: [], mat: [], ref: [], idx: [] };
  const sommet = (p, nn, w, teinte, rug, met, id) => {
    const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), somme = top.reduce((s, t) => s + t[1], 0) || 1;
    for (let q = 0; q < 4; q++) { S.si.push(top[q]?.[0] ?? 0); S.sw.push(top[q] ? top[q][1] / somme : 0); }
    S.pos.push(p.x, p.y, p.z); S.nor.push(nn.x, nn.y, nn.z); S.col.push(teinte.r, teinte.g, teinte.b); S.mat.push(rug, met, id);
    return S.pos.length / 3 - 1;
  };
  const melange = (a, b, t) => { const w = new Map(); for (const [k, x] of a) w.set(k, x * (1 - t)); for (const [k, x] of b) w.set(k, (w.get(k) || 0) + x * t); return w; };

  /** Découpe la partie où `champ` est positif, la place à `plus` au-dessus de l'étoffe et referme son bord vers le corps. */
  function coque(champ, plus, hex, rug, { met = 0, id = 1, ourlet = 0.006, base = C, normes = CN } = {}) {
    const teinte = new THREE.Color(hex), val = new Float32Array(n);
    for (let k = 0; k < n; k++) { const x = champ(P[k], k); val[k] = x === 0 ? 1e-6 : x; }
    const faits = new Map(), infos = [];
    const repere = w => { if (id !== 0) return id; let s = 0; for (const [b, x] of w) if (desBras.has(b)) s += x; return s > 0.5 ? 0.3 : 0; };   // bras ou tronc, pour les zones noires
    const pose = (p, nn, w, fond) => { const i = sommet(p, nn, w, teinte, rug, met, repere(w)); infos[i] = { p, nn, w, fond }; return i; };
    const prendre = k => {
      let i = faits.get(k);
      if (i === undefined) faits.set(k, i = pose(base[k].clone().addScaledVector(normes[k], plus), normes[k], poids[k], base[k].distanceTo(P[k]) + plus));
      return i;
    };
    const couper = (a, b) => {
      const cle = a < b ? a * n + b : b * n + a; let i = faits.get(-cle - 1);
      if (i === undefined) {
        const t = val[a] / (val[a] - val[b]), p = base[a].clone().lerp(base[b], t), nn = normes[a].clone().lerp(normes[b], t).normalize();
        faits.set(-cle - 1, i = pose(p.addScaledVector(nn, plus), nn, melange(poids[a], poids[b], t), base[a].distanceTo(P[a]) * (1 - t) + base[b].distanceTo(P[b]) * t + plus));
      }
      return i;
    };
    const aretes = new Map();
    for (let t = 0; t < tris.length; t += 3) {
      const tri = [tris[t], tris[t + 1], tris[t + 2]];
      if (val[tri[0]] < 0 && val[tri[1]] < 0 && val[tri[2]] < 0) continue;
      const poly = [];
      for (let q = 0; q < 3; q++) {
        const a = tri[q], b = tri[(q + 1) % 3];
        if (val[a] >= 0) poly.push(prendre(a));
        if ((val[a] >= 0) !== (val[b] >= 0)) poly.push(couper(a, b));
      }
      for (let q = 2; q < poly.length; q++) S.idx.push(poly[0], poly[q - 1], poly[q]);
      for (let q = 0; q < poly.length; q++) { const a = poly[q], b = poly[(q + 1) % poly.length], inv = `${b},${a}`; if (aretes.has(inv)) aretes.delete(inv); else aretes.set(`${a},${b}`, [a, b]); }
    }
    if (!ourlet) return;
    const dehors = new Map(), e = new THREE.Vector3();
    for (const [a, b] of aretes.values()) {
      e.subVectors(infos[b].p, infos[a].p).cross(infos[a].nn);
      for (const i of [a, b]) (dehors.get(i) ?? dehors.set(i, new THREE.Vector3()).get(i)).add(e);
    }
    const bord = new Map();
    const paire = i => {
      let j = bord.get(i);
      if (j === undefined) {
        const s = infos[i], nn = dehors.get(i).normalize().add(s.nn).normalize();
        bord.set(i, j = [sommet(s.p, nn, s.w, teinte, rug, met, repere(s.w)), sommet(s.p.clone().addScaledVector(s.nn, -Math.min(s.fond, ourlet + plus)), nn, s.w, teinte, rug, met, repere(s.w))]);
      }
      return j;
    };
    for (const [a, b] of aretes.values()) { const [ha, ba] = paire(a), [hb, bb] = paire(b); S.idx.push(hb, ha, ba, hb, ba, bb); }
  }

  // --- la combinaison, d'une seule pièce du col aux mollets (zones noires et coutures : dans la matière) ---
  coque(champHabit, 0, OLIVE, 0.86, { id: 0, ourlet: 0.012 });

  const boite3 = (p, x0, x1, y0, y1, z0, z1) => Math.min(p.x - x0, x1 - p.x, p.y - y0, y1 - p.y, p.z - z0, z1 - p.z);
  const deux = (p, k, x0, x1, y0, y1, z0, z1) => bras[k] ? -1 : boite3({ x: Math.abs(p.x), y: p.y, z: p.z }, x0, x1, y0, y1, z0, z1);
  // poches de poitrine et leurs rabats, poches de cuisse
  coque((p, k) => deux(p, k, 0.045, 0.158, 1.385, 1.478, 0.01, 0.4), 0.008, OLIVE_S, 0.86);
  coque((p, k) => deux(p, k, 0.04, 0.163, 1.462, 1.492, 0.01, 0.4), 0.013, OLIVE_S, 0.84);
  coque((p, k) => deux(p, k, 0.19, 0.4, 0.76, 0.93, -0.085, 0.055), 0.011, OLIVE_S, 0.86);
  coque((p, k) => deux(p, k, 0.185, 0.4, 0.915, 0.95, -0.09, 0.06), 0.016, OLIVE_S, 0.84);
  // harnais : deux bretelles de la ceinture aux épaules (leurs boucles sont posées plus bas)
  coque((p, k) => bras[k] ? -1 : Math.min(0.017 - Math.abs(Math.abs(p.x) - 0.108 - 0.02 * smoothstep(1.35, 1.6, p.y)), p.y - 1.17, champCol(p)), 0.015, SANGLE, 0.7);
  // ceinture
  coque((p, k) => bras[k] ? -1 : Math.min(p.y - 1.135, 1.19 - p.y), 0.015, SANGLE, 0.6, { ourlet: 0.012 });
  // renforts rigides : épaules, coudes, genoux
  for (const s of ['Left', 'Right']) {
    const x = s === 'Left' ? 1 : -1, epaule = new THREE.Vector3(x * 0.268, 1.578, -0.04), j = J2[s];
    const ell = (p, c, rx, ry, rz) => (1 - Math.hypot((p.x - c.x) / rx, (p.y - c.y) / ry, (p.z - c.z) / rz)) * Math.min(rx, ry, rz);
    coque(p => ell(p, epaule, 0.078, 0.062, 0.09), 0.009, PLAQUE, 0.42, { met: 0.25, ourlet: 0.012 });
    coque((p, k) => bras[k] && p.x * x > 0 ? ell(p, j.coude.clone().add(new THREE.Vector3(0, -0.01, -0.055)), 0.055, 0.065, 0.05) : -1, 0.008, PLAQUE, 0.42, { met: 0.25, ourlet: 0.01 });
    const genou = j.genou.clone().add(new THREE.Vector3(0, -0.005, 0.085));
    coque((p, k) => !bras[k] && p.x * x > 0 ? ell(p, genou, 0.06, 0.082, 0.08) : -1, 0.012, PLAQUE, 0.42, { met: 0.25, ourlet: 0.012 });
    coque((p, k) => !bras[k] && p.x * x > 0 ? Math.min(0.017 - Math.abs(p.y - genou.y), champHabit(p, k)) : -1, 0.009, SANGLE, 0.7);
  }
  // mitaines : la paume et les premières phalanges
  coque((p, k) => {
    if (!bras[k] || part(k, desBras) < 0.5) return -1;
    const j = J2[cote(p)], L = j.coude.distanceTo(j.poignet), fin = LE_LONG(j.coude, j.poignet, j.paume) + 0.06;
    return Math.min(avantBras(p) - 0.9, fin - avantBras(p)) * L;
  }, 0, NOIR, 0.7, { ourlet: 0.004, base: P.map((p, k) => p.clone().addScaledVector(N[k], 0.0035)), normes: N });
  // poignets
  coque((p, k) => { if (!bras[k]) return -1; const j = J2[cote(p)], L = j.coude.distanceTo(j.poignet), t = avantBras(p); return Math.min(t - 0.84, 0.95 - t) * L; }, 0.007, NOIR, 0.65, { ourlet: 0.01 });
  // tiges des bottes et leur revers
  coque((p, k) => bras[k] ? -1 : Math.min(0.37 - p.y, p.y - 0.07), 0.006, CUIR, 0.52, { id: 2, ourlet: 0.012 });
  coque((p, k) => bras[k] ? -1 : Math.min(0.382 - p.y, p.y - 0.345), 0.015, CUIR, 0.6, { ourlet: 0.016 });
  coque((p, k) => bras[k] ? -1 : Math.min(0.254 - p.y, p.y - 0.228), 0.012, SANGLE, 0.5);

  // --- les pieds : des bottes fermées, montées section par section autour du pied (les orteils ne se voient pas) ---
  const pieds = [];
  for (const s of [1, -1]) {
    const ids = []; for (let k = 0; k < n; k++) if (!bras[k] && P[k].x * s > 0 && P[k].y < 0.17) ids.push(k);
    pieds.push(ids);
    const z0 = Math.min(...ids.map(k => P[k].z)), z1 = Math.max(...ids.map(k => P[k].z)), NZ = 18, NA = 32;
    let tr = [];
    for (let i = 0; i <= NZ; i++) {
      const z = z0 + (z1 - z0) * i / NZ; let x0 = 9, x1 = -9, h = 0;
      for (const k of ids) { const p = P[k]; if (Math.abs(p.z - z) > 0.016) continue; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); h = Math.max(h, Math.min(p.y, 0.135)); }
      tr.push({ z, x0, x1, h });
    }
    for (let tour = 0; tour < 2; tour++) tr = tr.map((t, i) => { const a = tr[Math.max(0, i - 1)], b = tr[Math.min(NZ, i + 1)]; return { z: t.z, x0: Math.min(t.x0, (a.x0 + t.x0 * 2 + b.x0) / 4), x1: Math.max(t.x1, (a.x1 + t.x1 * 2 + b.x1) / 4), h: Math.max(t.h, (a.h + t.h * 2 + b.h) / 4) }; });
    // talon et bout arrondis
    const bout = (t, dz, ech) => ({ z: t.z + dz, x0: (t.x0 + t.x1) / 2 - (t.x1 - t.x0) / 2 * ech, x1: (t.x0 + t.x1) / 2 + (t.x1 - t.x0) / 2 * ech, h: t.h * ech, ech });
    const a = tr[0], b = tr[NZ];
    const plan = [bout(a, -0.012, 0.55), bout(a, -0.007, 0.85), ...tr, bout(b, 0.006, 0.86), bout(b, 0.012, 0.55)];
    const voisin = p => { let best = ids[0], d = 1e9; for (const k of ids) { const q = P[k].distanceToSquared(p); if (q < d) { d = q; best = k; } } return poids[best]; };
    const anneau = (t, y0, y1, marge) => {
      const cx = (t.x0 + t.x1) / 2, demi = (t.x1 - t.x0) / 2 + marge, cy = y0 + (y1 - y0) * 0.35, pts = [];
      for (let q = 0; q < NA; q++) {
        const f = q / NA * Math.PI * 2, co = Math.cos(f), si = Math.sin(f);
        pts.push(new THREE.Vector3(cx + demi * Math.sign(co) * Math.abs(co) ** 0.65, cy + (si > 0 ? (y1 - cy) * si ** 0.8 : -(cy - y0) * (-si) ** 0.28), t.z));
      }
      return pts;
    };
    const tube = (anneaux, hex, rug, id) => {
      const teinte = new THREE.Color(hex), debut = S.pos.length / 3, na = anneaux[0].length;
      const centres = anneaux.map(r => r.reduce((m2, p) => m2.add(p), new THREE.Vector3()).divideScalar(r.length));
      anneaux.forEach((r, i) => r.forEach((p, q) => {
        const dz = anneaux[Math.min(i + 1, anneaux.length - 1)][q].clone().sub(anneaux[Math.max(0, i - 1)][q]), da = r[(q + 1) % na].clone().sub(r[(q + na - 1) % na]);
        const nn = da.cross(dz).normalize(); if (nn.dot(p.clone().sub(centres[i])) < 0) nn.negate();
        sommet(p, nn, voisin(p), teinte, rug, 0, id);
      }));
      for (let i = 0; i + 1 < anneaux.length; i++) for (let q = 0; q < na; q++) {
        const A = debut + i * na + q, B = debut + i * na + (q + 1) % na, D = A + na, E = B + na;
        S.idx.push(A, B, E, A, E, D);
      }
      for (const [i, sens] of [[0, -1], [anneaux.length - 1, 1]]) {
        const c = sommet(centres[i], new THREE.Vector3(0, 0, sens), voisin(centres[i]), teinte, rug, 0, id);
        for (let q = 0; q < na; q++) { const A = debut + i * na + q, B = debut + i * na + (q + 1) % na; S.idx.push(...(sens > 0 ? [A, B, c] : [B, A, c])); }
      }
    };
    // la tige du pied, puis la semelle, plus large et débordante
    tube(plan.map(t => anneau(t, -0.004, t.h + 0.012 * (t.ech ?? 1) + 0.003, 0.006 * (t.ech ?? 1))), CUIR, 0.5, 2);
    tube(plan.map(t => anneau(t, -EPAISSEUR_SEMELLE, 0.01, 0.01 * (t.ech ?? 1))), SEMELLE, 0.92, 2);
  }

  // --- pièces rigides, portées par un os ou par la peau la plus proche ---
  function piece(g, hex, rug, w, { met = 0, id = 1 } = {}) {
    const teinte = new THREE.Color(hex), debut = S.pos.length / 3, p = g.attributes.position, nn = g.attributes.normal;
    for (let i = 0; i < p.count; i++) sommet(new THREE.Vector3().fromBufferAttribute(p, i), new THREE.Vector3().fromBufferAttribute(nn, i), w, teinte, rug, met, id);
    if (g.index) for (const i of g.index.array) S.idx.push(debut + i); else for (let i = 0; i < p.count; i++) S.idx.push(debut + i);
    g.dispose();
  }
  const bloc = (l, h, e, r = 0.012) => new RoundedBoxGeometry(l, h, e, 2, Math.min(r, l / 2.1, h / 2.1, e / 2.1));
  /** Le point de l'étoffe le plus avancé dans la direction (dx, dz), à la hauteur y. */
  const surface = (y, dx, dz, demi = 0.03) => {
    let best = 0, dist = -1e9;
    for (let k = 0; k < n; k++) {
      const p = C[k]; if (bras[k] || Math.abs(p.y - y) > 0.025) continue;
      const av = p.x * dx + (p.z + 0.015) * dz, cote2 = Math.abs(p.x * dz - (p.z + 0.015) * dx);
      if (cote2 < demi && av > dist) { dist = av; best = k; }
    }
    return { k: best, p: C[best] };
  };
  const pose = (g, angle, y, avance, demi) => {            // angle 0 : devant ; π : dans le dos
    const dx = Math.sin(angle), dz = Math.cos(angle), s = surface(y, dx, dz, demi), d = s.p.x * dx + (s.p.z + 0.015) * dz + avance;
    g.rotateY(angle).translate(dx * d, y, dz * d - 0.015);
    return s.k;
  };
  { const g = bloc(0.075, 0.048, 0.018, 0.006), k = pose(g, 0, 1.1625, 0.02); piece(g, METAL, 0.35, poids[k], { met: 0.9 }); }
  { const g = bloc(0.035, 0.022, 0.006, 0.003), k = pose(g, 0, 1.1625, 0.031); piece(g, NOIR, 0.5, poids[k]); }
  for (const [angle, l, h, e] of [[1.05, 0.075, 0.095, 0.045], [-1.05, 0.075, 0.095, 0.045], [2.5, 0.09, 0.08, 0.05], [-2.5, 0.09, 0.08, 0.05]]) {
    const a = bloc(l, h, e), k = pose(a, angle, 1.13, e / 2 + 0.008); piece(a, NOIR, 0.75, poids[k]);
    const b = bloc(l * 1.06, h * 0.28, e * 1.1, 0.008); pose(b, angle, 1.13 + h * 0.4, e / 2 + 0.008); piece(b, SANGLE, 0.6, poids[k]);
  }
  // boucles des bretelles, sur la poitrine
  for (const x of [-0.108, 0.108]) {
    let z = 0; for (let k = 0; k < n; k++) { const p = C[k]; if (!bras[k] && Math.abs(p.x - x) < 0.025 && Math.abs(p.y - 1.36) < 0.025) z = Math.max(z, p.z); }
    const w = new Map([[no('Spine2'), 0.6], [no('Spine1'), 0.4]]);
    piece(bloc(0.05, 0.036, 0.016, 0.005).translate(x, 1.36, z + 0.02), PLAQUE, 0.4, w, { met: 0.4 });
    piece(bloc(0.028, 0.012, 0.004, 0.001).translate(x, 1.36, z + 0.029), METAL, 0.35, w, { met: 0.9 });
  }
  // sacoche dorsale (recycleur) sur le haut du dos, avec ses deux cartouches et un voyant
  {
    const w = new Map([[no('Spine2'), 0.7], [no('Spine1'), 0.3]]);
    let fond = 0; for (let k = 0; k < n; k++) { const p = C[k]; if (!bras[k] && p.y > 1.33 && p.y < 1.56 && Math.abs(p.x) < 0.1) fond = Math.min(fond, p.z); }
    const z = fond - 0.035;
    piece(bloc(0.21, 0.25, 0.085, 0.032).translate(0, 1.43, z), OLIVE_S, 0.7, w);
    piece(bloc(0.15, 0.17, 0.03, 0.012).translate(0, 1.425, z - 0.045), PLAQUE, 0.45, w, { met: 0.3 });
    for (const s of [-1, 1]) {
      piece(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 16).translate(s * 0.125, 1.425, z + 0.005), NOIR, 0.4, w, { met: 0.5 });
      for (const y of [1.54, 1.31]) piece(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 16).translate(s * 0.125, y, z + 0.005), METAL, 0.35, w, { met: 0.9 });
    }
    piece(bloc(0.06, 0.012, 0.006, 0.002).translate(0, 1.485, z - 0.062), VOYANT, 0.4, w, { id: 3 });
  }
  // bracelet de bord à l'avant-bras gauche
  {
    const j = J2.Left, axe = j.poignet.clone().sub(j.coude).normalize(), c = j.coude.clone().lerp(j.poignet, 0.64);
    const dehors = new THREE.Vector3(1, 0.55, 0); dehors.addScaledVector(axe, -dehors.dot(axe)).normalize();
    let r = 0.03; for (let k = 0; k < n; k++) { if (!bras[k]) continue; const d = C[k].clone().sub(c); if (Math.abs(d.dot(axe)) < 0.03 && d.dot(dehors) > r && d.length() < 0.12) r = d.dot(dehors); }
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(axe.clone().cross(dehors).normalize(), axe, axe.clone().cross(dehors).cross(axe).normalize()));
    const en = (g, h) => g.applyQuaternion(q).translate(...c.clone().addScaledVector(dehors, r + h).toArray());
    const w = new Map([[no('LeftForeArm'), 1]]);
    piece(en(bloc(0.052, 0.105, 0.022, 0.008), 0.008), PLAQUE, 0.4, w, { met: 0.4 });
    piece(en(bloc(0.032, 0.06, 0.004, 0.0015), 0.02), VOYANT, 0.3, w, { id: 3 });
  }
  // col montant, ouvert sur le devant
  {
    const NA = 48, rayonA = (f, y) => {
      let r = 0.06;
      for (let k = 0; k < n; k++) {
        const p = P[k]; if (Math.abs(p.y - y) > 0.016) continue;
        const dx = p.x, dz = p.z + 0.03, d = Math.hypot(dx, dz); if (d > 0.125) continue;
        if (Math.cos(Math.atan2(dx, dz) - f) > 0.96 && d > r) r = d;
      }
      return r;
    };
    const ouv = -0.004, brut = [];
    for (let i = 0; i <= NA; i++) {
      const f = ouv + (Math.PI * 2 - 2 * ouv) * i / NA, y = col({ z: -0.03 + Math.cos(f) * 0.08 });
      brut.push({ f, y, r0: Math.min(rayonA(f, y), 0.11), r1: rayonA(f, y + 0.035) });
    }
    const adouci = brut.map((b, i) => { const a = brut[Math.max(0, i - 2)], c = brut[Math.min(NA, i + 2)], d = brut[Math.max(0, i - 1)], e = brut[Math.min(NA, i + 1)]; return { ...b, r0: (a.r0 + d.r0 + b.r0 + e.r0 + c.r0) / 5, r1: (a.r1 + d.r1 + b.r1 + e.r1 + c.r1) / 5 }; });
    const haut = x => 0.04 + 0.012 * smoothstep(0.9, 0.2, Math.abs(x.f - Math.PI));
    const profils = [[x => x.r0 + 0.012, x => x.y - 0.028], [x => x.r0 + 0.019, x => x.y + 0.002], [x => x.r1 + 0.017, x => x.y + haut(x)], [x => x.r1 + 0.007, x => x.y + haut(x) + 0.004], [x => x.r1 + 0.004, x => x.y + haut(x) - 0.012]];
    const teinte = new THREE.Color(NOIR), debut = S.pos.length / 3, w = [new Map([[no('Spine2'), 1]]), new Map([[no('Spine2'), 0.5], [no('Neck'), 0.5]]), new Map([[no('Neck'), 1]])];
    profils.forEach(([fr, fy], j) => adouci.forEach(x => {
      const r = fr(x), dir = new THREE.Vector3(Math.sin(x.f), 0, Math.cos(x.f));
      const nn = j < 3 ? dir.clone().setY(0.25).normalize() : j === 3 ? new THREE.Vector3(0, 1, 0) : dir.clone().negate();
      sommet(new THREE.Vector3(dir.x * r, fy(x), dir.z * r - 0.03), nn, w[Math.min(j, 2)], teinte, 0.7, 0, 1);
    }));
    for (let j = 0; j + 1 < profils.length; j++) for (let i = 0; i < NA; i++) { const A = debut + j * (NA + 1) + i, B = A + 1, D = A + NA + 1, E = D + 1; S.idx.push(A, B, E, A, E, D); }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(S.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(S.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(S.col, 3));
  g.setAttribute('aMat', new THREE.Float32BufferAttribute(S.mat, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(S.si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(S.sw, 4));
  g.setIndex(S.idx);

  // --- la peau qui reste : tête, cou et doigts ; tout ce qui est sous un vêtement est retiré ---
  const cachee = P.map((p, k) => {
    if (!bras[k]) return champCol(p) > 0.018;
    const j = J2[cote(p)], L = j.coude.distanceTo(j.poignet), t = avantBras(p), fin = LE_LONG(j.coude, j.poignet, j.paume) + 0.06;
    return champHabit(p, k) > 0.018 || (part(k, desBras) >= 0.5 && t > 0.9 && (fin - t) * L > 0.008);
  });
  const peau = [];
  for (let i = 0; i < source.length; i += 3) if (!(cachee[vers[source[i]]] && cachee[vers[source[i + 1]]] && cachee[vers[source[i + 2]]])) peau.push(source[i], source[i + 1], source[i + 2]);

  return { geometrie: g, peau, matiere: matiere() };
}

/** Une seule matière pour toute la tenue : teinte par sommet ; tissage, zones noires et coutures calculés au repos. */
function matiere() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.vertexShader = 'attribute vec3 aMat; varying vec3 vRef; varying vec3 vMat;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRef = position; vMat = aMat;');
    s.fragmentShader = `varying vec3 vRef; varying vec3 vMat;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x), mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x), f.y),
                   mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x), mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x), f.y), f.z); }
      float dedans(float d){ float w = fwidth(d) + 1e-5; return smoothstep(-w, w, d); }
      float trait(float d, float l){ float w = fwidth(d) + 1e-5; return (1.0 - smoothstep(l - w, l + w, abs(d))) * min(1.0, 2.0 * l / w); }
      ` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grain = n3(vRef * 90.0), fin = n3(vRef * 520.0);
        float noirci = 0.0, couture = 0.0, zip = 0.0;
        if (vMat.z < 0.5) {
          vec3 r = vRef; float ax = abs(r.x);
          // empiècement d'épaules, flancs, avant-bras, entrejambe
          float haut = r.y - (1.548 - 0.05 * smoothstep(0.0, 0.14, ax) + 0.01 * step(r.z, 0.0));
          float tronc = step(vMat.z, 0.15);
          float flanc = mix(-1.0, min(min(ax - 0.158 - (1.45 - r.y) * 0.06, 0.3 - ax), min(r.y - 1.19, 1.5 - r.y)), tronc);
          float manche = min(ax - 0.37, 1.235 - r.y);
          noirci = max(max(dedans(haut), dedans(flanc)), dedans(manche));
          couture = max(max(trait(haut, 0.0025), trait(flanc, 0.002)), trait(manche, 0.0025));
          float jambe = step(r.y, 1.1) * step(ax, 0.34);
          couture = max(couture, jambe * step(0.18, ax) * trait(r.z + 0.012, 0.0016));                       // couture latérale
          couture = max(couture, step(ax, 0.3) * trait(r.y - 1.265, 0.0018));
          couture = max(couture, step(0.3, ax) * trait(r.y - 1.43 + (ax - 0.3) * 0.4, 0.0018));
          couture = max(couture, step(r.z, -0.02) * step(r.y, 1.55) * step(1.2, r.y) * trait(ax - 0.065, 0.0016));
          zip = step(0.0, r.z) * step(ax, 0.02) * step(1.19, r.y) * trait(r.x, 0.0042);
          couture = max(couture, step(0.0, r.z) * step(1.05, r.y) * trait(ax - 0.012, 0.0012) * step(ax, 0.05));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.0095, 0.011, 0.013), noirci);
        }
        float souple = 1.0 - smoothstep(0.1, 0.25, vMat.y);            // les coques rigides sont lisses
        diffuseColor.rgb *= (1.0 + (mix(grain, fin, 0.45) - 0.5) * (0.06 + 0.22 * souple)) * (1.0 - couture * 0.55);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.24, 0.26) * (0.6 + 0.8 * step(0.5, fract(vRef.y * 190.0))), zip);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(vMat.x + (grain - 0.5) * 0.22 * souple - noirci * 0.16 - zip * 0.4, 0.06, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = max(vMat.y, zip * 0.8);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (vMat.z > 2.5) totalEmissiveRadiance += vColor.rgb * (0.55 + 0.6 * step(0.55, fract(vRef.y * 130.0)));`)
      .replace('#include <normal_fragment_maps>', `
        {
          float loin = clamp(1.0 - length(vViewPosition) * 0.24, 0.0, 1.0);
          float relief = vMat.z < 1.5 ? 0.0008 : 0.0005;
          float H = ((fin - 0.5) * 0.55 + (n3(vRef * 45.0) - 0.5) * 1.1) * souple * relief * loin - couture * 0.0014 * loin;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(H) * r1 + dFdy(H) * r2));
        }`);
  };
  m.customProgramCacheKey = () => 'tenue-expedition';
  return m;
}
