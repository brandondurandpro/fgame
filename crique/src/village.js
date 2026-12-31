// Placement de tout le décor du village.
import * as THREE from 'three';
import { house, church, lighthouse, fountain, boat, garland, bulbs, helipad, prop, rope } from './models.js';
import { Builder } from '../../src/builder.js';
import { heightAt, CHURCH, LIGHT, PLAZA, QUAY, GROUND as G, HELIPAD, ISLETPAD, isPaved, shoreDist } from './layout.js';
import { G as U, addLamp } from './lighting.js';
import { signMat } from './textures.js';
import { waveHeight } from './ocean.js';
import { rng } from '../../src/util.js';

const MURS = ['murCreme', 'murRose', 'murBleu', 'murOcre', 'murMenthe', 'murBlanc', 'murCorail', 'murLavande'];

/** Regroupe les pièces par zones de 70 m pour que la caméra et les ombres ignorent ce qu'elles ne voient pas. */
class TiledBuilder extends Builder {
  constructor(M, world) { super(M, world); this.tiles = new Map(); }
  add(mat, geo, x = 0, y = 0, z = 0, ...rot) { const p = this.toWorld(x, y, z), k = `${Math.round(p.x / 70)},${Math.round(p.z / 70)}`; this.groups = this.tiles.get(k) ?? this.tiles.set(k, new Map()).get(k); return super.add(mat, geo, x, y, z, ...rot); }
  build(scene) { for (const g of this.tiles.values()) { this.groups = g; super.build(scene); } }
}

