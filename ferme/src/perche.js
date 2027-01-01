// Contrat d’un village : creerX({ jeu, scene, M, monde, maison, nature, perso, terrain, renderer, camera }) renvoie (ou promet)
//   { cle, nom, groupe, postes: [{ x, y, z, cap, activite, metier }], chemins: [[[x, y, z], [x, y, z]], …], maj(dt) }
// Repère du monde. Les habitants (habitants.js) se tiennent aux postes et ne marchent que le long des chemins.
// activite : 'garde', 'marchand', 'jardine', 'cuisine', 'assis', 'repos', 'enfant'. metier : texte libre facultatif.
// Collisions : monde.planchers ({x0,x1,z0,z1,y,y2,axe} : sol à plat si y2 === y, sinon rampe selon axe 'x' ou 'z'), monde.blocs et monde.gardes (boîtes x0,x1,y0,y1,z0,z1),
// monde.obstacles (cercles {x,z,r,y0,y1}, ou segments {a:[x,z],b:[x,z],r,y0,y1}).
import * as THREE from 'three';
export function creerPerche(o) { return { cle: 'perche', nom: 'Les Hautes-Branches', groupe: new THREE.Group(), postes: [], chemins: [], maj(dt) {} }; }
