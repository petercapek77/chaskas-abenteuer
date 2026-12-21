import { goldenSpots, addGolden } from './world.js';
import { CONTENT, ALL_DONE_HINT } from './content.js';
import { L } from './layout.js';

const REACH = 1.9;            // so nah muss Chaska an einer goldenen Stelle sein
const CARD_DELAY = 2.1;       // Sekunden nach Beginn des Aufhebens, bis die Karte erscheint
const SAVE_KEY = 'chaska-fortschritt';
const FINALE_POS = [L.bigTree[0], L.bigTree[1] + 5];

export function createInteraction(scene, player) {
  const $ = id => document.getElementById(id);
  const btn = $('action'), card = $('card'), counter = $('counter'), toast = $('toast');
  const ids = Object.keys(L.golden);
  const total = ids.length;

  if (new URLSearchParams(location.search).has('reset')) localStorage.removeItem(SAVE_KEY);
  let found = new Set();
  try { found = new Set(JSON.parse(localStorage.getItem(SAVE_KEY) || '[]')); } catch {}

  for (const s of goldenSpots) if (found.has(s.id)) s.state = 'off';
  const finale = addGolden(scene, 'FINALE', FINALE_POS, found.size >= total && !found.has('FINALE') ? 'on' : 'off');

  let near = null, busy = false, timer = 0, pending = null;

  const save = () => localStorage.setItem(SAVE_KEY, JSON.stringify([...found]));
  const updateCounter = () => {
    const n = ids.filter(id => found.has(id)).length;
    counter.innerHTML = `<span class="star">✦</span> ${n} / ${total}`;
    counter.classList.toggle('complete', n >= total);
  };
  updateCounter();

  const showToast = (text, ms = 4200) => {
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(showToast.t);
    showToast.t = setTimeout(() => toast.classList.remove('show'), ms);
  };

  const showCard = id => {
    const c = CONTENT[id] || { title: id, text: '' };
    card.querySelector('.find').textContent = c.find ? `Chaska findet ${c.find}` : '';
    card.querySelector('h2').textContent = c.title;
    const body = card.querySelector('.text');
    body.innerHTML = '';
    for (const para of String(c.text).split(/\n\n+/)) {
      const p = document.createElement('p');
      p.textContent = para;
      body.appendChild(p);
    }
    const img = card.querySelector('img');
    if (c.img) { img.src = c.img; img.hidden = false; } else { img.hidden = true; img.removeAttribute('src'); }
    card.classList.add('show');
    card.dataset.id = id;
  };

  const closeCard = () => {
    const id = card.dataset.id;
    card.classList.remove('show');
    player.locked = false;
    busy = false;
    const wasNew = !found.has(id);
    found.add(id); save(); updateCounter();
    if (wasNew && id !== 'FINALE' && ids.every(g => found.has(g))) {
      finale.state = 'on'; finale.fade = 0;
      setTimeout(() => showToast(ALL_DONE_HINT, 6000), 500);
    }
  };
  card.querySelector('button').addEventListener('click', closeCard);

  const start = spot => {
    busy = true;
    btn.classList.remove('show');
    player.locked = true;
    player.vel.set(0, 0, 0);
    player.faceTo(spot.x, spot.z);
    spot.state = 'fading'; spot.fade = 0;
    pending = spot.id;
    // Aufheben-Animation; falls noch nicht geladen, Karte etwas früher zeigen
    timer = player.playOnce('pickup') ? CARD_DELAY : 0.6;
  };
  btn.addEventListener('click', () => { if (near && !busy) start(near); });

  return {
    found,
    update(dt) {
      if (busy) {
        if (pending && (timer -= dt) <= 0) { showCard(pending); pending = null; }
        return;
      }
      near = null;
      let best = REACH;
      for (const s of goldenSpots) {
        if (s.state !== 'on') continue;
        const d = Math.hypot(s.x - player.pos.x, s.z - player.pos.z);
        if (d < best) { best = d; near = s; }
      }
      btn.classList.toggle('show', !!near);
    },
  };
}
