// Matières calculées : chaque famille a sa couleur, son relief, sa rugosité, son métal et ses lumières.
import * as THREE from 'three';
import { rng } from '../../src/util.js';
import { bruit } from './mondes/textures.js';

const N = 512;                  // côté d'une tuile, en unités de dessin
let FINESSE = 1;                // pixels par unité : 2 en ultra (voir qualite.js)
export const finesse = e => { FINESSE = e; };
let grainFin = null;

/** Quatre toiles peintes ensemble : couleur, hauteur, rugosité (vert) + métal (bleu), lumière. */
export function atelier(base) {
  const E = FINESSE, S = N * E;
  const toile = () => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true }); g.scale(E, E); return g; };
  const [a, h, m, e] = [toile(), toile(), toile(), toile()];
  const etat = { c: '#808080', h: 128, r: 0.6, m: 0.1, ...base };
  const style = (g, s) => { g.fillStyle = s; g.strokeStyle = s; };
  function peindre(trace, o) {
    if (o.c) { style(a, o.c); trace(a); }
    if (o.h !== undefined) { style(h, `rgb(${o.h},${o.h},${o.h})`); trace(h); }
    if (o.r !== undefined || o.m !== undefined) { style(m, `rgb(0,${(o.r ?? etat.r) * 255 | 0},${(o.m ?? etat.m) * 255 | 0})`); trace(m); }
    style(e, o.e || '#000'); if (o.e || o.c) trace(e);
  }
  const p = {
    rect: (x, y, w, hh, o) => peindre(g => g.fillRect(x, y, w, hh), o),
    rond: (x, y, rayon, o) => peindre(g => { g.beginPath(); g.arc(x, y, rayon, 0, 7); g.fill(); }, o),
    /** Plaque en relief : joint creux autour, chanfrein intermédiaire. */
    plaque(x, y, w, hh, o, joint = 3) {
      p.rect(x, y, w, hh, { c: o.joint || '#222931', h: 40, r: 0.8, m: 0.1 });
      p.rect(x + joint, y + joint, w - 2 * joint, hh - 2 * joint, { ...o, h: (o.h ?? 160) - 45 });
      p.rect(x + joint + 3, y + joint + 3, w - 2 * joint - 6, hh - 2 * joint - 6, { ...o, h: o.h ?? 160 });
    },
    voile(x, y, w, hh, couleur) { a.fillStyle = couleur; a.fillRect(x, y, w, hh); },
    finir(aniso, force = 2.2) {
      p.rect(0, 0, 0, 0, {});
      const src = h.getImageData(0, 0, S, S).data, out = new Uint8Array(S * S * 4), haut = new Float32Array(S * S), at = (i, j) => haut[((j + S) % S) * S + (i + S) % S];
      for (let i = 0; i < S * S; i++) haut[i] = src[i * 4] / 255;
      if (E > 1) {                // ultra : un grain dans le relief et la rugosité, que la tuile de 512 ne peut pas porter
        grainFin ??= bruit(S, S / 4, 2, 97);
        const rugosite = m.getImageData(0, 0, S, S);
        for (let i = 0; i < S * S; i++) { haut[i] += (grainFin[i] - 0.5) * 0.016; rugosite.data[i * 4 + 1] += (grainFin[(i + 517 * S + 131) % (S * S)] - 0.5) * 30; }
        m.putImageData(rugosite, 0, 0);
      }
      for (let j = 0, n = 0; j < S; j++) for (let i = 0; i < S; i++, n += 4) {
        const dx = (at(i + 1, j) - at(i - 1, j)) * force * E, dy = (at(i, j + 1) - at(i, j - 1)) * force * E, l = Math.hypot(dx, dy, 1);
        out[n] = (-dx / l * 0.5 + 0.5) * 255; out[n + 1] = (-dy / l * 0.5 + 0.5) * 255; out[n + 2] = (1 / l * 0.5 + 0.5) * 255; out[n + 3] = 255;
      }
      const regler = (t, srgb) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
      const nt = new THREE.DataTexture(out, S, S); nt.magFilter = THREE.LinearFilter; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.generateMipmaps = true;
      const mr = regler(new THREE.CanvasTexture(m.canvas));
      let lumiere = e.canvas;     // les lueurs sont des aplats : 512 suffisent
      if (E > 1) { lumiere = document.createElement('canvas'); lumiere.width = lumiere.height = N; lumiere.getContext('2d').drawImage(e.canvas, 0, 0, N, N); }
      return { map: regler(new THREE.CanvasTexture(a.canvas), true), normalMap: regler(nt), roughnessMap: mr, metalnessMap: mr, emissiveMap: regler(new THREE.CanvasTexture(lumiere), true) };
    },
  };
  p.rect(0, 0, N, N, etat);
  return p;
}

