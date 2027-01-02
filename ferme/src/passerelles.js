// Liaisons entre les toits, montées par les survivants : deux passerelles de fortune et une tyrolienne à un câble par sens.
// actions : [{ w: THREE.Vector3 (monde, à hauteur de taille), rayon, libelle, utiliser(jeu) }] ; butin : [{ x, y, z, objet, n }].
import * as THREE from 'three';
import { V, hasard, clamp, lerp, doux } from './outils.js';
import { Chantier } from './chantier.js';
import { BOIS, ACIER, PEINTURE } from './immeuble.js';
import { TOUR } from './plan.js';
import { G } from './matieres.js';

const F = TOUR.TOIT, D = F + 1.10 /* tablier : juste au-dessus du chaperon des acrotères */, P = F + 1.20 /* estrades de la tyrolienne */, LARGE = 0.6, RAMPE = 2.2;
/** Passerelles le long de x, entre la face est de `a` (x0) et la face ouest de `b` (x1). */
const PONTS = [{ a: 'hopital', b: 'sirocco', x0: 295, x1: 296, z: -14.1 }, { a: 'musee', b: 'hotel', x0: 363, x1: 367, z: 25.2 }];
/** Estrades : emprise [x0, x1, z0, z1] ; la rampe descend vers l'ouest (sens -1) ou l'est (1), dans la bande [za, zb] ; rive : bord (indice dans e) que les câbles ne survolent pas. */
const ESTRADES = { sirocco: { e: [312.4, 315.4, -14.9, -10.3] /* la rampe passe au sud de la table de pique-nique */, sens: -1, za: -11.5, zb: -10.3, rive: 2 }, musee: { e: [339.5, 342.6, 17.2, 20.7], sens: 1, za: 19.2, zb: 20.4, rive: 3 } };
/** Les deux câbles : départ (haut) et arrivée (bas), en [x, z] au-dessus des estrades. À garder dégagés : rien au-dessus de 22 m sur leur trajet. */
const CABLES = [{ de: 'sirocco', vers: 'musee', a: [313.2, -12.1], b: [340.4, 19.9] }, { de: 'musee', vers: 'sirocco', a: [341.8, 17.9], b: [314.6, -14.1] }];
const HAUT_A = F + 4.0, HAUT_B = F + 3.5, FLECHE = 0.3, PENDU = 2.2 /* des pieds au câble */, VMAX = 11;

