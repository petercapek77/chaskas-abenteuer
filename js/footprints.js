import * as THREE from 'three';
import { inIce } from './layout.js';
import { skipBody } from './player.js';

// Fußspuren im Schnee, genau unter Chaskas Schuhen:
//  · Form und Größe werden beim Start aus den Sohlen-Vertices des Modells gemessen
//  · Solange ein Schuh den Schnee berührt, haftet sein Abdruck an der echten Sohle
//    (die Füße rutschen in der Animation noch etwas). Erst beim Abheben bleibt er liegen.
//  · danach kurz sichtbar, dann verblasst er
const MAX = 48;
const HOLD = 3.5, FADE = 3.0;        // Sekunden sichtbar nach dem Abheben, dann ausblenden
const FADE_IN = 0.12;
const SIZE = 0.9;                    // Abdruck etwas kleiner als die gemessene Sohle
const DOWN = 0.045, UP = 0.06;       // Höhe der Sohle (höherer Punkt von Ferse/Spitze): flach / abgehoben
const STILL = 0.6;                   // zum Aufsetzen muss der Fuß langsamer als das sein (m/s)
const SAME = 0.24;                   // so nah am letzten Abdruck desselben Fußes: verschieben statt neu

export function createFootprints(scene, player) {
  const feet = ['Left', 'Right'].map(side => ({
    side, sole: measureSole(player, side), slot: -1, planted: false,
    center: new THREE.Vector3(), last: new THREE.Vector3(), print: new THREE.Vector3(),
  })).filter(f => f.sole);
  const sole = feet[0]?.sole || { lat: [-0.065, 0.065], fwd: [-0.1, 0.16] };
  const W = sole.lat[1] - sole.lat[0], Lg = sole.fwd[1] - sole.fwd[0];

  const PAD = 1.4;                               // Fläche größer als die Sohle: Platz für den Schneerand
  const geo = new THREE.PlaneGeometry(W * PAD, Lg * PAD);
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(Math.PI);                         // Textur-oben (Zehen) zeigt nach +z = vorwärts
  const born = new Float32Array(MAX).fill(-1e9);
  geo.setAttribute('aBorn', new THREE.InstancedBufferAttribute(born, 1));

  // Textur = Höhenfeld (Rot: 0.5 flach, dunkler = tiefer, heller = aufgeworfen).
  // Der Shader beleuchtet die Mulde mit der Abendsonne: die Wand zur Sonne liegt im Schatten,
  // die gegenüberliegende fängt Licht, der Boden ist leicht dunkler.
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, // ein Schuh ist gespiegelt
    polygonOffset: true, polygonOffsetFactor: -2,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      map: { value: heightTexture(W / Lg, PAD) }, uTime: { value: 0 },
      uHold: { value: HOLD }, uFade: { value: FADE },
      uSun: { value: new THREE.Vector3(-30, 18, 40).normalize() },
      uTexel: { value: new THREE.Vector2(1 / 96, 1 / 256) },
      uSize: { value: new THREE.Vector2(W * PAD, Lg * PAD) },
      uDepth: { value: 0.035 },                 // Tiefe der Mulde in Metern
      uShadow: { value: new THREE.Color(0x5a63a0) }, uLight: { value: new THREE.Color(0xfdf6f2) },
      uStrength: { value: 0.5 },
    }]),
    vertexShader: `
      attribute float aBorn; varying vec2 vUv; varying float vA; varying vec2 vU; varying vec2 vV;
      uniform float uTime, uHold, uFade; uniform vec2 uSize;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv;
        float age = uTime - aBorn;
        vA = smoothstep(0.0, ${FADE_IN.toFixed(2)}, age) * (1.0 - smoothstep(uHold, uHold + uFade, age));
        // Richtung von +u und +v in der Welt (berücksichtigt Drehung und Spiegelung)
        vec3 uw = (modelMatrix * instanceMatrix * vec4(-1.0, 0.0, 0.0, 0.0)).xyz;
        vec3 vw = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz;
        vU = normalize(uw.xz) / uSize.x; vV = normalize(vw.xz) / uSize.y;
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform sampler2D map; uniform vec3 uSun, uShadow, uLight; uniform vec2 uTexel;
      uniform float uDepth, uStrength;
      varying vec2 vUv; varying float vA; varying vec2 vU; varying vec2 vV;
      #include <fog_pars_fragment>
      float H(vec2 p) { return texture2D(map, p).r - 0.5; }
      void main() {
        float h = H(vUv);
        // Steigung im Texturraum → Welt (Meter Höhe pro Meter)
        float du = (H(vUv + vec2(uTexel.x, 0.0)) - H(vUv - vec2(uTexel.x, 0.0))) / (2.0 * uTexel.x);
        float dv = (H(vUv + vec2(0.0, uTexel.y)) - H(vUv - vec2(0.0, uTexel.y))) / (2.0 * uTexel.y);
        vec2 g = (du * vU + dv * vV) * uDepth * 2.0;
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        float shade = dot(n, uSun) - uSun.y;          // < 0 Schatten, > 0 Licht
        float ao = clamp(-h, 0.0, 0.5) * 0.6;         // Boden der Mulde etwas dunkler
        float s = shade * 1.2 - ao;
        float a = clamp(abs(s), 0.0, 1.0) * uStrength * vA;
        if (a < 0.004) discard;
        gl_FragColor = vec4(s < 0.0 ? uShadow : uLight, a);
        #include <fog_fragment>
      }`,
  });
  skipBody(mat);
  const mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MAX; i++) mesh.setMatrixAt(i, hide);
  scene.add(mesh);

  const heel = new THREE.Vector3(), toe = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  let next = 0, time = 0;

  // Aktuelle Lage der Sohle: Mitte, Richtung und Höhe direkt aus den verformten Vertices
  function readSole(f) {
    const { mesh: body, idx } = f.sole;
    const at = (i, out) => body.getVertexPosition(i, out).applyMatrix4(body.matrixWorld);
    at(idx.heel, heel); at(idx.toe, toe); at(idx.min, a); at(idx.max, b);
    let fx = toe.x - heel.x, fz = toe.z - heel.z;
    const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
    // vorwärts: Mitte zwischen Ferse und Spitze, seitlich: Mitte zwischen den Außenkanten
    const cx = (heel.x + toe.x) / 2, cz = (heel.z + toe.z) / 2, lx = fz, lz = -fx;
    const side = ((a.x + b.x) / 2 - cx) * lx + ((a.z + b.z) / 2 - cz) * lz;
    f.center.set(cx + lx * side, player.pos.y + 0.012, cz + lz * side);
    f.angle = Math.atan2(fx, fz);
    f.height = Math.max(heel.y, toe.y) - player.pos.y;
  }

  function place(f) {
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, f.angle);
    // Textur hat die Taille links; beim linken Fuß liegt die Innenseite auf der anderen Seite
    s.set(f.side === 'Left' ? -SIZE : SIZE, 1, SIZE);
    mesh.setMatrixAt(f.slot, m.compose(f.center, q, s));
    f.print.copy(f.center);
    mesh.instanceMatrix.needsUpdate = true;
  }

  return {
    update(dt) {
      if (dt <= 0) return;
      time += dt;
      mat.uniforms.uTime.value = time;
      player.root.updateMatrixWorld(true);
      for (const f of feet) {
        readSole(f);
        const speed = Math.hypot(f.center.x - f.last.x, f.center.z - f.last.z) / dt;
        f.last.copy(f.center);
        const snow = player.pos.y <= 0.15 && !inIce(f.center.x, f.center.z);
        if (f.planted && (f.height > UP || !snow)) f.planted = false;   // abgehoben: Abdruck bleibt liegen
        if (!f.planted && snow && f.height < DOWN && speed < STILL) {
          f.planted = true;
          const reuse = f.slot >= 0 && time - born[f.slot] < HOLD && f.print.distanceTo(f.center) < SAME;
          if (!reuse) {
            // freien Platz nehmen, nie den des anderen, noch stehenden Fußes
            while (feet.some(o => o !== f && o.planted && o.slot === next)) next = (next + 1) % MAX;
            f.slot = next; next = (next + 1) % MAX;
            born[f.slot] = time;
          }
        }
        if (f.planted) {
          place(f);
          born[f.slot] = Math.max(born[f.slot], time - FADE_IN);        // altert erst nach dem Abheben
          geo.attributes.aBorn.needsUpdate = true;
        }
      }
    },
  };
}

