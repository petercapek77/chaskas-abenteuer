// Das Sternbild auf der Lichtung (Geschenk G4): Chaska heißt „Stern“ – also malt sie ihren eigenen an den Himmel.
// Fünf helle Sterne werden mit dem Finger in einem Zug verbunden (jeweils der übernächste), das ergibt einen fünfzackigen Stern.
// Bei Fehlgriffen passiert nichts; hebt sie den Finger, geht es am letzten Stern weiter. Antippen der Sterne reicht auch.
const HELP_AFTER = 5;            // Sekunden ohne Fortschritt, bis ein Lichtpunkt den nächsten Strich vormacht
const TAU = Math.PI * 2;
const ease = x => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;

const el = (tag, cls, parent, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  parent?.append(e);
  return e;
};

export function createStarSky() {
  const box = el('div', '', document.body); box.id = 'sternbild';
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  const canvas = el('canvas', '', box), g = canvas.getContext('2d');
  const head = el('div', 'head', box), count = el('div', 'count', head), task = el('div', 'task', head);
  const end = el('div', 'end', box), title = el('h2', '', end), text = el('p', '', end);
  const ok = el('button', '', end); ok.type = 'button';

  // Weicher Lichtpunkt als fertiges Bild (kein ctx.filter/shadowBlur: Safari)
  const dot = document.createElement('canvas'); dot.width = dot.height = 128;
  { const d = dot.getContext('2d'), r = d.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,250,230,1)'); r.addColorStop(0.12, 'rgba(255,240,195,.95)');
    r.addColorStop(0.35, 'rgba(255,215,130,.32)'); r.addColorStop(1, 'rgba(255,200,110,0)');
    d.fillStyle = r; d.fillRect(0, 0, 128, 128); }

  let W = 0, H = 0, R = 0, pts = [], far = [], open = false;
  let path = [], finger = null, idle = 0, solvedAt = -1, now = 0, grow = 1, sparks = [];

  const layout = () => {
    const k = Math.min(devicePixelRatio || 1, 2);
    W = box.clientWidth; H = box.clientHeight;
    canvas.width = W * k; canvas.height = H * k; g.setTransform(k, 0, 0, k, 0, 0);
    R = Math.min(W * 0.4, H * 0.23);
    const cx = W / 2, cy = H * 0.46;
    pts = [0, 1, 2, 3, 4].map(i => { const a = -Math.PI / 2 + i * TAU / 5; return { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) }; });
    pts.c = { x: cx, y: cy };
    let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    far = Array.from({ length: 150 }, () => ({ x: rnd() * W, y: rnd() * H * 0.86, r: 0.5 + rnd() ** 3 * 1.5, p: rnd() * TAU, v: 0.6 + rnd() * 1.6 }));
  };

  const last = () => path[path.length - 1];
  // Erlaubt ist vom letzten Stern aus der übernächste, solange der Strich noch fehlt
  const next = () => {
    if (!path.length) return [0, 1, 2, 3, 4];
    if (path.length === 1) return [(last() + 2) % 5, (last() + 3) % 5];
    return [(last() + (path[1] - path[0] + 5) % 5) % 5];
  };
  const hint = () => (path.length ? next()[0] : 0);

  const burst = (p, n, speed) => {
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = speed * (0.3 + Math.random()); sparks.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.6 + Math.random() * 0.8 }); }
  };
  const touch = e => {
    if (!open || solvedAt >= 0) return;
    const b = canvas.getBoundingClientRect();
    finger = { x: e.clientX - b.left, y: e.clientY - b.top };
    const reach = Math.max(34, R * 0.26);
    const hit = next().find(i => Math.hypot(pts[i].x - finger.x, pts[i].y - finger.y) < reach);
    if (hit === undefined) return;
    path.push(hit); idle = 0; grow = path.length > 1 && !e.dragging ? 0 : 1;
    burst(pts[hit], 10, 70);
    if (path.length === 6) { solvedAt = now; finger = null; burst(pts.c, 90, 190); box.classList.add('solved'); setTimeout(() => box.classList.add('ended'), 2300); }
  };
  canvas.addEventListener('pointerdown', e => { e.preventDefault(); canvas.setPointerCapture?.(e.pointerId); touch(e); });
  canvas.addEventListener('pointermove', e => {
    if (!finger) return;
    // auch schnelle Wische treffen: Zwischenpunkte mitnehmen
    const b = canvas.getBoundingClientRect(), x0 = finger.x + b.left, y0 = finger.y + b.top;
    const n = Math.max(1, Math.ceil(Math.hypot(e.clientX - x0, e.clientY - y0) / 20));
    for (let i = 1; i <= n && solvedAt < 0; i++) touch({ clientX: x0 + (e.clientX - x0) * i / n, clientY: y0 + (e.clientY - y0) * i / n, dragging: true });
  });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { finger = null; });
  addEventListener('resize', () => { if (open) layout(); });

  const glow = (p, size, a) => { g.globalAlpha = Math.max(0, Math.min(1, a)); g.drawImage(dot, p.x - size / 2, p.y - size / 2, size, size); g.globalAlpha = 1; };
  const line = (a, b, alpha = 1) => {
    for (const [w, c] of [[15, `rgba(255,205,110,${0.10 * alpha})`], [8, `rgba(255,215,130,${0.20 * alpha})`], [2.6, `rgba(255,246,215,${0.95 * alpha})`]]) {
      g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }
  };
  const mix = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

  const draw = dt => {
    g.clearRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round';
    const done = solvedAt >= 0 ? now - solvedAt : -1;
    for (const s of far) { g.globalAlpha = 0.35 + 0.35 * Math.sin(now * s.v + s.p); g.fillStyle = '#fff'; g.beginPath(); g.arc(s.x, s.y, s.r, 0, TAU); g.fill(); }
    g.globalAlpha = 1;

    if (done >= 0) {                                  // fertiger Stern füllt sich mit Licht
      const k = ease(done / 1.4), beat = 1 + 0.03 * Math.sin(done * 2.4);
      glow(pts.c, R * 5 * k * beat, 0.6 * k);
      g.globalAlpha = 0.92 * k; g.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * TAU / 10, r = i % 2 ? R * 0.382 : R; g.lineTo(pts.c.x + r * Math.cos(a), pts.c.y + r * Math.sin(a)); }
      g.closePath();
      const f = g.createRadialGradient(pts.c.x, pts.c.y, 0, pts.c.x, pts.c.y, R);
      f.addColorStop(0, '#fffbe8'); f.addColorStop(0.45, '#ffdf8c'); f.addColorStop(1, '#eeb04a');
      g.fillStyle = f; g.fill(); g.globalAlpha = 1;
    }
    grow = Math.min(1, grow + dt * 4);
    const fade = done >= 0 ? 1 - ease(done / 1.4) : 1;
    for (let i = 1; i < path.length; i++) line(pts[path[i - 1]], mix(pts[path[i - 1]], pts[path[i]], i === path.length - 1 ? ease(grow) : 1), fade);
    if (finger && path.length && done < 0) line(pts[last()], finger, 0.7);

    if (done < 0) {
      idle += finger && path.length ? dt * 0.4 : dt;
      if (idle > HELP_AFTER) {                         // vormachen: Lichtpunkt wandert den nächsten Strich entlang
        const from = path.length ? last() : 0, to = path.length ? hint() : 2, k = ((idle - HELP_AFTER) % 2.2) / 1.5;
        if (k < 1) for (let j = 0; j < 7; j++) { const q = k - j * 0.035; if (q > 0) glow(mix(pts[from], pts[to], q), 46 - j * 5, 0.9 - j * 0.12); }
      }
    }
    pts.forEach((p, i) => {
      const on = path.includes(i), wants = done < 0 && (path.length ? next().includes(i) : i === 0);
      const pulse = wants ? 1 + 0.28 * Math.sin(now * 4.5) : 1 + 0.06 * Math.sin(now * 2 + i);
      glow(p, (on ? 82 : wants ? 78 : 52) * pulse, (on || wants ? 1 : 0.75) * (done >= 0 ? 0.7 : 1));
      if (wants) { g.strokeStyle = `rgba(255,226,160,${0.45 + 0.25 * Math.sin(now * 4.5)})`; g.lineWidth = 1.5; g.beginPath(); g.arc(p.x, p.y, 24 * pulse, 0, TAU); g.stroke(); }
    });
    sparks = sparks.filter(s => (s.t += dt) < s.life);
    for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 30 * dt; glow(s, 14, 1 - s.t / s.life); }
  };

  return {
    get open() { return open; },
    // t: { aufgabe, titel, text, knopf }; löst auf, wenn sie weitertippt
    play(t, label) {
      count.textContent = label; task.textContent = t.aufgabe; title.textContent = t.titel; text.textContent = t.text; ok.textContent = t.knopf;
      path = []; sparks = []; finger = null; idle = 0; solvedAt = -1; open = true;
      box.className = 'show'; layout();
      let before = performance.now();
      const frame = ts => { if (!open) return; const dt = Math.min(0.05, Math.max(0, (ts - before) / 1000)); before = ts; now += dt; draw(dt); requestAnimationFrame(frame); };
      requestAnimationFrame(frame);
      return new Promise(resolve => ok.addEventListener('click', () => {
        box.classList.remove('show'); resolve();
        setTimeout(() => { open = false; }, 700);
      }, { once: true }));
    },
  };
}
