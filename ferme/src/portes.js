// Les portes : on les ferme au nez des morts (E), ils les défoncent, on les répare avec des planches.
import * as THREE from 'three';
import { IMMEUBLES } from './plan.js';
import { VILLE } from './relief.js';
import { PORTES } from './registre.js';

const COUT = 3, cle = q => [q.x, q.y, q.z].map(v => v.toFixed(1)).join(',');

export class Portes {
  constructor({ jeu, scene, M, monde, entrees = [], emprises = [] }) {
    Object.assign(this, { jeu, scene, M, monde, emprises, L: [], attente: {}, mats: new Map() });
    this.poignee = M.simple(0xb8b4a8, { metalness: 0.7, roughness: 0.4 });
    for (const e of entrees) this.creer(e);
    for (const b of IMMEUBLES) { const [a0, a1] = b.baies.nord[0][1]; this.creer({ x: b.x + (a0 + a1) / 2, y: 0.17, z: b.z + 0.15, nx: 0, nz: -1, l: a1 - a0, c: '#4a3a28' }); }
  }
  mat(c) { let m = this.mats.get(c); if (!m) this.mats.set(c, m = this.M.simple(c, { roughness: 0.75, emissive: c, emissiveIntensity: 0.04 })); return m; }
  /** e : { x, y, z (milieu de l'ouverture), nx, nz (côté d'où l'on vient), l, d : enfoncement, h, c, bat, k } */
  creer(e) {
    const axe = Math.abs(e.nz) >= Math.abs(e.nx) ? 'x' : 'z', X = axe === 'x', x = e.x - e.nx * (e.d || 0), z = e.z - e.nz * (e.d || 0), y = e.y, h = e.h || 2.5, w = e.l - 0.1, rideau = e.l > 3.2, n = rideau ? 0 : w > 1.4 ? 2 : 1, lw = w / n, interieur = !!e.bat;
    const g = new THREE.Group(), vantaux = []; g.name = 'porte'; g.position.set(x, y, z);
    for (let i = 0; i < n; i++) {
      const s = i ? 1 : -1, pivot = new THREE.Group(); pivot.position.set(X ? s * w / 2 : 0, 0, X ? 0 : s * w / 2);
      const dx = X ? -s : 0, dz = X ? 0 : -s, ferme = Math.atan2(-dz, dx); let d = Math.atan2(e.nz, -e.nx) - ferme; d = Math.atan2(Math.sin(d), Math.cos(d));
      const bloc = (bw, bh, bd, px, py, pz, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m); o.position.set(px, py, pz); o.castShadow = !interieur && (!e.lot || bd === 0.05 && bh > 2); /* au lotissement, seul le panneau porte ombre */ o.receiveShadow = true; o.layers.enable(1); pivot.add(o); return o; };
      bloc(lw - 0.015, h - 0.04, 0.05, lw / 2, h / 2, 0, this.mat(e.c || '#5a4630'));
      for (const f of [-1, 1]) { for (const [bh, py] of [[h * 0.34, h * 0.73], [h * 0.3, h * 0.27]]) bloc(lw * 0.68, bh, 0.012, lw / 2, py, f * 0.03, this.mat(e.c || '#5a4630')); bloc(0.12, 0.035, 0.05, lw - 0.13, 1.05, f * 0.055, this.poignee); }
      g.add(pivot); vantaux.push({ pivot, ferme, ouvre: d * 1.05 });
    }
    if (rideau) { // trop large pour des battants : un rideau de fer qui descend du linteau
      const pivot = new THREE.Group(); pivot.position.y = h; const m = this.mat('#5c5f5a');
      for (let i = 0; i < 12; i++) { const o = new THREE.Mesh(new THREE.BoxGeometry(X ? e.l + 0.5 : 0.06, h / 12 - 0.014, X ? 0.06 : e.l + 0.5), m); o.position.y = -(i + 0.5) * h / 12; o.receiveShadow = true; o.layers.enable(1); pivot.add(o); }
      g.add(pivot); vantaux.push({ pivot, rideau: true });
    }
    this.scene.add(g);
    const a = e.l / 2, ep = 0.07, bloc = { x0: x - (X ? a : ep), x1: x + (X ? a : ep), z0: z - (X ? ep : a), z1: z + (X ? ep : a), y0: y - 0.1, y1: y + h, piece: true, opaque: true, off: true };
    const max = interieur ? 8 : rideau ? 26 : 16, p = { rideau, porte: true, x, y, z, axe, l: e.l, h, g, vantaux, bloc, boites: [bloc], bat: e.bat, k: e.k, interieur, lot: e.lot, vue: e.vue || 90 /* les portes du dedans se cachent de loin */, ferme: false, cassee: false, pv: max, max, t: 0, secoue: 0, c: e.c || '#5a4630' };
    const moi = this; p.action = { w: new THREE.Vector3(x, y + 1, z), rayon: 1.6, get libelle() { const n = p.rideau ? 'le rideau' : 'la porte'; return p.cassee ? `Réparer ${n} : ${COUT} planches` : p.ferme ? `Ouvrir ${n}${p.pv < p.max ? ` (état ${Math.ceil(p.pv / p.max * 100)} %)` : ''}` : `${p.rideau ? 'Baisser' : 'Fermer'} ${n}`; }, utiliser: () => moi.actionner(p) };
    this.monde.poses.push(bloc); this.jeu.actions.push(p.action); this.L.push(p); this.poser(p);
    const s = this.attente[cle(p)]; if (s) { delete this.attente[cle(p)]; this.appliquer(p, s); }
    return p;
  }
  /** Vantaux à la place que dit p.t (0 ouvert, 1 fermé). */
  poser(p) { for (const v of p.vantaux) if (v.rideau) { v.pivot.scale.y = Math.max(0.001, p.t); v.pivot.visible = !p.cassee && p.t > 0.01; } else v.pivot.rotation.y = v.ferme + v.ouvre * (1 - p.t); }
  /** Les portes que les morts doivent enfoncer. */
  fermees() { return this.L.filter(p => p.ferme && !p.cassee); }
  maj_solide(p) { p.bloc.off = !p.ferme || p.cassee; this.jeu.barricades?.rebatir(); }
  gene(p) { const b = p.bloc, J = this.jeu, sur = (x, y, z, r) => Math.abs(y - p.y) < 1.2 && Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)) < r; return sur(J.x, J.y, J.z, 0.27) || J.horde?.L.some(m => m.etat !== 'mort' && sur(m.x, m.y, m.z, 0.3)); }
  actionner(p) {
    const J = this.jeu, inv = J.inventaire;
    if (p.cassee) { const n = inv.compter('planches'); if (n < COUT) return inv.avis(`Il faut ${COUT} planches (${n} dans le sac)`); inv.retirer('planches', COUT); p.cassee = false; p.ferme = false; p.pv = p.max; p.t = 0; this.poser(p); p.g.visible = true; for (const v of p.vantaux) v.pivot.visible = !v.rideau; J.son.jouer('coup'); return this.maj_solide(p); }
    if (!p.ferme && this.gene(p)) { J.son.jouer('vide'); return inv.avis('Quelqu’un est dans l’embrasure'); }
    p.ferme = !p.ferme; J.son.jouer('porte'); this.maj_solide(p);
  }
  /** Un mort cogne. */
  frapper(p, k = 1) {
    if (!p.ferme || p.cassee) return; const J = this.jeu, loin = Math.hypot(p.x - J.x, p.z - J.z) * 0.3; p.pv -= k; p.secoue = 0.3; J.son.jouer('coup', loin); J.son.jouer('craque', loin);
    if (p.pv <= 0) { this.casser(p); J.son.jouer('choc', loin); if (Math.hypot(p.x - J.x, p.z - J.z) < 16) J.inventaire?.avis('Une porte a cédé'); }
  }
  casser(p, eclats = true) {
    p.pv = 0; p.cassee = true; p.ferme = false; for (const v of p.vantaux) v.pivot.visible = false; const B = this.jeu.barricades;
    if (eclats && B) for (let i = 0; i < 5; i++) { const o = new THREE.Mesh(new THREE.BoxGeometry(0.16 + Math.random() * 0.2, 0.5 + Math.random() * 0.7, 0.045), this.mat(p.c)); const u = (Math.random() - 0.5) * (p.l - 0.4); o.position.set(p.axe === 'x' ? u : 0, 0.5 + Math.random() * 1.3, p.axe === 'x' ? 0 : u); o.rotation.y = p.axe === 'x' ? 0 : Math.PI / 2; p.g.add(o); B.tomber(p, o); }
    this.maj_solide(p);
  }
  appliquer(p, [ferme, pv, cassee]) { if (cassee) return this.casser(p, false); p.ferme = !!ferme; p.pv = Math.min(p.max, pv); p.t = p.ferme ? 1 : 0; this.poser(p); this.maj_solide(p); }
  etat() { const o = { ...this.attente }; for (const p of this.L) if (p.ferme || p.cassee || p.pv < p.max) o[cle(p)] = [p.ferme ? 1 : 0, p.pv, p.cassee ? 1 : 0]; return o; }
  restaurer(o) { this.attente = { ...o }; for (const p of this.L) { const s = this.attente[cle(p)]; if (s) { delete this.attente[cle(p)]; this.appliquer(p, s); } } }
  maj(dt) {
    while (PORTES.length) this.creer(PORTES.shift());
    const J = this.jeu, u = J.x - VILLE.x, v = J.z - VILLE.z; J.abrite = J.y < 2.5 && this.emprises.some(([x0, x1, z0, z1]) => u > x0 && u < x1 && v > z0 && v < z1);
    for (const p of this.L) {
      p.g.visible = (J.x > 200 || !!p.lot) && (!p.interieur || !!J.quartier?.voit(p.bat, p.k)) && Math.hypot(p.x - J.x, p.z - J.z) < p.vue;
      const but = p.ferme ? 1 : 0; if (p.t !== but && !p.cassee) { p.t = but > p.t ? Math.min(1, p.t + dt * 2.6) : Math.max(0, p.t - dt * 2.6); this.poser(p); }
      if (p.secoue > 0) { p.secoue = Math.max(0, p.secoue - dt); const s = Math.sin(p.secoue * 70) * p.secoue * 0.1; p.g.position.set(p.x + (p.axe === 'x' ? 0 : s), p.y, p.z + (p.axe === 'x' ? s : 0)); }
    }
  }
}