// Sohle aus dem Modell: Vertices, die am Fuß- oder Zehenknochen hängen und ganz unten liegen,
// im Rahmen Knöchel → Zehen (lat = seitlich, fwd = vorwärts)
// und dazu die äußersten Vertices (Ferse, Spitze, linke/rechte Kante) zum Mitverfolgen
function measureSole(player, side) {
  const f = { ankle: player.root.getObjectByName(side + 'Foot'), toe: player.root.getObjectByName(side + 'ToeBase') };
  if (!f.ankle || !f.toe) return null;
  let mesh = null;
  player.root.traverse(o => { if (o.isSkinnedMesh && !mesh) mesh = o; });
  if (!mesh) return null;
  player.root.updateMatrixWorld(true);
  const bones = mesh.skeleton.bones;
  const ids = new Set([bones.indexOf(f.ankle), bones.indexOf(f.toe)]);
  const A = f.ankle.getWorldPosition(new THREE.Vector3()), T = f.toe.getWorldPosition(new THREE.Vector3());
  let fx = T.x - A.x, fz = T.z - A.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
  const lx = fz, lz = -fx;
  const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
  const pos = mesh.geometry.attributes.position, v = new THREE.Vector3(), pts = [];
  for (let i = 0; i < pos.count; i++) {
    let best = -1, bw = 0;
    for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } }
    if (!ids.has(best)) continue;
    mesh.getVertexPosition(i, v); v.applyMatrix4(mesh.matrixWorld);
    pts.push([v.x, v.y, v.z, i]);
  }
  if (pts.length < 10) return null;
  const minY = Math.min(...pts.map(p => p[1]));
  const sole = pts.filter(p => p[1] - minY < 0.025)
    .map(p => [(p[0] - A.x) * lx + (p[2] - A.z) * lz, (p[0] - A.x) * fx + (p[2] - A.z) * fz, p[3]]);
  const end = (k, sign) => sole.reduce((best, p) => (p[k] * sign > best[k] * sign ? p : best));
  const min = end(0, -1), max = end(0, 1), heel = end(1, -1), toe = end(1, 1);
  return {
    mesh, lat: [min[0], max[0]], fwd: [heel[1], toe[1]],
    idx: { min: min[2], max: max[2], heel: heel[2], toe: toe[2] },
  };
}