export function buildVillage(scene, M, world) {
  const b = new TiledBuilder(M, world), r = rng(42);
  const occupied = [];                                   // [x, z, rayon] pour la végétation
  const keep = (x, z, rad) => occupied.push([x, z, rad]);
  const put = (name, x, z, ry = 0, o) => { prop(b, name, x, world.groundAt(x, z), z, ry, r, o); keep(x, z, 1.2); };

  // ---- maisons : [x, z, orientation, largeur, enseigne, toile]
  const HOUSES = [
    [-37, 17, Math.PI / 2, 8, 'CAPITAINERIE', 'toileBleu'], [-22, 17, 0, 9, 'BOULANGERIE', 'toileJaune'], [-10.5, 15, Math.PI / 2, 8],
    [10.5, 15, -Math.PI / 2, 8, 'CAFÉ DU PORT', 'toileRouge'], [22, 17, 0, 9, 'POISSONNERIE', 'toileBleu'], [39, 17, -Math.PI / 2, 8, 'CHANDLERIE', 'toileVert'],
    [-62, -14.5, 0, 8], [-51, -15, 0, 9], [-39, -14.5, 0, 8.5, 'ÉPICERIE', 'toileVert'], [-26, -15, 0, 9], [-13, -20, 0.5, 8],
    [13, -20, -0.5, 8], [26, -15, 0, 9, 'AUBERGE', 'toileRouge'], [39, -14.5, 0, 8.5], [51, -15, 0, 9], [63, -14.5, 0, 8],
    [-60, 4, Math.PI, 8.5], [-48, 4, Math.PI, 8], [48, 4, Math.PI, 8.5], [60, 4, Math.PI, 8],
    [-30, -34, 0.35, 8], [30, -35, -0.35, 8], [-46, -32, 0.15, 8.5], [47, -32, -0.2, 8], [-22, -52, 0.8, 7.5], [23, -51, -0.8, 7.5],
  ];
  HOUSES.forEach(([x, z, ry, w, shop, toile], i) => {
    const d = 7, y = Math.max(heightAt(x, z), heightAt(x + 4, z), heightAt(x - 4, z), 1.9);
    b.push(x, y, z, ry);
    house(b, M, world, rng(100 + i), { w, d, mur: MURS[(i * 3 + 1) % MURS.length], shop, toile, floors: shop ? 2 : r() < 0.7 ? 2 : 1 });
    for (let k = 0; k < 4; k++) {                        // bric-à-brac le long des façades latérales
      const s = r() < 0.5 ? -1 : 1, name = ['tonneau', 'caisse', 'seau', 'cordage', 'pot', 'casier'][r() * 6 | 0];
      prop(b, name, s * (w / 2 + 0.5), 0, (r() - 0.5) * 5, r() * 3, r);
    }
    if (i % 5 === 2) prop(b, 'velo', w / 2 - 1.3, 0, d / 2 + 0.7, 0, r);
    b.pop(); keep(x, z, 6.6);
  });

  // ---- place : fontaine, marché, terrasse
  b.push(PLAZA.x, G, PLAZA.z); fountain(b); b.pop(); keep(PLAZA.x, PLAZA.z, 4);
  [[-9, -10, 0.9, 'toileRouge'], [9, -10, -0.9, 'toileVert'], [-9.5, -1, 2.2, 'toileBleu'], [9.5, -1, -2.2, 'toileJaune'], [-4.5, -16, 0.25, 'toileVert'], [4.5, -16, -0.25, 'toileRouge']]
    .forEach(([x, z, ry, toile]) => { put('etal', x, z, ry, { toile }); put('caisse', x + 1.8, z + 0.3, r()); put('tonneau', x - 1.7, z - 0.2); });
  put('charrette', 5.5, 5.5, 0.6); put('charrette', -6, 6, 2.5); put('puits', -16, -9);
  for (const [x, z] of [[14, 6], [17.5, 4], [14, 2], [-52, -9]]) put('table', x, z, r() * 3);
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + 0.5; put('banc', Math.cos(a) * 5.2, PLAZA.z + Math.sin(a) * 5.2, Math.atan2(-Math.cos(a), -Math.sin(a)) + Math.PI); }

  // ---- lampadaires et guirlandes
  const lamps = [[-4, 28], [4, 20], [-4, 8], [4, -18], [-4, -28], [-18, -2.5], [18, -9.5], [-32, -2.5], [32, -9.5], [-56, -2.5], [56, -9.5], [-44, 34], [-22, 34], [22, 34], [44, 34], [70, -9], [82, -1]];
  for (const [x, z] of lamps) put('lampadaire', x, z);
  for (const z of [27, 15, 4]) garland(b, r, [-4.4, 5.4, z], [4.4, 5.4, z - 1]);
  for (const x of [-44, -32, -19, 19, 32, 44]) garland(b, r, [x, 5.6, -10.9], [x + 2, 5.6, -0.8]);
  garland(b, r, [-44, 34, 34], [-44, 34, 34]);
  for (const [a, c] of [[[-57, 5, -1], [-51, 5, -1]], [[51, 5, -1], [57, 5, -1]], [[-36, 6.5, -30], [-41, 6.5, -24]]]) {
    garland(b, r, a, c, true);
    for (const p of [a, c]) b.cyl('boisSombre', 0.06, 0.06, p[1] - heightAt(p[0], p[2]), p[0], (p[1] + heightAt(p[0], p[2])) / 2, p[2], 6);
  }

  // guirlandes d'ampoules au-dessus de la place, de la rue et des pontons
  for (const [x, z] of [[-11.5, -14], [11.5, -14], [-12, 4], [12, 4]]) b.cyl('boisSombre', 0.07, 0.09, 5.2, x, G + 2.6, z, 8);
  const P = [[-11.5, 7.1, -14], [11.5, 7.1, -14], [12, 7.1, 4], [-12, 7.1, 4]]; for (let i = 0; i < 4; i++) { bulbs(b, P[i], P[(i + 1) % 4]); if (i < 2) bulbs(b, P[i], P[i + 2], 1.3); }
  for (const z of [31, 23, 11]) bulbs(b, [-4.6, 5.9, z], [4.6, 5.9, z - 1.5], 0.6);
  for (const [px, len] of [[-24, 24], [2, 30], [27, 24]]) for (let z = QUAY.z + 6; z < QUAY.z + len; z += 9) { b.cyl('fer', 0.04, 0.05, 1.5, px - 1.2, 1.6, z, 8); b.box('lampe', 0.16, 0.2, 0.16, px - 1.2, 2.42, z); b.add('fer', new THREE.ConeGeometry(0.17, 0.12, 4), px - 1.2, 2.58, z, 0, Math.PI / 4); addLamp(px - 1.2, 2.3, z, 0xffb468, 8, 11); }

  // ---- aires d'hélicoptère
  b.push(HELIPAD.x, HELIPAD.y, HELIPAD.z); helipad(b, M, HELIPAD.r); b.pop(); keep(HELIPAD.x, HELIPAD.z, 12);
  b.push(ISLETPAD.x, ISLETPAD.y, ISLETPAD.z); helipad(b, M, ISLETPAD.r); b.pop();

  // ---- quai : mur, bittes, échelles, pontons, pêche
  b.box('pierre', QUAY.x * 2 + 1, 7, 2.6, 0, G - 3.52, QUAY.z - 1.25);
  for (const s of [-1, 1]) b.box('pierre', 1, 7, 26, s * (QUAY.x + 0.5), G - 3.55, 23);
  for (let x = -44; x <= 44; x += 1.6) b.box('pierre', 1.52, 0.16, 0.6, x, G + 0.03, QUAY.z - 0.28);
  for (let x = -42; x <= 42; x += 7) { b.cyl('fer', 0.16, 0.2, 0.5, x, G + 0.28, 34.9, 10); b.cyl('fer', 0.24, 0.24, 0.1, x, G + 0.56, 34.9, 10); }
  for (const x of [-36, -8, 8, 36]) { for (const s of [-0.25, 0.25]) b.box('fer', 0.06, 3, 0.06, x + s, 1, QUAY.z + 0.1); for (let i = 0; i < 9; i++) b.box('fer', 0.5, 0.05, 0.05, x, -0.4 + i * 0.3, QUAY.z + 0.1); }
  const DECK = 0.9;
  for (const [px, len] of [[-24, 24], [2, 30], [27, 24]]) {
    for (let i = 0; i < 4; i++) b.slab('bois', 2.4, 0.16, 0.7, px, G - 0.27 * (i + 1), QUAY.z + 0.25 + i * 0.55);
    b.slab('bois', 2.6, 0.18, len, px, DECK, QUAY.z + 2 + len / 2);
    for (let z = QUAY.z + 3; z < QUAY.z + len + 2; z += 4) for (const s of [-1.25, 1.25]) { b.cyl('boisSombre', 0.17, 0.19, 6, px + s, -1.6, z, 9); b.cyl('corde', 0.19, 0.19, 0.18, px + s, 1.25, z, 9); }
    for (let z = QUAY.z + 7; z < QUAY.z + len; z += 8) { rope(b, 'corde', [px + 1.25, 1.35, z - 4], [px + 1.25, 1.35, z], 0.2); prop(b, ['casier', 'seau', 'cordage', 'caisse'][r() * 4 | 0], px - 0.75, DECK, z, r() * 3, r); }
  }
  for (let i = 0; i < 90; i++) {
    const x = -43 + r() * 86, z = 26.5 + r() * 7.5;
    if (Math.abs(x) < 4 || [-36, -24, -8, 2, 8, 27, 36].some(v => Math.abs(v - x) < 1.6)) continue;
    put(['tonneau', 'caisse', 'casier', 'cordage', 'seau', 'bouee', 'caisse', 'tonneau'][i % 8], x, z, r() * 6);
  }
  for (const x of [-16, 14, 33]) put('banc', x, 30.5, 0);
  // étendoir à filets
  for (const x of [-32, -27, -22]) b.cyl('boisSombre', 0.07, 0.07, 2, x, G + 1, 27, 6);
  for (let i = 0; i <= 20; i++) rope(b, 'corde', [-32 + i * 0.5, G + 2, 27], [-32 + i * 0.5, G + 0.5, 27.8], 0.12, 0.012, 4);
  for (let j = 0; j < 6; j++) rope(b, 'corde', [-32, G + 2 - j * 0.3, 27 + j * 0.16], [-22, G + 2 - j * 0.3, 27 + j * 0.16], 0.1, 0.012, 10);
  b.cyl('boisSombre', 0.08, 0.08, 2.4, 6, G + 1.2, 29, 8);
  b.box('boisSombre', 3.4, 1, 0.1, 6, G + 2.6, 29); b.plane(signMat(M, 'LA CRIQUE DES MOUETTES'), 3.3, 0.85, 6, G + 2.6, 29.07);

  // ---- église, phare, clôtures
  b.push(CHURCH.x, CHURCH.y, CHURCH.z - 4); church(b, world); b.pop(); keep(CHURCH.x, CHURCH.z - 4, 11);
  let lantern = 0;
  b.push(LIGHT.x, 3, LIGHT.z); lantern = 3 + lighthouse(b); b.pop(); keep(LIGHT.x, LIGHT.z, 6);
  for (let x = -70; x <= 70; x += 1.1) for (const z of [-25.5]) {
    if (Math.abs(x) < 34 || isPaved(x, z) || shoreDist(x, z) < 6) continue;
    const y = heightAt(x, z);
    b.box('blanc', 0.11, 0.95, 0.05, x, y + 0.48, z); b.box('blanc', 1.1, 0.08, 0.04, x, y + 0.7, z); b.box('blanc', 1.1, 0.08, 0.04, x, y + 0.3, z);
  }
  // murets le long du chemin de l'église
  for (let i = 0; i < 260; i++) {
    const x = -16 + r() * 32, z = -52 + (r() < 0.5 ? 0 : 0.5) + (i % 2) * 20;
    if (isPaved(x, z)) continue;
    b.box('pierre', 0.6 + r() * 0.4, 0.45 + r() * 0.3, 0.5, x, heightAt(x, z) + 0.2, z + r() * 0.2, r() * 0.4);
  }
  b.build(scene);

  // ---- bateaux flottants
  const boats = [[-30, 45, 0.05, 'rouge', 'toileBlanche'], [-18.5, 52, 3.1, 'bleu'], [-4, 48, -0.05, 'jaune', 'toileRouge'], [8, 57, 3.2, 'vert'],
    [21, 46, 0, 'murBlanc', 'toileBleu'], [33, 53, 3.1, 'rouge'], [-37, 58, 2.6, 'bleu', 'toileBlanche'], [18, 76, 1.9, 'orange']];
  const floating = boats.map(([x, z, ry, hull, sail], i) => {
    const bb = new Builder(M, { addBox() {}, addFloor() {} });
    boat(bb, rng(i + 5), hull, sail);
    const g = bb.build(scene);
    for (const m of g.children) m.matrixAutoUpdate = true;
    addLamp(x, 1.7, z, 0xffc890, 2.5, 7);
    g.position.set(x, 0, z); g.rotation.y = ry;
    world.addBox(x, z, 1.05, 2.5, ry, -1, 0.75);
    return g;
  });
  world.updaters.push((dt, t) => floating.forEach((g, i) => {
    g.position.y = waveHeight(g.position.x, g.position.z) + 0.08 + Math.sin(t * 1.2 + i) * 0.03;
    g.rotation.z = Math.sin(t * 0.9 + i * 2) * 0.045; g.rotation.x = Math.sin(t * 0.7 + i) * 0.025;
  }));

  // ---- cloche et faisceau du phare
  let ring = 0;
  world.interactables.push({ x: -6.3, z: CHURCH.z + 2, y: CHURCH.y, r: 4, label: () => 'Sonner la cloche', action: () => { ring++; world.onBell?.(); } });
  U.gSpotPos.value[0].set(LIGHT.x, lantern, LIGHT.z); U.gSpotCos.value[0].set(0.9965, 0.9995);
  world.updaters.push((dt, t) => { U.gSpotDir.value[0].set(Math.cos(t * 0.45), -0.05, Math.sin(t * 0.45)).normalize(); U.gSpotCol.value[0].setRGB(1, 0.86, 0.6).multiplyScalar(U.gNight.value * 2600); });
  return { occupied, lamps };
}
