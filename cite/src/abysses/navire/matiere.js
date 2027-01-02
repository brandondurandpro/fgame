// La matière du vaisseau et de la base : un seul PBR, en repère de l'objet (la texture ne « nage » pas quand il bouge).
// Par zone : teinte, rugosité, métal. Par-dessus : grain de fonderie, nuages et mouchetures, rayures, coulures,
// arêtes saillantes mises à nu, crasse des angles rentrants, arrondi simulé des arêtes (normale), caillebotis.
// Quatre variantes : le vaisseau (lampes de cabine, puis lampes de la base à quai ou projecteurs sous l'eau),
// l'intérieur de la base (lampes des pièces), l'extérieur (projecteurs, caustiques, couleur de l'eau) et le
// vaisseau à l'air libre (soleil de la ville, brume, eau qui ruisselle, lampes du hangar ; copies instanciées).
import * as THREE from 'three';
import { rng } from '../../../../src/util.js';
import { bruit, normales } from '../../mondes/textures.js';
import { NPROJ, LAMPES, AMBIANCE, COULEUR, SURFACE } from '../eau.js';
import { Z } from './modele.js';

const N = 512, NZ = 30;

/** R : grandes salissures, V : mouchetures, B : rayures, A : coulures (verticales). */
function details() {
  const grand = bruit(N, 4, 5, 41), fin = bruit(N, 32, 3, 42), r = rng(43);
  const calque = dessiner => { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); dessiner(g); return g.getImageData(0, 0, N, N).data; };
  const rayures = calque(g => {
    for (let i = 0; i < 520; i++) {
      const x = r() * N, y = r() * N, a = r() * 6.3, l = 3 + r() * r() * 46;
      g.strokeStyle = `rgba(255,255,255,${0.12 + r() * 0.6})`; g.lineWidth = 0.5 + r() * 0.9;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  });
  const coulures = calque(g => {
    for (let i = 0; i < 150; i++) {
      const x = r() * N, y = r() * N, l = 30 + r() * r() * 220, w = 1.5 + r() * r() * 9;
      for (const d of [0, -N]) {
        const gr = g.createLinearGradient(0, y + d, 0, y + d + l);
        gr.addColorStop(0, `rgba(255,255,255,${0.25 + r() * 0.5})`); gr.addColorStop(0.15, `rgba(255,255,255,${0.2 + r() * 0.3})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(x, y + d, w, l);
      }
    }
  });
  const data = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { data[i * 4] = grand[i] * 255; data[i * 4 + 1] = fin[i] * 255; data[i * 4 + 2] = rayures[i * 4]; data[i * 4 + 3] = coulures[i * 4]; }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

function grain(aniso) {
  const a = bruit(N, 64, 3, 51), b = bruit(N, 16, 3, 52), h = new Float32Array(N * N);
  for (let i = 0; i < h.length; i++) h[i] = a[i] * 0.7 + b[i] * 0.5;
  const t = new THREE.CanvasTexture(normales(N, h, 2.6));
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.flipY = false;
  return t;
}

function palette() {
  const teinte = Array.from({ length: NZ }, () => new THREE.Color(0x808080)), rm = Array.from({ length: NZ }, () => new THREE.Vector4(0.6, 0.2, 1, 1)), lum = Array.from({ length: NZ }, () => new THREE.Vector3());
  // teinte, rugosité, métal, quantité d'usure des arêtes, force du grain
  const zone = (i, c, r, m, usure, g) => { teinte[i].set(c); rm[i].set(r, m, usure, g); };
  zone(Z.peint, 0x59574a, 0.76, 0.12, 0.55, 1);         // métal coulé gris-olive, mat
  zone(Z.plaque, 0x615f4e, 0.72, 0.14, 0.55, 0.85);
  zone(Z.jaune, 0x86681c, 0.62, 0.2, 0.7, 0.6);
  zone(Z.sombre, 0x3c3e34, 0.7, 0.2, 0.55, 0.8);
  zone(Z.grille, 0x303233, 0.5, 0.5, 0.35, 0.2);         // le caillebotis antidérapant
  zone(Z.bronze, 0x6d4f2c, 0.46, 0.65, 0.4, 0.3);
  zone(Z.meca, 0x333633, 0.48, 0.65, 0.32, 0.6);
  zone(Z.noir, 0x16171a, 0.4, 0.5, 0.22, 0.35);
  zone(Z.acier, 0x76756a, 0.42, 0.85, 0.4, 0.25);
  zone(Z.ventre, 0x35372f, 0.62, 0.5, 0.7, 1);
  zone(Z.mecaC, 0x333633, 0.48, 0.65, 0.32, 0.6); zone(Z.acierC, 0x76756a, 0.42, 0.85, 0.15, 0.2);   // mêmes métaux, sous les lampes
  zone(Z.cabine, 0x737058, 0.72, 0.12, 0.5, 0.6);
  zone(Z.noirC, 0x121315, 0.62, 0.15, 0.03, 0.2); zone(Z.olivec, 0x4a4b38, 0.66, 0.2, 0.6, 0.6); zone(Z.rougeC, 0x6e2418, 0.45, 0.3, 0.12, 0.25);
  zone(Z.sol, 0x3a3d41, 0.58, 0.55, 0.45, 0.45);
  zone(Z.coussin, 0x484b39, 0.9, 0.02, 0.1, 1.6);
  zone(Z.console, 0x2e3235, 0.45, 0.4, 0.25, 0.25);
  zone(Z.cloison, 0x58563f, 0.68, 0.16, 0.5, 0.7);
  zone(Z.orange, 0x8a4516, 0.56, 0.2, 0.75, 0.6); zone(Z.cuir, 0x572018, 0.5, 0.04, 0.05, 1.2); zone(Z.laque, 0x9a9c90, 0.36, 0.1, 0.25, 0.15); zone(Z.bois, 0x4a2a15, 0.42, 0.04, 0.15, 0.2);
  const feu = (i, c, k) => { zone(i, 0x111111, 0.3, 0.1, 0, 0); const q = new THREE.Color(c).multiplyScalar(k); lum[i].set(q.r, q.g, q.b); };
  feu(Z.blanc, 0xf4faff, 4.6); feu(Z.ambre, 0xffa62a, 2.6); feu(Z.cyan, 0x54e4ff, 1.5); feu(Z.rouge, 0xff4232, 1.8); feu(Z.bandeau, 0xffd9a0, 0.95); feu(Z.phare, 0xf2fbff, 1);
  return { teinte, rm, lum };
}

/** La fabrique : textures communes, une matière par variante ('navire' | 'interieur' | 'exterieur'). */
export function creerAtelier(eau, aniso = 8) {
  const detail = { value: details() }, grainT = { value: grain(aniso) }, p = palette();
  const communes = { uDetail: detail, uGrain: grainT, uTeinte: { value: p.teinte }, uRM: { value: p.rm }, uLum: { value: p.lum } };
  return {
    matiere: mode => creerMatiere(eau, communes, mode),
    textures: [detail.value, grainT.value],
    dispose() { detail.value.dispose(); grainT.value.dispose(); },
  };
}

function creerMatiere(eau, communes, mode) {
  const u = eau.uniforms, navire = mode === 'navire' || mode === 'air', air = mode === 'air';
  const propres = {
    ...communes,
    uCabPos: { value: [[0, 2.25, -0.15, 3.2], [0, 2.25, 2.2, 3.4], [0, 2.0, -2.7, 2.4], [0, 1.6, 3.5, 2.6]].map(v => new THREE.Vector4(...v)) },
    uCabCol: { value: [[2.9, 2.4, 1.8], [3.1, 2.55, 1.9], [1.1, 2.3, 2.9], [2.7, 2.1, 1.4]].map(v => new THREE.Vector3(...v)) },
    uCabine: { value: 1 }, uPhares: { value: navire ? 0.15 : 1 }, uMouille: { value: mode === 'exterieur' ? 1 : 0 }, uGris: { value: 0 },
    // à l'air : l'eau qui ruisselle (0..1), son horloge, et les lampes du hangar { xyz monde, portée }
    ...(air && { uRuis: { value: 0 }, uTAir: { value: 0 }, uHgPos: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -1e4, 0, 1)) }, uHgCol: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) } }),
  };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1, envMapIntensity: 0.7 });
  mat.fog = air;
  mat.defines = { ...mat.defines, [mode.toUpperCase()]: '' };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, propres);
    s.vertexShader = `attribute float zone; attribute vec3 aD, aC, aN0, aN1, aN2;
      varying float vZone; varying vec3 vD, vC, vN0, vN1, vN2, vObj, vObjN, vMonde, vNL;
      ` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vZone = zone; vD = aD; vC = aC; vN0 = normalMatrix * aN0; vN1 = normalMatrix * aN1; vN2 = normalMatrix * aN2;
        vNL = normalMatrix * normal; vObj = position; vObjN = normal;
        #ifdef USE_INSTANCING
          vMonde = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;      // instances : translations pures
        #else
          vMonde = (modelMatrix * vec4(position, 1.0)).xyz;
        #endif`);
    const decl = `
      uniform float uT, uDehors, uCabine, uPhares, uMouille, uGris; uniform vec3 uSoleil; uniform sampler2D uCaust, uDetail, uGrain;
      uniform vec3 uTeinte[${NZ}], uLum[${NZ}]; uniform vec4 uRM[${NZ}]; uniform vec4 uCabPos[4]; uniform vec3 uCabCol[4];
      uniform vec4 uProjPos[${NPROJ}]; uniform vec4 uProjDir[${NPROJ}]; uniform vec3 uProjCol[${NPROJ}];
      uniform mat3 normalMatrix;
      varying float vZone; varying vec3 vD, vC, vN0, vN1, vN2, vObj, vObjN, vMonde, vNL;
      ${COULEUR}
      ${LAMPES}
      vec3 poidsTri, dpx, dpy;
      // projection sur trois plans : on ne lit que les plans qui comptent (un seul, le plus souvent)
      vec4 tri(sampler2D t, float k, float o) {
        vec4 s = vec4(0.0); vec3 p = vObj * k, px = dpx * k, py = dpy * k;
        if (poidsTri.x > 0.0) s += textureGrad(t, p.zy + o, px.zy, py.zy) * poidsTri.x;
        if (poidsTri.y > 0.0) s += textureGrad(t, p.xz + o, px.xz, py.xz) * poidsTri.y;
        if (poidsTri.z > 0.0) s += textureGrad(t, p.xy + o, px.xy, py.xy) * poidsTri.z;
        return s;
      }
      float gris(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
      #ifdef AIR
        uniform float uRuis, uTAir; uniform vec4 uHgPos[6]; uniform vec3 uHgCol[6];
      #endif
    `;
    s.fragmentShader = decl + s.fragmentShader
      .replace('#include <map_fragment>', `
        int zi = int(vZone + 0.5);
        vec3 nObj = normalize(vObjN);
        dpx = dFdx(vObj); dpy = dFdy(vObj);
        poidsTri = pow(abs(nObj), vec3(8.0)); poidsTri /= dot(poidsTri, vec3(1.0));
        poidsTri = max(poidsTri - 0.08, 0.0); poidsTri /= dot(poidsTri, vec3(1.0));
        vec4 det = tri(uDetail, 0.31, 0.0), det2 = tri(uDetail, 1.37, 0.37);
        vec4 rm = uRM[zi];
        vec3 base = uTeinte[zi];
        float rugo = rm.x, metal = rm.y;
        bool mat0 = zi < 20 || zi > 25;
        float usure = 0.0, crasse = 0.0;
        vec2 picot = vec2(0.0);
        if (mat0) {
          base *= 0.8 + 0.44 * det.r;
          base = mix(base, base * vec3(0.76, 0.78, 0.74), smoothstep(0.55, 0.78, det2.g) * 0.7 * (zi == 2 || zi == 3 || zi == 13 || zi == 15 || zi == 17 || zi == 27 || zi == 28 ? 0.25 : 1.0));
          rugo += (det.r - 0.5) * 0.5 + (det2.g - 0.5) * 0.25;
          // coulures : sur les parois, sous les reliefs
          float paroi = 1.0 - smoothstep(0.45, 0.85, abs(nObj.y));
          if (paroi > 0.0 && abs(nObj.x) + abs(nObj.z) > 0.01) {
            bool enX = abs(nObj.x) > abs(nObj.z);
            float coul = textureGrad(uDetail, vec2((enX ? vObj.z : vObj.x) * 0.47, -vObj.y * 0.36), vec2((enX ? dpx.z : dpx.x) * 0.47, -dpx.y * 0.36), vec2((enX ? dpy.z : dpy.x) * 0.47, -dpy.y * 0.36)).a * paroi * (zi == 27 || zi == 28 ? 0.1 : zi >= 10 ? 0.35 : 1.0);
            base = mix(base, base * vec3(0.42, 0.34, 0.24), coul * 0.85); rugo += coul * 0.18; metal *= 1.0 - coul * 0.5;
          }
          // angles rentrants : la crasse ; arêtes saillantes : le métal mis à nu
          for (int k = 0; k < 3; k++) {
            if (vC[k] < -0.5) crasse = max(crasse, 1.0 - smoothstep(0.0, 0.05 + 0.13 * det.r, vD[k]));
            if (vC[k] > 0.5) usure = max(usure, 1.0 - smoothstep(0.004, 0.012 + 0.034 * det2.r * det2.r, vD[k]));
          }
          base *= 1.0 - crasse * 0.62; rugo += crasse * 0.3; metal *= 1.0 - crasse * 0.6;
          usure *= rm.z * smoothstep(0.42, 0.62, det2.g + det.r * 0.25);
          vec3 nu = mix(vec3(0.22, 0.215, 0.18), vec3(0.38, 0.37, 0.31), det2.r);
          base = mix(base, nu, usure * 0.8); metal = mix(metal, 0.85, usure); rugo = mix(rugo, 0.38, usure);
          float ray = det2.b * rm.z * (zi >= 10 ? 0.5 : 1.0);
          base += vec3(0.16, 0.155, 0.13) * ray * 0.6; rugo -= ray * 0.22;
          // caillebotis : des picots carrés en quinconce et des joints de plaques, tant qu'on peut les distinguer
          if (zi == 8 && abs(nObj.y) > 0.7) {
            vec2 g = vObj.xz / 0.09;
            g.x += 0.5 * mod(floor(g.y), 2.0);
            vec2 c = fract(g) - 0.5;
            float d = max(abs(c.x), abs(c.y)), flou = smoothstep(0.25, 0.7, length(fwidth(vObj.xz)) / 0.09);
            float dessus = mix(smoothstep(0.36, 0.3, d), 0.5, flou);
            base *= mix(0.42, 1.18, dessus);
            picot = (abs(c.x) > abs(c.y) ? vec2(sign(c.x), 0.0) : vec2(0.0, sign(c.y))) * smoothstep(0.2, 0.3, d) * smoothstep(0.42, 0.34, d) * (1.0 - flou);
            vec2 j = abs(fract(vObj.xz * 0.8) - 0.5);
            float joint = smoothstep(0.485, 0.495, max(j.x, j.y));
            base *= 1.0 - joint * 0.6; rugo += (1.0 - dessus) * 0.25;
          }
        }
        if (uGris > 0.5 && mat0) { base = vec3(0.22); rugo = 0.65; metal = 0.05; usure = 0.0; }
        #ifdef AIR
        if (uRuis > 0.0 && zi < 10) {     // au sortir de l'eau : la coque trempée, des filets qui descendent
          float col = floor((vObj.x + vObj.z) * 9.0), h = fract(sin(col * 127.1) * 43758.5453);
          float filet = smoothstep(0.55, 1.0, fract(vObj.y * (0.5 + h * 0.7) + uTAir * (0.35 + h * 0.6) + h * 7.0)) * step(0.35, h);
          base *= 1.0 - uRuis * (0.28 - filet * 0.22);
          rugo = mix(rugo, 0.1 + 0.1 * (1.0 - filet), uRuis * (0.65 + 0.35 * filet));
        }
        #endif
        diffuseColor.rgb = clamp(base, 0.0, 1.0);
      `)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rugo, 0.16, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(metal, 0.0, 1.0);')
      .replace('#include <normal_fragment_maps>', `
        {
          vec3 nl = normalize(vNL);
          // grain de fonderie, projeté sur les plans qui comptent
          if (mat0 && uGris < 0.5) {
            vec2 gx = vec2(0.0), gy = vec2(0.0), gz = vec2(0.0);
            vec3 p = vObj * 2.3, px = dpx * 2.3, py = dpy * 2.3;
            if (poidsTri.x > 0.0) gx = (textureGrad(uGrain, p.zy, px.zy, py.zy).xy * 2.0 - 1.0) * poidsTri.x;
            if (poidsTri.y > 0.0) gy = (textureGrad(uGrain, p.xz, px.xz, py.xz).xy * 2.0 - 1.0) * poidsTri.y;
            if (poidsTri.z > 0.0) gz = (textureGrad(uGrain, p.xy, px.xy, py.xy).xy * 2.0 - 1.0) * poidsTri.z;
            vec3 d = vec3(0.0, gx.y, gx.x) + vec3(gy.x, 0.0, gy.y) + vec3(gz.x, gz.y, 0.0);
            normal = normalize(normal + normalMatrix * (d * rm.w * 0.42 + vec3(picot.x, 0.0, picot.y) * 0.55));
          }
          // l'arrondi des arêtes : la normale tourne vers celle de la face voisine
          vec3 vn[3]; vn[0] = vN0; vn[1] = vN1; vn[2] = vN2;
          float pix = length(fwidth(vObj));
          for (int k = 0; k < 3; k++) {
            if (abs(vC[k]) < 0.5) continue;
            float r = max(0.016, pix * 1.2), t = 1.0 - clamp(vD[k] / r, 0.0, 1.0);
            if (t > 0.0) normal = normalize(mix(normal, normalize(nl + normalize(vn[k])), t * 0.9));
          }
        }
      `)
      .replace('#include <emissivemap_fragment>', `
        totalEmissiveRadiance = uLum[zi] * (zi == ${Z.phare} ? uPhares : zi == ${Z.bandeau} ? uCabine : 1.0);
        if (zi == ${Z.blanc} || zi == ${Z.phare}) totalEmissiveRadiance *= 0.55 + 0.45 * smoothstep(0.25, 0.6, abs(fract(vObj.y * 19.0) - 0.5) * 2.0);   // lentille striée
      `)
      .replace('#include <lights_fragment_maps>', mode === 'interieur' ? AMBIANCE : '#include <lights_fragment_maps>')
      .replace('#include <aomap_fragment>', `
        bool cabine = false;
        float quai = 0.0;
        #if defined(AIR)
          cabine = zi >= 10 && zi < 20;
        #elif defined(NAVIRE)
          cabine = zi >= 10 && zi < 20;
          quai = cabine ? 0.0 : 1.0 - uMouille;
        #elif defined(INTERIEUR)
          quai = 1.0;
        #endif
        if (cabine) {     // dans la cabine, ni ciel ni soleil
          reflectedLight.indirectDiffuse *= 0.55; reflectedLight.directDiffuse *= 0.06; reflectedLight.indirectSpecular *= 0.3; reflectedLight.directSpecular *= 0.06;
        }
        // sous le toit de la base : les lampes dominent, le ciel et le soleil ne font que teinter
        reflectedLight.indirectDiffuse *= mix(1.0, 0.34, quai); reflectedLight.directDiffuse *= mix(1.0, 0.1, quai);
        reflectedLight.indirectSpecular *= mix(1.0, 0.42, quai); reflectedLight.directSpecular *= mix(1.0, 0.1, quai);
        // le bleu ambiant de la mer est neutralisé : l'olive reste olive
        #ifndef AIR
        {
          vec3 a = max(diffuseColor.rgb, vec3(0.004)), recu = (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse) / a;
          reflectedLight.indirectDiffuse = mix(recu, vec3(gris(recu)), 0.75) * a; reflectedLight.directDiffuse = vec3(0.0);
          reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, vec3(gris(reflectedLight.indirectSpecular)), 0.65);
        }
        #endif
        float ombre = 1.0 - crasse * 0.45;
        reflectedLight.indirectDiffuse *= ombre; reflectedLight.indirectSpecular *= ombre;
      `)
      .replace('#include <tonemapping_fragment>', `
        {
          vec3 nm = transformNormalByInverseViewMatrix(normal, viewMatrix);
          vec3 diff = diffuseColor.rgb;
          vec3 e = vec3(0.0), sp = vec3(0.0);
          vec3 vue = normalize(cameraPosition - vMonde);
          float brillant = mix(90.0, 8.0, roughnessFactor);
          vec3 f0 = mix(vec3(0.04), diff, metalnessFactor);
          if (cabine) {
            // lampes de cabine, en repère du vaisseau
            vec3 nv = normalize(normal * normalMatrix);            // aucune mise à l'échelle : la transposée suffit
            vec3 oeil = normalize(vViewPosition * normalMatrix);
            for (int i = 0; i < 4; i++) {
              vec3 L = uCabPos[i].xyz - vObj; float l2 = dot(L, L), q = max(0.0, 1.0 - l2 / (uCabPos[i].w * uCabPos[i].w));
              vec3 l = L * inversesqrt(max(l2, 1e-4));
              float nd = max(dot(nv, l), 0.0), att = q * q / (1.0 + l2 * 0.35) * uCabine;
              e += uCabCol[i] * att * (0.16 + 0.84 * nd);
              sp += uCabCol[i] * att * pow(max(dot(nv, normalize(l + oeil)), 0.0), brillant) * nd;
            }
          } else {
            #ifdef AIR
            for (int i = 0; i < 6; i++) {
              vec3 L = uHgPos[i].xyz - vMonde; float l2 = dot(L, L), q = max(0.0, 1.0 - l2 / (uHgPos[i].w * uHgPos[i].w));
              e += uHgCol[i] * (q * q / (1.0 + l2 * 0.012)) * max(dot(nm, L * inversesqrt(max(l2, 1e-4))), 0.0);
            }
            #else
            if (quai > 0.0) { lampes(vMonde, nm, vue, brillant, e, sp); e *= quai; sp *= quai; }
            #endif
            #if !defined(INTERIEUR) && !defined(AIR)
            if (uMouille > 0.0) {
              for (int i = 0; i < ${NPROJ}; i++) {
                vec3 L = vMonde - uProjPos[i].xyz; float l = length(L), p = uProjPos[i].w;
                if (l >= p) continue;
                vec3 r = L / max(l, 1e-3); float c0 = uProjDir[i].w;
                float a = smoothstep(c0, mix(c0, 1.0, 0.6), dot(r, uProjDir[i].xyz));
                vec3 c = uProjCol[i] * a * (1.0 - l / p) * uMouille;
                e += c * (0.2 + 0.8 * max(dot(nm, -r), 0.0));
                sp += c * pow(max(dot(nm, normalize(vue - r)), 0.0), brillant) * 0.5;
              }
              // caustiques : fines, sur les seules faces tournées vers le haut, et qui s'éteignent avec la profondeur
              vec2 q = vMonde.xz - uSoleil.xz * vMonde.y;
              float fond = max(${SURFACE.toFixed(1)} - vMonde.y, 0.0), flou = smoothstep(25.0, 60.0, fond) * 1.4;
              float a = texture2D(uCaust, q * 0.31 + vec2(uT * 0.041, uT * 0.027), flou).r, b = texture2D(uCaust, q * 0.23 - vec2(uT * 0.033, -uT * 0.045), flou).r;
              e += vec3(0.6, 1.0, 0.92) * ((min(a, b) * 1.7 + a * 0.22) * smoothstep(0.5, 0.95, nm.y) * exp(-fond * 0.024) * uMouille * 3.6);
            }
            #endif
          }
          gl_FragColor.rgb += diff * (1.0 - metalnessFactor * 0.55) * e + f0 * sp * (1.0 - roughnessFactor * 0.6) * 2.2;
          // le rouge se perd le premier avec la distance
          #if defined(EXTERIEUR)
            gl_FragColor.rgb = noyer(gl_FragColor.rgb, vMonde);
          #elif !defined(AIR)
            if (!cabine && (uDehors > 0.5 || (uMouille > 0.5 && vMonde.y < -0.6))) gl_FragColor.rgb = noyer(gl_FragColor.rgb, vMonde);
          #endif
        }
        #include <tonemapping_fragment>`);
  };
  mat.customProgramCacheKey = () => 'abysses|piece|' + mode;
  mat.userData.u = propres;
  return mat;
}
