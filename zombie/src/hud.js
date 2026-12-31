// Affichage : objectif, munitions, réticule, menus.
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export class Hud {
  constructor() { this.prev = {}; this.subT = 0; this.arcs = []; }
  set(id, text) { if (this.prev[id] === text) return; this.prev[id] = text; $(id).textContent = text; }
  show(id, on) { const k = id + '?'; if (this.prev[k] === on) return; this.prev[k] = on; $(id).hidden = !on; }
  objective(t, sub = '') { this.set('objText', t); this.set('objSub', sub); const e = $('objective'); e.classList.remove('neuf'); void e.offsetWidth; e.classList.add('neuf'); }
  say(t, sec = 6) { $('subtitle').innerHTML = t.split('|').map(l => `<span>${esc(l)}</span>`).join(''); $('subtitle').classList.add('on'); this.subT = sec; }
  note(t) { const d = document.createElement('div'); d.textContent = t; $('notes').prepend(d); setTimeout(() => d.classList.add('fini'), 2200); setTimeout(() => d.remove(), 2900); while ($('notes').children.length > 4) $('notes').lastChild.remove(); }
  hit(kind) { const e = $('hit'); e.className = ''; void e.offsetWidth; e.className = kind; }
  damage(angle) { const d = document.createElement('i'); d.style.transform = `rotate(${angle}rad)`; $('dirs').append(d); this.arcs.push({ d, a: angle }); setTimeout(() => d.remove(), 1100); while ($('dirs').children.length > 5) $('dirs').firstChild.remove(); }
  update(dt, s) {
    if (this.subT > 0) { this.subT -= dt; if (this.subT <= 0) $('subtitle').classList.remove('on'); }
    this.set('mag', s.mag); this.set('reserve', s.reserve); this.set('weapon', s.weapon); this.set('kits', s.kits); this.show('kitbox', s.kits > 0); const h = Math.round(s.hp); if (this.prev.hp !== h) { this.prev.hp = h; $('lifebar').style.transform = `scaleX(${h / 100})`; $('life').classList.toggle('bas', h < 35); } const st = Math.round(s.stam * 50) / 50; if (this.prev.st !== st) { this.prev.st = st; $('breath').style.transform = `scaleX(${st})`; $('breath').style.opacity = st < 0.98 ? 1 : 0; }
    $('mag').classList.toggle('vide', s.low); const c = Math.round(s.cross); if (this.prev.c !== c) { this.prev.c = c; $('cross').style.setProperty('--e', c + 'px'); } const o = s.crossOn ? 1 : 0; if (this.prev.co !== o) { this.prev.co = o; $('cross').style.opacity = o; }
    this.show('prompt', !!s.prompt); if (s.prompt) { this.set('promptText', s.prompt); const p = Math.round((s.hold || 0) * 100); if (this.prev.hold !== p) { this.prev.hold = p; $('promptKey').style.setProperty('--p', p + '%'); } }
    this.show('boss', !!s.boss); if (s.boss) { const b = Math.round(s.boss.k * 200) / 200; if (this.prev.b !== b) { this.prev.b = b; $('bossbar').style.transform = `scaleX(${b})`; } this.set('bossname', s.boss.name); }
    this.show('timer', s.timer !== null && s.timer !== undefined); if (s.timer != null) { const t = Math.max(0, s.timer), a = Math.floor(t / 60), b = Math.floor(t % 60), c2 = Math.floor(t * 10 % 10); this.set('timer', `${a}:${String(b).padStart(2, '0')}.${c2}`); }
    const m = s.marker, e = $('marker'); this.show('marker', !!m); if (m) { e.style.transform = `translate(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px)`; this.set('markdist', m.d + ' m'); e.classList.toggle('bord', m.edge); }
  }
}
