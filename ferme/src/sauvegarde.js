// Sauvegarde dans le navigateur. Chaque module fournit etat() et restaurer(etat) ; ?neuf dans l’adresse efface la partie.
import { immeubleDe } from './plan.js';

const CLE = 'fgame-cour-1';
/** La partie enregistrée telle quelle, pour ce qui doit la connaître avant de bâtir ; null avec ?neuf, ?ville ou ?cuire. */
export function lirePartie() { const u = new URLSearchParams(location.search); if (u.has('neuf') || u.has('ville') || u.has('cuire')) return null; try { return JSON.parse(localStorage.getItem(CLE)); } catch { return null; } }
export class Sauvegarde {
  constructor(jeu, modules) {
    Object.assign(this, { jeu, modules, t: 0, prete: false }); const u = new URLSearchParams(location.search); this.active = !u.has('ville') && !u.has('cuire');
    if (u.has('neuf')) { localStorage.removeItem(CLE); u.delete('neuf'); history.replaceState(null, '', location.pathname + (u.size ? '?' + u : '')); }
    addEventListener('pagehide', () => this.ecrire());
  }
  /** La partie enregistrée, ou null. */
  lire() { try { return this.active ? JSON.parse(localStorage.getItem(CLE)) : null; } catch (e) { console.warn('sauvegarde illisible : ' + e.message); return null; } }
  charger() {
    const d = this.lire();
    const J = this.jeu; if (d) {
      for (const [k, m] of Object.entries(this.modules)) if (d.modules[k] != null) try { m.restaurer?.(d.modules[k]); } catch (e) { console.warn('restauration ' + k + ' : ' + e.message); }
      const p = d.joueur; if (p) { J.x = p.x; J.z = p.z; J.y = J.py = J.pivotY = p.y; J.cap = J.cy = p.cap; J.vie = p.vie; J.S.reset = true; this.dernier = p; if (p.y > 1.5) this.attente = { ...p }; }
      // les anciennes sauvegardes ne connaissent que le pistolet : ses balles et sa réserve suivent le joueur
      J.arme.restaurer(d.armes || { mags: { pistolet: p?.balles }, res: { munitions: p?.reserve } });
      const c = d.pickup; if (c) { Object.assign(J.pickup, { x: c.x, z: c.z, cap: c.cap, vx: 0, vz: 0, v: 0 }); J.pickup.poser(true); J.pickup.appliquer(0.016, { gaz: 0 }); }
    }
    this.modules.histoire?.commencer?.();
  }
  /** Où reposer le joueur : à pied, sa place ; au volant, à côté de la portière. */
  joueur() {
    const J = this.jeu, P = J.pickup, balles = { vie: J.vie ?? 1, balles: J.arme.mags.pistolet, reserve: J.arme.res.munitions };
    if (J.mode === 'pied' && !J.air) this.dernier = { x: J.x, y: J.y, z: J.z, cap: J.cap, ...balles };
    else if (J.mode === 'volant') this.dernier = { x: P.x + 1.6 * Math.cos(P.cap), y: P.y, z: P.z - 1.6 * Math.sin(P.cap), cap: P.cap, ...balles };
    return this.dernier;
  }
  ecrire() {
    const J = this.jeu; if (!this.active || !this.prete) return; const modules = {}; for (const [k, m] of Object.entries(this.modules)) modules[k] = m.etat?.() ?? null;
    const P = J.pickup;
    try { localStorage.setItem(CLE, JSON.stringify({ modules, armes: J.arme.sauver(), joueur: this.attente || this.joueur(), pickup: { x: P.x, z: P.z, cap: P.cap } })); } catch (e) { console.warn('sauvegarde impossible : ' + e.message); }
  }
  /** La partie est chargée au premier pas de jeu, quand tout est construit. */
  maj(dt) {
    const J = this.jeu; if (J.mode !== 'pied' && J.mode !== 'volant') return; if (!this.prete) { this.prete = true; this.charger(); }
    // reprise à l'étage d'un immeuble pas encore bâti : on retient le joueur le temps que ses planchers arrivent
    const a = this.attente; if (a) { const b = immeubleDe(a.x, a.y, a.z); if (!J.quartier || !b || J.quartier.tours.has(b.cle) || (this.patience = (this.patience || 0) + dt) > 20) this.attente = null; else { J.x = a.x; J.z = a.z; J.y = J.py = J.pivotY = a.y; J.vx = J.vy = J.vz = 0; } return; }
    if ((this.t += dt) > 5) { this.t = 0; this.ecrire(); }
  }
}
