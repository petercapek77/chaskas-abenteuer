import * as THREE from 'three';
import { L } from './layout.js';

// Kaffee holen bei Tatti:
//  hingehen → bestellen → der Becher schwebt aus der Tür in ihre Hand → umdrehen → trinken → onDone
// Danach trägt Chaska den Becher mit sich und trinkt ihn beim Stehenbleiben aus.
// Leer ist er nach SIPS Schlucken, nach CARRY_MAX Sekunden oder am großen Weihnachtsbaum.
const SIPS = 3, CARRY_MAX = 120, TREE_DIST = 8;
const SIP_FIRST = 2.5, SIP_NEXT = 6;     // so lange muss sie stehen (Sekunden) bis zum ersten / nächsten Schluck
const SIP_TIME = 2.6;
const DOOR = new THREE.Vector3(L.cafe[0] + 2.35, 0.95, L.cafe[1]);   // hier kommt der Becher heraus
const STAND = [L.cafe[0] + 3.35, L.cafe[1]];                         // hier steht Chaska vor der Tür
const CAM_YAW = Math.PI / 2;                                         // Kamera im Osten, Blick aufs Café
const SHOT = {
  order: { yaw: CAM_YAW, dist: 4.7, deg: 13, lookY: 1.35 },
  fly:   { yaw: CAM_YAW + 0.55, dist: 4.1, deg: 13, lookY: 1.1 },    // schräg von rechts: man sieht den Becher kommen
  drink: { yaw: CAM_YAW, dist: 3.3, deg: 9, lookY: 1.05 },
};
const CUP_H = 0.15;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createCoffee(scene, camera, player) {
  const arm = createArm(player);
  const cup = makeCup(); scene.add(cup.group);
  const hearts = makeHearts(scene), sparkle = makeSparkle(scene);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xffc36b, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.position.set(DOOR.x + 0.25, 1.2, DOOR.z); glow.scale.set(2.6, 2.8, 1);
  scene.add(glow);
  const bubble = makeBubble(camera);

  let t = -1, step = '', done = null, holding = false, said = 0;
  let sips = 0, carried = 0, still = 0, sipT = -1, empty = false;   // Austrinken unterwegs
  const forward = new THREE.Vector3(), right = new THREE.Vector3(), hand = new THREE.Vector3();
  const mouth = new THREE.Vector3(), rest = new THREE.Vector3(), reach = new THREE.Vector3(), q = new THREE.Quaternion();
  const headFront = player.root.getObjectByName('headfront');
  const go = s => { step = s; t = 0; said = 0; };
  const headTop = () => new THREE.Vector3(player.pos.x, player.pos.y + 1.5, player.pos.z);
  cup.group.visible = false;

  // Zielpunkte für die Hand: Halten vor der Brust, Greifen nach vorn, Trinken am Mund
  function targets() {
    const h = player.root.rotation.y;
    forward.set(Math.sin(h), 0, Math.cos(h)); right.set(-Math.cos(h), 0, Math.sin(h));
    const s = arm.shoulder();
    rest.copy(s).addScaledVector(forward, 0.19).addScaledVector(right, 0.03); rest.y -= 0.11;
    reach.copy(s).addScaledVector(forward, 0.27); reach.y -= 0.03;
    headFront.getWorldPosition(mouth);
    mouth.addScaledVector(forward, 0.05).addScaledVector(right, 0.055); mouth.y -= 0.1;
  }

  // Wird vom Player nach der Animation aufgerufen (Arm überschreibt dann die Bewegung)
  let sip = 0, reachK = 0, armW = 0;
  player.afterPose = dt => {
    // beim Aufheben, Hüpfen und Tanzen braucht sie beide Hände: Becher kurz weg
    const away = empty || (t < 0 && player.busy && player.onceName !== 'shrug');
    const want = (holding && !away) || step === 'fly' ? 1 : 0;
    armW += (want - armW) * (1 - Math.exp(-7 * dt));
    if (armW < 0.01) {
      if (step !== 'fly') cup.group.visible = false;
      if (empty) { empty = false; holding = false; }
      return;
    }
    player.root.updateMatrixWorld(true);
    targets();
    hand.copy(rest).lerp(reach, reachK).lerp(mouth, sip);
    arm.solve(hand, right, armW);
    if (holding) {
      cup.group.visible = true;
      arm.palm(cup.group.position);
      cup.group.position.y += 0.02;
      // beim Trinken kippt der Becher zum Mund
      q.setFromAxisAngle(right, 0.6 * smooth(0.6, 1, sip));
      cup.group.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, player.root.rotation.y).premultiply(q);
      cup.group.scale.setScalar(t < 0 ? smooth(0.3, 0.9, armW) || 0.001 : 1);
    }
  };
  player.beforePose = () => arm.restore();

  // Unterwegs: beim Stehen ab und zu ein Schluck, irgendwann ist der Becher leer
  function carry(dt) {
    if (!holding || empty) return;
    if (sipT >= 0) {
      sipT += dt;
      sip = smooth(0, 0.8, sipT) * (1 - smooth(1.7, SIP_TIME, sipT));
      if (sipT >= SIP_TIME) { sipT = -1; sip = 0; sips++; still = 0; }
      return;
    }
    if (player.locked || player.busy) { still = 0; return; }
    carried += dt;
    const atTree = Math.hypot(player.pos.x - L.bigTree[0], player.pos.z - L.bigTree[1]) < TREE_DIST;
    if (sips >= SIPS ? still > 0.5 : (carried > CARRY_MAX || atTree)) {
      empty = true;
      sparkle.burst(cup.group.position);
      return;
    }
    // nach dem letzten Schluck zählt die Zeit auch beim Laufen
    still = sips >= SIPS || Math.hypot(player.vel.x, player.vel.z) < 0.1 ? still + dt : 0;
    if (sips < SIPS && still > (sips ? SIP_NEXT : SIP_FIRST)) sipT = 0;
  }

  return {
    get cup() { return { holding, sips, carried, empty }; },
    get state() { return { step, t }; },
    play(onDone) {
      done = onDone;
      sip = 0; sipT = -1; empty = false;
      holding = false;                       // bei „noch einem“ ist der alte Becher leer
      cup.group.visible = false;
      player.locked = true;
      player.shot = SHOT.order;
      document.body.classList.add('scene');
      player.walkTo(STAND[0], STAND[1], () => { player.faceTo(L.cafe[0], L.cafe[1]); go('order'); });
      go('walk');
    },
    update(dt, time) {
      cup.update(dt, time);
      hearts.update(dt);
      sparkle.update(dt);
      bubble.update(dt);
      const g = step === 'order' ? smooth(1.4, 2.4, t) : step === 'fly' ? 1 - smooth(0.8, 1.6, t) : 0;
      glow.material.opacity = g * (0.6 + 0.08 * Math.sin(time * 9));
      if (t < 0) { carry(dt); return; }
      t += dt;
      if (step === 'turn' || step === 'drink') player.light.position.set(player.pos.x + 1.7, 1.9, player.pos.z + 0.5); // Licht aufs Gesicht
      if (step === 'order') {
        if (t > 0.5 && said === 0) { said = 1; bubble.say('Einen Kaffee, bitte! ☕', headTop(), 1.7); }
        if (t > 2.5 && said === 1) { said = 2; player.shot = SHOT.fly; bubble.say('Kommt sofort!', new THREE.Vector3(DOOR.x + 0.3, 1.95, DOOR.z), 1.5); }
        if (t > 4.0) go('fly');
      } else if (step === 'fly') {
        // Becher schwebt im Bogen aus der Tür in die ausgestreckte Hand
        reachK = smooth(0, 0.6, t);
        const k = smooth(0.3, 1.7, t);
        arm.palm(hand); hand.y += 0.02;
        cup.group.visible = t > 0.3;
        cup.group.position.lerpVectors(DOOR, hand, k);
        cup.group.position.y += Math.sin(k * Math.PI) * 0.28;
        cup.group.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, player.root.rotation.y + (1 - k) * Math.PI * 2);
        cup.group.scale.setScalar(0.3 + 0.7 * smooth(0.3, 0.9, t));
        if (t > 1.75) { holding = true; sips = 0; carried = 0; still = 0; go('turn'); }
      } else if (step === 'turn') {
        reachK = 1 - smooth(0.1, 0.7, t);
        if (t > 0.45 && said === 0) { said = 1; player.faceTo(player.pos.x + 5, player.pos.z); player.shot = SHOT.drink; }
        if (t > 1.7) go('drink');
      } else if (step === 'drink') {
        // zwei Schlucke
        sip = smooth(0, 0.8, t) * (1 - smooth(1.9, 2.4, t) * 0.55 + smooth(2.7, 3.1, t) * 0.55) * (1 - smooth(4.1, 4.8, t));
        if (t > 4.3 && said === 0) { said = 1; hearts.burst(headTop()); bubble.say('Mmmh, so gut!', headTop(), 2.0); }
        if (t > 6.6) {
          t = -1; step = ''; sip = 0; reachK = 0;
          player.shot = null;
          document.body.classList.remove('scene');
          const cb = done; done = null; cb?.();
        }
      }
    },
  };
}