const gris = (r, base, var_, teinte = [0.93, 1, 1.08]) => { const v = base + (r() - 0.5) * var_; return `rgb(${v * teinte[0] | 0},${v * teinte[1] | 0},${Math.min(255, v * teinte[2]) | 0})`; };
const lueur = r => ['#ffd08a', '#ffe3b8', '#9fe2ff', '#d8f4ff'][r() * 4 | 0];
const verre = (e, o = {}) => ({ c: '#253c55', h: 80, r: 0.09, m: 0.75, e, ...o });

// --- les façades : une tuile représente 24 m ---
const FACADES = {
  // grandes tôles rivetées, meurtrières éclairées
  panneaux(r, p) {
    for (let j = 0; j < 4; j++) for (let x = (j % 2) * 64; x < N + 64;) {
      const w = 64 * (1 + (r() * 3 | 0)), teinte = gris(r, 128, 44);
      for (const dx of [0, -N]) {
        p.plaque(x + dx, j * 128, w, 128, { c: teinte, r: 0.38 + r() * 0.2, m: 0.3 });
        for (const [u, v] of [[10, 10], [w - 10, 10], [10, 118], [w - 10, 118]]) p.rond(x + dx + u, j * 128 + v, 2.5, { h: 220, c: '#a8b0b8' });
      }
      x += w;
    }
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      const k = r(), x = i * 64, y = j * 64;
      if (k < 0.3) { p.rect(x + 14, y + 22, 36, 18, { c: '#1a2028', h: 70 }); p.rect(x + 17, y + 25, 30, 12, verre(lueur(r))); }
      else if (k < 0.37) for (let s = 0; s < 5; s++) p.rect(x + 12, y + 16 + s * 8, 40, 4, { c: '#1c232b', h: 60 });
    }
  },
  // hautes nervures claires sur fond de vitrage sombre
  nervures(r, p) {
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      p.rect(i * 64, j * 64, 64, 64, verre(r() < 0.45 ? lueur(r) : '#000', { c: r() < 0.5 ? '#233a52' : '#2c4762' }));
      p.rect(i * 64, j * 64, 64, 6, { c: '#47515b', h: 130, r: 0.5, m: 0.4 });
    }
    for (let i = 0; i < 8; i++) {
      p.rect(i * 64 - 2, 0, 24, N, { c: '#39424c', h: 150, r: 0.5, m: 0.35 });
      p.rect(i * 64 + 2, 0, 16, N, { c: gris(r, 146, 20), h: 215, r: 0.34, m: 0.45 });
      p.rect(i * 64 + 7, 0, 6, N, { c: '#aab3bc', h: 250 });
    }
    for (const y of [0, 256]) { p.rect(0, y, N, 22, { c: '#9aa3ac', h: 240, r: 0.35, m: 0.3 }); p.rect(0, y + 22, N, 8, { c: '#232a32', h: 80 }); }
  },
  // bandeaux vitrés alternés avec des allèges claires
  bandeaux(r, p) {
    for (let j = 0; j < 8; j++) {
      const y = j * 64, technique = j % 4 === 3;
      p.rect(0, y, N, 24, { c: '#8c97a3', h: 210, r: 0.34, m: 0.25 });
      p.rect(0, y + 20, N, 4, { c: '#6f7983', h: 140 });
      if (technique) { p.rect(0, y + 24, N, 40, { c: '#3a434d', h: 90, r: 0.6, m: 0.3 }); for (let x = 4; x < N; x += 10) p.rect(x, y + 28, 4, 32, { c: '#1e252d', h: 50 }); continue; }
      let allume = '#000';
      for (let i = 0; i < 16; i++) {
        if (i % 3 === 0) allume = r() < 0.3 ? lueur(r) : '#000';
        p.rect(i * 32, y + 24, 32, 40, verre(allume, { c: gris(r, 58, 22, [0.65, 1, 1.4]) }));
        p.rect(i * 32, y + 24, 3, 40, { c: '#6a747e', h: 170, r: 0.4, m: 0.5 });
      }
    }
  },
  // coque lisse et claire à rainures profondes
  coque(r, p) {
    for (let i = 0; i < 40; i++) p.voile(r() * N, r() * N, 30 + r() * 150, 20 + r() * 100, `rgba(${r() < 0.5 ? '255,255,255' : '40,55,70'},0.07)`);
    for (let y = 0; y < N; y += 128) {
      p.rect(0, y, N, 12, { c: '#8d969e', h: 110 }); p.rect(0, y + 3, N, 6, { c: '#323b45', h: 20, r: 0.8 });
      const x = (r() * 6 | 0) * 64;
      p.rect(x, y + 12, 5, 116, { c: '#4c5661', h: 40 });
      for (let i = 0; i < 8; i++) if (r() < 0.16) { p.rond(i * 64 + 32, y + 96, 12, { c: '#6b747d', h: 190, r: 0.3, m: 0.5 }); p.rond(i * 64 + 32, y + 96, 8, verre(lueur(r))); }
    }
    for (let i = 0; i < 5; i++) p.plaque((r() * 7 | 0) * 64 + 8, (r() * 4 | 0) * 128 + 30, 48, 72, { c: '#9aa3ab', r: 0.45, m: 0.3 });
  },
  // plaques noires, filets cuivrés, veilleuses ambrées
  sombre(r, p) {
    for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) p.plaque(i * 128, j * 256, 128, 256, { c: gris(r, 72, 22), r: 0.42 + r() * 0.2, m: 0.35 });
    for (let i = 0; i < 4; i++) {
      const x = i * 128 + 24 + (r() * 3 | 0) * 24;
      p.rect(x, 0, 7, N, { c: '#c07c45', h: 225, r: 0.28, m: 0.9 });
    }
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) if (r() < 0.22) p.rect(i * 64 + 40, j * 64 + 12, 8, 40, verre('#ffb45e', { c: '#3a2a1c' }));
    for (const y of [120, 376]) { p.rect(0, y, N, 16, { c: '#7d878f', h: 235, r: 0.35, m: 0.55 }); p.rect(0, y + 16, N, 5, { c: '#151a20', h: 40 }); }
  },
  // la flèche : hautes nervures serrées, peu de contraste, pour une silhouette lisible de loin sans damier
  fleche(r, p) {
    for (let i = 0; i < 8; i++) {
      p.rect(i * 64, 0, 64, N, { c: i % 2 ? '#56636f' : '#5b6875', h: 120, r: 0.42, m: 0.45 });
      p.rect(i * 64 + 6, 0, 14, N, { c: '#73808d', h: 210, r: 0.34, m: 0.55 });
      p.rect(i * 64 + 40, 0, 10, N, { c: '#34404c', h: 60, r: 0.3, m: 0.6 });
      for (let y = 20 + (i % 2) * 32; y < N; y += 128) if (r() < 0.5) p.rect(i * 64 + 26, y, 8, 40, verre(lueur(r)));
    }
    for (let y = 0; y < N; y += 256) { p.rect(0, y, N, 8, { c: '#8b97a4', h: 235, r: 0.35, m: 0.5 }); p.rect(0, y + 8, N, 5, { c: '#27313b', h: 40 }); }
  },
  // coque des quais : virures, membrures, trappes et rares hublots (tuile de 40 m)
  quai(r, p) {
    const rang = N / 6;
    for (let j = 0; j < 6; j++) for (let x = r() * 120; x < N + 120;) {
      const w = 130 + r() * 150;
      for (const dx of [0, -N]) p.plaque(x + dx, j * rang, w, rang, { c: gris(r, j === 2 ? 58 : 86, 26, [0.9, 1, 1.12]), r: 0.5 + r() * 0.2, m: 0.25 }, 2);
      x += w;
    }
    for (let i = 0; i < 2; i++) { const x = i * 256 + 40; p.rect(x - 4, 0, 30, N, { c: '#333b44', h: 150 }); p.rect(x, 0, 22, N, { c: '#6f7b87', h: 240, r: 0.4, m: 0.35 }); }
    for (let k = 0; k < 4; k++) { const x = 90 + r() * 360, y = (r() * 6 | 0) * rang + 14; p.rect(x, y, 74, 54, { c: '#1a2027', h: 60 }); for (let s = 0; s < 6; s++) p.rect(x + 4, y + 5 + s * 8, 66, 4, { c: '#59636d', h: 150, r: 0.4, m: 0.5 }); }
    for (let k = 0, x = 90; k < 7; k++) { x += 26 + r() * 40; p.rond(x % N, 2.55 * rang, 11, { c: '#99a2aa', h: 220, r: 0.3, m: 0.6 }); p.rond(x % N, 2.55 * rang, 6, verre(r() < 0.6 ? '#ffca7a' : '#000')); }
    for (let k = 0; k < 60; k++) p.voile(r() * N, r() * N, 2 + r() * 6, 30 + r() * 120, `rgba(${r() < 0.35 ? '110,70,40' : '10,16,22'},${0.12 + r() * 0.16})`);
  },
};

