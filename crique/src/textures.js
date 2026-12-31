// Toutes les textures sont calculées par le GPU : couleur, normale (relief dans l'alpha) et occlusion / rugosité, sur des motifs périodiques.
import * as THREE from 'three';
import { rng } from '../../src/util.js';

let ANISO = 8;
export const setAniso = a => { ANISO = a; };

const LIB = `
  uint h1(uint x){ x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u; return x; }
  float rnd(vec2 p, float s){ return float(h1(uint(int(p.x)) + h1(uint(int(p.y)) + h1(uint(int(s)) + 17u)))) / 4294967295.0; }
  float vn(vec2 uv, float p, float s){ vec2 x = uv * p, i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    #define Q(a) rnd(mod(i + a, p), s)
    return mix(mix(Q(vec2(0, 0)), Q(vec2(1, 0)), f.x), mix(Q(vec2(0, 1)), Q(vec2(1, 1)), f.x), f.y); }
  float fb(vec2 uv, float p, int oct, float s){ float r = 0.0, a = 0.5, n = 0.0; for (int i = 0; i < oct; i++) { r += a * vn(uv, p, s + float(i)); n += a; a *= 0.5; p *= 2.0; } return r / n; }
  /** Voronoï périodique : distance au bord, identifiant, distance au centre. */
  vec3 cells(vec2 uv, float p, float s){ vec2 x = uv * p, i = floor(x); float d1 = 9.0, d2 = 9.0, id = 0.0;
    for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) { vec2 c = i + vec2(a, b), k = mod(c, p); float d = length(c + 0.15 + 0.7 * vec2(rnd(k, s), rnd(k, s + 31.0)) - x); if (d < d1) { d2 = d1; d1 = d; id = rnd(k, s + 77.0); } else if (d < d2) d2 = d; }
    return vec3(d2 - d1, id, d1); }
  float sat(float x){ return clamp(x, 0.0, 1.0); }`;