// Höhenfeld eines süßen Sneaker-Abdrucks: runde Zehenkappe, schmale Taille (Innenseite links),
// ovaler Absatz, Profilrillen vorne und ein Herz im Absatz – als Mulde mit weichen Wänden
// und leicht aufgeworfenem Schneerand. Ohne ctx.filter (Safari).
function heightTexture(aspect, pad) {
  const H = 256, w = 96;                          // Texturgröße (Seitenverhältnis über die Geometrie)
  const silhouette = (col) => {
    const c = document.createElement('canvas'); c.width = w; c.height = H;
    const s = c.getContext('2d'); s.fillStyle = col;
    s.translate(w / 2, H / 2); s.scale(1 / pad, 1 / pad); s.translate(-w / 2, -H / 2);
    const cx = w / 2;
    s.beginPath(); s.ellipse(cx, H * 0.29, w * 0.47, H * 0.27, 0, 0, 7); s.fill();
    s.beginPath(); s.ellipse(cx + w * 0.05, H * 0.79, w * 0.37, H * 0.19, 0, 0, 7); s.fill();
    s.beginPath();
    s.moveTo(cx - w * 0.40, H * 0.40); s.quadraticCurveTo(cx - w * 0.12, H * 0.58, cx - w * 0.28, H * 0.74);
    s.lineTo(cx + w * 0.40, H * 0.74); s.quadraticCurveTo(cx + w * 0.44, H * 0.56, cx + w * 0.46, H * 0.36);
    s.closePath(); s.fill();
    return c;
  };
  const detail = () => {   // Profil + Herz: etwas weniger tief (bleiben am Muldenboden als Erhebung)
    const c = document.createElement('canvas'); c.width = w; c.height = H;
    const s = c.getContext('2d'); s.strokeStyle = s.fillStyle = '#fff';
    s.translate(w / 2, H / 2); s.scale(1 / pad, 1 / pad); s.translate(-w / 2, -H / 2);
    const cx = w / 2; s.lineCap = 'round'; s.lineWidth = w * 0.07;
    for (let k = 0; k < 4; k++) {
      const y = H * (0.13 + k * 0.075), half = w * (0.26 + 0.05 * Math.sin((k + 1) * 0.9));
      s.beginPath(); s.moveTo(cx - half, y + H * 0.01); s.quadraticCurveTo(cx, y - H * 0.02, cx + half, y + H * 0.01); s.stroke();
    }
    const hx = cx + w * 0.05, hy = H * 0.79, r = w * 0.2;
    s.beginPath(); s.moveTo(hx, hy + r * 0.9);
    s.bezierCurveTo(hx - r * 1.45, hy - r * 0.05, hx - r * 0.75, hy - r * 1.15, hx, hy - r * 0.4);
    s.bezierCurveTo(hx + r * 0.75, hy - r * 1.15, hx + r * 1.45, hy - r * 0.05, hx, hy + r * 0.9);
    s.fill();
    return c;
  };
  const sil = silhouette('#fff'), dark = silhouette('#000'), det = detail();
  const c = document.createElement('canvas'); c.width = w; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, w, H);
  const layer = (img, scale, alpha, comp) => {
    g.globalAlpha = alpha; g.globalCompositeOperation = comp;
    g.drawImage(img, (w - w * scale) / 2, (H - H * scale) / 2, w * scale, H * scale);
  };
  // aufgeworfener Rand: hellere, breitere Silhouette
  for (let i = 0; i < 12; i++) layer(sil, 1.32 - i * 0.025, 0.03, 'lighter');
  // Mulde: nach innen immer tiefer (weiche Wände), Boden flach
  for (let i = 0; i < 16; i++) layer(dark, 1.08 - i * 0.025, 0.09, 'source-over');
  // Profil und Herz etwas angehoben
  for (let i = 0; i < 3; i++) layer(det, 1.0 - i * 0.02, 0.06, 'lighter');
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  const t = new THREE.Texture(c);
  t.needsUpdate = true;
  t.colorSpace = THREE.NoColorSpace;              // Höhenwerte, keine Farbe
  t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
  return t;
}