// ---------- Arm ----------
// Zwei-Knochen-IK für den rechten Arm: Hand zum Ziel, Ellenbogen nach außen-unten.
function createArm(player) {
  const bone = n => player.root.getObjectByName(n);
  const up = bone('RightArm'), fore = bone('RightForeArm'), wrist = bone('RightHand');
  const keep = [up, fore].map(b => ({ b, q: new THREE.Quaternion(), on: false }));
  const S = new THREE.Vector3(), E = new THREE.Vector3(), W = new THREE.Vector3(), T = new THREE.Vector3();
  const n = new THREE.Vector3(), p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), NE = new THREE.Vector3();
  const dq = new THREE.Quaternion(), wq = new THREE.Quaternion(), pq = new THREE.Quaternion();

  const aim = (bn, from, to) => {            // dreht den Knochen in der Welt von Richtung "from" nach "to"
    dq.setFromUnitVectors(from.normalize(), to.normalize());
    bn.getWorldQuaternion(wq).premultiply(dq);
    bn.parent.getWorldQuaternion(pq).invert();
    bn.quaternion.copy(pq.multiply(wq));
    bn.updateMatrixWorld(true);
  };
  return {
    shoulder: () => up.getWorldPosition(S),
    // Der Mixer schreibt Knochen nur bei Änderungen – deshalb vor jedem Schritt zurücksetzen
    restore() { for (const k of keep) if (k.on) { k.b.quaternion.copy(k.q); k.on = false; } },
    solve(target, right, w) {
      for (const k of keep) { k.q.copy(k.b.quaternion); k.on = true; }
      up.getWorldPosition(S); fore.getWorldPosition(E); wrist.getWorldPosition(W);
      const la = S.distanceTo(E), lb = E.distanceTo(W);
      T.copy(W).lerp(target, w);
      n.copy(T).sub(S);
      const d = THREE.MathUtils.clamp(n.length(), Math.abs(la - lb) + 0.01, (la + lb) * 0.995);
      n.normalize();
      // Ellenbogenrichtung: aus der Animation weich nach außen-unten
      p.copy(right).multiplyScalar(0.55); p.y -= 1; p.normalize();
      a.copy(E).sub(S).normalize(); p.lerp(a, 1 - w);
      p.addScaledVector(n, -p.dot(n)).normalize();
      const x = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - x * x));
      NE.copy(S).addScaledVector(n, x).addScaledVector(p, h);
      aim(up, a.copy(E).sub(S), b.copy(NE).sub(S));
      fore.getWorldPosition(E); wrist.getWorldPosition(W);
      T.copy(S).addScaledVector(n, d);
      aim(fore, a.copy(W).sub(E), b.copy(T).sub(E));
    },
    // Handfläche: ein Stück hinter dem Handgelenk
    palm(out) {
      fore.getWorldPosition(E); wrist.getWorldPosition(out);
      a.copy(out).sub(E).normalize();
      return out.addScaledVector(a, 0.06);
    },
  };
}