/** Chaque motif remplit c (couleur sRVB 0-255), h (relief 0-1) et r (rugosité). */
const MOTIFS = {
  sand: [2.4, `float n = fb(uv, 6.0, 5, 0.0), g = vn(uv, 512.0, 3.0), g2 = vn(uv, 230.0, 9.0), rip = sin((uv.y * 14.0 + fb(uv, 4.0, 3, 5.0) * 3.0) * 6.283) * 0.5 + 0.5; vec3 sh = cells(uv, 22.0, 4.0); float shell = step(0.93, sh.y) * smoothstep(0.17, 0.1, sh.z);
    c = mix(vec3(192, 164, 118), vec3(230, 208, 162), n) * (0.86 + g * 0.2 + g2 * 0.08); c = mix(c, vec3(238, 228, 212), shell); h = rip * 0.36 + n * 0.3 + g * 0.06 + shell * 0.25; r = 0.95;`],
  grass: [3.4, `float n = fb(uv, 5.0, 4, 0.0), b = fb(uv + vec2(0.0, n * 0.01), 110.0, 3, 9.0), dry = sat((fb(uv, 3.0, 4, 4.0) - 0.5) * 4.0), clover = smoothstep(0.62, 0.75, fb(uv, 12.0, 3, 21.0));
    c = mix(vec3(58, 92, 30), vec3(142, 132, 62), dry * 0.65); c = mix(c, vec3(48, 104, 40), clover * 0.6) * (0.5 + b * 0.85 + (n - 0.5) * 0.35); h = b * 0.8 + n * 0.2; r = 0.93;`],
  cobble: [7.0, `vec3 v = cells(uv + (vec2(fb(uv, 9.0, 3, 40.0), fb(uv, 9.0, 3, 50.0)) - 0.5) * 0.02, 14.0, 2.0); float st = sat(v.x * 4.2), dome = sqrt(st), pit = fb(uv, 90.0, 3, 0.0), w = fb(uv, 22.0, 4, 6.0), moss = smoothstep(0.52, 0.7, fb(uv, 5.0, 4, 12.0)) * (1.0 - sat(st * 1.8));
    vec3 b = mix(vec3(134, 126, 114), v.y > 0.5 ? vec3(172, 154, 130) : vec3(104, 110, 118), abs(v.y - 0.5) * 1.7) * (0.72 + pit * 0.3 + w * 0.32);
    c = mix(mix(vec3(70, 61, 48), vec3(66, 82, 34), moss), b, sat(st * 2.4)); h = dome * (0.82 + pit * 0.12 + v.y * 0.12); r = mix(0.95, 0.56 + pit * 0.2, st);`],
  rock: [8.0, `vec2 q = uv + (vec2(fb(uv, 4.0, 4, 0.0), fb(uv, 4.0, 4, 60.0)) - 0.5) * 0.28; vec3 v = cells(q, 6.0, 5.0), v2 = cells(q, 17.0, 8.0); float n = fb(uv, 8.0, 7, 3.0), li = smoothstep(0.58, 0.72, fb(uv, 7.0, 5, 33.0));
    c = mix(vec3(98, 92, 84), vec3(158, 147, 130), n) * (0.68 + v.y * 0.22 + sat(v.x * 6.0) * 0.16 + sat(v2.x * 7.0) * 0.1); c = mix(c, vec3(150, 148, 106), li * 0.4); h = n * 0.6 + sat(v.x * 3.0) * 0.3 + sat(v2.x * 4.0) * 0.1; r = 0.88;`],
  plaster: [2.0, `float n = fb(uv, 8.0, 6, 0.0), f = vn(uv, 256.0, 1.0), tr = fb(uv * vec2(1.0, 1.0), 26.0, 4, 14.0), dirt = sat((fb(vec2(uv.x, uv.y), 5.0, 5, 8.0) - 0.52) * 3.0), crack = smoothstep(0.012, 0.0, cells(uv + (n - 0.5) * 0.08, 4.0, 3.0).x) * smoothstep(0.5, 0.7, fb(uv, 3.0, 3, 90.0));
    c = vec3(243, 239, 231) * (0.88 + n * 0.15 - dirt * 0.12 - crack * 0.14); h = n * 0.4 + tr * 0.35 + f * 0.12 - crack * 0.18; r = 0.88 + dirt * 0.08;`],
  planks: [4.5, `float row = floor(uv.y * 8.0), f = uv.y * 8.0 - row, off = rnd(vec2(row, 3.0), 1.0), sx = uv.x * 2.0 + off, seg = mod(floor(sx), 2.0), gx = abs(fract(sx) - 0.5), wob = fb(vec2(uv.x + off, uv.y), 4.0, 4, row);
    vec2 kn = vec2((fract(sx) - 0.25 - 0.5 * rnd(vec2(row, seg), 9.0)) * 5.0, f - 0.5); float kd = length(kn), knot = smoothstep(0.2, 0.05, kd) * step(0.45, rnd(vec2(row, seg), 5.0)), ln = sin((f * 7.0 + wob * 6.0 + exp(-kd * kd * 9.0) * 1.6) * 6.283) * 0.5 + 0.5, fine = vn(vec2(uv.x, uv.y * 1.0), 512.0, 7.0) * 0.5 + fb(vec2(uv.x * 0.25, uv.y) * 4.0, 64.0, 2, 2.0) * 0.5;
    float gap = sat(min(f, 1.0 - f) * 16.0) * sat((0.5 - gx) * 90.0), nail = smoothstep(0.034, 0.02, length(vec2((0.5 - gx) * 2.0 - 0.06, abs(f - 0.5) * 0.5 - 0.14))), tone = 0.72 + rnd(vec2(row, seg), 11.0) * 0.45;
    c = mix(vec3(104, 72, 44), vec3(176, 137, 92), ln * 0.42 + fine * 0.58) * tone * (0.35 + gap * 0.65); c = mix(c, vec3(66, 40, 24), knot * 0.7); c = mix(c, vec3(60, 56, 52), nail); h = gap * 0.75 + ln * 0.07 + fine * 0.1 - knot * 0.05; r = 0.74 + fine * 0.16;`],
  tiles: [5.5, `float row = floor(uv.y * 10.0), f = uv.y * 10.0 - row, x = uv.x * 12.0 + mod(row, 2.0) * 0.5, col = mod(floor(x), 12.0), g = fract(x), cu = sin(g * 3.14159), tn = 0.68 + rnd(vec2(col, row), 2.0) * 0.5, n = fb(uv, 40.0, 4, 1.0), moss = sat((fb(uv, 6.0, 5, 6.0) - 0.58) * 5.0) * sat(1.3 - f), lip = smoothstep(0.0, 0.1, f);
    c = mix(vec3(182, 86, 54), vec3(150, 74, 60), rnd(vec2(col, row), 8.0)) * tn * (0.42 + f * 0.5 + n * 0.25) * (0.55 + 0.45 * sat(cu * 2.2)); c = mix(c, vec3(96, 106, 58), moss * 0.65); h = pow(cu, 0.6) * 0.55 + f * 0.42 * lip + n * 0.06; r = 0.68 + n * 0.2 + moss * 0.1;`],
  stone: [6.5, `float row = floor(uv.y * 6.0), x = uv.x * 4.0 + rnd(vec2(row, 1.0), 4.0), col = mod(floor(x), 4.0), n = fb(uv, 24.0, 5, 2.0), w = fb(uv, 10.0, 4, 20.0) - 0.5; vec2 q = vec2(min(fract(x), 1.0 - fract(x)) * 1.5, min(fract(uv.y * 6.0), 1.0 - fract(uv.y * 6.0))); float d = min(q.x, q.y) - length(max(0.12 - q, 0.0)) * 0.4 + w * 0.07, m = sat((d - 0.02) * 9.0);
    float id = rnd(vec2(col, row), 6.0); c = mix(vec3(178, 170, 152), mix(vec3(152, 141, 122), vec3(136, 136, 134), step(0.6, id)) * (0.66 + id * 0.5 + (n - 0.5) * 0.7), m); h = sqrt(m) * 0.7 + n * 0.3; r = 0.9;`],
  bark: [7.0, `float n = fb(uv, 8.0, 5, 4.0), r1 = abs(sin((uv.x * 9.0 + n * 1.6) * 3.14159)), cr = smoothstep(0.06, 0.0, abs(fract(uv.y * 7.0 + n * 2.0) - 0.5)) * 0.4, m = smoothstep(0.55, 0.75, fb(uv, 4.0, 4, 30.0));
    c = mix(vec3(108, 84, 62), vec3(92, 100, 60), m * 0.5) * (0.35 + r1 * 0.7 + (n - 0.5) * 0.5 - cr * 0.3); h = r1 * 0.7 + n * 0.3 - cr * 0.3; r = 0.95;`],
  cloth: [1.6, `float w = sin(uv.x * 804.25) * sin(uv.y * 804.25) * 0.5 + 0.5, s = step(fract(uv.x * 8.0), 0.5), n = fb(uv, 6.0, 5, 0.0); c = vec3(245, 242, 236) * mix(0.7, 1.0, s) * (0.84 + w * 0.08 + n * 0.12); h = w * 0.16 + n * 0.6; r = 0.88;`],
};

