import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildWorld, animated, snow } from './world.js';
import { Player } from './player.js';
import { createJoystick } from './joystick.js';
import { L } from './layout.js';
import { createInteraction } from './interact.js';
import { createSurprises } from './ueberraschung.js';
import { checkPassword } from './geheim.js';

const DEBUG = new URLSearchParams(location.search).has('debug');
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 38);
// Kamera schräg von oben, hinter Chaska im Süden. Abstand CAM_DIST, Neigung CAM_DEG
// (vorher 42°; flacher = man sieht weiter nach vorne). Zum Ausprobieren: ?cam=30
const CAM_DEG = +(new URLSearchParams(location.search).get('cam') || 35);
const CAM_DIST = +(new URLSearchParams(location.search).get("dist") || 7.0); // vorher 7.95
const CAM_OFFSET = new THREE.Vector3(0, CAM_DIST * Math.sin(CAM_DEG * Math.PI / 180), CAM_DIST * Math.cos(CAM_DEG * Math.PI / 180));
const LOOK_OFFSET = new THREE.Vector3(0, 0.7, -0.2);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // Im Querformat etwas näher, im Hochformat etwas weiter weg
  camera.fov = w > h ? 42 : 62;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const bar = document.getElementById('bar'), loadText = document.getElementById('loadtext');
let pWorld = 0, pPlayer = 0;
const progress = () => { const p = 0.7 * pWorld + 0.3 * pPlayer; bar.style.width = (p * 100).toFixed(0) + '%'; };

const loader = new GLTFLoader();
const player = new Player();
const joy = createJoystick(document.getElementById('joystick'), document.getElementById('knob'));

await Promise.all([
  buildWorld(scene, loader, p => { pWorld = p; progress(); }),
  player.load(loader, scene, p => { pPlayer = p; progress(); }),
]);
player.spawn(L.start);
camera.position.copy(player.pos).add(CAM_OFFSET);
// Passwort: einmal richtig eingegeben, merkt sich das Gerät es
const password = await askPassword();
document.getElementById('loading').classList.add('done');
const interaction = createInteraction(scene, player);
const surprises = createSurprises(scene, player, password);
player.loadExtra(loader); // Aufheben, Hüpfen, Tanzen im Hintergrund nachladen

// Zum Testen von außen
window.game = { scene, camera, player, renderer, joy, interaction, surprises };

const clock = new THREE.Clock();
const camTarget = new THREE.Vector3();
const dbg = document.getElementById('debug');
let frames = 0, fpsT = 0, fps = 0;

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  player.update(dt, joy.read());
  interaction.update(dt);
  surprises.update(dt);

  camTarget.copy(player.pos).add(LOOK_OFFSET);
  const want = camTarget.clone().add(CAM_OFFSET);
  camera.position.lerp(want, 1 - Math.exp(-5 * dt));
  camera.lookAt(camera.position.clone().sub(CAM_OFFSET));
  snow.center.copy(player.pos);
  for (const a of animated) a.update(dt, t);

  renderer.render(scene, camera);

  if (DEBUG) {
    frames++; fpsT += dt;
    if (fpsT > 0.5) { fps = frames / fpsT; frames = 0; fpsT = 0; }
    dbg.textContent = `${fps.toFixed(0)} fps · x ${player.pos.x.toFixed(1)} z ${player.pos.z.toFixed(1)} · ${renderer.info.render.triangles} tris · ${renderer.info.render.calls} calls${player.onIce ? ' · EIS' : ''}`;
  }
});

async function askPassword() {
  const KEY = 'chaska-passwort';
  const saved = localStorage.getItem(KEY);
  if (saved && await checkPassword(saved)) return saved;
  const box = document.getElementById('loading'), form = document.getElementById('pwform');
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
