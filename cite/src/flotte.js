// La flotte du hangar, visible dès le début : chargée après le démarrage, d'abord allégée (la coque du fichier
// vaisseau.glb, une dizaine de milliers de triangles, un seul appel pour tous), puis, à la première visite, doublée des
// vaisseaux complets (plus de 200 000 triangles chacun) qu'on ne dessine que de près. Repère du hangar.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { precharger, BAIE } from './abysses/navire/coque.js';
import { preparer, bloc } from './abysses/navire/aretes.js';
import { Z, PHARES } from './abysses/navire/modele.js';

/** La coque allégée : les pièces du fichier, feux et pare-brise. */
async function alleger(souffler) {
  const C = await precharger(), lots = [];
  await souffler();
  // par paquets, pour ne figer aucune image
  const zone = (t, n, c) => n[1] < -0.7 && c[1] < 0.45 ? Z.ventre : c[1] > 2.25 ? Z.plaque : Z.peint;
  for (let i = 0; i < C.corps.length; i += 1400) { lots.push(preparer(C.corps.slice(i, i + 1400), zone)); await souffler(); }
  lots.push(preparer(C.trappe, Z.peint), preparer(C.nacelles[-1], Z.peint), preparer(C.nacelles[1], Z.peint));
  // le pare-brise, dans la paroi inclinée z = y − 5
  const v = BAIE.map(([x, y]) => [x, y, y - 5.02]), vitre = [];
  for (let i = 2; i < v.length; i++) vitre.push([v[0], v[i], v[i - 1]]);
  lots.push(preparer(vitre, Z.noir));
  for (const [x, y, z] of PHARES) lots.push(preparer(bloc(0.3, 0.14, 0.08, x, y, z - 0.02, 0.025), Z.blanc));
  for (const s of [-1, 1]) lots.push(preparer(bloc(0.07, 0.4, 0.07, s * 1.45, 1.4, 4.28, 0.015), Z.ambre), preparer(bloc(0.5, 0.06, 0.06, s * 2.5, 1.2, 4.6, 0.012), Z.cyan));
  const g = mergeGeometries(lots); lots.forEach(l => l.dispose());
  return g;
}

/**
 * places : [[x, z]] ; poste : [x, z] du vaisseau du voyageur, montré tant que son vrai vaisseau n'est pas là ;
 * hauteur : celle du centre d'un vaisseau posé.
 */
export async function creerFlotte({ groupe, places, poste, hauteur, matiere, q, souffler }) {
  const geo = await alleger(souffler), tous = [...places, poste];
  const leger = new THREE.InstancedMesh(geo, matiere, tous.length), m = new THREE.Matrix4(), nul = new THREE.Matrix4().makeScale(0, 0, 0);
  const poserLeger = (i, oui) => { leger.setMatrixAt(i, oui ? m.makeTranslation(tous[i][0], hauteur, tous[i][1]) : nul); leger.instanceMatrix.needsUpdate = true; };
  tous.forEach((_, i) => poserLeger(i, true));
  leger.computeBoundingSphere(); leger.receiveShadow = true; leger.layers.set(5); leger.renderOrder = -4; groupe.add(leger);
  const complets = [], centre = new THREE.Vector3(), local = new THREE.Vector3(), SEUIL = 13;
  let posteLibre = false;
  return {
    /** pieces : les maillages d'un vaisseau fermé (géométries partagées avec le modèle complet). */
    completer(pieces) {
      places.forEach(([x, z]) => {
        const v = new THREE.Group(); v.visible = false;
        for (const p of pieces) {
          const maille = new THREE.Mesh(p.geometry, p.material);
          maille.matrixAutoUpdate = false; maille.matrix.makeTranslation(x, hauteur, z).multiply(p.matrix);
          maille.receiveShadow = true; maille.layers.set(5); maille.renderOrder = -4; v.add(maille);
        }
        complets.push(v); groupe.add(v);
      });
    },
    /** Le voyageur a son vrai vaisseau : le figurant du poste s'efface. */
    cederPoste() { posteLibre = true; poserLeger(places.length, false); },
    /** p : la caméra, dans le monde. De près, les vaisseaux complets. */
    trier(p) {
      if (!complets.length) return;
      groupe.worldToLocal(local.copy(p));
      complets.forEach((v, i) => {
        const pres = local.distanceTo(centre.set(places[i][0], hauteur, places[i][1])) < SEUIL + (v.visible ? 2 : 0);
        if (pres !== v.visible) { v.visible = pres; poserLeger(i, !pres); }
      });
    },
    /** Pour la mise en chauffe : tout montrer, puis rendre au tri. */
    chauffer(oui) { complets.forEach((v, i) => { v.visible = oui; poserLeger(i, true); }); if (posteLibre) poserLeger(places.length, false); },
  };
}