export async function makeTextures(S, renderer) {
  const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', out = {}, scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), plane = new THREE.PlaneGeometry(2, 2);
  const target = (size, o) => new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: ANISO, ...o });
  const quad = (fragmentShader, uniforms) => { const q = new THREE.Mesh(plane, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false })); q.frustumCulled = false; scene.add(q); return q; };
  const jobs = Object.entries(MOTIFS).map(([name, [strength, code]]) => ({ name, strength, q: quad(`varying vec2 vUv; uniform float uMode; ${LIB} void main(){ vec3 c; float h, r; vec2 uv = vUv; ${code}
    gl_FragColor = uMode < 0.5 ? vec4(pow(clamp(c / 255.0, 0.0, 1.0), vec3(2.2)), 1.0) : vec4(h, r, 0.0, 1.0); }`, { uMode: { value: 0 } }) }));
  const u = { tH: { value: null }, uK: { value: 1 }, uT: { value: 1 } };
  const nq = quad('varying vec2 vUv; uniform sampler2D tH; uniform float uK, uT; float H(float x, float y){ return texture2D(tH, vUv + vec2(x, y) * uT).r; } void main(){ gl_FragColor = vec4(normalize(vec3((H(-1., 0.) - H(1., 0.)) * uK, (H(0., -1.) - H(0., 1.)) * uK, 1.0)) * 0.5 + 0.5, clamp(H(0., 0.), 0.0, 1.0)); }', u);
  const rq = quad('varying vec2 vUv; uniform sampler2D tH; uniform float uT; void main(){ vec2 a = texture2D(tH, vUv).rg; float s = 0.0; for (int i = 0; i < 16; i++) { float t = float(i) * 2.4, r = 3.0 + float(i) * 1.6; s += max(0.0, texture2D(tH, vUv + vec2(cos(t), sin(t)) * r * uT).r - a.x); } gl_FragColor = vec4(clamp(1.0 - s / 16.0 * 2.6, 0.0, 1.0), clamp(a.y, 0.0, 1.0), 0.0, 1.0); }', u);
  const draw = (q, rt) => { for (const o of scene.children) o.visible = o === q; renderer.setRenderTarget(rt); renderer.render(scene, cam); };
  const any = target(4); renderer.setRenderTarget(any); await renderer.compileAsync(scene, cam); any.dispose();
  for (const { name, strength, q } of jobs) {
    const size = ['plaster', 'bark', 'cloth'].includes(name) ? S >> 1 : S, map = target(size, { colorSpace: THREE.SRGBColorSpace }), nor = target(size), rough = target(size), high = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    q.material.uniforms.uMode.value = 0; draw(q, map); q.material.uniforms.uMode.value = 1; draw(q, high);
    u.tH.value = high.texture; u.uK.value = strength * size / 512; u.uT.value = 1 / size; draw(nq, nor); draw(rq, rough);
    high.dispose(); q.material.dispose(); out[name] = { map: map.texture, nor: nor.texture, rough: rough.texture };
  }
  nq.material.dispose(); rq.material.dispose(); plane.dispose(); renderer.setRenderTarget(null);
  return out;
}

