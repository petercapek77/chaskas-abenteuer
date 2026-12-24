// Der Marktstand (Geschenk G6): Drei goldene Lose, die sie mit dem Finger freirubbelt.
// Was darunter steht, hängt nur von der Reihenfolge ab, nicht vom Los: So ist die Niete immer das zweite.
const COLS = 12, ROWS = 5;       // Raster, das mitzählt, wie viel schon freigerubbelt ist
const ENOUGH = 0.55;             // ab diesem Anteil verschwindet der Rest der Goldschicht

const el = (tag, cls, parent, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  parent?.append(e);
  return e;
};

export function createMarket(url) {
  const box = el('div', '', document.body); box.id = 'markt';
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  const img = el('img', '', box); img.alt = ''; img.draggable = false;
  const inner = el('div', 'innen', box);
  const head = el('div', 'head', inner), count = el('div', 'count', head), task = el('div', 'task', head);
  const cards = el('div', 'lose', inner);
  const end = el('div', 'end', inner), title = el('h2', '', end);
  const ok = el('button', '', end); ok.type = 'button';
  let open = false, prizes = [], used = 0, done = 0, paints = [];

  const makeCard = () => {
    const card = el('div', 'los', cards), kind = el('div', 'art', card), text = el('div', 'text', card);
    const canvas = el('canvas', '', card), g = canvas.getContext('2d');
    let W = 0, H = 0, last = null, taken = false, free = false;
    const cells = new Set();

    const paint = () => {                                     // Goldschicht
      if (taken) return;
      const k = Math.min(devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = W * k; canvas.height = H * k; g.setTransform(k, 0, 0, k, 0, 0);
      const f = g.createLinearGradient(0, 0, W, H);
      [[0, '#d99a35'], [0.3, '#f7dc8f'], [0.48, '#e3ab48'], [0.7, '#fbe7a8'], [1, '#cf8f2c']].forEach(([p, c]) => f.addColorStop(p, c));
      g.fillStyle = f; g.fillRect(0, 0, W, H);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(140,85,15,.22)'; g.font = '15px Georgia, serif';
      for (let y = 0, r = 0; y < H + 20; y += 25, r++) for (let x = r % 2 ? 0 : 20; x < W + 20; x += 40) g.fillText('✦', x, y);
      g.fillStyle = '#7a4a0c'; g.font = 'italic 700 23px Georgia, serif'; g.fillText('Rubbel mich', W / 2, H / 2);
    };
    paints.push(paint);

    const scratch = p => {
      if (!taken) {                                           // erste Berührung: jetzt entscheidet sich, was darunter ist
        taken = true;
        const d = prizes[used++];
        kind.textContent = d.art; text.textContent = d.text; card.classList.toggle('niete', !!d.niete);
      }
      const from = last || p, width = Math.max(34, H * 0.34), n = Math.max(1, Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / 6));
      g.globalCompositeOperation = 'destination-out'; g.lineCap = 'round'; g.lineWidth = width;
      g.beginPath(); g.moveTo(from.x, from.y); g.lineTo(p.x + 0.01, p.y); g.stroke();
      for (let i = 1; i <= n; i++) {
        const x = from.x + (p.x - from.x) * i / n, y = from.y + (p.y - from.y) * i / n;
        for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (Math.hypot((c + 0.5) * W / COLS - x, (r + 0.5) * H / ROWS - y) < width / 2) cells.add(c * ROWS + r);
      }
      last = p;
      if (cells.size < COLS * ROWS * ENOUGH) return;
      free = true; card.classList.add('frei');
      if (++done === 3) setTimeout(() => box.classList.add('ended'), 1300);
    };
    const pos = e => {                                        // die Lose liegen schräg: in ihr eigenes Maß zurückrechnen
      const b = canvas.getBoundingClientRect(), a = -parseFloat(getComputedStyle(card).getPropertyValue('--w')) * Math.PI / 180;
      const x = e.clientX - (b.left + b.width / 2), y = e.clientY - (b.top + b.height / 2);
      return { x: x * Math.cos(a) - y * Math.sin(a) + W / 2, y: x * Math.sin(a) + y * Math.cos(a) + H / 2 };
    };
    canvas.addEventListener('pointerdown', e => { if (free) return; e.preventDefault(); canvas.setPointerCapture?.(e.pointerId); last = null; scratch(pos(e)); });
    canvas.addEventListener('pointermove', e => { if (last && !free) scratch(pos(e)); });
    for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { last = null; });
  };

  return {
    get open() { return open; },
    // t: { aufgabe, lose: [{ art, text, niete }], titel, knopf }; löst auf, wenn sie weitertippt
    play(t, label) {
      count.textContent = label; task.textContent = t.aufgabe; title.textContent = t.titel; ok.textContent = t.knopf;
      prizes = t.lose; used = done = 0; paints = [];
      if (!img.src) img.src = url;
      cards.replaceChildren(); for (let i = 0; i < 3; i++) makeCard();
      open = true; box.className = 'show';
      paints.forEach(p => p());
      return new Promise(resolve => ok.addEventListener('click', () => {
        box.classList.remove('show'); resolve();
        setTimeout(() => { open = false; }, 700);
      }, { once: true }));
    },
  };
}
