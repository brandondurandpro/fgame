import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { rng } from './util.js';

const texLoader = new THREE.TextureLoader();
const gltfLoader = new GLTFLoader();
let anisotropy = 8;
export const HD = { on: false, ultra: false };
const GROUND_4K = ['leafy_grass', 'coast_sand_01', 'asphalt_02', 'forest_ground_04', 'brown_mud_03'];
export function setAnisotropy(a) { anisotropy = a; }

function finishTex(t, srgb) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export async function loadTex(url, srgb = false) { return finishTex(await texLoader.loadAsync(url), srgb); }

export async function loadPBR(name) {
  // colour is what the eye reads; relief and roughness only go up in ultra, to save video memory
  const dir = map => `assets/${HD.ultra && GROUND_4K.includes(name) ? 'uhd/' : HD.ultra || (HD.on && map === 'diff') ? 'hd/' : ''}textures/${name}/`;
  const [map, nor, arm] = await Promise.all([loadTex(dir('diff') + 'diff.jpg', true), loadTex(dir('nor') + 'nor.jpg'), loadTex(dir('arm') + 'arm.jpg')]);
  return { map, nor, arm };
}

// ---------------------------------------------------------------- canvas helpers
export function canvasTex(w, h, draw, { srgb = true, repeat = true, scale = 1 } = {}) {
  const c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale;
  const ctx = c.getContext('2d'); ctx.scale(scale, scale);
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  finishTex(t, srgb);
  if (!repeat) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function textTex(lines, { w = 1024, h = 256, bg = '#0b2c5f', fg = '#ffffff', size = 90, border = true, font = 'Arial' } = {}) {
  return canvasTex(w, h, g => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    if (border && bg) { g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lh = h / (lines.length + 0.5);
    lines.forEach((s, i) => {
      let px = Math.min(size, lh * 0.95);
      g.font = `bold ${px}px ${font}`;
      const tw = g.measureText(s).width;
      if (tw > w * 0.92) g.font = `bold ${px * w * 0.92 / tw}px ${font}`;
      g.fillText(s, w / 2, lh * (i + 0.75));
    });
  }, { repeat: false, scale: HD.on ? 2 : 1 });
}

/** Horizontal lap siding: colour and normal map; tile = 1.44 m (8 boards). */
function siding() {
  const r = rng(5), N = 512, board = 64;
  const map = canvasTex(N, N, g => {
    g.fillStyle = '#e8e8e6'; g.fillRect(0, 0, N, N);
    for (let y = 0; y < N; y += board) {
      const v = 222 + r() * 18 | 0;
      g.fillStyle = `rgb(${v},${v},${v - 2})`; g.fillRect(0, y, N, board);
      const gr = g.createLinearGradient(0, y, 0, y + board);
      gr.addColorStop(0, 'rgba(0,0,0,.32)'); gr.addColorStop(0.14, 'rgba(0,0,0,0)');
      gr.addColorStop(1, 'rgba(255,255,255,.08)');
      g.fillStyle = gr; g.fillRect(0, y, N, board);
    }
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(70,62,48,${r() * 0.07})`; g.fillRect(r() * N, r() * N, 1 + r() * 14, 1); }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(80,70,55,${r() * 0.06})`; g.fillRect(r() * N, r() * N, 2 + r() * 3, 20 + r() * 80); }
  });
  const nor = canvasTex(4, N, g => {
    for (let y = 0; y < N; y++) {
      const f = (y % board) / board;           // 0 at top of each board
      const ny = f > 0.9 ? -0.75 : 0.16;       // canvas y is down, GL normal y is up
      const nz = Math.sqrt(1 - ny * ny);
      g.fillStyle = `rgb(128,${(ny * 0.5 + 0.5) * 255 | 0},${(nz * 0.5 + 0.5) * 255 | 0})`; g.fillRect(0, y, 4, 1);
    }
  }, { srgb: false });
  return { map, nor };
}

async function loadImg(url) { const i = new Image(); i.src = url; await i.decode(); return i; }

/** Combine a diffuse atlas and a separate alpha mask into an RGBA canvas. */
async function cutout(diffUrl, alphaUrl) {
  const [d, a] = await Promise.all([loadImg(diffUrl), loadImg(alphaUrl)]);
  const c = document.createElement('canvas'); c.width = d.width; c.height = d.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(a, 0, 0, c.width, c.height);
  const mask = g.getImageData(0, 0, c.width, c.height);
  g.clearRect(0, 0, c.width, c.height); g.drawImage(d, 0, 0);
  const img = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < img.data.length; i += 4) img.data[i + 3] = mask.data[i];
  g.putImageData(img, 0, 0);
  return c;
}