/** Atlas de feuillage dessiné feuille par feuille. kind: leaf | pine | flower */
export function leafTexture(kind, seed) {
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const g = c.getContext('2d'), r = rng(seed); g.scale(2, 2);
  const leaf = (x, y, a, len, w, fill) => {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = fill; g.beginPath(); g.moveTo(0, 0);
    g.quadraticCurveTo(len * 0.45, -w, len, 0); g.quadraticCurveTo(len * 0.45, w, 0, 0); g.fill();
    g.strokeStyle = 'rgba(230,240,170,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.85, 0); g.stroke(); g.restore();
  };
  if (kind === 'branche') {                       // rameau de conifère : tige, ramilles et aiguilles
    const twig = (x0, y0, a, len, depth) => {
      const n = len / 4;
      for (let i = 0; i < n; i++) {
        const t = i / n, x = x0 + Math.cos(a) * len * t, y = y0 + Math.sin(a) * len * t, l = (depth ? 25 : 30) * (1 - t * 0.55);
        for (const s of [-1, 1]) { const b = a + s * (0.7 + r() * 0.5); g.strokeStyle = `hsl(${92 + r() * 38},${32 + r() * 22}%,${15 + r() * 20 + t * 9}%)`; g.lineWidth = 2.1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); g.stroke(); }
      }
      g.strokeStyle = '#4a3523'; g.lineWidth = depth ? 2.5 : 6; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(a) * len, y0 + Math.sin(a) * len); g.stroke();
    };
    for (let i = 0; i < 13; i++) { const t = i / 13, y = 478 - t * 420; for (const s of [-1, 1]) twig(256, y, -Math.PI / 2 + s * (0.95 - t * 0.25), (205 - t * 140) * (0.85 + r() * 0.25), 1); }
    twig(256, 508, -Math.PI / 2, 470, 0);
  } else {
    for (let i = 0; i < 420; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * 205;
      leaf(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, r() * 6.283, 34 + r() * 22, 12 + r() * 7, `hsl(${75 + r() * 45},${38 + r() * 24}%,${18 + r() * 26}%)`);
    }
    if (kind === 'flower') for (let i = 0; i < 60; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * 180, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d;
      const hue = [345, 25, 48, 285, 0][seed % 5];
      for (let k = 0; k < 5; k++) leaf(x, y, k * 1.2566, 22, 11, `hsl(${hue},${hue ? 78 : 0}%,${hue ? 62 : 92}%)`);
      g.fillStyle = '#f2c53d'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    }
  }
  // sous les feuilles, la couleur s'étend sans opacité : pas de liseré sombre aux bords
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
  return t;
}

