// Briques communes à l'hélicoptère et à l'hydravion : carènes, livrées découpées, peintures, vitrages, écrans de bord.
import * as THREE from 'three';
import { define } from './lighting.js';
import { clamp, lerp, smoothstep } from '../../src/util.js';

/** Interpolation de Catmull-Rom entre sections [z, demi-largeur, bas, haut, exposants]. */
export function dense(K, sub) {
  const out = [];
  for (let i = 0; i < K.length - 1; i++) {
    const a = K[Math.max(0, i - 1)], b = K[i], c = K[i + 1], d = K[Math.min(K.length - 1, i + 2)];
    for (let s = 0; s < sub; s++) { const t = s / sub; out.push(b.map((v, k) => k ? 0.5 * (2 * v + (c[k] - a[k]) * t + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t * t + (3 * v - a[k] - 3 * c[k] + d[k]) * t * t * t) : lerp(v, c[k], t))); }
  }
  out.push(K[K.length - 1]); return out;
}

/** Distance signée à un polygone arrondi (z, y), négative dedans. */
export function poly(P, r) { return (x, y) => { let d = 1e9, s = 1; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ex = P[j][0] - P[i][0], ey = P[j][1] - P[i][1], wx = x - P[i][0], wy = y - P[i][1], t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1), bx = wx - ex * t, by = wy - ey * t; d = Math.min(d, bx * bx + by * by); const a = y >= P[i][1], b = y < P[j][1], c = ex * wy > ey * wx; if ((a && b && c) || (!a && !b && !c)) s = -s; } return s * Math.sqrt(d) - r; }; }

function section(S, z) { for (let i = 0; i < S.length - 1; i++) if (z <= S[i][0] && z >= S[i + 1][0]) { const t = (S[i][0] - z) / (S[i][0] - S[i + 1][0] || 1); return S[i].map((v, k) => lerp(v, S[i + 1][k], t)); } return S[S.length - 1]; }
/** Livrée peinte point par point ; l'alpha découpe les vitrages. GLASS : [distance(z, y), x minimal (> 0,4 : vitre latérale) ou demi-montant]. */
export function livery(S, GLASS, paintAt, doors) {
  const W = 3072, H = 1536, c = document.createElement('canvas'), Z0 = S[S.length - 1][0], Z1 = S[0][0]; c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data;
  for (let px = 0; px < W; px++) {
    const z = Z0 + px / (W - 1) * (Z1 - Z0), s = section(S, z), mid = (s[2] + s[3]) / 2, hy = (s[3] - s[2]) / 2, seam = Math.abs(((z + 20) % 0.82) - 0.41) < 0.004, rz = ((z + 20) % 0.1) - 0.05;
    const panes = GLASS.filter(([, , a, b]) => z < a && z > b);
    for (let py = 0; py < H; py++) {
      const a = (1 - py / (H - 1)) * Math.PI * 2, sn = Math.sin(a), e = sn >= 0 ? s[4] : s[5], y = mid + hy * Math.sign(sn) * Math.pow(Math.abs(sn), 2 / e), x = s[1] * Math.pow(Math.abs(Math.cos(a)), 2 / e);
      let gl = 9; for (const [f, post] of panes) { if (post > 0.4 && x < post) continue; const v = post > 0.4 ? f(z, y) : Math.max(f(z, y), post - x); if (v < gl) gl = v; }
      const col = gl < 0.055 ? [20, 21, 23] : paintAt(x, y, z);
      let k = seam && z < 1.3 ? 0.72 : 1; if (Math.hypot(rz, ((y + 20) % 0.41) - 0.2) < 0.008 && z < 1.3) k = Math.min(k, 0.8);
      if (x > 0.4) for (const [z1, z0, y0, y1] of doors) if (Math.abs(Math.max(Math.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2, Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2)) < 0.008) k = 0.35;
      k *= 1 - (y < s[2] + 0.25 ? (s[2] + 0.25 - y) * 0.5 : 0);
      const i = (py * W + px) * 4; d[i] = col[0] * k; d[i + 1] = col[1] * k; d[i + 2] = col[2] * k; d[i + 3] = clamp(128 + gl * 7000, 0, 255);
    }
  }
  // couleur et découpe séparées : le canevas perdrait la couleur des pixels transparents
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 128) { d[i] = d[i + 1] = d[i + 2] = 20; }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), W, H); t.flipY = false; t.wrapT = THREE.RepeatWrapping; t.repeat.y = -1; t.offset.y = 1; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
export function label(text, w, h, fg, font = 'bold 190px Arial, sans-serif') { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 8, w * 0.96); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; }