// --- les ponts : une tuile représente 64 m ---
const SOLS = {
  dalles(r, p) {
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) p.plaque(i * 64, j * 64, 64, 64, { c: gris(r, 138, 40), r: 0.6 + r() * 0.2, m: 0.1 }, 2);
    for (let k = 0; k < 14; k++) { const x = (r() * 8 | 0) * 64 + 14, y = (r() * 8 | 0) * 64 + 14; p.rect(x, y, 36, 36, { c: '#3b434b', h: 80, r: 0.5, m: 0.5 }); for (let s = 0; s < 4; s++) p.rect(x + 4, y + 5 + s * 8, 28, 3, { c: '#181e24', h: 40 }); }
  },
  grille(r, p) {
    p.rect(0, 0, N, N, { c: '#6d757d', h: 150, r: 0.45, m: 0.55 });
    for (let x = 0; x < N; x += 10) p.rect(x, 0, 5, N, { c: '#262d35', h: 60, r: 0.8, m: 0.2 });
    for (let k = 0; k < 4; k++) { p.rect(k * 128, 0, 14, N, { c: '#9ba3aa', h: 200, r: 0.4 }); p.rect(0, k * 128, N, 14, { c: '#9ba3aa', h: 205, r: 0.4 }); }
  },
  toles(r, p) {
    const couper = (x, y, w, hh, n) => {
      if (n > 0 && (n > 2 || r() < 0.6)) { const t = 0.3 + r() * 0.4; if (w > hh) { couper(x, y, w * t, hh, n - 1); couper(x + w * t, y, w * (1 - t), hh, n - 1); } else { couper(x, y, w, hh * t, n - 1); couper(x, y + hh * t, w, hh * (1 - t), n - 1); } return; }
      p.plaque(x, y, w, hh, { c: gris(r, 112, 70), r: 0.45 + r() * 0.3, m: 0.25 }, 2);
      if (r() < 0.2) for (let i = 8; i < w - 8; i += 12) p.rect(x + i, y + 6, 4, hh - 12, { c: '#444c55', h: 90 });
    };
    couper(0, 0, N, N, 6);
  },
};

