// Virtueller Joystick unten in der Mitte + Tastatur (zum Testen am Mac)
export function createJoystick(el, knob) {
  const state = { x: 0, y: 0, active: false };
  const R = 46;
  let id = null, cx = 0, cy = 0;

  const set = (dx, dy) => {
    const d = Math.hypot(dx, dy), k = d > R ? R / d : 1;
    dx *= k; dy *= k;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const nx = dx / R, ny = dy / R, m = Math.hypot(nx, ny);
    const dead = 0.12;
    const f = m < dead ? 0 : (m - dead) / (1 - dead) / m;
    state.x = nx * f; state.y = ny * f;
  };
  // Ein neuer Finger übernimmt immer. Auf dem iPhone geht das Loslassen manchmal unter (Geschenk springt auf,
  // Systemgeste, Anruf); würde der Joystick dann auf den alten Finger warten, reagierte er nie wieder.
  const start = e => {
    id = e.pointerId;
    try { el.setPointerCapture(id); } catch {}
    const r = el.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    el.classList.add('active'); state.active = true;
    set(e.clientX - cx, e.clientY - cy); e.preventDefault();
  };
  const move = e => { if (e.pointerId === id) set(e.clientX - cx, e.clientY - cy); };
  state.reset = () => {
    id = null; el.classList.remove('active'); state.active = false;
    knob.style.transform = ''; state.x = state.y = 0;
  };
  const end = e => { if (e.pointerId === id) state.reset(); };
  el.addEventListener('pointerdown', start);
  // Am Fenster statt am Joystick: so kommt das Loslassen auch an, wenn inzwischen etwas darüberliegt
  addEventListener('pointermove', move);
  addEventListener('pointerup', end, true);
  addEventListener('pointercancel', end, true);
  // Safari soll aus der Berührung keine eigene Geste machen (Lupe, Doppeltipp, Wischen)
  for (const n of ['touchstart', 'touchmove']) el.addEventListener(n, e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  addEventListener('blur', state.reset);
  document.addEventListener('visibilitychange', () => { if (document.hidden) state.reset(); });

  const keys = new Set();
  addEventListener('keydown', e => keys.add(e.key.toLowerCase()));
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  state.read = () => {
    if (state.active) return { x: state.x, y: state.y };
    let x = 0, y = 0;
    if (keys.has('arrowleft') || keys.has('a')) x -= 1;
    if (keys.has('arrowright') || keys.has('d')) x += 1;
    if (keys.has('arrowup') || keys.has('w')) y -= 1;
    if (keys.has('arrowdown') || keys.has('s')) y += 1;
    const d = Math.hypot(x, y);
    return d ? { x: x / d, y: y / d } : { x: 0, y: 0 };
  };
  return state;
}
