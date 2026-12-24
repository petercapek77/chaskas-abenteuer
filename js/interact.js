import { L } from './layout.js';

const REACH = 1.9;   // so nah muss Chaska an der Tür von Tatti sein

// Ein Knopf für das, was gerade in der Nähe ist: „Kaffee holen“ vor dem Café oder ein offenes Geschenk nochmal ansehen
// (geschlossene Geschenke öffnen sich von selbst, siehe ueberraschung.js)
export function createInteraction(player, coffee, surprises) {
  const btn = document.getElementById('action');
  const [x, z] = L.coffee;
  let target = null, had = false;
  btn.addEventListener('click', () => {
    if (!target || player.locked) return;
    const g = target.gift;
    btn.classList.remove('show');
    if (g) { surprises().replay(g); return; }
    player.vel.set(0, 0, 0);
    had = true;
    coffee.play(() => { player.locked = false; });
  });
  return {
    coffee,
    update(dt, t) {
      coffee.update(dt, t);
      const d = Math.hypot(x - player.pos.x, z - player.pos.z), open = surprises().near();
      target = player.locked ? null : open && (d >= REACH || open.dist < d) ? open : d < REACH ? { gift: null } : null;
      if (target) {
        const text = target.gift ? '🎁 Nochmal ansehen' : had ? '☕ Noch einen Kaffee' : '☕ Kaffee holen';
        if (btn.textContent !== text) btn.textContent = text;
      }
      btn.classList.toggle('show', !!target);
    },
  };
}