/** Fill the RGB of transparent texels with foliage colour so mipmaps don't darken edges. */
function bleed(canvas, rgb) {
  const g = canvas.getContext('2d');
  const img = g.getImageData(0, 0, canvas.width, canvas.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 40) { d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; }
  }
  const tex = new THREE.DataTexture(new Uint8Array(d), canvas.width, canvas.height, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4; tex.needsUpdate = true;
  return tex;
}

async function foliage() {
  const pine = await cutout('assets/foliage/pine_tree_01_twig_diff.jpg', 'assets/foliage/pine_tree_01_twig_alpha.png');
  const leaf = await cutout('assets/foliage/tree_small_02_leaves_diff.jpg', 'assets/foliage/tree_small_02_leaves_alpha.png');
  const r = rng(17);
  const card = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 512; draw(c.getContext('2d', { willReadFrequently: true })); return c; };

  // Pine bough: stem along the card with many real twig scans. Base at canvas top (v = 0).
  const pineCard = card(g => {
    const twigs = [[40, 45, 180, 410, -Math.PI / 2], [665, 350, 295, 180, 0]]; // sx,sy,sw,sh,rotation so tip points +x
    g.strokeStyle = '#4a3c2c'; g.lineWidth = 9; g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 400); g.stroke();
    for (let i = 0; i < 46; i++) {
      const t = i / 46;
      const y = 20 + t * 370 + r() * 20;
      const side = i % 2 ? 1 : -1;
      const ang = Math.PI / 2 - side * (0.55 + r() * 0.75);   // canvas angle, pointing down/outward
      const len = 210 - t * 90 + r() * 40;
      const k = twigs[i % 2];
      g.save(); g.translate(256 + side * r() * 14, y); g.rotate(ang);
      if (i % 2 === 0) { g.rotate(Math.PI / 2); g.drawImage(pine, k[0], k[1], k[2], k[3], -len * 0.26, -len, len * 0.52, len); }
      else g.drawImage(pine, k[0], k[1], k[2], k[3], 0, -len * 0.3, len, len * 0.6);
      g.restore();
    }
    for (let i = 0; i < 4; i++) {
      g.save(); g.translate(256, 370); g.rotate(Math.PI + (i - 1.5) * 0.35);
      g.drawImage(pine, 40, 45, 180, 410, -36, -140, 72, 140); g.restore();
    }
  });

  const leaves = [[30, 195, 155, 95], [250, 425, 165, 90], [270, 545, 160, 90], [575, 158, 120, 85], [725, 175, 122, 115], [62, 330, 150, 92], [580, 440, 125, 80]];
  const leafCard = card(g => {
    g.strokeStyle = '#4d4030';
    for (let i = 0; i < 9; i++) { g.lineWidth = 4; g.beginPath(); g.moveTo(256, 256); g.lineTo(256 + Math.cos(i * 0.7) * 180, 256 + Math.sin(i * 0.7) * 180); g.stroke(); }
    for (let i = 0; i < 230; i++) {
      const k = leaves[i % leaves.length];
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 215;
      const s = 0.38 + r() * 0.2;
      g.save(); g.translate(256 + Math.cos(a) * d, 256 + Math.sin(a) * d); g.rotate(r() * 6.283);
      g.filter = `brightness(${0.75 + r() * 0.5})`;
      g.drawImage(leaf, k[0], k[1], k[2], k[3], -k[2] * s / 2, -k[3] * s / 2, k[2] * s, k[3] * s);
      g.restore();
    }
  });

  // Reed / cord-grass clump drawn blade by blade.
  const reedCard = card(g => {
    for (let i = 0; i < 170; i++) {
      const x = 256 + (r() - 0.5) * 190, h = 190 + r() * 310, lean = (r() - 0.5) * 210;
      const l = 30 + r() * 26;
      g.strokeStyle = `hsl(${40 + r() * 40},${30 + r() * 22}%,${l}%)`; g.lineWidth = 2 + r() * 3.5;
      g.beginPath(); g.moveTo(x, 512); g.quadraticCurveTo(x + lean * 0.15, 512 - h * 0.65, x + lean, 512 - h); g.stroke();
    }
  });

  return {
    pine: bleed(pineCard, [62, 74, 46]),
    leaf: bleed(leafCard, [72, 92, 52]),
    reed: bleed(reedCard, [128, 122, 72]),
  };
}