// ---------- Becher ----------
function makeCup() {
  const group = new THREE.Group();
  const paper = new THREE.MeshStandardMaterial({ color: 0xfff4e2, roughness: 0.8, emissive: 0x3a2c1c });
  const lid = new THREE.MeshStandardMaterial({ color: 0x6b3f22, roughness: 0.5, emissive: 0x1c0f06 });
  const r0 = 0.04, r1 = 0.055, H = CUP_H;
  const at = y => r0 + (r1 - r0) * (y / H);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, H, 24), paper);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(at(H * 0.78) + 0.002, at(H * 0.22) + 0.002, H * 0.56, 24, 1, true),
    new THREE.MeshStandardMaterial({ map: sleeveTexture(), roughness: 0.85, emissive: 0x2a0a08 }));
  const top = new THREE.Mesh(new THREE.CylinderGeometry(r1 * 0.92, r1 * 1.1, 0.018, 24), lid);
  top.position.y = H / 2 + 0.008;
  group.add(body, sleeve, top);

  // Dampf: kleine Wölkchen, die aufsteigen (in der Welt immer nach oben)
  const steam = [];
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    group.add(s); steam.push(s);
  }
  const inv = new THREE.Quaternion();
  return {
    group,
    update(dt, t) {
      if (!group.visible) return;
      inv.copy(group.quaternion).invert();
      steam.forEach((s, i) => {
        const k = (t * 0.45 + i / steam.length) % 1;
        s.position.set(Math.sin(t * 1.7 + i * 2) * 0.02 * k, k * 0.24, Math.cos(t * 1.3 + i) * 0.02 * k).applyQuaternion(inv);
        s.position.y += H / 2;
        s.scale.setScalar(0.05 + k * 0.1);
        s.material.opacity = 0.38 * Math.sin(k * Math.PI);
      });
    },
  };
}

function sleeveTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#b5493c'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#fff1d8'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 62px "Marker Felt", "Chalkboard SE", "Comic Sans MS", cursive';
  g.fillText('Tatti', 128, 66); g.fillText('Tatti', 384, 66);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.wrapS = THREE.RepeatWrapping; t.offset.x = 0.25;
  return t;
}

let dot = null;
function dotTexture() {
  if (dot) return dot;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return dot = new THREE.CanvasTexture(c);
}

// ---------- Herzchen ----------
function makeHearts(scene) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#ff6f7d';
  g.beginPath(); g.moveTo(32, 56);
  g.bezierCurveTo(-8, 28, 12, 2, 32, 20); g.bezierCurveTo(52, 2, 72, 28, 32, 56); g.fill();
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const list = Array.from({ length: 6 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
    s.visible = false; scene.add(s);
    return { s, i, base: new THREE.Vector3() };
  });
  let t = -1;
  return {
    burst(pos) { t = 0; for (const h of list) h.base.copy(pos); },
    update(dt) {
      if (t < 0) return;
      t += dt;
      for (const h of list) {
        const k = (t - h.i * 0.16) / 1.6;
        h.s.visible = k > 0 && k < 1;
        if (!h.s.visible) continue;
        const side = (h.i % 2 ? 1 : -1) * (0.3 + 0.09 * h.i);
        h.s.position.set(h.base.x + 0.1, h.base.y - 0.35 + k * 0.75, h.base.z + side + Math.sin(k * 6 + h.i) * 0.05);
        h.s.scale.setScalar(0.17 * Math.min(1, k * 5));
        h.s.material.opacity = 1 - smooth(0.6, 1, k);
      }
      if (t > 3) t = -1;
    },
  };
}

// ---------- Glitzern, wenn der Becher leer ist ----------
function makeSparkle(scene) {
  const list = Array.from({ length: 10 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xffdf8a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.visible = false; scene.add(s);
    const a = i / 10 * Math.PI * 2;
    return { s, dir: new THREE.Vector3(Math.cos(a), 0.5 + 0.5 * Math.sin(i * 2.4), Math.sin(a)) };
  });
  const base = new THREE.Vector3();
  let t = -1;
  return {
    burst(pos) { base.copy(pos); t = 0; },
    update(dt) {
      if (t < 0) return;
      t += dt;
      const k = Math.min(1, t / 0.9);
      for (const p of list) {
        p.s.visible = k < 1;
        p.s.position.copy(base).addScaledVector(p.dir, 0.38 * (1 - (1 - k) * (1 - k)));
        p.s.scale.setScalar(0.16 * (1 - k * 0.6));
        p.s.material.opacity = 1 - k;
      }
      if (k >= 1) t = -1;
    },
  };
}

// ---------- Sprechblase ----------
function makeBubble(camera) {
  const el = document.getElementById('bubble');
  const at = new THREE.Vector3(), v = new THREE.Vector3();
  let left = 0;
  return {
    say(text, pos, sec) { el.textContent = text; at.copy(pos); left = sec; el.classList.add('show'); },
    update(dt) {
      if (left <= 0) return;
      left -= dt;
      if (left <= 0) { el.classList.remove('show'); return; }
      v.copy(at).project(camera);
      el.style.left = Math.min(0.72, Math.max(0.28, v.x * 0.5 + 0.5)) * 100 + '%';
      el.style.top = Math.max(0.12, -v.y * 0.5 + 0.5) * 100 + '%';
    },
  };
}
