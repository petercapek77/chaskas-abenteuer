import * as THREE from 'three';
import { createModelLoader } from './laden.js';
import { buildWorld, animated, snow } from './world.js';
import { Player } from './player.js';
import { createJoystick } from './joystick.js';
import { L } from './layout.js';
import { createInteraction } from './interact.js';
import { createSurprises } from './ueberraschung.js';
import { checkPassword } from './geheim.js';
import { createFootprints } from './footprints.js';
import { createCoffee } from './kaffee.js';
import { createIntro } from './intro.js';
import { createAmbience } from './klang.js';
import { createWelcome } from './begruessung.js';
import { START } from './content.js';

const DEBUG = new URLSearchParams(location.search).has('debug');
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 38);
// Kamera schräg von oben, hinter Chaska im Süden – mit „intelligenter“ Führung:
//   steht sie: 7.0 m · läuft sie: bis 7.6 m (mehr Überblick) · Aufgabe (aufheben, Geschenk): 4.4 m, flacher, näher an ihr Gesicht
const Q = new URLSearchParams(location.search);
const CAM = {
  stand: { dist: +(Q.get('dist') || 7.0), deg: +(Q.get('cam') || 30), lookY: 0.7 },
  walk:  { dist: 7.6, deg: 30, lookY: 0.7 },
  task:  { dist: 4.4, deg: 24, lookY: 0.95 },
};
const cam = { dist: CAM.stand.dist, deg: CAM.stand.deg, lookY: CAM.stand.lookY, move: 0, yaw: 0 };
// Drehung der Kamera um Chaska (yaw 0 = Kamera im Süden, Blick nach Norden).
// Läuft sie vorwärts oder seitlich, dreht die Kamera langsam in ihre Laufrichtung;
// läuft sie zurück (auf die Kamera zu), bleibt die Kamera, wo sie ist.
const YAW_RATE = 0.9;                     // wie schnell die Kamera nachzieht (1/s)
const YAW_MAX = 50 * Math.PI / 180;       // höchstens 50°/s
const COS_FULL = Math.cos(70 * Math.PI / 180), COS_NONE = Math.cos(115 * Math.PI / 180);
const moveDir = { x: 0, z: 0, on: false }; // gewollte Laufrichtung (Welt), aus dem Joystick
// Joystick relativ zur Kamera: „oben“ ist dort, wohin die Kamera beim Aufsetzen des Daumens schaut.
// Solange der Daumen bleibt, bleibt die Richtung fest – so läuft Chaska geradeaus weiter,
// während die Kamera sich zu ihr dreht (kein Im-Kreis-Laufen).
let frameYaw = 0, held = false;
function toWorld(inp) {
  const active = Math.hypot(inp.x, inp.y) > 0.05;
  if (!active || !held) frameYaw = cam.yaw;
  held = active;
  const c = Math.cos(frameYaw), s = Math.sin(frameYaw);
  const x = inp.x * c + inp.y * s, z = -inp.x * s + inp.y * c;
  const m = Math.hypot(x, z);
  moveDir.on = m > 0.3; if (moveDir.on) { moveDir.x = x / m; moveDir.z = z / m; }
  return { x, y: z };
}
const CAM_OFFSET = new THREE.Vector3();
const LOOK_OFFSET = new THREE.Vector3(0, 0.7, -0.2);
function updateCamRig(dt) {
  // Laufen weich mitteln, damit kurzes Anhalten nicht gleich zoomt
  const speed = Math.hypot(player.vel.x, player.vel.z) / 1.3;
  cam.move += (Math.min(1, speed) - cam.move) * (1 - Math.exp(-(speed > cam.move ? 1.2 : 0.8) * dt));
  const task = player.locked && !intro.active;
  const shot = player.shot;                // feste Einstellung einer Zwischenszene
  const goal = shot || (task ? CAM.task : {
    dist: CAM.stand.dist + (CAM.walk.dist - CAM.stand.dist) * cam.move,
    deg: CAM.stand.deg, lookY: CAM.stand.lookY,
  });
  // Hinein zur Aufgabe zügig, wieder hinaus gemächlich
  const k = 1 - Math.exp(-(task ? 2.2 : 1.1) * dt);
  cam.dist += (goal.dist - cam.dist) * k;
  cam.deg += (goal.deg - cam.deg) * k;
  cam.lookY += (goal.lookY - cam.lookY) * k;
  if (shot) {
    let d = shot.yaw - cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    cam.yaw += d * (1 - Math.exp(-2.2 * dt));
  } else if (moveDir.on && !task) {
    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);           // Blickrichtung der Kamera
    const dot = fx * moveDir.x + fz * moveDir.z;                       // 1 = vorwärts, 0 = seitlich, -1 = zurück
    const w = THREE.MathUtils.clamp((dot - COS_NONE) / (COS_FULL - COS_NONE), 0, 1);
    if (w > 0) {
      const target = Math.atan2(-moveDir.x, -moveDir.z);
      let d = target - cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      const step = THREE.MathUtils.clamp(d * YAW_RATE * w * Math.min(1, speed + 0.2) * dt, -YAW_MAX * dt, YAW_MAX * dt);
      cam.yaw += step;
    }
  }
  const r = cam.deg * Math.PI / 180, h = cam.dist * Math.cos(r);
  CAM_OFFSET.set(Math.sin(cam.yaw) * h, cam.dist * Math.sin(r), Math.cos(cam.yaw) * h);
  // dx/dz: Blickmitte neben Chaska (Gespräch zu zweit)
  LOOK_OFFSET.set(-Math.sin(cam.yaw) * 0.2 + (shot?.dx || 0), cam.lookY, -Math.cos(cam.yaw) * 0.2 + (shot?.dz || 0));
}
{ const r = cam.deg * Math.PI / 180; CAM_OFFSET.set(0, cam.dist * Math.sin(r), cam.dist * Math.cos(r)); }