export function signTexture(text, bg = '#1d3f5c', fg = '#f6ecd2') {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 224;
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 1024, 224);
  g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(16, 16, 992, 192);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 104px Georgia, serif';
  g.fillText(text, 512, 118, 940);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
  return t;
}

export function makeMaterials(T) {
  const M = {};
  const std = (name, o, tile = 1) => { const m = new THREE.MeshStandardMaterial(o); m.name = name; m.userData.tile = tile; M[name] = m; return m; };
  const tex = (name, t, tile, color = 0xffffff, o = {}) => std(name, { map: t.map, normalMap: t.nor, roughnessMap: t.rough, aoMap: t.rough, roughness: 1, color, ...o }, tile);
  for (const [n, c] of Object.entries({ Creme: 0xf1dfb8, Rose: 0xe3a794, Bleu: 0x93b7c9, Ocre: 0xdfa650, Menthe: 0xa9c9ae, Blanc: 0xf4f1ea, Corail: 0xd5755c, Lavande: 0xb7a8c8 }))
    tex('mur' + n, T.plaster, 3, c);
  tex('tuile', T.tiles, 2.6); tex('ardoise', T.tiles, 2.4, 0x6d86a0);
  tex('pierre', T.stone, 2.4); tex('roc', T.rock, 3, 0xd8d0c4, { flatShading: true });
  tex('bois', T.planks, 2); tex('boisClair', T.planks, 1.6, 0xffe2b4); tex('boisSombre', T.planks, 1.6, 0x8a6a52);
  tex('ecorce', T.bark, 1); tex('pave', T.cobble, 3);
  for (const [n, c] of Object.entries({ Rouge: 0xc2463a, Bleu: 0x2f6690, Vert: 0x3f7d5c, Jaune: 0xe2ad33 }))
    tex('toile' + n, T.cloth, 1.6, c, { side: THREE.DoubleSide });
  tex('toileBlanche', T.cloth, 2, 0xffffff, { side: THREE.DoubleSide });
  const flat = (n, color, o = {}) => std(n, { color, roughness: 0.6, ...o });
  flat('blanc', 0xede9e0); flat('noir', 0x1d2023); flat('rouge', 0xb3322a, { roughness: 0.4 }); flat('bleu', 0x21557d, { roughness: 0.4 });
  flat('vert', 0x3c6b4c); flat('jaune', 0xe5ac25); flat('orange', 0xe0682a, { roughness: 0.4 });
  flat('metal', 0x8b9095, { metalness: 0.85, roughness: 0.35 }); flat('fer', 0x33373b, { metalness: 0.7, roughness: 0.5 });
  flat('laiton', 0xc89a45, { metalness: 0.9, roughness: 0.3 }); flat('corde', 0xb9a06f, { roughness: 0.95 });
  flat('terre', 0xa9603f, { roughness: 0.9 }); flat('vitre', 0x22323f, { metalness: 0.85, roughness: 0.06 });
  interior(flat('fenetre', 0x20262c, { metalness: 0.3, roughness: 0.08 }), 0.72); interior(M.vitre, 0.3);
  flat('lampe', 0xfff0d0, { emissive: 0xffc977, emissiveIntensity: 0.2 });
  flat('ampoule', 0xffe2b0, { emissive: 0xffb050, emissiveIntensity: 0.2 });
  flat('beton', 0x9a9a94, { roughness: 0.9 }); flat('balise', 0x2a3a2a, { emissive: 0x40ff70, emissiveIntensity: 1.5 });
  flat('eau', 0x4d93a3, { roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.75 });
  flat('fruitRouge', 0xc8321f, { roughness: 0.35 }); flat('fruitOrange', 0xee8a14, { roughness: 0.4 }); flat('fruitVert', 0x86a82c, { roughness: 0.4 });
  flat('poisson', 0x9fb4bd, { metalness: 0.7, roughness: 0.3 }); flat('pain', 0xc18a45, { roughness: 0.85 });
  // noms attendus par les murs et toits de src/geom.js
  Object.assign(M, { trim: M.blanc, trimDark: M.boisSombre, glass: M.vitre, door: M.bleu });
  return M;
}

