// Sauvegarde dans le navigateur. Chaque module fournit etat() et restaurer(etat) ; ?neuf dans l’adresse efface la partie.
const CLE = 'fgame-cour-1';
export class Sauvegarde {
  constructor(jeu, modules) {
    Object.assign(this, { jeu, modules, t: 0, prete: false }); const u = new URLSearchParams(location.search); this.active = !u.has('ville') && !u.has('cuire');
    if (u.has('neuf')) { localStorage.removeItem(CLE); u.delete('neuf'); history.replaceState(null, '', location.pathname + (u.size ? '?' + u : '')); }
    addEventListener('pagehide', () => this.ecrire());
  }
  charger() {
    let d = null; try { d = this.active && JSON.parse(localStorage.getItem(CLE)); } catch (e) { console.warn('sauvegarde illisible : ' + e.message); }
    if (!d) return; for (const [k, m] of Object.entries(this.modules)) if (d.modules[k] != null) try { m.restaurer?.(d.modules[k]); } catch (e) { console.warn('restauration ' + k + ' : ' + e.message); }
    const J = this.jeu, p = d.joueur; if (p) { J.x = p.x; J.z = p.z; J.y = J.py = J.pivotY = p.y; J.cap = J.cy = p.cap; J.vie = p.vie; J.arme.balles = p.balles; J.arme.reserve = p.reserve; J.S.reset = true; }
  }
  ecrire() {
    const J = this.jeu; if (!this.active || !this.prete) return; const modules = {}; for (const [k, m] of Object.entries(this.modules)) modules[k] = m.etat?.() ?? null;
    const joueur = J.mode === 'pied' && !J.air ? { x: J.x, y: J.y, z: J.z, cap: J.cap, vie: J.vie ?? 1, balles: J.arme.balles, reserve: J.arme.reserve } : this.dernier; this.dernier = joueur;
    try { localStorage.setItem(CLE, JSON.stringify({ modules, joueur })); } catch (e) { console.warn('sauvegarde impossible : ' + e.message); }
  }
  /** La partie est chargée au premier pas de jeu, quand tout est construit. */
  maj(dt) { if (this.jeu.mode !== 'pied' && this.jeu.mode !== 'volant') return; if (!this.prete) { this.prete = true; this.charger(); } if ((this.t += dt) > 5) { this.t = 0; this.ecrire(); } }
}