function resize() {
  const w = innerWidth, h = document.body.clientHeight || innerHeight;   // Body = ganzer Bildschirm, siehe html.app
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // Im Querformat etwas näher, im Hochformat etwas weiter weg
  camera.fov = w > h ? 42 : 62;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const bar = document.getElementById('bar');
let pWorld = 0, pPlayer = 0;
const progress = () => { const p = 0.7 * pWorld + 0.3 * pPlayer; bar.style.width = (p * 100).toFixed(0) + '%'; };

const loader = createModelLoader();
const player = new Player();
const ambience = createAmbience(document.querySelector('#film video'));   // muss vor dem „Los“-Tippen bereit sein
const joy = createJoystick(document.getElementById('joystick'), document.getElementById('knob'));

await Promise.all([
  buildWorld(scene, loader, p => { pWorld = p; progress(); }),
  player.load(loader, scene, p => { pPlayer = p; progress(); }),
]).catch(err => { window.ladenGescheitert?.(); throw err; });
window.ladenFertig?.();
player.spawn(L.start);
camera.position.copy(player.pos).add(CAM_OFFSET);
// Passwort: einmal richtig eingegeben, merkt sich das Gerät es
const password = await askPassword();
const interaction = createInteraction(player, createCoffee(scene, camera, player), () => surprises);
const surprises = createSurprises(scene, player, password, camera);
const footprints = createFootprints(scene, player);
// Kameraflug nur beim allerersten Start (noch kein Geschenk gefunden); die Geschenke bleiben dabei versteckt
const intro = createIntro(scene, camera, player);
if (surprises.fresh) {
  updateCamRig(0);
  const at = player.pos.clone().add(LOOK_OFFSET), eye = at.clone().add(CAM_OFFSET);
  for (const g of surprises.gifts) g.hide = true;
  intro.start(eye, at, () => {
    for (const g of surprises.gifts) g.hide = false;
    createWelcome(player, camera).play(START);       // danach erklärt Chaska, was zu tun ist
  });
  intro.update(0);
  renderer.render(scene, camera);          // Grafik vorbereiten, solange das Ladebild noch davor liegt
}
{ const box = document.getElementById('loading'); box.classList.add('done'); setTimeout(() => box.remove(), 1000); }
ambience.start();
player.loadExtra(loader); // Aufheben, Hüpfen, Tanzen im Hintergrund nachladen

// Zum Testen von außen
window.game = { scene, camera, player, renderer, joy, interaction, surprises, cam, footprints, intro, ambience };

const clock = new THREE.Clock();
const camTarget = new THREE.Vector3();
const dbg = document.getElementById('debug');
let frames = 0, fpsT = 0, fps = 0;
let wasLocked = false;

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (surprises.filmOpen) return;   // Spiel hält an, damit Film und Sternbild auf dem Handy flüssig laufen
  const t = clock.elapsedTime;
  player.update(dt, toWorld(joy.read()));
  interaction.update(dt, t);
  surprises.update(dt);
  if (player.locked && !wasLocked) joy.reset();   // Geschenk oder Szene beginnt: Daumen loslassen
  wasLocked = player.locked;
  footprints.update(dt);

  updateCamRig(dt);
  camTarget.copy(player.pos).add(LOOK_OFFSET);
  const want = camTarget.clone().add(CAM_OFFSET);
  if (intro.active) intro.update(dt);
  else {
    camera.position.lerp(want, 1 - Math.exp(-5 * dt));
    camera.lookAt(camera.position.clone().sub(CAM_OFFSET));
    snow.center.copy(player.pos);
  }
  for (const a of animated) a.update(dt, t);

  renderer.render(scene, camera);

  if (DEBUG) {
    frames++; fpsT += dt;
    if (fpsT > 0.5) { fps = frames / fpsT; frames = 0; fpsT = 0; }
    dbg.textContent = `${fps.toFixed(0)} fps · x ${player.pos.x.toFixed(1)} z ${player.pos.z.toFixed(1)} · ${renderer.info.render.triangles} tris · ${renderer.info.render.calls} calls${player.onIce ? ' · EIS' : ''}`;
  }
});

async function askPassword() {
  const KEY = 'chaska-passwort-2';
  localStorage.removeItem('chaska-passwort');    // aus der Testzeit: Passwort muss neu eingegeben werden
  // Link mit ?reset: vergisst Passwort und Spielstand sofort, schon vor der Passwortfrage
  if (new URLSearchParams(location.search).has('reset')) { localStorage.removeItem(KEY); localStorage.removeItem('chaska-geschenke-2'); }
  const saved = localStorage.getItem(KEY);
  const box = document.getElementById('loading'), form = document.getElementById('pwform');
  if (saved && await checkPassword(saved)) {
    // „Von vorn spielen“: erst auf „Los“ warten. Die Berührung erlaubt Safari den Klang, bevor der Kameraflug beginnt
    if (sessionStorage.getItem('chaska-nochmal')) {
      box.classList.add('ask', 'nurlos');
      await new Promise(r => form.addEventListener('submit', e => { e.preventDefault(); r(); }, { once: true }));
      sessionStorage.removeItem('chaska-nochmal');
    }
    return saved;
  }
  const input = document.getElementById('pw'), err = document.getElementById('pwerr');
  box.classList.add('ask');
  return new Promise(resolve => {
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const pw = input.value.trim();
      err.textContent = '';
      if (pw && await checkPassword(pw)) {
        localStorage.setItem(KEY, pw);
        input.blur();
        resolve(pw);
      } else {
        err.textContent = 'Hmm, das war’s nicht. Kleiner Tipp: quiek 🐭';
        form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
      }
    });
  });
}