export function creerPasserelles({ scene, M, monde, quartier }) {
  const g = new THREE.Group(); g.name = 'liaisons'; scene.add(g); quartier.racines.push(g); const r = hasard(417), C = new Chantier(23), mats = { bois: M.bois, tole: M.tole, tissu: M.tissu };
  const planche = () => C.lot('bois').style(BOIS(r, null, 0, r.entre(0.35, 1))), acier = (u = 0.5, c) => C.lot('tole').style(ACIER(r, u, c)), toile = c => C.lot('tissu').style(PEINTURE(r, c, 0.4, 0.9, 0));
  const DEBOUT = { haut: V(1, 0, 0) } /* une barre d'aplomb a besoin d'un autre repère que la verticale */;
  const garde = (x0, x1, z0, z1, y0 = F, y1 = F + 3.6) => monde.gardes.push({ x0, x1, y0, y1, z0, z1 });
  const plancher = (x0, x1, z0, z1, y, y2 = y) => { monde.planchers.push({ x0, x1, z0, z1, y, y2 }); if (y === y2) monde.tabliers.push({ x0, x1, y0: y - 0.12, y1: y, z0, z1 }); };
  /** Rambarde : poteaux, deux cordes qui pendent, quelques chiffons noués. Points [x, y, z] au sol du tablier. */
  const rambarde = pts => { for (const [x, y, z] of pts) { planche().barre(V(x, y - 0.18, z), V(x + r.pm(0.04), y + 1.05, z + r.pm(0.03)), 0.07, 0.07); } for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]]; for (const [h, f] of [[1.0, 0.09], [0.55, 0.06]]) { const q = Array.from({ length: 9 }, (_, k) => { const t = k / 8; return V(lerp(a[0], b[0], t), lerp(a[1], b[1], t) + h - f * 4 * t * (1 - t), lerp(a[2], b[2], t)); }); C.lot('tissu').style(PEINTURE(r, '#a89468', 0.3, 0.95, 0)).tube(q, 0.016, { seg: 5, pas: 0.2 }); } if (r() < 0.6) { const t = r.entre(0.25, 0.75), c = r.choix(['#8c2a20', '#c8a040', '#3a5a6a']); toile(c).boite(0.07, 0.26, 0.012, { x: lerp(a[0], b[0], t), y: lerp(a[1], b[1], t) + 0.80, z: lerp(a[2], b[2], t), rz: r.pm(0.35), ry: r.pm(0.5) }); } } };
  /** Rampe de planches de x0 (hauteur y0) à x1 (hauteur y1), tasseaux cloués en travers. */
  const rampe = (x0, y0, x1, y1, z, l) => {
    plancher(Math.min(x0, x1), Math.max(x0, x1), z - l, z + l, x0 < x1 ? y0 : y1, x0 < x1 ? y1 : y0); const pente = Math.atan((y1 - y0) / (x1 - x0)), long = Math.hypot(x1 - x0, y1 - y0);
    for (let i = 0; i < 4; i++) { const u = (i + 0.5) / 4 * 2 * l - l; planche().boite(long + r.pm(0.08), 0.045, 2 * l / 4 - 0.025, { x: (x0 + x1) / 2 + r.pm(0.03), y: (y0 + y1) / 2 - 0.024 + r.pm(0.004), z: z + u, rz: pente, ch: 0.006 }); }
    for (let i = 1; i < 8; i++) { const t = i / 8; planche().boite(0.06, 0.03, 2 * l - 0.04, { x: lerp(x0, x1, t), y: lerp(y0, y1, t) + 0.008, z: z + r.pm(0.015), rz: pente, ry: r.pm(0.03), ch: 0.004 }); }
    for (const s of [-1, 1]) acier(0.55).barre(V(x0, y0 - 0.09, z + s * (l - 0.08)), V(x1, y1 - 0.09, z + s * (l - 0.08)), 0.09, 0.05, { courbe: 0, vrille: 0 });
    // piles de caisses et de palettes sous le haut de la rampe
    const xm = lerp(x0, x1, 0.74), hm = lerp(y0, y1, 0.74) - 0.14 - F; for (let y = 0; y < hm - 0.05; y += 0.19) for (const s of [-1, 0, 1]) planche().boite(0.5, 0.05, 0.11, { x: xm + r.pm(0.03), y: F + y + 0.12, z: z + s * (l - 0.12), ry: r.pm(0.07), ch: 0.008 });
    for (const s of [-1, 1]) for (const dx of [-0.2, 0.2]) planche().boite(0.07, hm, 0.07, { x: xm + dx, y: F + hm / 2, z: z + s * (l - 0.12), ch: 0.008 });
  };

  // ---------------------------------------------------------------- les deux passerelles
  for (const [n, q] of PONTS.entries()) {
    const a = q.x0 - 0.5, b = q.x1 + 0.5, z = q.z, lon = b - a;
    plancher(a, b, z - LARGE, z + LARGE, D); rampe(a - RAMPE, F, a, D, z, LARGE); rampe(b, D, b + RAMPE, F, z, LARGE);
    for (const s of [-1, 1]) garde(a - RAMPE + 0.1, b + RAMPE - 0.1, z + s * LARGE - (s < 0 ? 0.08 : 0), z + s * LARGE + (s > 0 ? 0.08 : 0));
    monde.passages.push({ x0: q.x0 - 0.9, x1: q.x1 + 0.9, z0: z - LARGE, z1: z + LARGE, y0: F + 0.6, y1: F + 4 });
    // tant que les deux immeubles ne sont pas bâtis, une chaîne invisible barre les deux bouts : l'autre toit n'a pas encore de sol
    for (const x of [a, b - 0.08]) monde.gardes.push({ x0: x, x1: x + 0.08, y0: F, y1: F + 3.6, z0: z - LARGE, z1: z + LARGE, get off() { return quartier.tours.has(q.a) && quartier.tours.has(q.b); } });
    for (let x = a + 0.12; x < b - 0.05; x += 0.235) planche().boite(0.215 - r() * 0.03, 0.045, 2 * LARGE + r.entre(0.02, 0.2), { x, y: D - 0.024 + r.pm(0.004), z: z + r.pm(0.035), ry: r.pm(0.035), ch: 0.006 });
    // longerons : deux poutrelles (courte portée) ou une échelle d'aluminium doublée de madriers
    for (const s of [-1, 1]) acier(0.55, n ? '#8a8c88' : '#6a3a28').barre(V(a - 0.05, D - 0.09, z + s * 0.42), V(b + 0.05, D - 0.09, z + s * 0.42), n ? 0.06 : 0.09, 0.07, { courbe: 0, vrille: 0 });
    if (n) { for (let x = a + 0.3; x < b; x += 0.32) acier(0.4, '#8a8c88').cylindre(V(x, D - 0.09, z - 0.42), V(x, D - 0.09, z + 0.42), 0.018, 0.018, 6); for (const s of [-1, 1]) { planche().barre(V(a + 0.5, D - 0.1, z + s * 0.3), V((a + b) / 2, D - 0.48, z + s * 0.3), 0.09, 0.07); planche().barre(V((a + b) / 2, D - 0.48, z + s * 0.3), V(b - 0.5, D - 0.1, z + s * 0.3), 0.09, 0.07); acier(0.5).barre(V((a + b) / 2, D - 0.5, z + s * 0.3), V((a + b) / 2, D - 0.08, z + s * 0.3), 0.04, 0.04, { ...DEBOUT, courbe: 0, vrille: 0 }); } }
    const nb = Math.max(2, Math.round(lon / 1.15)); for (const s of [-1, 1]) rambarde(Array.from({ length: nb + 1 }, (_, i) => [a + i * lon / nb, D, z + s * (LARGE + 0.04)]));
    for (const s of [-1, 1]) for (const [x, sx] of [[a, -1], [b, 1]]) rambarde([[x, D, z + s * (LARGE + 0.04)], [x + sx * (RAMPE - 0.15), F + 0.08, z + s * (LARGE + 0.04)]]);
  }

  // ---------------------------------------------------------------- les estrades de la tyrolienne
  for (const E of Object.values(ESTRADES)) {
    const [x0, x1, z0, z1] = E.e, zm = (E.za + E.zb) / 2, l = (E.zb - E.za) / 2, bord = E.sens < 0 ? x0 : x1, fond = E.sens < 0 ? x1 : x0, pied = bord + E.sens * 2.4;
    plancher(x0, x1, z0, z1, P); rampe(pied, F, bord, P, zm, l);
    garde(x0 - 0.08, x1 + 0.08, z0 - 0.08, z0); garde(x0 - 0.08, x1 + 0.08, z1, z1 + 0.08); garde(Math.min(fond, fond - E.sens * 0.08), Math.max(fond, fond - E.sens * 0.08), z0, z1);
    const bx0 = Math.min(bord, bord + E.sens * 0.08), bx1 = Math.max(bord, bord + E.sens * 0.08); if (E.za - z0 > 0.02) garde(bx0, bx1, z0, E.za); if (z1 - E.zb > 0.02) garde(bx0, bx1, E.zb, z1);
    for (const z of [E.za - 0.08, E.zb]) garde(Math.min(pied, bord), Math.max(pied, bord), z, z + 0.08);
    for (let x = x0 + 0.11; x < x1; x += 0.22) planche().boite(0.2, 0.05, z1 - z0 + r.entre(-0.03, 0.09), { x, y: P - 0.026 + r.pm(0.004), z: (z0 + z1) / 2 + r.pm(0.02), ry: r.pm(0.012), ch: 0.006 });
    for (const x of [x0 + 0.1, (x0 + x1) / 2, x1 - 0.1]) { for (const z of [z0 + 0.1, z1 - 0.1]) planche().barre(V(x, F, z), V(x, P - 0.05, z), 0.11, 0.11, DEBOUT); planche().barre(V(x, P - 0.11, z0), V(x, P - 0.11, z1), 0.1, 0.08); }
    for (const z of [z0 + 0.1, z1 - 0.1]) { planche().barre(V(x0 + 0.1, F + 0.15, z), V((x0 + x1) / 2, P - 0.2, z), 0.08, 0.04); planche().barre(V(x1 - 0.1, F + 0.15, z), V((x0 + x1) / 2, P - 0.2, z), 0.08, 0.04); }
    // rambarde seulement là où aucun câble ne passe
    const zr = E.e[E.rive]; rambarde([[x0, P, zr], [(x0 + x1) / 2, P, zr], [x1, P, zr]]); if (E.za - z0 > 0.5) rambarde([[bord, P, z0 + 0.05], [bord, P, E.za - 0.05]]);
  }

  // ---------------------------------------------------------------- les câbles et leurs poulies
  const lignes = CABLES.map((c, n) => {
    const A = V(c.a[0], HAUT_A, c.a[1]), B = V(c.b[0], HAUT_B, c.b[1]), lon = Math.hypot(B.x - A.x, B.z - A.z), dx = (B.x - A.x) / lon, dz = (B.z - A.z) / lon, cap = Math.atan2(dx, dz);
    const point = u => V(lerp(A.x, B.x, u), lerp(A.y, B.y, u) - FLECHE * 4 * u * (1 - u), lerp(A.z, B.z, u));
    const m0 = V(A.x - dx * 0.9, HAUT_A, A.z - dz * 0.9), m1 = V(B.x + dx * 0.9, HAUT_B, B.z + dz * 0.9);
    acier(0.3, '#2a2a2c').tube([m0, ...Array.from({ length: 33 }, (_, i) => point(i / 32)), m1], 0.014, { seg: 5, pas: 1.5 });
    // un portique à chaque bout : on passe et on voit entre les deux montants
    for (const [m, s] of [[m0, -1], [m1, 1]]) {
      const cote = k => V(m.x + dz * 0.7 * k, 0, m.z - dx * 0.7 * k), haut = m.y + 0.14;
      for (const k of [-1, 1]) { const c = cote(k); planche().barre(V(c.x, F, c.z), V(c.x, haut, c.z), 0.11, 0.11, DEBOUT); planche().barre(V(c.x + dx * s * 0.45, P, c.z + dz * s * 0.45), V(c.x, m.y - 0.8, c.z), 0.07, 0.05); monde.gardes.push({ x0: c.x - 0.08, x1: c.x + 0.08, y0: F, y1: haut, z0: c.z - 0.08, z1: c.z + 0.08 }); planche().barre(V(c.x, m.y - 0.45, c.z), V(lerp(c.x, m.x, 0.6), m.y + 0.02, lerp(c.z, m.z, 0.6)), 0.06, 0.05); }
      planche().barre(cote(-1.18).setY(m.y + 0.09), cote(1.18).setY(m.y + 0.09), 0.13, 0.12);
      acier(0.6).boite(0.2, 0.1, 0.2, { x: m.x, y: m.y + 0.01, z: m.z, ry: cap }); toile(n ? '#c8a040' : '#a02c20').boite(0.18, 0.34, 0.012, { x: cote(0.8).x + dx * s * 0.08, y: m.y - 0.16, z: cote(0.8).z + dz * s * 0.08, ry: cap, rz: r.pm(0.2) });
    }
    // poulie : flasques, roue, deux sangles et la poignée
    const T = new Chantier(31 + n), tr = new THREE.Group(); const t = T.lot('tole'); t.style(ACIER(r, 0.35)); for (const s of [-1, 1]) t.boite(0.012, 0.13, 0.16, { x: s * 0.04, y: 0.01, ch: 0.004 }); t.cylindre(V(-0.035, 0.05, 0), V(0.035, 0.05, 0), 0.05, 0.05, 12);
    T.lot('tissu').style(PEINTURE(r, '#3a3428', 0.4, 0.9, 0)); for (const s of [-1, 1]) T.lot('tissu').tube([V(0, -0.05, 0), V(s * 0.17, -0.2, 0)], 0.012, { seg: 5, pas: 0.1 }); T.lot('tole').style(PEINTURE(r, '#c8601c', 0.3, 0.5, 0.2)).cylindre(V(-0.24, -0.2, 0), V(0.24, -0.2, 0), 0.022, 0.022, 10);
    T.monter(tr, mats); tr.rotation.y = cap; tr.position.copy(point(0)); g.add(tr);
    return { ...c, lon, cap, point, poulie: tr, s: 0 };
  });
  C.monter(g, mats); g.traverse(o => { o.layers.enable(1); if (o.isMesh) o.castShadow = o.receiveShadow = true; });

  // ---------------------------------------------------------------- en jeu
  let vol = null;
  /** Bâtit un immeuble à l'avance, un seul à la fois, comme le fait le quartier quand on approche. */
  const demander = cle => { if (quartier.tours.has(cle) || quartier.enCours) return; quartier.enCours = true; quartier.construire(cle).finally(() => { quartier.enCours = false; }).catch(() => {}); };
  const actions = lignes.map(L => ({ w: V(L.a[0], P + 1.0, L.a[1]), rayon: -1, get libelle() { return quartier.tours.has(L.vers) ? 'Prendre la tyrolienne' : 'Tyrolienne : on retend le câble, patiente…'; },
    utiliser(jeu) { if (vol || jeu.transition || jeu.air || jeu.y < P - 0.3) return; if (!quartier.tours.has(L.vers)) return demander(L.vers); vol = { L, t: 0, s: 0, v: 1.5, x: jeu.x, y: jeu.y, z: jeu.z, cap: jeu.cap, arme: jeu.arme.sortie }; L.s = 0; jeu.arme.vise = false; jeu.cy = L.cap; jeu.cp = -0.14; jeu.son.jouer('lampe'); } }));
  /** Pose du personnage pendu à la poignée. */
  const pendre = (jeu, dt, k) => {
    const p = jeu.perso; p.marcher(dt, { arme: jeu.arme.etat, x: jeu.x, y: jeu.y, z: jeu.z, cap: jeu.cap, v: 0, torche: false, air: true }, monde); const b = Math.sin(jeu.temps * 2.3) * 0.04 * k, bras = [1, -1].map(s => ({ dir: V(s * 0.16, 1, 0.22), fore: V(-s * 0.14, 1, -0.06), twist: 0, roll: s * 0.4, wrist: [0, 0, 0.05], curl: 1.25 }));
    p.rig.pose({ hips: { x: 0, y: 0.93, z: b, pitch: -0.08 * k, yaw: 0, roll: 0 }, spine: [0.04, 0, 0], chest: [0.02, 0, 0], neck: [0.06, 0, 0], head: [0.08, 0, 0], jaw: 0.02, arms: bras, feet: [1, -1].map(s => ({ x: s * 0.11, y: 0.17 + 0.07 * k + (s > 0 ? 0.05 * k : 0), z: 0.10 * k + (s > 0 ? 0.08 * k : 0) + b, pitch: 0.45 * k, yaw: s * 0.12 })), knee: 0.08 });
  };
  const finir = jeu => { jeu.arme.sortie = vol.arme; vol = null; };
  return {
    actions,
    butin: [{ x: 312.8, y: P, z: -14.5, objet: 'batterie', n: 1 }, { x: 339.9, y: P, z: 17.7, objet: 'conserve', n: 2 }, { x: 315.0, y: P, z: -11.6, objet: 'eau', n: 1 }, { x: 298.9, y: F, z: -13.2, objet: 'bandage', n: 1 }, { x: 340.0, y: P, z: 20.2, objet: 'munitions', n: 12 }, { x: 365.0, y: D, z: 25.55, objet: 'cle', n: 1 }],
    /** Vrai quand la liaison déplace elle-même le personnage. */
    maj(dt, jeu) {
      const haut = jeu.x > 200 && jeu.y > F - 5;
      // depuis les toits, on prépare les immeubles d'en face avant d'en avoir besoin
      if (haut) { for (const q of PONTS) if (Math.hypot(jeu.x - (q.x0 + q.x1) / 2, jeu.z - q.z) < 30) { demander(q.a); demander(q.b); } for (const L of lignes) if (Math.hypot(jeu.x - L.a[0], jeu.z - L.a[1]) < 24) demander(L.vers); }
      for (const [i, L] of lignes.entries()) { actions[i].rayon = !vol && jeu.y > P - 0.3 ? 1.3 : -1; if (vol?.L !== L && L.s > 0) { L.s = Math.max(0, L.s - 7 * dt); L.poulie.position.copy(L.point(L.s / L.lon)); } }
      if (!vol) return false;
      if (jeu.transition) { finir(jeu); return false; }
      const V0 = vol, L = V0.L; V0.t += dt; jeu.arme.sortie = false; jeu.vx = jeu.vz = jeu.vy = 0; jeu.air = false; jeu.surface = 'metal'; jeu.cap = L.cap;
      let k = 1;
      if (V0.t < 0.5) { k = doux(0, 0.5, V0.t); const q = L.point(0); jeu.x = lerp(V0.x, q.x, k); jeu.z = lerp(V0.z, q.z, k); jeu.y = lerp(V0.y, q.y - PENDU, k); }
      else {
        V0.v = Math.min(V0.v + 5 * dt, VMAX, Math.sqrt(1.4 * 1.4 + 2 * 4.5 * Math.max(0, L.lon - V0.s))); V0.s = L.s = Math.min(L.lon, V0.s + V0.v * dt); const q = L.point(V0.s / L.lon); jeu.x = q.x; jeu.z = q.z; jeu.y = q.y - PENDU; L.poulie.position.copy(q); jeu.secousse = Math.max(jeu.secousse, 0.012 * V0.v);
        if (V0.s >= L.lon) { jeu.py = jeu.pivotY = jeu.y; jeu.son.jouer('lampe'); finir(jeu); G.gPieds.value.set(jeu.x, jeu.y, jeu.z); return false; }
      }
      jeu.py = jeu.pivotY = jeu.y; pendre(jeu, dt, clamp(k, 0, 1)); G.gPieds.value.set(jeu.x, jeu.y, jeu.z); return true;
    },
  };
}