/** Coordonnées de texture prises dans le monde (en mètres) : l'échelle ne dépend pas de la taille du bâtiment. */
function projeter(mat, tuile, quai) {
  mat.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 vWp; varying float vRel; varying float vGraine;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal; vRel = 0.5; vGraine = 0.0;
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
        wn = mat3(instanceMatrix) * (wn / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)));
        vRel = position.y; vGraine = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 437.5453);
      #endif
      vWp = (modelMatrix * wp).xyz; vec3 n = normalize(mat3(modelMatrix) * wn);
      vec2 st = abs(n.y) > 0.7 ? vWp.xz : vec2(dot(vWp.xz, normalize(vec2(n.z, -n.x))), vWp.y);
      st = st / ${tuile.toFixed(1)} + vec2(floor(vGraine * 8.0) / 8.0, floor(vGraine * 64.0) / 8.0);
      vMapUv = st; vNormalMapUv = st; vRoughnessMapUv = st; vMetalnessMapUv = st; vEmissiveMapUv = st;`);
    s.fragmentShader = 'varying vec3 vWp; varying float vRel; varying float vGraine;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${quai ? `float eau = smoothstep(1.2, 4.2, vWp.y);
        diffuseColor.rgb *= mix(vec3(0.3, 0.42, 0.34), vec3(1.0), eau);` : `
        #ifdef USE_INSTANCING
          diffuseColor.rgb *= mix(0.5, 1.0, smoothstep(0.0, 0.22, vRel));                                   // pied assombri
          if (vGraine > 0.45) diffuseColor.rgb *= 1.0 - 0.6 * step(abs(vRel - 0.3 - vGraine * 0.35), 0.022); // ceinture sombre
          if (fract(vGraine * 7.0) > 0.6) diffuseColor.rgb *= 1.0 + 0.75 * step(0.8, vRel);                  // couronne claire
          if (fract(vGraine * 13.0) > 0.7) diffuseColor.rgb *= 1.0 + 0.9 * step(abs(vRel - 0.66), 0.014);    // filet clair
        #endif`}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance *= step(0.7, fract(sin(dot(floor(vEmissiveMapUv * 8.0), vec2(41.3, 289.1))) * 4375.85));`);
  };
  mat.customProgramCacheKey = () => 'projete' + tuile + quai;
  return mat;
}