// ---------------------------------------------------------------- material library
export async function createMaterials() {
  const names = ['red_brick_03', 'painted_plaster_wall', 'grey_roof_01', 'roof_09', 'corrugated_iron_02',
    'concrete_wall_008', 'weathered_planks', 'gravel_concrete_03', 'asphalt_02', 'rock_face_03'];
  const list = await Promise.all(names.map(loadPBR));
  const T = Object.fromEntries(names.map((n, i) => [n, list[i]]));
  const sd = siding();

  const M = {};
  const pbr = (key, tex, tile, o = {}) => {
    const { plain, ...rest } = o;
    const m = new THREE.MeshStandardMaterial({
      map: plain ? null : tex.map, normalMap: tex.nor, roughnessMap: tex.arm, aoMap: tex.arm,
      roughness: 1, metalness: 0, ...rest,
    });
    m.userData.tile = tile; m.name = key; M[key] = m; return m;
  };
  const flat = (key, color, o = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0, ...o });
    m.userData.tile = 1; m.name = key; M[key] = m; return m;
  };

  const slabs = canvasTex(1024, 1024, (g, W) => {
    const r = rng(21);
    g.fillStyle = '#a5a49d'; g.fillRect(0, 0, W, W);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,250,240' : '60,58,52'},${r() * 0.09})`; g.fillRect(i * W / 4, j * W / 4, W / 4, W / 4); }
    for (let i = 0; i < 26000; i++) { const v = r() < 0.5 ? 40 : 235; g.fillStyle = `rgba(${v},${v},${v},${r() * 0.18})`; g.fillRect(r() * W, r() * W, 1 + r() * 2.5, 1 + r() * 2.5); }
    for (let i = 0; i < 90; i++) {
      const x = r() * W, y = r() * W, rad = 6 + r() * r() * 70, gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, `rgba(45,40,32,${0.05 + r() * 0.14})`); gr.addColorStop(1, 'rgba(45,40,32,0)');
      g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    g.strokeStyle = 'rgba(48,46,42,.75)'; g.lineWidth = 1.6;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * W / 4, 0); g.lineTo(i * W / 4, W); g.moveTo(0, i * W / 4); g.lineTo(W, i * W / 4); g.stroke(); }
  }, { scale: HD.on ? 2 : 1 });
  const slabMat = (key, o) => { const m = new THREE.MeshStandardMaterial({ map: slabs, ...o }); m.userData.tile = 20; m.name = key; M[key] = m; };

  const tiles = (key, base, grout, tile, o) => {
    const r = rng(key.length * 7);
    const map = canvasTex(512, 512, g => {
      g.fillStyle = grout; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
        g.fillStyle = base; g.fillRect(i * 64 + 1, j * 64 + 1, 62, 62);
        g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '40,40,30'},${r() * 0.1})`; g.fillRect(i * 64 + 1, j * 64 + 1, 62, 62);
      }
    });
    const m = new THREE.MeshStandardMaterial({ map, ...o }); m.userData.tile = tile; m.name = key; M[key] = m;
  };
  tiles('poolTile', '#cfe6ea', '#7fa2aa', 2.4, { roughness: 0.3 });
  tiles('tileDeck', '#c4beb0', '#8d877a', 2.4, { roughness: 0.45 });
  pbr('brick', T.red_brick_03, 2.0);
  pbr('plaster', T.painted_plaster_wall, 3, { color: 0xe9e6de });
  pbr('deck', T.weathered_planks, 2.2, { color: 0xffffff, emissive: 0x17140f });
  pbr('planks', T.weathered_planks, 2.0);
  pbr('shingle', T.grey_roof_01, 2.4, { color: 0x9a9c9e });
  pbr('shingleRed', T.roof_09, 2.4, { color: 0xb08a7c });
  pbr('corrugated', T.corrugated_iron_02, 2.4, { plain: true, color: 0xc4c8c6, metalness: 0.45, roughness: 0.85 });
  pbr('corrugatedRoof', T.corrugated_iron_02, 2.4, { plain: true, color: 0x8b9296, metalness: 0.55, roughness: 0.75, side: THREE.DoubleSide });
  pbr('concrete', T.concrete_wall_008, 3);
  slabMat('pavement', { roughness: 0.86, color: 0xc4c2bb });
  slabMat('hangarFloor', { roughness: 0.32, color: 0xc9cdcf });
  pbr('gravel', T.gravel_concrete_03, 3, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  pbr('asphalt', T.asphalt_02, 4, { color: 0x8d8d8f, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  pbr('rock', T.rock_face_03, 6, { color: 0xa9a49a });

  for (const [k, c] of Object.entries({ white: 0xe4e3dc, blue: 0x8fa3b4, sage: 0x9aa58c, sand: 0xc9b796, yellow: 0xd8c48a, slate: 0x6f7c86, red: 0x93463d })) {
    const m = new THREE.MeshStandardMaterial({ map: sd.map, normalMap: sd.nor, color: c, roughness: 0.75 });
    m.userData.tile = 1.44; m.name = 'siding_' + k; M[m.name] = m;
  }
  flat('trim', 0xe8e6df, { roughness: 0.5 });
  flat('trimDark', 0x2c3136, { roughness: 0.5 });
  flat('door', 0x35495a, { roughness: 0.45 });
  flat('doorRed', 0x6e2a24, { roughness: 0.45 });
  flat('glass', 0x1a2630, { roughness: 0.04, metalness: 0.9, envMapIntensity: 1.4 });
  flat('glassLit', 0x273038, { roughness: 0.06, metalness: 0.6, emissive: 0xffc98a, emissiveIntensity: 0 });
  flat('glassClear', 0x9fc0cc, { roughness: 0.03, metalness: 0.3, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  flat('metal', 0x8d9296, { roughness: 0.38, metalness: 0.85 });
  flat('steelDark', 0x3b4044, { roughness: 0.5, metalness: 0.8 });
  flat('paintWhite', 0xe9ebea, { roughness: 0.32, metalness: 0.1 });
  flat('paintRed', 0xa4251c, { roughness: 0.4 });
  flat('paintOrange', 0xd9531a, { roughness: 0.34 });
  flat('paintYellow', 0xd9a414, { roughness: 0.45 });
  flat('paintBlue', 0x14376b, { roughness: 0.35 });
  flat('paintBlack', 0x17181a, { roughness: 0.5 });
  flat('paintGreen', 0x2d5a45, { roughness: 0.5 });
  flat('rubber', 0x1b1c1d, { roughness: 0.92 });
  flat('lamp', 0xfff4dc, { emissive: 0xfff0cf, emissiveIntensity: 1.6 });
  flat('markWhite', 0xd4d4ce, { roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  flat('markYellow', 0xd3a21c, { roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  flat('markRed', 0x9c2a20, { roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });

  const bark = await Promise.all([loadTex('assets/foliage/pine_tree_01_bark_diff.jpg', true), loadTex('assets/foliage/pine_tree_01_bark_nor_gl.jpg')]);
  return { M, T, bark: { map: bark[0], nor: bark[1] }, foliage: await foliage() };
}

/** A material showing a canvas texture with its own UVs. */
export function signMat(tex, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, ...o });
  m.userData.keepUV = true; m.userData.tile = 1; return m;
}

// ---------------------------------------------------------------- models
const cache = new Map();
export async function loadModel(name) {
  if (!cache.has(name)) cache.set(name, gltfLoader.loadAsync(`assets/models/${name}/${name}.gltf`).then(g => {
    g.scene.updateMatrixWorld(true);
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      if (o.material.map) o.material.map.anisotropy = anisotropy;
    });
    return g.scene;
  }));
  return cache.get(name);
}

/** Reduce a scanned mesh to roughly `budget` triangles. */
async function simplify(geo, budget) {
  await MeshoptSimplifier.ready;
  const p = geo.attributes.position;
  const index = geo.index ? Uint32Array.from(geo.index.array) : Uint32Array.from({ length: p.count }, (_, i) => i);
  if (index.length / 3 <= budget) return geo;
  const pos = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) pos.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3);
  let [out] = MeshoptSimplifier.simplify(index, pos, 3, budget * 3, 0.04, []);
  if (out.length > budget * 4.5) [out] = MeshoptSimplifier.simplifySloppy(index, pos, 3, null, budget * 3, 0.06);
  if (out.length) geo.setIndex(new THREE.BufferAttribute(out.slice(), 1));
  return geo;
}

/** Meshes of a model (optionally filtered by node name) as {geometry, material}, centred on their footprint. */
export async function modelParts(name, filter, budget) {
  const scene = await loadModel(name);
  const out = [];
  scene.traverse(o => {
    if (!o.isMesh) return;
    const nodeName = o.name || o.parent.name;
    if (filter && !filter.test(nodeName)) return;
    const geometry = o.geometry.clone().applyMatrix4(o.matrixWorld);
    out.push({ name: nodeName, geometry, material: o.material });
  });
  if (budget) await Promise.all(out.map(o => simplify(o.geometry, Math.ceil(budget / out.length))));
  return out;
}

export function centerGeometry(geo) {
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  return geo;
}
export function gltf(url) { return gltfLoader.loadAsync(url); }
