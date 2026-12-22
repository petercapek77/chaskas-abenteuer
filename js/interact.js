import { L } from './layout.js';

const REACH = 1.9;   // so nah muss Chaska an der Tür von Tatti sein

// Knopf „Kaffee holen“ vor dem Café (die Geschenke öffnen sich von selbst, siehe ueberraschung.js)
export function createInteraction(player, coffee) {
  const btn = document.getElementById('action');
  const [x, z] = L.coffee;
  let near = false, had = false;
  btn.addEventListener('click', () => {
    if (!near || player.locked) return;
    btn.classList.remove('show');
    player.vel.set(0, 0, 0);
    had = true;
    coffee.play(() => { player.locked = false; });
  });
  return {
    coffee,
    update(dt, t) {
      coffee.update(dt, t);
      near = !player.locked && Math.hypot(x - player.pos.x, z - player.pos.z) < REACH;
      if (near) {
        const text = had ? '☕ Noch einen Kaffee' : '☕ Kaffee holen';
        if (btn.textContent !== text) btn.textContent = text;
      }
      btn.classList.toggle('show', near);
    },
  };
}
