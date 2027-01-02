// Se cacher (E) : sous un lit ou dans une armoire. Les morts qui ne vous ont pas vu entrer passent leur chemin.
import * as THREE from 'three';
import { CACHETTES } from './registre.js';
import { clamp } from './outils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Cachettes {
  constructor({ jeu, maison }) {
    Object.assign(this, { jeu, maison, L: [] });
    const v = this.voile = document.createElement('div'); v.id = 'cachette'; v.hidden = true; v.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:1'; document.body.append(v);
  }
  /** q : { type: 'lit' | 'armoire', x, y (sol), z, ry, w, d, maison } */
  creer(q) {
    let { x, y, z, ry } = q; if (q.maison) { const p = this.maison.localToWorld(V(x, y, z)); x = p.x; y = p.y; z = p.z; ry += this.maison.rotation.y; }
    const c = { ...q, x, y, z, ry }; const moi = this; c.action = { w: V(x, y + 1, z), get rayon() { return moi.portee(c); }, libelle: q.type === 'lit' ? 'Se cacher sous le lit' : 'Se cacher dans l’armoire', utiliser: () => this.entrer(c) };
    this.jeu.actions.push(c.action); this.L.push(c);
  }
  /** Rayon de l'invite : rien à travers un mur ; une armoire ne s'ouvre que par devant, le lit du réveil laisse passer l'indice. */
  portee(c) {
    const J = this.jeu, dx = c.x - J.x, dz = c.z - J.z, d = Math.hypot(dx, dz), r = c.maison ? 1.1 : 1.7; if (d > r || Math.abs(c.y - J.y) > 0.8 || J.histoire?.masque(c)) return -1;
    if (c.type === 'armoire' && (J.x - c.x) * Math.sin(c.ry) + (J.z - c.z) * Math.cos(c.ry) < c.d / 2) return -1;
    // on vise le bord du meuble, pas son milieu : le meuble lui-même arrêterait le regard
    const bord = c.type === 'armoire' ? c.d / 2 + 0.06 : c.w / 2 + 0.06, but = Math.max(0, d - bord); if (but < 0.15) return r;
    const o = V(J.x, J.y + 1.2, J.z), q = V(dx / d, 0, dz / d); return J.monde.libre(o, q, but, 0.01) >= but - 0.05 ? r : -1;
  }
  entrer(c) {
    const J = this.jeu; if (J.cache || J.air || J.transition) return;
    // le devant : la porte de l'armoire, ou le côté du lit d'où l'on vient
    let fx = Math.sin(c.ry), fz = Math.cos(c.ry); if (c.type === 'lit') { [fx, fz] = [fz, -fx]; if ((J.x - c.x) * fx + (J.z - c.z) * fz < 0) { fx = -fx; fz = -fz; } }
    const vu = !!J.horde?.L.some(m => m.etat === 'suit' && m.d < 4.5 && Math.abs(m.y - J.y) < 1 && (m.tv = 0, J.horde.vue(m, J, m.d, 0)));
    J.cache = { c, fx, fz, cap: Math.atan2(fx, fz), tour: 0, pente: 0, vu, cy: J.cy, cp: J.cp };
    J.cy = J.cache.cap; J.cp = 0; J.vx = J.vz = 0; J.arme.vise = false; J.barricades?.fermer(); J.son.jouer('porte');
    for (const m of J.horde?.L || []) if (m.etat === 'suit' && !vu) m.attente = Math.min(m.attente, 3);
    if (vu) J.inventaire?.avis('Ils t’ont vu entrer !');
    this.voile.style.background = c.type === 'lit' ? 'linear-gradient(#000 0 34%, transparent 46% 74%, #000 92%)' : 'linear-gradient(90deg, #000 0 41%, transparent 45% 55%, #000 59%)';
    this.voile.hidden = false;
  }
  sortir() {
    const J = this.jeu, q = J.cache; if (!q) return; J.cache = null; this.voile.hidden = true; J.cp = -0.1; J.cy = J.cap = q.cap + Math.PI; J.perso.racine.visible = true; J.S.reset = true; J.son.jouer('porte');
  }
  camera(dt) {
    const J = this.jeu, q = J.cache, c = q.c, C = J.camera, lit = c.type === 'lit', a = lit ? c.w / 2 - 0.12 : 0.05;
    const ecart = clamp(Math.atan2(Math.sin(J.cy - q.cap), Math.cos(J.cy - q.cap)), lit ? -1.1 : -0.5, lit ? 1.1 : 0.5); J.cy = q.cap + ecart; J.cp = clamp(J.cp, lit ? -0.12 : -0.5, lit ? 0.3 : 0.4);
    C.position.set(c.x + q.fx * a, c.y + (lit ? 0.22 : 1.5), c.z + q.fz * a); C.rotation.set(J.cp, J.cy + Math.PI, 0, 'YXZ'); J.perso.racine.visible = false; J.focale(lit ? 66 : 55, dt);
  }
  touche(k) { if (!this.jeu.cache) return false; if (k === 'KeyE') { this.sortir(); return true; } return k !== 'Escape' && k !== 'KeyP'; }
  clic() { return !!this.jeu.cache; }
  maj() { while (CACHETTES.length) this.creer(CACHETTES.shift()); this.voile.hidden = !this.jeu.cache || this.jeu.mode !== 'pied'; }
}
