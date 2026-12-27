// What only Ember isle has: gates (stone buds that open while their lamp burns), the signs that tell which lamp belongs to which gate,
// sparks, breathing vents, the glow and the smoke of the mountain.
import { emberNight } from './ember-night.js';
import { makeGates } from './gates.js';
import { MIST, MOTE, SOFT } from './fx.js';
import { USUAL } from './dress.js';
import { aim, frame, toScreen, closer } from './view.js';
import { TAU, clamp, damp, ease, lin, random } from './tools.js';

const RED = lin('#ff4a1c'), HOT = lin('#ff9a3c'), ASH = [0.085, 0.050, 0.062];

const PEBBLES = 9;
// Glass floats that the tide has left on the sand: dark glass with a rim, and an ember inside that comes and goes.
const PEBBLE_FRAG = (common) => common + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying vec2 vInst;
void main() {
  if (vP.y < uClip) discard; vec3 N = unit(vN), V = normalize(cameraPosition - vP); float f = graze(N, V, 2.4), h = floor(vInst.y * 5.); vec3 tint = h < 1. ? vec3(1., .44, .07) : h < 2. ? vec3(.48, .25, .86) : h < 3. ? vec3(1., .27, .35) : h < 4. ? vec3(.36, .74, .17) : vec3(1., .44, .07), r = reflect(-V, N);
  vec3 c = tint * (.035 + .22 * f) + skyBase(vec3(r.x, abs(r.y), r.z)) * (.10 + .9 * f) + (tint * 1.5 + vec3(.5, .22, .06)) * pow(max(dot(N, V), 0.), 1.6) * vInst.x + vec3(1., .85, .85) * pow(max(dot(N, normalize(vec3(-.4, .75, .5))), 0.), 70.) * .7;
  gl_FragColor = vec4(c, 1.);
}`;

export function emberThings(api, hear) {
  const { THREE, painter, fx, bay, many, geometry, live, mesh, mat, keep, models, G, cam } = api, gates = makeGates(api, hear);
  const { U } = painter, V3 = THREE.Vector3, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new V3(), S = new V3(), Y = new V3(0, 1, 0);
  U.uHeat = { value: 1 }; U.uPeak = { value: new V3(0, 0.1, -1) }; U.uBrook = { value: new THREE.Vector4(0, 0, 0, 1e4) }; const peak = new V3(), pebbles = many(geometry(models.bubble_low || models.bubble, { aInst: live(PEBBLES, 2) }), mat(G.SOLID_VERT, PEBBLE_FRAG(G.SKY_FRAG.slice(0, G.SKY_FRAG.indexOf('varying vec3 vP;'))), {}, { INST: 1 }), PEBBLES); const night = emberNight({ THREE, painter, fx, bay, mesh, mat, keep, peak }, hear); let string = [], drop = 0, vents = [], rnd = random(1), fire = 0;

  /** On a phone the near sand is empty, because fingers and buttons need it: there runs a thin thread of lava, and beside it lie glass floats. Nothing of this stands as high as a piece of the puzzle. */
  function foreground(level) {
    const { lay } = bay, [w, h, safe] = USUAL[lay.shape], shot = lay.plan.attract, menu = level.id === 'show'; string = []; pebbles.count = 0; U.uBrook.value.w = 1e4; if (lay.kind !== 'tall') return;
    const c = menu ? aim(shot.see, shot, w, h, { top: h * 0.05, bottom: h * 0.45 }) : closer(lay, frame(lay, w, h, safe), w, h, safe), zAt = (y) => c.z - c.y / Math.tan(Math.atan((y * h - h / 2) / c.f) - c.pitch), foot = menu ? 0.60 * h : Math.max(...lay.things.map((t) => toScreen(c, t.x, 0, t.z + 1.3 * t.size)[1])), y = clamp(foot / h + 0.055, menu ? 0.72 : 0.80, 0.875), z = zAt(y), far = toScreen(c, c.x, 0, z)[2], unit = far / c.f;       // unit: one pixel, there
    U.uBrook.value.set(z, 23 * unit, rnd() * TAU, 1 / (4.4 * unit)); const heaps = [-0.34 + 0.08 * rnd(), 0.02 + 0.12 * (rnd() - 0.5), 0.32 + 0.08 * rnd()];
    for (let i = 0; i < PEBBLES; i++) { const u = heaps[i % 3] + (rnd() - 0.5) * 0.13, r = (i < 3 ? 7.5 + 2.5 * rnd() : 3.4 + 3 * rnd()) * unit, x = c.x + u * w * unit, pz = zAt(y + (i % 3 === 1 ? -0.022 : 0.030) + 0.036 * (rnd() - 0.5)); if (bay.extras.some((e) => Math.hypot(e.x - x, e.z - pz) < e.r * 0.8 + r) || lay.things.some((t) => Math.hypot(t.x - x, t.z - pz) < 1.9 * t.size + r)) continue; string.push({ x, z: pz, r, hue: rnd(), ph: u * 7, turn: rnd() * TAU }); }
  }

  return {
    night,
    arrange(b, level, late = 0) {
      rnd = random((level.seed || 1) * 53 + 11); const mount = bay.lay.plan.still.find((s) => s[0] === 'volcano'); peak.set(mount[1], 33.5 * mount[4], mount[2]);
      gates.arrange(level, rnd);
      foreground(level); night.arrange(level, late); vents = bay.extras.filter((e) => e.model === 'vent').map((e) => ({ x: e.x, z: e.z, size: e.size, wait: rnd() * 4 }));
    },
    /** heat: how hot the rivers run (the reward raises it). */
    set heat(v) { fire = v; },
    move(t, dt) {
      night.move(t, dt); U.uHeat.value = damp(U.uHeat.value, (fire || night.heat) * (1 + 0.06 * Math.sin(t * 0.7)), fire ? 7 : 2.2, dt); U.uPeak.value.copy(peak).sub(cam.position).normalize(); const up = ease(clamp(bay.up * 2 - 1));
      gates.move(t, dt);
      // the glass floats in front: an ember walks along them, now and then a drop falls into the wet sand
      pebbles.count = string.length; string.forEach((p, i) => { const k = 0.16 + 0.6 * Math.max(0, Math.sin(t * 0.55 - p.ph)) ** 4; pebbles.setMatrixAt(i, M.compose(P.set(p.x, p.r * 0.30 - (1 - up) * 2, p.z), Q.setFromAxisAngle(Y, p.turn), S.set(p.r, p.r * 0.94, p.r))); pebbles.geometry.attributes.aInst.setXY(i, k, p.hue); if (k > 0.2 && up === 1) fx.spot(p.x, p.z, 3.2 * p.r, 0.35 * k); }); pebbles.instanceMatrix.needsUpdate = true; pebbles.geometry.attributes.aInst.needsUpdate = true;
      if (string.length && up === 1 && (drop -= dt) < 0) { drop = 1.8 + rnd() * 2.6; const p = string[Math.floor(rnd() * string.length)]; fx.ripple(p.x + (rnd() - 0.5) * 1.6, p.z + 0.5 + rnd() * 1.4, 0.30, 0.06, 1.0, 3.2); }
      // the mountain burns quietly; now and then it throws a handful of fire
      const h = U.uHeat.value; fx.sprite(peak.x, peak.y + 2, peak.z, 26, RED, 0.30 * h, SOFT); fx.sprite(peak.x, peak.y, peak.z, 11, HOT, 0.34 * h, SOFT);
      for (let i = 0; i < 16; i++) { const life = 3.4, p = (t / life + i * 0.618) % 1, n = Math.floor(t / life + i * 0.618), r = Math.abs(Math.sin((n + i * 7.1) * 91.7) * 43758.5 % 1), r2 = Math.abs(Math.sin((n + i * 3.3) * 17.3) * 9371.3 % 1), age = p * life; fx.sprite(peak.x + (r - 0.5) * 9 * age, peak.y + (6 + 7 * r2) * age - 3.1 * age * age, peak.z + (r2 - 0.5) * 6 * age, 1.1, HOT, 2.6 * (1 - p) * Math.min(1.6, h), MOTE); }
      for (const v of vents) { // vents: a breath of sparks, a little steam
        const y = 1.12 * v.size; fx.sprite(v.x, y, v.z, 1.5 * v.size, HOT, (0.34 + 0.10 * Math.sin(t * 3 + v.x)) * h * up, SOFT); fx.spot(v.x, v.z, 5, 0.45 * h * up); v.wait -= dt; if (v.wait < 0 && up === 1) { v.wait = 1.6 + rnd() * 4.5; if (rnd() < 0.4) hear.play('vent', { volume: 0.12, rate: 0.85 + rnd() * 0.4, pan: hear.pan(v.x, 1, v.z) }); for (let i = 0; i < 12; i++) { const a = rnd() * TAU, f = rnd() * 0.7; fx.spark(v.x, y, v.z, Math.cos(a) * f, 2.2 + rnd() * 2.8, Math.sin(a) * f, 0.9 + rnd() * 1.1, 0.045 + rnd() * 0.05, HOT, 2.4, 0.3); } }
        for (let i = 0; i < 4; i++) { const k = (t * 0.16 + i / 4 + v.x) % 1; fx.sprite(v.x + k * 0.9 + 0.2 * Math.sin(t + i), y + 0.3 + k * 3.4, v.z, (0.5 + k * 1.5) * v.size, ASH, 0.5 * ease(k * 5) * (1 - k) ** 1.5 * up, MIST, (i * 0.23) % 1); }
      }
      // embers drift over everything
      const [mx, mz, mw, md] = bay.lay.plan.map, n = Math.round(46 * painter.tier.motes); for (let i = 0; i < n; i++) { const r = Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1), r2 = Math.abs(Math.sin(i * 78.233) * 12543.123 % 1), k = (t * (0.05 + 0.05 * r) + r2) % 1; fx.sprite(mx + mw * r + 1.2 * Math.sin(t * 0.5 + i) + k * 3, 0.3 + k * 9, mz + md * ((r2 * 7.7) % 1) + Math.cos(t * 0.4 + i * 2), 0.055 + 0.05 * r, HOT, 1.5 * Math.sin(Math.PI * k) * (0.55 + 0.45 * Math.sin(t * 5 * (0.5 + r) + i)) * h, MOTE); }
    },
  };
}
