import * as THREE from 'three';
import { snow } from './world.js';

// Kameraflug beim allerersten Start: vom großen Weihnachtsbaum durchs Dorf, den Waldweg entlang, über Bach und Brücke,
// an Schneemann und Hütte vorbei, einmal um Chaska herum – und genau in die Spielkamera hinein.
// Antippen überspringt ihn.
const SECONDS = 14;
// Kamera [x, y, z] und Blickpunkt [x, y, z], in gleichen Zeitabständen
const KEYS = [
  [[27, 9.4, 3.5], [30.5, 6, 14]],            // hoch oben am Stern, das Dorf liegt darunter
  [[29.5, 9.6, 10], [30, 2, 27]],             // über die Spitze hinweg …
  [[30.4, 3.4, 22], [29, 1.6, 36]],           // … und im Sturzflug zwischen die Häuser
  [[31.2, 2, 33], [29.6, 1.6, 47]],
  [[30.6, 2.2, 47.5], [30.6, 1.8, 62]],
  [[29.8, 2.2, 63], [22.5, 1.7, 78]],         // knapp über dem Boden durch den Wald
  [[23, 2.2, 78], [28, 1.7, 93]],
  [[29.6, 3.4, 94], [27, 1.4, 109]],
  [[26, 8.4, 109], [22, 0.6, 134]],           // steil hinauf über Bach und Brücke
  [[25.6, 6.6, 128], [19.2, 0.8, 147]],
  [[25, 2.4, 143.5], [18.9, 0.9, 148.4]],     // hinunter und einmal um Chaska herum
  [[22.2, 1.5, 151.6], [18.8, 0.95, 148.5]],
];

export function createIntro(scene, camera, player) {
  const hint = document.createElement('div');
  hint.id = 'introhint'; hint.textContent = 'Tippen zum Überspringen';
  const eye = new THREE.CatmullRomCurve3([], false, 'catmullrom', 0.5), aim = new THREE.CatmullRomCurve3([], false, 'catmullrom', 0.5);
  const fog = { near: scene.fog.near, far: scene.fog.far }, far = camera.far;
  const look = new THREE.Vector3();
  let t = 0, active = false, done = null;

  const view = (k) => {                                      // im Flug etwas weiter sehen als im Spiel
    scene.fog.near = fog.near + 6 * k; scene.fog.far = fog.far + 18 * k;
    camera.far = far + 20 * k; camera.zoom = 1 - 0.14 * k;      // weiterer Blick: wirkt schneller
    camera.updateProjectionMatrix();
  };
  // In Kurven legt sich die Kamera hinein wie ein Flugzeug
  const A = new THREE.Vector3(), B = new THREE.Vector3();
  const yawAt = s => { eye.getPoint(s, A); aim.getPoint(s, B); return Math.atan2(B.x - A.x, B.z - A.z); };
  const bank = s => {
    let sum = 0;
    for (let i = -3; i <= 3; i++) {
      const m = Math.max(0.012, Math.min(0.988, s + i * 0.012));
      let d = yawAt(m + 0.012) - yawAt(m - 0.012); d = Math.atan2(Math.sin(d), Math.cos(d)); sum += d;
    }
    return THREE.MathUtils.clamp(sum / 7 * 1.6, -0.24, 0.24);
  };
  const end = () => {
    if (!active) return;
    active = false; view(0); hint.classList.remove('show'); setTimeout(() => hint.remove(), 600);
    document.body.classList.remove('intro');
    player.locked = false; removeEventListener('pointerdown', skip, true);
    done?.();
  };
  const skip = () => { if (t > 0.6) { t = SECONDS; end(); camera.position.copy(eye.points.at(-1)); } };

  return {
    get active() { return active; },
    get time() { return t; }, set time(v) { t = v; },
    // eyeEnd / lookEnd: Spielkamera am Startplatz, dort landet der Flug
    start(eyeEnd, lookEnd, onDone) {
      eye.points = [...KEYS.map(k => new THREE.Vector3(...k[0])), eyeEnd.clone()];
      aim.points = [...KEYS.map(k => new THREE.Vector3(...k[1])), lookEnd.clone()];
      t = 0; active = true; done = onDone; player.locked = true;
      document.body.classList.add('intro'); document.body.append(hint);
      setTimeout(() => { if (active) hint.classList.add('show'); }, 1500);
      addEventListener('pointerdown', skip, true);
    },
    update(dt) {
      t += dt;
      const p = Math.min(1, t / SECONDS);
      // sanft anfahren und weich landen, dazwischen gleichmäßig
      const a = 0.12, b = 0.22, v = 1 / (1 - (a + b) / 2);
      const s = p < a ? v * p * p / (2 * a) : p > 1 - b ? 1 - v * (1 - p) ** 2 / (2 * b) : v * (p - a / 2);
      eye.getPoint(s, camera.position); aim.getPoint(s, look);
      camera.lookAt(look);
      const k = 1 - THREE.MathUtils.smoothstep(p, 0.72, 1);
      camera.rotateZ(bank(s) * k * THREE.MathUtils.smoothstep(p, 0, 0.1));
      view(k);
      snow.center.lerpVectors(camera.position, look, 0.4); snow.center.y = 0;
      if (p >= 1) end();
    },
  };
}
