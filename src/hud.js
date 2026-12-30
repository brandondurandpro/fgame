import { inRect, POOL_HALL, HANGARS } from './layout.js';

function place(x, z) {
  if (inRect(x, z, { x0: POOL_HALL.x - POOL_HALL.w / 2, x1: POOL_HALL.x + POOL_HALL.w / 2, z0: POOL_HALL.z - POOL_HALL.d / 2, z1: POOL_HALL.z + POOL_HALL.d / 2 })) return 'Aviation Survival Training Center';
  for (const h of HANGARS) if (Math.abs(x - h.x) < h.w / 2 && Math.abs(z - h.z) < h.d / 2) return h.name;
  if (z > 232 && x > -30 && x < 250) return 'Harbor — the docks';
  if (x > -480 && x < -120 && z > -25 && z < 212) return 'Coast Guard Air Station';
  if (x > -60 && x < 260 && z > -240 && z < -45) return 'Riverside neighborhood';
  if (x > -30 && x < 240 && z > 140) return 'Elizabeth City Harbor';
  if (Math.hypot(x - 500, z - 262) < 70) return 'Point Lighthouse';
  if (x > 390) return 'Atlantic beach';
  if (x < -480 && z > 80) return 'Wetlands';
  if (z > 240) return 'The Sound';
  return 'Coastal pine country';
}

export function createHud() {
  const $ = id => document.getElementById(id);
  let onWeather = () => {};
  for (const b of document.querySelectorAll('[data-weather]')) b.addEventListener('click', e => { e.stopPropagation(); onWeather(b.dataset.weather); b.blur(); });
  return {
    progress(label, p) { $('load-label').textContent = label; $('load-bar').style.width = `${p * 100}%`; },
    ready() { $('loading').hidden = true; $('hud').hidden = false; },
    error(e) { $('load-label').textContent = 'Error: ' + e.message; },
    weather(name) { for (const b of document.querySelectorAll('[data-weather]')) b.classList.toggle('on', b.dataset.weather === name); },
    onWeather(f) { onWeather = f; },
    toggle() { $('hud').hidden = !$('hud').hidden; },
    update(player, camera, it, fps) {
      const s = player.state, p = s.free ? camera.position : s.pos;
      $('place').textContent = place(p.x, p.z);
      $('status').textContent = `${s.free ? 'Free camera' : s.swimming ? 'Swimming — Space near an edge to climb out' : 'On foot'} · ${Math.round(fps)} fps`;
      const prompt = $('prompt');
      prompt.hidden = !it;
      if (it) prompt.textContent = `E — ${it.label()}`;
    },
  };
}