/** Fausses pièces derrière les vitres : on suit le rayon dans une boîte (murs, sol, plafond, rideaux). Une partie `p` est éclairée la nuit. */
function interior(m, p) {
  m.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 vWp, vWn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(position, 1.0)).xyz; vWn = normalize(mat3(modelMatrix) * normal);');
    s.fragmentShader = 'varying vec3 vWp, vWn;\nfloat hr(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `
      { vec3 n = normalize(vWn); if (abs(n.y) < 0.5) {
        vec3 t = normalize(cross(vec3(0.0, 1.0, 0.0), n)), v = normalize(vWp - cameraPosition), size = vec3(3.1, 2.8, 3.4);
        vec3 q = vec3(dot(vWp, t), vWp.y - 2.0, 0.0), d = vec3(dot(v, t), v.y, max(-dot(v, n), 0.02)), cell = floor(vec3(q.xy / size.xy, dot(vWp, n) * 0.2)); q.xy -= cell.xy * size.xy;
        vec3 k = vec3(((d.x > 0.0 ? size.x : 0.0) - q.x) / d.x, ((d.y > 0.0 ? size.y : 0.0) - q.y) / d.y, size.z / d.z); float w = min(k.x, min(k.y, k.z)); vec3 h = q + d * w; float r = hr(cell), r2 = hr(cell + 5.0);
        vec3 wall = mix(vec3(0.62, 0.46, 0.3), mix(vec3(0.35, 0.45, 0.5), vec3(0.6, 0.35, 0.3), r2), r), c = wall;
        if (w == k.y) c = d.y > 0.0 ? vec3(0.75) : vec3(0.32, 0.2, 0.11) * (0.8 + 0.2 * step(0.5, fract(h.x * 3.0)));
        else if (w == k.z) { vec2 f = abs(h.xy - vec2(size.x * (0.3 + 0.4 * r2), 1.6)) - vec2(0.42, 0.3); if (max(f.x, f.y) < 0.0) c = max(f.x, f.y) > -0.05 ? vec3(0.25, 0.14, 0.06) : mix(vec3(0.2, 0.45, 0.55), vec3(0.8, 0.6, 0.3), h.y - 1.3); if (h.y < 0.95 && h.x > size.x * 0.45) c = vec3(0.26, 0.15, 0.08); }
        vec3 lp = vec3(size.x * 0.5, 2.25, 1.6), l = lp - h; float on = step(1.0 - ${p.toFixed(2)}, r) * gNight; vec3 warm = mix(vec3(1.0, 0.6, 0.27), vec3(1.0, 0.78, 0.5), r2);
        vec3 e = c * warm * (2.6 / (0.6 + dot(l, l))) * on; vec3 o = q - lp; float b = dot(o, d); e += warm * smoothstep(0.17, 0.13, sqrt(max(dot(o, o) - b * b, 0.0))) * on * 4.0;
        e += c * (1.0 - gNight) * 0.3 * exp(-h.z * 0.7);
        float cur = smoothstep(0.24, 0.2, abs(fract(dot(vWp, t) * 0.62 + r) - 0.5) * 0.5 + 0.02) ; vec3 rid = mix(vec3(0.8, 0.74, 0.62), vec3(0.6, 0.25, 0.2), step(0.6, r2)) * (0.75 + 0.25 * sin(dot(vWp, t) * 55.0)); e = mix(rid * warm * (on * 0.55) + rid * (1.0 - gNight) * 0.12, e, cur);
        totalEmissiveRadiance += e; diffuseColor.rgb *= 0.25; } }`);
  };
  m.customProgramCacheKey = () => 'interieur' + p;
}

export function signMat(M, text, bg, fg) {
  const m = new THREE.MeshStandardMaterial({ map: signTexture(text, bg, fg), roughness: 0.7 });
  m.name = 'panneau ' + text; m.userData.keepUV = true; m.userData.tile = 1; return m;
}