/** Mélange qui n'altère pas l'alpha de l'image (marqueur des objets mobiles, voir pipeline.js). */
export function keepAlpha(m, additive = false) { return Object.assign(m, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); }
export const glassPane = () => keepAlpha(new THREE.MeshPhysicalMaterial({ color: 0x0a1216, roughness: 0.03, metalness: 0, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide }));

export function paints(mask) {
  const std = o => { const m = define(new THREE.MeshPhysicalMaterial(o), 'MASQUE', mask); m.userData.tile = 1; return m; };
  const X = {
    noir: std({ color: 0x111316, roughness: 0.55 }), gomme: std({ color: 0x0b0c0d, roughness: 0.9 }), metal: std({ color: 0xa4a8ac, metalness: 0.9, roughness: 0.28 }), acier: std({ color: 0x3c4146, metalness: 0.8, roughness: 0.42 }), chaud: std({ color: 0x5b4a40, metalness: 0.9, roughness: 0.4 }),
    siege: std({ color: 0x24303c, roughness: 0.92 }), cabine: std({ color: 0x2c3034, roughness: 0.85 }), sangle: std({ color: 0xb03a16, roughness: 0.8 }), cuir: std({ color: 0x5a3018, roughness: 0.6 }),
    lampe: std({ color: 0xffffff, emissive: 0xfff2d8, emissiveIntensity: 0.4 }), navR: std({ color: 0x500000, emissive: 0xff1408, emissiveIntensity: 0 }), navV: std({ color: 0x004010, emissive: 0x12ff50, emissiveIntensity: 0 }), navB: std({ color: 0x888888, emissive: 0xffffff, emissiveIntensity: 0 }), flash: std({ color: 0x600000, emissive: 0xff2010, emissiveIntensity: 0 }),
  };
  Object.defineProperty(X, 'vernis', { enumerable: false, value: color => std({ color, clearcoat: 1, clearcoatRoughness: 0.06, roughness: 0.42, metalness: 0.05 }) });
  return { std, X };
}

let glowT = null;
export function glow(group, color, x, y, z, s) {
  if (!glowT) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), k = g.createRadialGradient(32, 32, 0, 32, 32, 32); k.addColorStop(0, 'rgba(255,255,255,1)'); k.addColorStop(0.2, 'rgba(255,255,255,.35)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); glowT = new THREE.CanvasTexture(c); }
  const o = new THREE.Sprite(keepAlpha(new THREE.SpriteMaterial({ map: glowT, color, depthWrite: false }), true)); o.position.set(x, y, z); o.scale.setScalar(s); group.add(o); return o;
}

/** Écran de bord : canevas redessiné en vol. */
export function screenPanel(mask, w, h) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), define(new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1, roughness: 0.3 }), 'MASQUE', mask));
  return { mesh, tex, g: cv.getContext('2d') };
}
/** Horizon artificiel dans un disque. */
export function horizon(g, x, y, r, pitch, roll) {
  g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip(); g.translate(x, y); g.rotate(-roll); const o = pitch * r * 1.9;
  g.fillStyle = '#2f7fc9'; g.fillRect(-r * 2, -r * 4 - o, r * 4, r * 4); g.fillStyle = '#7a4e28'; g.fillRect(-r * 2, -o, r * 4, r * 4); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, r * 0.03); g.beginPath(); g.moveTo(-r * 2, -o); g.lineTo(r * 2, -o);
  for (let i = -3; i <= 3; i++) if (i) { const w = r * (i % 2 ? 0.16 : 0.3); g.moveTo(-w, -o + i * r * 0.166); g.lineTo(w, -o + i * r * 0.166); } g.stroke(); g.restore();
  g.strokeStyle = '#ffc62e'; g.lineWidth = Math.max(2, r * 0.07); g.beginPath(); g.moveTo(x - r * 0.62, y); g.lineTo(x - r * 0.22, y); g.moveTo(x + r * 0.22, y); g.lineTo(x + r * 0.62, y); g.moveTo(x - 1, y); g.lineTo(x + 1, y); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
}