export function creerMatieres(q, aniso) {
  const r = rng(12), reduit = q === 'low';
  const matiere = jeu => {
    if (reduit) for (const t of Object.values(jeu)) t.anisotropy = 1;
    return new THREE.MeshStandardMaterial({ ...jeu, roughness: 1, metalness: 1, emissive: 0xffffff, emissiveIntensity: 0.9 });
  };
  const facades = {};
  for (const nom in FACADES) { const p = atelier({ c: nom === 'coque' ? '#a9b4bf' : '#737e89', h: 150, r: 0.45, m: 0.28 }); FACADES[nom](r, p); facades[nom] = projeter(matiere(p.finir(aniso)), nom === 'quai' ? 40 : 24, nom === 'quai'); }
  const sols = {};
  for (const nom in SOLS) {
    const p = atelier({ c: '#6d757d', h: 150, r: 0.65, m: 0.1 }); SOLS[nom](r, p);
    const jeu = p.finir(aniso); for (const t of Object.values(jeu)) t.repeat.set(1 / 64, 1 / 64);
    sols[nom] = matiere(jeu);
  }
  const uni = (color, roughness = 0.55, metalness = 0.15, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });
  // gazon : mouchetis de verts
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#4c7a34'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `hsl(${78 + r() * 45},${35 + r() * 30}%,${18 + r() * 28}%)`; g.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 3); }
  const gazon = new THREE.CanvasTexture(c); gazon.wrapS = gazon.wrapT = THREE.RepeatWrapping; gazon.colorSpace = THREE.SRGBColorSpace; gazon.anisotropy = aniso;
  const lumiere = (couleur, i = 2) => new THREE.MeshStandardMaterial({ color: 0x1a2026, emissive: couleur, emissiveIntensity: i });
  return {
    facades, sols,
    lisere: uni(0x8794a0, 0.42, 0.4), metal: uni(0x75828e, 0.38, 0.5), sombre: uni(0x2b323a, 0.6, 0.3), clair: uni(0xc6ced6, 0.4, 0.25),
    pierre: uni(0xc9c2b0, 0.85, 0), allee: uni(0xb7b0a0, 0.9, 0), gazon: uni(0xffffff, 0.95, 0, { map: gazon }),
    peinture: uni(0xd9a530, 0.6, 0.05), blanc: uni(0xe6e8e4, 0.6, 0.05),
    verre: new THREE.MeshStandardMaterial({ color: 0x9fd0e8, roughness: 0.04, metalness: 0.6, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }),
    ambre: lumiere(0xffa640, 2.4), cyan: lumiere(0x7fdcff, 2), rouge: lumiere(0xff4a30, 2.6),
  };
}
