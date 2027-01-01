// Modèles scannés (Poly Haven, CC0) : demandés pendant la construction, chargés ensuite en une fois et affichés par instances.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

const MAXI = { low: 2500, med: 4500, high: 8000, ultra: 30000 };
export class Accessoires {
  /** chantiers : { maison, bunker }, qui reçoivent volumes et collisions. */
  constructor(M, chantiers, qualite) { this.M = M; this.C = chantiers; this.q = qualite; this.l = []; this.cache = {}; }
  /**
   * o : e échelle, rx, rz, teinte, crasse, mur (collision), occ ('plein' | 'table' | 'lit' | null : volume pour la lumière),
   * filtre : ne garde que certains morceaux du modèle, recentre : ramène le modèle à l'origine, dehors : coordonnées du monde.
   */
  poser(nom, x, y, z, ry = 0, o = {}) { this.l.push({ nom, x, y, z, ry, mur: true, occ: 'plein', e: 1, crasse: 0.55, ...o }); return this; }
  async modele(nom, { filtre = null, recentre = false } = {}) {
    const cle = nom + (filtre || '') + recentre; return this.cache[cle] ??= (async () => {
      const g = await new GLTFLoader().loadAsync(`../assets/models/${nom}/${nom}.gltf`), L = []; g.scene.updateMatrixWorld(true); const bb = new THREE.Box3();
      g.scene.traverse(m => { if (!m.isMesh || (filtre && !filtre.test(m.name) && !filtre.test(m.parent?.name || ''))) return; const q = m.geometry.clone().applyMatrix4(m.matrixWorld); q.morphAttributes = {}; if (m.matrixWorld.determinant() < 0) { const i = q.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } } q.computeBoundingBox(); bb.union(q.boundingBox); L.push({ g: q, m: m.material }); });
      if (recentre || filtre) { const c = bb.getCenter(new THREE.Vector3()); for (const p of L) p.g.translate(-c.x, -bb.min.y, -c.z); bb.translate(new THREE.Vector3(-c.x, -bb.min.y, -c.z)); }
      await MeshoptSimplifier.ready; const total = L.reduce((s, p) => s + p.g.index.count / 3, 0), max = MAXI[this.q] * Math.min(1, Math.max(0.12, bb.getSize(new THREE.Vector3()).length() / 1.3));
      if (total > max) for (const p of L) { const n = p.g.index.count, a = p.g.attributes.position; if (n < 900) continue; const P = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { P[i * 3] = a.getX(i); P[i * 3 + 1] = a.getY(i); P[i * 3 + 2] = a.getZ(i); } const [ix] = MeshoptSimplifier.simplify(new Uint32Array(p.g.index.array), P, 3, Math.floor(n * max / total / 3) * 3, 0.02, []); p.g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1)); }
      return { L, bb };
    })();
  }
  /** Charge tout et ajoute les instances aux groupes { maison, bunker, monde }. */
  async monter(groupes, avance) {
    for (const o of this.l) o.ou = o.etage != null ? 'e' + o.etage : o.ville ? 'ville' : o.dehors ? 'monde' : o.y < -0.2 ? 'bunker' : 'maison';
    const T = new Map(); for (const o of this.l) { const k = o.nom + (o.filtre || '') + !!o.recentre + o.ou; if (!T.has(k)) T.set(k, []); T.get(k).push(o); }
    let n = 0; const c = new THREE.Color(), mt = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    await Promise.all([...T.values()].map(async os => {
      const { L, bb } = await this.modele(os[0].nom, os[0]), teintes = os.some(o => o.teinte), G = groupes[os[0].ou], C = this.C[os[0].ou];
      for (const o of os) { o.m = new THREE.Matrix4().compose(new THREE.Vector3(o.x, o.y, o.z), q.setFromEuler(e.set(o.rx || 0, o.ry, o.rz || 0, 'YXZ')), new THREE.Vector3(o.e, o.e, o.e)); const b = bb.clone().applyMatrix4(o.m); o.boite = b; if (!o.dehors && !o.ville) { const s = 0.02, bx = { x0: b.min.x + s, x1: b.max.x - s, y0: b.min.y, y1: b.max.y, z0: b.min.z + s, z1: b.max.z - s, a: [0.24, 0.19, 0.13], meuble: 1 }; if (o.occ === 'table') C.boites.push({ ...bx, y0: b.max.y - 0.07 * o.e }); else if (o.occ === 'lit') C.boites.push({ ...bx, y0: b.min.y + 0.40, y1: b.min.y + 0.54 }); else if (o.occ === 'plein' && b.max.y - b.min.y > 0.25) C.boites.push(bx); if (o.mur) C.murs.push(bx); } }
      for (const p of L) {
        const verre = p.m.transparent || p.m.alphaMode === 'BLEND', im = new THREE.InstancedMesh(p.g, this.M.habiller(p.m, { crasse: os[0].crasse, lueur: /flame/.test(p.m.name) ? 0xffa040 : 0 }), os.length); if (/flame/.test(p.m.name)) im.material.emissiveIntensity = 14; if (/glass/i.test(p.m.name) && verre) { im.material.opacity = Math.min(im.material.opacity, 0.35); im.material.depthWrite = false; im.renderOrder = 6; }
        os.forEach((o, i) => { im.setMatrixAt(i, o.m); if (teintes) im.setColorAt(i, c.set(o.teinte || '#ffffff')); }); im.castShadow = !verre && bb.max.distanceTo(bb.min) > 0.3; im.receiveShadow = true; im.name = os[0].nom; im.computeBoundingSphere(); im.computeBoundingBox(); G.add(im);
      }
      avance?.(++n / T.size);
    }));
    this.l.length = 0;
  }
}
