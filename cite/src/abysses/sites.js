// Les points d'intérêt de l'exploration : une épave, des cheminées hydrothermales, une grotte et une ruine.
// Chacun renvoie ses volumes pleins au sous-marin : { t: 'sphere' | 'cyl', … }.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, fbm } from '../../../src/util.js';
import { pierre, usure } from '../mondes/textures.js';
import { semer } from '../mondes/planetes/commun.js';
import { lot, boite, cyl, boule, tore, tige, TAU } from './outils.js';

export const SITES = [
  { id: 'epave', nom: 'L’épave de la Sterne', x: 85, y: -14, z: -60, r: 24 },
  { id: 'cheminees', nom: 'Les Fumerolles', x: -80, y: -17, z: -85, r: 22 },
  { id: 'grotte', nom: 'La grotte aux lueurs', x: -92, y: -14, z: 62, r: 16 },
  { id: 'ruine', nom: 'La ruine d’avant la cité', x: 68, y: -11, z: 78, r: 22 },
];

export function batirSites({ scene, eau, fonds, q, aniso }) {
  const groupe = new THREE.Group(); scene.add(groupe);
  const r = rng(52), solides = [], anims = [], L = lot(), sol = fonds.sol;
  const std = o => new THREE.MeshStandardMaterial(o), m = (o, k) => eau.mouiller(std(o), k);
  const feu = (c, k = 1.8) => eau.mouiller(new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }));
  const pr = pierre(aniso), us = usure(aniso);
  const M = {
    rouille: m({ color: 0x8a5236, roughness: 0.8, metalness: 0.5, ...us, side: THREE.DoubleSide }),
    vert: m({ color: 0x3f6a5c, roughness: 0.75, metalness: 0.45, ...us }),
    bois: m({ color: 0x6a4a30, roughness: 0.9, ...pr }),
    pierre: m({ color: 0xbfc4b4, roughness: 0.88, ...pr }),
    basalte: m({ color: 0x453b3a, roughness: 0.9, ...pierre(aniso, false), side: THREE.DoubleSide }),
    or: m({ color: 0xc89a48, roughness: 0.4, metalness: 0.85, ...us }),
    braise: feu(0xff6a20, 2.2), cyan: feu(0x5ff4ff), violet: feu(0xc07bff), verdure: feu(0x7dffb0, 1.5), ambre: feu(0xffc060),
    gemmeC: m({ color: 0x7fe8ff, emissive: 0x0f8fc0, emissiveIntensity: 1.1, roughness: 0.15, metalness: 0.3, flatShading: true }),
    gemmeV: m({ color: 0xc89aff, emissive: 0x6a20c0, emissiveIntensity: 1.2, roughness: 0.15, metalness: 0.3, flatShading: true }),
    gemmeE: m({ color: 0x9affd0, emissive: 0x10a060, emissiveIntensity: 1.0, roughness: 0.15, metalness: 0.3, flatShading: true }),
  };
  const sphere = (x, y, z, rayon) => solides.push({ t: 'sphere', x, y, z, r: rayon });

  // ------------------------------------------------------------ l'épave : un long-courrier brisé en deux
  {
    const S = SITES[0], base = sol(S.x, S.z);
    /** Coque loftée entre u0 et u1 (u le long de la quille, -14…14). */
    const troncon = (u0, u1) => {
      const N = 24, K = 14, pos = [], uv = [], idx = [];
      for (let i = 0; i <= N; i++) {
        const u = u0 + (u1 - u0) * i / N, f = u / 15, large = 4.2 * Math.max(0.06, 1 - Math.pow(Math.abs(f), 2.6)), creux = 4.4 * (1 - 0.25 * f * f);
        const cassure = (i === 0 && u0 > -14) || (i === N && u1 < 14);
        for (let k = 0; k <= K; k++) {
          const a = -Math.PI / 2 + Math.PI * k / K, dent = cassure ? (r() - 0.5) * 1.8 : 0;
          const x = Math.sin(a) * large, y = creux - Math.cos(a) * creux + (Math.abs(k - K / 2) === K / 2 ? Math.max(0, f - 0.55) * 4 : 0);
          pos.push(x, y, u + dent); uv.push(k / K * 4, u / 4);
        }
      }
      for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const a = i * (K + 1) + k, b = a + K + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      return g;
    };
    const moitie = (u0, u1, place, cap, gite, assiette) => {
      const g = new THREE.Group(), l = lot();
      l.add(M.rouille, troncon(u0, u1));
      for (let u = u0 + 1; u < u1 - 0.5; u += 1.7) {                    // baux et bordés de pont, troués
        const large = 4.2 * Math.max(0.06, 1 - Math.pow(Math.abs(u / 15), 2.6)), y = 4.4 * (1 - 0.25 * (u / 15) ** 2);
        l.add(M.vert, boite(large * 2, 0.22, 0.28, 0, y - 0.05, u), 2);
        for (let x = -large + 0.4; x < large; x += 0.75) if (r() < 0.55) l.add(M.bois, boite(0.7, 0.08, 1.65, x, y + 0.08, u + 0.85), 2);
        for (const s of [-1, 1]) { l.add(M.vert, tige([s * large, y, u], [s * large, y + 1, u], 0.07, 6)); if (r() < 0.8) l.add(M.vert, tige([s * large, y + 1, u], [s * large, y + 1, u + 1.7], 0.06, 5)); }
        for (const s of [-1, 1]) if (r() < 0.45) l.add(M.or, new THREE.TorusGeometry(0.32, 0.07, 8, 20).rotateY(Math.PI / 2).translate(s * large * 0.985, y - 1.4, u));
      }
      l.poser(g);
      g.position.set(S.x + place[0], base + place[1], S.z + place[2]); g.rotation.set(assiette, cap, gite, 'YXZ');
      g.updateMatrixWorld(true); groupe.add(g);
      const v = new THREE.Vector3();
      for (let u = u0 + 1.5; u < u1; u += 2.6) { v.set(0, 2.2, u).applyMatrix4(g.matrixWorld); sphere(v.x, v.y, v.z, 3.4 * Math.max(0.25, 1 - Math.pow(Math.abs(u / 15), 2.4))); }
      return g;
    };
    const avant = moitie(1, 14, [3, -0.8, 3], 0.55, 0.32, -0.08), arriere = moitie(-14, -1, [-4, -0.9, -4], 0.95, -0.22, 0.1);
    // la passerelle, la cheminée et les mâts abattus
    const haut = (g, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(g.matrixWorld).toArray();
    { const p = haut(arriere, 0, 6, -7); L.add(M.vert, boite(4.6, 2.6, 4, p[0], p[1], p[2], 0.95), 2); L.add(M.rouille, boite(4.9, 0.25, 4.3, p[0], p[1] + 1.45, p[2], 0.95), 2); L.add(M.rouille, cyl(1, 1.15, 3.4, p[0], p[1] + 3, p[2], 18, true)); L.add(M.or, tore(1.08, 0.12, p[0], p[1] + 4.2, p[2], 24)); sphere(p[0], p[1] + 1, p[2], 2.8);
      for (let k = -1.4; k <= 1.4; k += 0.7) L.add(M.cyan, boite(0.34, 0.34, 0.04, p[0] + Math.cos(0.95) * k - Math.sin(0.95) * -2.02, p[1] + 0.2, p[2] - Math.sin(0.95) * k - Math.cos(0.95) * -2.02, 0.95)); }
    { const a = haut(avant, 0, 4, 7), b = [a[0] + 9, a[1] + 8, a[2] - 4]; L.add(M.bois, tige(a, b, 0.28, 10)); L.add(M.bois, tige([a[0] + 5, a[1] + 3, a[2] - 5], [a[0] + 5, a[1] + 6.5, a[2] + 0.5], 0.13)); for (let i = 1; i < 7; i++) sphere(a[0] + (b[0] - a[0]) * i / 6, a[1] + (b[1] - a[1]) * i / 6, a[2] + (b[2] - a[2]) * i / 6, 0.5); }
    // la cargaison répandue : caisses, jarres, une ancre, et son fanal encore allumé
    for (let i = 0; i < 34; i++) {
      const a = r() * TAU, d = 6 + r() * 14, x = S.x + Math.cos(a) * d, z = S.z + Math.sin(a) * d, y = sol(x, z);
      if (i % 3) L.add(i % 2 ? M.bois : M.vert, boite(0.9, 0.9, 0.9, 0, 0, 0).rotateZ(r() - 0.5).rotateY(r() * 3).translate(x, y + 0.3, z), 1);
      else L.add(M.or, new THREE.LatheGeometry([[0.01, 0], [0.34, 0.12], [0.45, 0.55], [0.2, 0.9], [0.26, 1.05]].map(p => new THREE.Vector2(...p)), 14).rotateZ(r() * 1.6 - 0.8).translate(x, y - 0.1, z), 1);
    }
    const ax = S.x - 10, az = S.z + 9, ay = sol(ax, az);
    L.add(M.rouille, tige([ax, ay, az], [ax + 1.4, ay + 4, az], 0.25)); L.add(M.rouille, new THREE.TorusGeometry(1.7, 0.24, 8, 24, Math.PI).rotateZ(Math.PI).translate(ax, ay + 1.5, az), 1); L.add(M.rouille, new THREE.TorusGeometry(0.5, 0.12, 8, 20).translate(ax + 1.55, ay + 4.45, az), 1);
    L.add(M.ambre, boule(0.35, S.x - 3, sol(S.x - 3, S.z + 6) + 1.2, S.z + 6)); L.add(M.or, tige([S.x - 3, sol(S.x - 3, S.z + 6), S.z + 6], [S.x - 3, sol(S.x - 3, S.z + 6) + 0.9, S.z + 6], 0.09));
  }

  // ------------------------------------------------------------ les cheminées hydrothermales et leurs vers
  {
    const S = SITES[1], bouches = [];
    const places = [[0, 0, 11], [6, 4, 7], [-7, 3, 8.5], [3, -8, 6], [-5, -6, 5], [10, -3, 4], [-11, -2, 5.5]];
    for (const [i, [dx, dz, h]] of places.entries()) {
      const x = S.x + dx, z = S.z + dz, y = sol(x, z) - 0.4, R = 0.55 + h * 0.13;
      const pts = Array.from({ length: 11 }, (_, k) => { const t = k / 10; return new THREE.Vector2(R * (1.5 - t * 1.05) * (0.85 + r() * 0.32), t * h); });
      L.add(M.basalte, new THREE.LatheGeometry(pts, 11).translate(x, y, z), 2);
      const s = pts[10].x;
      L.add(M.braise, new THREE.TorusGeometry(s * 0.85, 0.09, 6, 14).rotateX(Math.PI / 2).translate(x, y + h - 0.02, z));
      L.add(M.braise, new THREE.CircleGeometry(s * 0.8, 14).rotateX(-Math.PI / 2).translate(x, y + h - 0.25, z));
      for (let k = 0; k < 7; k++) {                                      // veines de braise
        const a = r() * TAU, t = r() * 0.75, rr = R * (1.5 - t * 1.05) * 1.02;
        L.add(M.braise, tige([x + Math.cos(a) * rr, y + t * h, z + Math.sin(a) * rr], [x + Math.cos(a + 0.18) * rr * 0.9, y + t * h + 0.5 + r() * 0.8, z + Math.sin(a + 0.18) * rr * 0.9], 0.035, 4));
      }
      for (let t = 0.1; t < 0.95; t += 0.16) sphere(x, y + t * h, z, R * (1.5 - t * 1.05) + 0.15);
      bouches.push([x, y + h, z, s]);
    }
    // vers tubicoles : des bouquets de tubes blancs à panache rouge
    const tube = new THREE.CylinderGeometry(0.05, 0.07, 1, 6, 1, true).translate(0, 0.5, 0), panache = new THREE.SphereGeometry(0.11, 8, 6).scale(1, 1.9, 1).translate(0, 1.12, 0);
    const vers = [];
    for (let i = 0; i < 380; i++) {
      const p = places[i % places.length], a = r() * TAU, d = 1.4 + r() * 2.2, x = S.x + p[0] + Math.cos(a) * d, z = S.z + p[1] + Math.sin(a) * d;
      vers.push({ x, y: sol(x, z) - 0.1, z, s: 0.7 + r() * 0.7, sy: 0.5 + r() * 1.3, rx: (r() - 0.5) * 0.4, rz: (r() - 0.5) * 0.4 });
    }
    groupe.add(semer(tube, m({ color: 0xe8e0d0, roughness: 0.6, side: THREE.DoubleSide }), vers, { ombre: false }));
    groupe.add(semer(panache, m({ color: 0xe8342a, emissive: 0x500804, roughness: 0.5 }), vers, { ombre: false }));
    // les panaches de fumée : des grains qui montent, grossissent et se dissolvent
    const N = q === 'low' ? 90 : 220, n = bouches.length * N, pos = new Float32Array(n * 3), g = new Float32Array(n * 2);
    bouches.forEach(([x, y, z], b) => { for (let i = 0; i < N; i++) { const k = b * N + i; pos.set([x, y, z], k * 3); g.set([(i + r()) / N, r()], k * 2); } });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aG', new THREE.BufferAttribute(g, 2));
    const fumee = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: eau.uniforms, transparent: true, depthWrite: false,
      vertexShader: `uniform float uT, uEchelle; attribute vec2 aG; varying float vA; varying float vV;
        void main() {
          float v = fract(uT * 0.085 + aG.x);
          vec3 p = position + vec3(v * v * 5.0 + sin(uT * 0.9 + aG.y * 30.0 + v * 9.0) * (0.15 + v * 1.3), v * 15.0, v * v * 1.7 + cos(uT * 0.7 + aG.y * 50.0 + v * 7.0) * (0.15 + v * 1.3));
          vec4 mv = viewMatrix * vec4(p, 1.0);
          vA = smoothstep(0.0, 0.06, v) * (1.0 - v) * 0.55; vV = v;
          gl_PointSize = clamp((0.4 + v * 2.6) * uEchelle / max(-mv.z, 0.5), 1.0, 220.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying float vA; varying float vV;
        void main() {
          float a = smoothstep(0.5, 0.05, length(gl_PointCoord - 0.5)) * vA;
          gl_FragColor = vec4(mix(vec3(0.5, 0.16, 0.05), vec3(0.018, 0.03, 0.035), smoothstep(0.0, 0.18, vV)), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    fumee.frustumCulled = false; fumee.renderOrder = 10; groupe.add(fumee);
  }

  // ------------------------------------------------------------ la grotte : une galerie de roches, des cristaux dedans
  {
    const chemin = new THREE.CatmullRomCurve3([[-108, 53], [-99, 64], [-87, 68], [-75, 58]].map(([x, z]) => new THREE.Vector3(x, -14, z)));
    const blocs = [], LONG = 13, dedans = 7;
    for (let i = 0; i <= LONG; i++) {
      const t = i / LONG, p = chemin.getPoint(t), tg = chemin.getTangent(t), cote = new THREE.Vector3(-tg.z, 0, tg.x).normalize();
      for (let k = 0; k < 17; k++) {
        const a = k / 17 * TAU + i * 0.24, s = 1.9 + r() * 1.5 + (i === 0 || i === LONG ? 0.3 : 0), d = dedans + s * 0.95;
        const x = p.x + cote.x * Math.cos(a) * d, y = p.y + Math.sin(a) * d * 0.9, z = p.z + cote.z * Math.cos(a) * d;
        if (y < sol(x, z) - s * 0.8) continue;
        const dehors = new THREE.Vector3(cote.x * Math.cos(a), Math.sin(a) * 0.9, cote.z * Math.cos(a)).normalize();
        blocs.push({ x, y, z, s, dehors, i, ry: r() * TAU, rx: r() * TAU, sy: s * (0.8 + r() * 0.4), couleur: new THREE.Color().setHSL(0.48 + r() * 0.12, 0.12, 0.34 + r() * 0.2) });
        sphere(x, y, z, s * 0.86);
      }
    }
    groupe.add(semer(fonds.roc(21), fonds.rocMat, blocs, { ombre: false }));
    // des grappes de cristaux plantées dans la roche, pointes tournées vers la galerie
    const cristal = mergeGeometries([new THREE.CylinderGeometry(0.16, 0.2, 0.72, 6, 1, true).translate(0, 0.36, 0), new THREE.ConeGeometry(0.16, 0.34, 6, 1, true).translate(0, 0.89, 0)]), couleurs = [M.gemmeC, M.gemmeV, M.gemmeE], HAUT = new THREE.Vector3(0, 1, 0);
    for (const bl of blocs) {
      if (bl.i === 0 || bl.i === LONG || r() > 0.34) continue;
      const mat = couleurs[(bl.i / 5 | 0) % 3], axe = bl.dehors.clone().negate();
      const pied = new THREE.Vector3(bl.x, bl.y, bl.z).addScaledVector(axe, Math.min(bl.s, bl.sy) * 0.93);
      for (let k = 0; k < 5; k++) {
        const s = k ? 0.6 + r() * 0.7 : 1.5 + r() * 0.8, dir = axe.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(k ? 1.1 : 0.3)).normalize();
        L.add(mat, cristal.clone().scale(s, s, s).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(HAUT, dir)).translate(pied.x, pied.y, pied.z));
      }
    }
    cristal.dispose();
    // leur lueur sur la roche
    const coeur = chemin.getPoint(0.5);
    eau.projecteur(15, coeur, new THREE.Vector3(0, -1, 0), new THREE.Color(0x8a4cff).multiplyScalar(3.2), 17, Math.PI);
  }

  // ------------------------------------------------------------ la ruine : une colonnade ronde autour d'un disque gravé
  {
    const S = SITES[3], y = sol(S.x, S.z);
    L.add(M.pierre, cyl(13.5, 14.5, 0.9, S.x, y - 0.1, S.z, 48), 4); L.add(M.pierre, cyl(9, 9.6, 0.5, S.x, y + 0.5, S.z, 48), 3);
    for (const R of [2.2, 4.4, 6.8]) L.add(M.verdure, tore(R, 0.06, S.x, y + 0.77, S.z, 72));
    for (let i = 0; i < 36; i++) { const a = i / 36 * TAU, R = i % 3 ? 5.6 : 7.8; L.add(M.verdure, boite(0.16, 0.03, 0.5 + (i % 4) * 0.22, S.x + Math.sin(a) * R, y + 0.76, S.z + Math.cos(a) * R, a)); }
    const H = [9, 9, 4.2, 9, 2.4, 9, 9, 5.5, 3.2, 9];
    H.forEach((h, i) => {
      const a = i / H.length * TAU + 0.15, x = S.x + Math.sin(a) * 11.4, z = S.z + Math.cos(a) * 11.4;
      L.add(M.pierre, boite(2.1, 0.7, 2.1, x, y + 0.6, z, a), 2); L.add(M.pierre, cyl(0.72, 0.86, h, x, y + 0.95 + h / 2, z, 12), 2);
      for (let k = 1; k < h; k += 2.2) L.add(M.pierre, tore(0.84, 0.1, x, y + 0.95 + k, z, 16));
      if (h === 9) { L.add(M.pierre, boite(2.2, 0.8, 2.2, x, y + 10.35, z, a), 2); L.add(M.cyan, boite(0.16, 0.6, 0.05, x - Math.sin(a) * 0.82, y + 6.5, z - Math.cos(a) * 0.82, a)); }
      else L.add(M.pierre, new THREE.DodecahedronGeometry(0.8).translate(x, y + 1 + h, z), 2);
      solides.push({ t: 'cyl', x, z, r: 1.05, y0: y - 1, y1: y + (h === 9 ? 10.8 : h + 1.4) });
    });
    // une arche encore debout, et les tronçons tombés
    const arche = new THREE.TorusGeometry(4.6, 0.75, 8, 36, Math.PI).translate(S.x, y + 7, S.z);
    L.add(M.pierre, arche, 2);
    for (const s of [-1, 1]) { L.add(M.pierre, cyl(0.8, 0.95, 6.5, S.x + s * 4.6, y + 3.8, S.z, 10), 2); solides.push({ t: 'cyl', x: S.x + s * 4.6, z: S.z, r: 1.1, y0: y - 1, y1: y + 7.6 }); }
    for (let i = 1; i < 12; i++) { const a = i / 12 * Math.PI; sphere(S.x + Math.cos(a) * 4.6, y + 7 + Math.sin(a) * 4.6, S.z, 0.9); }
    for (const [dx, dz, c] of [[15, 4, 0.5], [-13, -10, 2.2], [6, 17, 1.2], [-17, 6, 0.1]]) {
      const x = S.x + dx, z = S.z + dz;
      L.add(M.pierre, new THREE.CylinderGeometry(0.75, 0.75, 4.5, 12).rotateZ(Math.PI / 2).rotateY(c).translate(x, sol(x, z) + 0.45, z), 2);
      sphere(x, sol(x, z) + 0.45, z, 1.3);
    }
    const clef = new THREE.Mesh(new THREE.OctahedronGeometry(0.75), M.cyan); clef.position.set(S.x, y + 3, S.z); groupe.add(clef);
    anims.push(t => { clef.rotation.y = t * 0.6; clef.position.y = y + 3 + Math.sin(t * 0.8) * 0.4; });
    sphere(S.x, y + 3, S.z, 0.9);
    const disques = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.06, 6, 60), M.or); disques.position.set(S.x, y + 3, S.z); groupe.add(disques);
    anims.push(t => { disques.position.copy(clef.position); disques.rotation.set(t * 0.3, t * 0.47, 0); });
  }

  L.poser(groupe);
  return { groupe, solides, sites: SITES, actualiser(t) { for (const f of anims) f(t); } };
}
