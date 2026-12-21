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
  const start = e => {
    if (id !== null) return;
    id = e.pointerId; el.setPointerCapture(id);
    const r = el.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    el.classList.add('active'); state.active = true;
    set(e.clientX - cx, e.clientY - cy); e.preventDefault();
  };
  const move = e => { if (e.pointerId !== id) return; set(e.clientX - cx, e.clientY - cy); e.preventDefault(); };
  const end = e => {
    if (e.pointerId !== id) return;
    id = null; el.classList.remove('active'); state.active = false;
    knob.style.transform = ''; state.x = state.y = 0;
  };
  el.addEventListener('pointerdown', start);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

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
