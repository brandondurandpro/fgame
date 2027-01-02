// L'aménagement de chaque pièce : mobilier (avec ses collisions), lampes, et le peu qui bouge à l'intérieur.
// Une identité par pièce : sas froid, galerie bleutée, observatoire de bronze, salon chaud, laboratoire blanc,
// centre de plongée orange, hangar industriel.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../../src/util.js';
import { pastille } from '../mondes/textures.js';
import { ASCENSEUR } from './plan.js';
import { lot, boite, cyl, boule, tore, tige, enseigne, lueur, TAU } from './outils.js';
import { SURFACE } from './eau.js';
import { amenagerHangar } from './hangar.js';
import { T, RY } from './kit.js';
import { rouleau } from './navire/aretes.js';
import { Z } from './navire/modele.js';
import { banquette, casier, paillasse, scaphandre, bouteille, caisson, comptoir, tabouret, canape, cuve, lanterne, vasque, jarre } from './mobilier.js';

export function amenager({ scene, eau, plan, M, ch }) {
  const groupe = new THREE.Group(); scene.add(groupe);
  const L = lot(), V = lot(), r = rng(31), anims = [];
  const bloque = (x, z, rayon, y1 = 1.2) => plan.meubles.push({ x, z, r: rayon, y1 });
  const bloqueB = (x, z, w, d, a = 0, y1 = 1.2) => plan.meubles.push({ x, z, hx: w / 2, hz: d / 2, a, y1 });
  /** Volume posé au sol dans le repère (x, z, cap) : u à droite, v vers l'avant. */
  const repere = (x, z, cap) => {
    const c = Math.cos(cap), s = Math.sin(cap), P = (u, y, v) => [x + u * c + v * s, y, z - u * s + v * c];
    return {
      P,
      b: (mat, w, h, d, u, y, v, t) => L.add(mat, boite(w, h, d, ...P(u, y, v), cap), t),
      c: (mat, r0, r1, h, u, y, v, n = 12) => L.add(mat, cyl(r0, r1, h, ...P(u, y, v), n)),
      s: (mat, ray, u, y, v, n = 12) => L.add(mat, boule(ray, ...P(u, y, v), n)),
    };
  };
  const ecran = (x, y, z, ry, w, h, dessin) => {
    const c = document.createElement('canvas'); c.width = 384; c.height = Math.round(384 * h / w);
    dessin(c.getContext('2d'), c.width, c.height);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const mat = eau.mouiller(new THREE.MeshBasicMaterial({ map: t }), { interieur: true }); mat.color.setScalar(1.35);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; groupe.add(m);
    return m;
  };
  const courbes = (titre, teinte) => (g, w, h) => {
    g.fillStyle = '#03161c'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,220,240,.18)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.lineWidth = 3;
    for (let k = 0; k < 3; k++) {
      g.strokeStyle = [teinte, '#ffc46a', '#7dffb0'][k]; g.beginPath();
      for (let x = 0; x <= w; x += 6) { const y = h * (0.4 + k * 0.17) + Math.sin(x * 0.03 * (k + 1) + k * 2) * h * 0.07 + (r() - 0.5) * h * 0.06; x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
    g.fillStyle = '#dff'; g.font = `${h * 0.11}px system-ui, sans-serif`; g.fillText(titre, 12, h * 0.15);
  };

  /** Secteur d'anneau extrudé (banquettes courbes). */
  const arc = (mat, cx, cz, r0, r1, a0, a1, y0, y1) => {
    const n = Math.max(2, Math.ceil((a1 - a0) / 0.08)), pts = [];
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push(new THREE.Vector2(cx + Math.cos(a) * r1, -(cz + Math.sin(a) * r1))); }
    for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * i / n; pts.push(new THREE.Vector2(cx + Math.cos(a) * r0, -(cz + Math.sin(a) * r0))); }
    L.add(mat, new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: y1 - y0 - 0.06, bevelThickness: 0.03, bevelSize: 0.03, bevelOffset: -0.03, bevelSegments: 2 }).rotateX(-Math.PI / 2).translate(0, y0 + 0.03, 0));
  };

  // ------------------------------------------------------------ sas de plongée
  {
    const { x, z } = ASCENSEUR;
    bloque(x, z, ASCENSEUR.r + 0.05, 40);
    for (const s of [-1, 1]) {
      const R = repere(s * 4.6, 34, -s * Math.PI / 2);       // banquettes et casiers le long des parois
      banquette(ch, 'sas', s * 4.6, 34, -s * Math.PI / 2, { long: 2.6, prof: 0.7, feu: Z.cyan });
      bloqueB(s * 4.6, 34, 0.75, 2.6, 0, 1.15);
      const C = repere(s * 3.3, 38, s * -2.35);
      for (const u of [-0.5, 0.5]) { const [px, , pz] = C.P(u, 0, 0); casier(ch, 'sas', px, pz, s * -2.35); }
      bloque(s * 3.3, 38, 0.95, 2.1);
    }
    const P = repere(1.9, 36.7, Math.PI);                    // le pupitre d'appel de l'ascenseur
    P.c(M.bronze, 0.09, 0.14, 1.0, 0, 0.5, 0); P.b(M.cadre, 0.5, 0.08, 0.36, 0, 1.03, 0); P.b(M.cyan, 0.4, 0.015, 0.26, 0, 1.08, 0);
    bloque(1.9, 36.7, 0.25, 1.15);
    ecran(-3.6, 2.2, 31.2, 0.75, 1.7, 1.0, (g, w, h) => {
      g.fillStyle = '#04202a'; g.fillRect(0, 0, w, h); g.fillStyle = '#bff6ff'; g.textAlign = 'center';
      g.font = `${h * 0.17}px system-ui, sans-serif`; g.fillText('NÉRÉIDE · ABYSSES', w / 2, h * 0.24);
      g.font = `${h * 0.3}px system-ui, sans-serif`; g.fillStyle = '#5fe8ff'; g.fillText(`− ${SURFACE} m`, w / 2, h * 0.6);
      g.font = `${h * 0.11}px system-ui, sans-serif`; g.fillStyle = '#bff6ff'; g.fillText('Pression stable · air nominal', w / 2, h * 0.84);
    });
    L.add(M.bronze, tige([-3.6, 0, 31.15], [-3.6, 1.8, 31.15], 0.06)); bloque(-3.6, 31.2, 0.25, 2.8);
    L.add(M.chevrons, new THREE.RingGeometry(3.1, 3.75, 64).rotateX(-Math.PI / 2).translate(0, 0.012, 34), 1.4);
    for (const a of [1.8, 3.05, 3.8]) L.add(M.cyan, tore(a, 0.022, 0, 0.018, 34, 72));
    eau.lampe(0, 5.2, 33, 0x9feaff, 2.2, 14);
    eau.lampe(0, 2.8, 37, 0xfff0d0, 1.2, 7);
  }

  // ------------------------------------------------------------ galerie des courants
  for (const z of [12.8, 18.2, 23.6]) {
    for (const s of [-1, 1]) {
      vasque(ch, 'galerie', s * 1.94, z, r() * TAU);          // coraux en vasque
      bloque(s * 1.94, z, 0.2, 1.2);
    }
    eau.lampe(0, 3.6, z, 0x86dfff, 1.5, 8);
  }

  // ------------------------------------------------------------ observatoire
  const carte = { marqueur: null, groupe: new THREE.Group(), echelle: 1.75 / 150 };
  {
    L.add(M.bronze, cyl(1.5, 1.75, 0.18, 0, 0.09, 0, 48)); L.add(M.cadre, cyl(0.75, 1.0, 0.65, 0, 0.5, 0, 24));
    L.add(M.bronze, cyl(1.95, 1.7, 0.16, 0, 0.9, 0, 48)); L.add(M.noir, cyl(1.82, 1.82, 0.02, 0, 0.985, 0, 48));
    L.add(M.cyan, tore(1.88, 0.03, 0, 0.99, 0, 72));
    bloque(0, 0, 2.0, 1.15);
    carte.groupe.position.set(0, 1.12, 0); groupe.add(carte.groupe);
    for (const [R, e] of [[2.6, 0.05], [5.6, 0.03], [5.9, 0.07], [9.2, 0.05]]) L.add(M.bronze, new THREE.RingGeometry(R, R + e * 2, 96).rotateX(-Math.PI / 2).translate(0, 0.008, 0));
    for (let i = 0; i < 16; i++) {                           // rose des vents incrustée
      const grand = i % 2 === 0, long = grand ? 5.4 : 3.9, large = grand ? 0.42 : 0.24;
      const pointe = new THREE.BufferGeometry();
      pointe.setAttribute('position', new THREE.Float32BufferAttribute([-large, 0, 2.6, large, 0, 2.6, 0, 0, long], 3));
      pointe.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
      L.add(grand ? M.bronze : M.acier, pointe.rotateY(i * Math.PI / 8).translate(0, 0.01, 0));
    }
    for (let k = 0; k < 4; k++) {                           // banquettes en arc autour de la table
      const a = Math.PI / 4 + k * Math.PI / 2, x = Math.sin(a) * 4.4, z = Math.cos(a) * 4.4;
      const R = repere(x, z, a + Math.PI);
      for (const u of [-0.72, 0, 0.72]) { const [px, , pz] = R.P(u, 0, u ? 0.1 : 0); banquette(ch, 'observatoire', px, pz, a + Math.PI, { long: 0.72, prof: 0.64, assise: Z.cuir, dossier: true }); }
      bloqueB(x, z, 2.2, 0.75, a + Math.PI, 1.1);
    }
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {     // les lunettes marines, braquées vers le large
      const x = sx * 6.1, z = sz * 6.1, cap = Math.atan2(sx, sz), R = repere(x, z, cap);
      for (let k = 0; k < 3; k++) { const a = k * TAU / 3; L.add(M.bronze, tige(R.P(Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38), R.P(0, 1.15, 0), 0.028)); }
      L.add(M.bronze, tige(R.P(0, 1.22, -0.45), R.P(0, 1.46, 0.65), 0.11, 12)); L.add(M.acier, tige(R.P(0, 1.46, 0.65), R.P(0, 1.5, 0.82), 0.15, 14));
      L.add(M.noir, tige(R.P(0, 1.17, -0.65), R.P(0, 1.22, -0.45), 0.055, 10));
      for (const t of [0.04, 0.42, 0.9]) L.add(M.acier, tige(R.P(0, 1.22 + t * 0.24, -0.45 + t * 1.1), R.P(0, 1.22 + (t + 0.07) * 0.24, -0.45 + (t + 0.07) * 1.1), 0.128, 12));   // colliers
      L.add(M.noir, tige(R.P(0, 1.45, -0.12), R.P(0, 1.56, 0.3), 0.032, 8));        // chercheur
      for (const u of [-0.15, 0.15]) L.add(M.cadre, boite(0.05, 0.24, 0.09, ...R.P(u, 1.22, 0.1), cap));      // fourche
      L.add(M.cadre, boite(0.36, 0.06, 0.14, ...R.P(0, 1.09, 0.1), cap));
      bloque(x, z, 0.55, 1.6);
    }
    for (let i = 0; i < 8; i++) {                            // fûts de bronze aux angles du dôme
      const a = Math.PI / 8 + i * Math.PI / 4, x = Math.cos(a) * 10.35, z = Math.sin(a) * 10.35;
      const fut = ch.piece('fut', () => [
        [Z.sombre, rouleau(0.22, 5, 8, 0.04, T(0, 2.5, 0))], [Z.meca, rouleau(0.33, 0.3, 8, 0.07, T(0, 0.15, 0))], [Z.meca, rouleau(0.31, 0.34, 8, 0.07, T(0, 4.83, 0))],
        [Z.peint, rouleau(0.28, 0.7, 8, 0.08, T(0, 1.05, 0))], [Z.bronze, rouleau(0.27, 0.1, 8, 0.025, T(0, 2.6, 0))], [Z.peint, rouleau(0.26, 0.4, 8, 0.06, T(0, 3.7, 0))],
        [Z.bandeau, rouleau(0.228, 0.035, 8, 0.006, T(0, 4.05, 0))],
      ]);
      ch.poser(fut, T(x, 0, z).multiply(RY(Math.PI / 8 - a)), 'observatoire'); bloque(x, z, 0.32, 5);
    }
    // armillaire suspendue à la clé du dôme
    const arm = new THREE.Group(), la = lot(); arm.position.set(0, 6.7, 0);
    for (const [R, ax] of [[1.7, 0], [1.4, 1], [1.1, 2]]) {
      const g = new THREE.TorusGeometry(R, 0.045, 8, 64);
      la.add(ax === 1 ? M.cyan : M.bronze, ax === 0 ? g.rotateX(Math.PI / 2) : ax === 1 ? g.rotateY(0.9).rotateX(0.5) : g.rotateZ(0.7));
    }
    la.add(M.blancFeu, boule(0.3, 0, 0, 0, 20)); la.poser(arm); groupe.add(arm);
    L.add(M.noir, tige([0, 7, 0], [0, 9.7, 0], 0.025));
    anims.push(t => arm.rotation.set(Math.sin(t * 0.13) * 0.25, t * 0.16, 0));
    eau.lampe(0, 6.5, 0, 0xffe2b0, 4.2, 18);
    eau.lampe(0, 1.9, 0, 0x40dcff, 1.1, 6);
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; eau.lampe(Math.sin(a) * 7.4, 3.6, Math.cos(a) * 7.4, k % 2 ? 0xffd9a0 : 0xcfeeff, 1.5, 9, 1); }
  }

  // ------------------------------------------------------------ salon panoramique
  {
    for (const [cz, sens] of [[-4.6, 1], [4.6, -1]]) {          // deux canapés face à la grande baie
      const cx = -30.1;
      canape(ch, 'salon', cx, cz);
      for (const a of [-0.36, 0, 0.36]) L.add(M.creme, boite(0.16, 0.34, 0.46, cx + Math.cos(a) * 2.82, 0.66, cz + Math.sin(a) * 2.82, -a));
      for (let i = -3; i <= 3; i++) bloque(cx + Math.cos(i * 0.17) * 2.8, cz + Math.sin(i * 0.17) * 2.8, 0.42, 1.05);
      L.add(M.bois, cyl(0.62, 0.62, 0.07, -29.7, 0.48, cz * 0.8, 32)); L.add(M.bronze, cyl(0.07, 0.28, 0.45, -29.7, 0.23, cz * 0.8, 12));
      L.add(M.blanc, cyl(0.05, 0.04, 0.12, -29.55, 0.58, cz * 0.8 + 0.15 * sens, 10)); L.add(M.ambre, boule(0.09, -29.85, 0.6, cz * 0.8 - 0.1, 10));
      bloque(-29.7, cz * 0.8, 0.65, 1.05);
    }
    {                                                          // le grand tapis, tissé de vagues
      const c = document.createElement('canvas'); c.width = 320; c.height = 512;
      const g = c.getContext('2d');
      g.fillStyle = '#123f4a'; g.fillRect(0, 0, 320, 512);
      for (let y = 20; y < 500; y += 22) { g.strokeStyle = ['#c9954a', '#2f7a78', '#e6d8bc', '#a8442c'][(y / 22 | 0) % 4]; g.lineWidth = 5; g.beginPath(); for (let x = 22; x <= 298; x += 4) g.lineTo(x, y + Math.sin(x * 0.07 + y) * 7); g.stroke(); }
      g.strokeStyle = '#c9954a'; g.lineWidth = 10; g.strokeRect(9, 9, 302, 494); g.lineWidth = 3; g.strokeRect(22, 22, 276, 468);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const tapis = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 8.6).rotateX(-Math.PI / 2), eau.mouiller(new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }), { interieur: true }));
      tapis.position.set(-24.4, 0.01, 0); groupe.add(tapis);
    }
    for (const [x, z] of [[-31.4, 5.4], [-31.4, -5.4], [-22, 8.6], [-22, -8.6], [-16.6, -8.4]]) {     // lampadaires à lanterne
      lanterne(ch, 'salon', x, z); bloque(x, z, 0.3, 2.2);
    }
    // le bar, près de l'entrée
    const B = repere(-18.5, 6.4, Math.PI);
    comptoir(ch, 'salon', -18.5, 6.4, Math.PI);
    for (const u of [-1.3, 0, 1.3]) { const [px, , pz] = B.P(u, 0, 0.85); tabouret(ch, 'salon', px, pz); bloque(px, pz, 0.25, 0.9); }
    B.b(M.cadre, 3.8, 2.0, 0.28, 0, 1.0, -1.5);
    for (const y of [1.0, 1.45, 1.9]) { B.b(M.bronze, 3.6, 0.04, 0.3, 0, y - 0.14, -1.38); for (let u = -1.6; u <= 1.6; u += 0.27) { const h = 0.18 + r() * 0.2; const verre = [M.vert, M.bronze, M.rouge, M.cuir, M.ambre][r() * 5 | 0]; B.c(verre, 0.035, 0.06, h, u, y - 0.12 + h / 2, -1.36, 8); B.c(M.noir, 0.018, 0.018, 0.07, u, y - 0.09 + h, -1.36, 8); } }
    bloqueB(-18.5, 6.4, 4.0, 0.95, 0, 1.15); bloqueB(-18.5, 7.9, 3.9, 0.35, 0, 2.1);
    for (const [x, z] of [[-16.2, 8.6], [-26.8, 8.8], [-26.8, -8.8]]) {          // grandes algues en jarres
      jarre(ch, 'salon', x, z);
      for (let k = 0; k < 11; k++) {                                     // tiges souples et feuilles lancéolées
        const a = r() * TAU, h = 0.9 + r() * 1.3, e = 0.15 + r() * 0.3, P = t => [x + Math.cos(a) * e * t * t, 0.7 + h * t, z + Math.sin(a) * e * t * t];
        for (let i = 0; i < 3; i++) L.add(M.vert, tige(P(i / 3), P((i + 1) / 3), 0.014 - i * 0.003, 5));
        for (let i = 1; i <= 4; i++) {
          const t = i / 4, b = a + i * 2.4;
          L.add(M.vert, new THREE.SphereGeometry(1, 8, 5).scale(0.17, 0.008, 0.045).translate(0.15, 0, 0).rotateZ(0.55).rotateY(-b).translate(...P(t)));
        }
      }
      bloque(x, z, 0.5, 2.2);
    }
    // plafonnier : trois anneaux ambrés
    for (const [x, z, R] of [[-27, 0, 1.9], [-20.5, -3, 1.1], [-20.5, 3.5, 0.9]]) { L.add(M.bronze, tore(R, 0.09, x, 4.6, z, 64)); L.add(M.ambre, tore(R, 0.035, x, 4.5, z, 64)); for (const a of [0, 2.1, 4.2]) L.add(M.noir, tige([x + Math.cos(a) * R, 4.6, z + Math.sin(a) * R], [x, 5, z], 0.012, 4)); }
    eau.lampe(-27, 3.8, 0, 0xffc686, 2.5, 13);
    eau.lampe(-20, 3.8, -3, 0xffd4a0, 1.8, 11);
    eau.lampe(-18.5, 2.6, 6.2, 0xffa04a, 1.6, 7);
    eau.lampe(-30.5, 2.2, -5, 0xffa858, 0.9, 7);
  }

  // ------------------------------------------------------------ laboratoire marin
  {
    for (const z of [-2.9, 2.9]) {                                     // les paillasses
      paillasse(ch, 'laboratoire', 23.5, z);
      bloqueB(23.5, z, 7.5, 1.2, 0, 1.15);
      for (const x of [20.8, 24.6]) {                                  // microscopes
        L.add(M.noir, boite(0.3, 0.05, 0.4, x, 1.0, z)); L.add(M.acier, tige([x, 1.0, z - 0.14], [x, 1.42, z - 0.08], 0.035));
        L.add(M.acier, tige([x, 1.42, z - 0.08], [x, 1.5, z + 0.1], 0.05, 10)); L.add(M.noir, cyl(0.035, 0.035, 0.16, x, 1.25, z + 0.05, 8)); L.add(M.blanc, boite(0.22, 0.02, 0.22, x, 1.14, z + 0.04));
      }
      for (let x = 21.7; x < 27.2; x += 0.34) if (x < 24.2 || x > 25) {  // fioles
        const h = 0.14 + r() * 0.26, mat = [M.vertFeu, M.cyan, M.ambre, M.blanc][r() * 4 | 0];
        L.add(mat, cyl(0.05, 0.08, h * 0.55, x, 0.97 + h * 0.28, z + (r() - 0.5) * 0.35, 10)); V.add(M.verreCuve, cyl(0.035, 0.075, h, x, 0.97 + h / 2, z, 10, true));
      }
      const E = z < 0 ? 0.35 : -0.35;
      ecran(22.6, 1.5, z + E, z < 0 ? 0 : Math.PI, 1.1, 0.66, courbes('Salinité · température', '#5fe8ff'));
      ecran(26.4, 1.5, z + E, z < 0 ? 0 : Math.PI, 1.1, 0.66, courbes('Hydrophone', '#d98cff'));
    }
    // les cuves à spécimens et leurs méduses
    const pieces = [new THREE.SphereGeometry(0.26, 18, 10, 0, TAU, 0, Math.PI * 0.55)];
    for (let f = 0; f < 10; f++) { const a = f / 10 * TAU; pieces.push(new THREE.CylinderGeometry(0.008, 0.002, 0.7, 4, 6, true).translate(Math.cos(a) * 0.2, -0.38, Math.sin(a) * 0.2)); }
    const meduse = mergeGeometries(pieces); pieces.forEach(g => g.dispose());
    for (const [i, [x, z]] of [[30.2, -7], [30.2, -2.4], [30.2, 2.4], [30.2, 7]].entries()) {
      cuve(ch, 'laboratoire', x, z);
      L.add(M.cyan, tore(0.75, 0.025, x, 0.52, z, 40)); L.add(M.cyan, tore(0.75, 0.025, x, 3.2, z, 40));
      V.add(M.verreCuve, cyl(0.74, 0.74, 2.7, x, 1.86, z, 28, true));
      bloque(x, z, 0.92, 3.5);
      const teinte = [0x7fd8ff, 0xff9ae0, 0x9dffc0, 0xffc47a][i];
      const mat = eau.mouiller(new THREE.MeshBasicMaterial({ color: teinte, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), { interieur: true });
      for (let k = 0; k < 2; k++) {
        const m = new THREE.Mesh(meduse, mat);
        m.scale.setScalar(k ? 0.6 : 1); groupe.add(m);
        anims.push(t => {
          const p = Math.sin(t * 1.7 + i * 2 + k * 3);
          m.position.set(x + Math.sin(t * 0.3 + i + k * 2) * 0.28, 1.55 + k * 0.85 + Math.sin(t * 0.45 + i * 1.3 + k) * 0.35, z + Math.cos(t * 0.27 + i + k) * 0.28);
          m.scale.set(1 + p * 0.14, 1 - p * 0.18, 1 + p * 0.14).multiplyScalar(k ? 0.6 : 1);
        });
      }
    }
    // table tactile : la coupe du fond marin
    L.add(M.cadre, cyl(0.25, 0.5, 0.86, 18, 0.43, 7, 16)); L.add(M.blanc, boite(2.0, 0.09, 1.3, 18, 0.92, 7)); bloqueB(18, 7, 2.0, 1.3, 0, 1.15);
    ecran(18, 0.975, 7, 0, 1.85, 1.15, courbes('Relevé sonar', '#7dffb0')).rotation.set(-Math.PI / 2, 0, 0);
    // carottes et coraux sur une étagère
    for (const y of [0.6, 1.25, 1.9]) { L.add(M.blanc, boite(2.6, 0.05, 0.5, 18, y, -8.9)); for (let x = 16.9; x < 19.2; x += 0.38) { if (r() < 0.5) { V.add(M.verreCuve, cyl(0.13, 0.13, 0.34, x, y + 0.2, -8.9, 12, true)); L.add([M.rouge, M.orange, M.vert, M.creme][r() * 4 | 0], boule(0.08, x, y + 0.11, -8.9, 7)); } else L.add(M.creme, cyl(0.06, 0.09, 0.2 + r() * 0.25, x, y + 0.15, -8.9, 6)); } }
    for (const x of [16.75, 19.25]) L.add(M.acier, boite(0.08, 2.15, 0.5, x, 1.07, -8.9));
    bloqueB(18, -8.9, 2.7, 0.6, 0, 2.2);
    for (const x of [19.5, 27.5]) for (const z of [-1.4, 1.4]) L.add(M.blancFeu, boite(3, 0.05, 0.5, x, 4.56, z));
    eau.lampe(20, 3.9, -2, 0xf6fcff, 3.0, 12);            // le labo reste la pièce blanche
    eau.lampe(20, 3.9, 4, 0xf6fcff, 2.8, 12);
    eau.lampe(27, 3.9, 0, 0xeefaff, 3.0, 12);
    eau.lampe(30, 2.4, -4.5, 0x66ffd8, 1.0, 7);
  }

  // ------------------------------------------------------------ centre de plongée
  {
    for (let z = -25.4; z <= -16.6; z += 1.1) {                        // casiers
      casier(ch, 'plongee', -8.45, z, Math.PI / 2, { w: 1.06, h: 2.2, d: 0.55, zone: Z.orange });
    }
    bloqueB(-8.45, -21, 0.6, 9.9, 0, 2.3);
    // scaphandres sur leurs portants : casque à large hublot, plastron, recycleur dorsal
    for (const [i, z] of [-25, -22.4, -19.8, -17.2].entries()) {     // plastron, articulations, casque à visière, recycleur
      scaphandre(ch, 'plongee', 7.9, z, -Math.PI / 2, [Z.orange, Z.jaune, Z.laque, Z.orange][i]);
      bloque(7.9, z, 0.6, 2.2);
    }
    // bancs et râtelier de bouteilles
    for (const x of [-4.2, 4.2]) {
      banquette(ch, 'plongee', x, -20.6, Math.PI / 2, { long: 4.4, prof: 0.72, assise: Z.bois, feu: Z.ambre });
      for (const z of [-21.8, -20, -19.2]) { L.add(M.noir, boite(0.34, 0.1, 0.55, x, 0.62, z)); L.add(M.orange, boite(0.2, 0.05, 0.3, x, 0.69, z)); }
      bloqueB(x, -20.6, 0.75, 4.5, 0, 1.1);
    }
    for (let x = -7; x <= -3.4; x += 0.45) {
      bouteille(ch, 'plongee', x, -26.2);
    }
    for (const y of [0.35, 1.05]) L.add(M.acier, boite(4.1, 0.06, 0.06, -5.2, y, -25.98));
    bloqueB(-5.2, -26.2, 4.1, 0.55, 0, 1.75);
    // caisson de décompression
    caisson(ch, 'plongee', 5.4, -25.4);
    bloqueB(5.4, -25.4, 4.1, 2.2, 0, 2.3);
    ecran(-6.2, 2.9, -15.3, Math.PI, 2.6, 1.2, (g, w, h) => {
      g.fillStyle = '#1c1206'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffb45a'; g.font = `${h * 0.15}px system-ui, sans-serif`; g.fillText('PLONGÉE · consignes', 14, h * 0.2);
      g.fillStyle = '#ffe8c8'; g.font = `${h * 0.105}px system-ui, sans-serif`;
      ['1. Vérifier l’air et le recycleur', '2. Toujours plonger à deux', '3. Remonter par paliers', '4. Saluer les raies'].forEach((l, i) => g.fillText(l, 14, h * (0.4 + i * 0.16)));
    });
    for (const x of [-4, 4]) for (const z of [-19, -23.5]) L.add(M.ambre, boite(2.2, 0.05, 0.25, x, 4.36, z));
    eau.lampe(-4.5, 3.6, -21, 0xffddb8, 2.1, 11);
    eau.lampe(4.5, 3.6, -21, 0xfff0dc, 2.1, 11);
    eau.lampe(0, 3.6, -24.5, 0xffb676, 1.3, 9);
  }

  // ------------------------------------------------------------ coursives
  eau.lampe(-12.5, 3.0, 0, 0xffd7a0, 1.0, 5.5); eau.lampe(12.5, 3.0, 0, 0xdaf4ff, 1.0, 5.5);
  eau.lampe(0, 3.0, -12.5, 0xffc084, 1.0, 5.5); eau.lampe(0, 3.0, -29.5, 0x9fd8ff, 1.0, 5.5);

  // ------------------------------------------------------------ hangar
  amenagerHangar({ eau, M, ch, L, ecran, bloque, bloqueB });

  L.poser(groupe); V.poser(groupe, 6);

  return {
    groupe, carte,
    /** La maquette du fond, sur la table de l'observatoire : un nuage de points tiré du vrai relief. */
    maquette(relief, sites) {
      const pas = 4, R = 150, pos = [], col = [], c = new THREE.Color();
      for (let x = -R; x <= R; x += pas) for (let z = -R; z <= R; z += pas) {
        if (Math.hypot(x, z) > R) continue;
        const y = relief(x, z);
        pos.push(x * carte.echelle, (y + 24) * carte.echelle * 2.6, (z + 12) * carte.echelle);
        c.setHSL(0.52, 0.9, Math.max(0.12, Math.min(0.8, 0.18 + (y + 22) * 0.035))); col.push(c.r, c.g, c.b);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const disque = pastille();
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.032, map: disque, vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      carte.groupe.add(pts);
      for (const s of sites) {
        const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.05), lueur(0xffc060, 2));
        m.position.set(s.x * carte.echelle, (s.y + 24) * carte.echelle * 2.6 + 0.16, (s.z + 12) * carte.echelle);
        carte.groupe.add(m);
      }
      const moi = new THREE.Mesh(new THREE.OctahedronGeometry(0.065), lueur(0x7dffb0, 2.4));
      carte.groupe.add(moi); carte.marqueur = moi;
    },
    actualiser(t, posSous) {
      for (const f of anims) f(t);
      if (carte.marqueur) {
        carte.marqueur.position.set(posSous.x * carte.echelle, (posSous.y + 24) * carte.echelle * 2.6 + 0.06, (posSous.z + 12) * carte.echelle);
        carte.marqueur.scale.setScalar(1 + Math.sin(t * 5) * 0.25);
      }
    },
  };
}
