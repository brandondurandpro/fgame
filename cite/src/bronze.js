// Matières de l'intérieur : bronze patiné, laiton, dalles, panneaux ajourés, grilles et cristal. Tout est peint par code.
import * as THREE from 'three';
import { rng } from '../../src/util.js';
import { atelier } from './matieres.js';

const toile = (w, h, peindre, aniso) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; peindre(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
  return t;
};

export function creerBronzes(aniso) {
  const r = rng(77);
  const peint = (base, dessin) => {
    const p = atelier(base); dessin(p);
    const jeu = p.finir(aniso);
    return new THREE.MeshStandardMaterial({ ...jeu, roughness: 1, metalness: 1, emissive: 0xffffff, emissiveIntensity: 1.3 });
  };
  /** Taches de patine : vert-de-gris et noircissures. */
  const patine = (p, n, teintes) => { for (let i = 0; i < n; i++) { const x = r() * 512, y = r() * 512, w = 4 + r() ** 2 * 60; p.voile(x, y, w, w * (0.4 + r() * 2), teintes[r() * teintes.length | 0]); } };
  const grise = (v, e = 10) => { const k = v + (r() - 0.5) * e; return `rgb(${k * 1.22 | 0},${k * 0.88 | 0},${k * 0.6 | 0})`; };

  // murs : plaques de 2 x 3 m, filets de laiton, rivets et quelques fentes allumées (tuile de 6 m)
  const mur = peint({ c: '#4a3524', h: 150, r: 0.46, m: 0.72 }, p => {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      const x = i * 171, y = j * 256;
      p.plaque(x, y, 171, 256, { c: grise(58), r: 0.42 + r() * 0.16, m: 0.75, joint: '#17100a' }, 4);
      p.rect(x + 22, y + 26, 127, 204, { c: grise(46), h: 120 });
      p.rect(x + 22, y + 26, 127, 5, { c: '#9a7a46', h: 210, r: 0.3, m: 0.9 }); p.rect(x + 22, y + 225, 127, 5, { c: '#9a7a46', h: 210, r: 0.3, m: 0.9 });
      for (const [u, v] of [[12, 12], [159, 12], [12, 244], [159, 244]]) p.rond(x + u, y + v, 4, { c: '#b59257', h: 230, r: 0.3, m: 0.9 });
      if (r() < 0.6) for (let s = 0; s < 3; s++) p.rect(x + 66 + s * 16, y + 70, 7, 92, { c: '#1b1008', h: 60, e: '#7a4310' });
      else for (let s = 0; s < 7; s++) p.rect(x + 46, y + 66 + s * 18, 80, 7, { c: '#241609', h: 70 });
    }
    patine(p, 130, ['rgba(70,120,100,.16)', 'rgba(10,6,3,.22)', 'rgba(190,140,80,.07)']);
  });
  // sol : grandes dalles de 2 m jointées de laiton (tuile de 4 m)
  const dalles = peint({ c: '#34281e', h: 160, r: 0.3, m: 0.5 }, p => {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      p.plaque(i * 256, j * 256, 256, 256, { c: grise(50, 12), r: 0.34 + r() * 0.14, m: 0.5, joint: '#100b07' }, 4);
      p.rect(i * 256 + 16, j * 256 + 16, 224, 2, { c: '#7d6138', m: 0.9, r: 0.25 }); p.rect(i * 256 + 16, j * 256 + 238, 224, 2, { c: '#7d6138', m: 0.9, r: 0.25 });
    }
    patine(p, 220, ['rgba(8,5,3,.14)', 'rgba(150,110,70,.06)', 'rgba(60,90,80,.07)']);
  });
  // plafond : caissons sombres (tuile de 5 m)
  const plafond = peint({ c: '#241a12', h: 170, r: 0.55, m: 0.6 }, p => {
    p.rect(30, 30, 452, 452, { c: '#1a120c', h: 90 }); p.rect(70, 70, 372, 372, { c: '#2a1e14', h: 130 }); p.rect(150, 150, 212, 212, { c: '#140e09', h: 60 });
    p.rect(232, 232, 48, 48, { c: '#5a3a18', h: 100, e: '#6e4010' });
    for (let k = 0; k < 4; k++) { p.rect(k * 128 + 60, 6, 8, 18, { c: '#8a6a3a', h: 220 }); p.rect(6, k * 128 + 60, 18, 8, { c: '#8a6a3a', h: 220 }); }
    patine(p, 90, ['rgba(8,5,3,.2)', 'rgba(70,110,95,.1)']);
  });

  const uni = (color, roughness, metalness, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });
  const lumiere = (couleur, i) => new THREE.MeshStandardMaterial({ color: 0x120a04, emissive: couleur, emissiveIntensity: i });
  const image = (t, i, o = {}) => new THREE.MeshStandardMaterial({ color: 0x2a1c10, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: i, roughness: 0.5, metalness: 0.3, ...o });

  // panneau ajouré rétroéclairé : une résille d'écailles et de gouttes, motif marin
  const ajoure = image(toile(256, 512, (g, w, h) => {
    const fond = g.createRadialGradient(w / 2, h * 0.55, 10, w / 2, h * 0.5, h * 0.65);
    fond.addColorStop(0, '#ffd9a0'); fond.addColorStop(0.55, '#c87a2c'); fond.addColorStop(1, '#46240c'); g.fillStyle = fond; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#1a0f07'; g.fillStyle = '#1a0f07';
    for (let j = 0; j < 13; j++) for (let i = -1; i < 5; i++) {
      const x = i * 64 + (j % 2) * 32 + 32, y = j * 42;
      g.lineWidth = 7; g.beginPath(); g.arc(x, y, 32, 0, Math.PI); g.stroke();
      g.lineWidth = 3; g.beginPath(); g.arc(x, y, 20, 0.15, Math.PI - 0.15); g.stroke();
      g.beginPath(); g.moveTo(x, y + 20); g.quadraticCurveTo(x + 7, y + 33, x, y + 38); g.quadraticCurveTo(x - 7, y + 33, x, y + 20); g.fill();
    }
    g.lineWidth = 22; g.strokeRect(0, 0, w, h); g.fillRect(w / 2 - 5, 0, 10, h);
    for (const y of [h / 3, h * 2 / 3]) g.fillRect(0, y - 5, w, 10);
  }, aniso), 1.15);
  // grille inclinée : lames devant une lueur
  const grille = image(toile(256, 128, (g, w, h) => {
    const d = g.createLinearGradient(0, 0, 0, h); d.addColorStop(0, '#5a2e0c'); d.addColorStop(0.5, '#ffc061'); d.addColorStop(1, '#7a3e10'); g.fillStyle = d; g.fillRect(0, 0, w, h);
    g.fillStyle = '#150c06'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 7, h);
    for (const y of [0, h - 12]) g.fillRect(0, y, w, 12); g.fillRect(0, h / 2 - 3, w, 6);
  }, aniso), 1.4);
  // cristal : cellules blanches hexagonales
  const cristal = image(toile(512, 512, (g, w, h) => {
    g.fillStyle = '#1c2a33'; g.fillRect(0, 0, w, h);
    const R = 512 / 24 / Math.sqrt(3) * 2;
    for (let j = -1; j < 18; j++) for (let i = -1; i < 14; i++) {
      const x = (i + (j % 2) * 0.5) * R * Math.sqrt(3), y = j * R * 1.5, v = r();
      g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + Math.PI / 6; g.lineTo(x + Math.cos(a) * R * 0.84, y + Math.sin(a) * R * 0.84); }
      g.fillStyle = v < 0.12 ? '#3d5866' : `hsl(${190 + r() * 20},${20 + r() * 35}%,${66 + r() * 32}%)`; g.fill();
    }
  }, aniso), 0.95, { color: 0x101820, roughness: 0.15, metalness: 0.1 });
  // tube d'ambre : segments lumineux
  const tube = image(toile(128, 512, (g, w, h) => {
    for (let y = 0; y < h; y += 64) { const d = g.createLinearGradient(0, y, 0, y + 64); d.addColorStop(0, '#6a2c04'); d.addColorStop(0.5, '#ffb347'); d.addColorStop(1, '#8a3c06'); g.fillStyle = d; g.fillRect(0, y, w, 64); }
    g.fillStyle = 'rgba(255,236,190,.5)'; for (let i = 0; i < 40; i++) g.fillRect(r() * w, r() * h, 2, 10 + r() * 40);
    g.fillStyle = '#241206'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 3, h);
  }, aniso), 1.25, { roughness: 0.2 });

  return {
    mur, dalles, plafond, ajoure, grille, cristal, tube,
    laiton: uni(0xb18d50, 0.34, 0.85), bronze: uni(0x5a4028, 0.42, 0.8), noir: uni(0x150e09, 0.5, 0.6), bois: uni(0x6e3a1a, 0.34, 0.05),
    ambre: lumiere(0xffa038, 1.9), blanc: lumiere(0xfff0d4, 1.7), eau: lumiere(0x58d6d0, 1.2),
  };
}
