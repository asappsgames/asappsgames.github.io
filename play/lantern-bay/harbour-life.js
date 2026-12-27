// Small life in the harbour, so that open water is never empty: a duck with her young, fish that leap, fireflies in the reeds.
// And the storm of the night tide: wind, rain, far lightning.
// None of it ever stands in the way: ducks and fish keep to free water, everything stays far below the light.
import { MOTE } from './fx.js';
import { ADD } from './painter.js';
import { TAU, clamp, damp, ease, random } from './tools.js';

const YOUNG = 4, FOAM = [0.62, 0.90, 0.87], GLOW = [0.80, 1.0, 0.36], inside = (poly, x, z) => { let on = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [c, d] = poly[j]; if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) on = !on; } return on; };

export function harbourLife({ THREE, painter, fx, bay, prop, geometry, materials, models, mesh, mat, keep }, hear) {
  if (!models.duck) return null;
  const { U } = painter, ducks = prop('duck', materials.wood, YOUNG + 1), shoal = prop('fish', materials.wood, 1), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  let rnd = random(1), swim = null, leap = null, wait = 4, flies = [], wake = 0; for (let i = 0; i <= YOUNG; i++) ducks.geometry.attributes.aInst.setXY(i, 0, 2); shoal.geometry.attributes.aInst.setXY(0, 0, 2);
  const whole = ducks.geometry, light = models.duck_low ? geometry(models.duck_low, { aInst: whole.attributes.aInst }) : whole;      // fewer facets for phones
  /** Open water with some room round it? */
  const free = (x, z, room) => inside(bay.lay.plan.water, x, z) && bay.things.every((t) => Math.hypot(t.x - x, t.z - z) > 1.9 * t.size + room) && bay.extras.every((e) => Math.hypot(e.x - x, e.z - z) > e.r + room);
  function spot(room) { const w = bay.lay.plan.water; for (let k = 0; k < 40; k++) { const a = w[Math.floor(rnd() * w.length)], b = w[Math.floor(rnd() * w.length)], u = rnd(), x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u; if (free(x, z, room)) return [x, z]; } return null; }
  const way = (p) => { const c = Math.cos(p), s = Math.sin(p) * Math.cos(p) * 1.2; return [swim.x + swim.c * c * swim.a - swim.s * s * swim.b, swim.z + swim.s * c * swim.a + swim.c * s * swim.b]; };      // a slow figure of eight

  // ── the storm of the night tide ──
  let gale = 0, tide = false, bolt = -1, boltWait = 8, boltAt = 0;
  const RAIN = 700, rainGeo = new THREE.InstancedBufferGeometry(); { const { quad } = painter, r = random(3); rainGeo.index = quad.index; rainGeo.setAttribute('position', quad.attributes.position); rainGeo.setAttribute('aDrop', new THREE.InstancedBufferAttribute(Float32Array.from({ length: RAIN * 4 }, r), 4)); keep(rainGeo); }
  U.uRain = { value: 0 }; const rain = mesh(rainGeo, mat(`uniform float uTime, uWind, uRain; uniform vec4 uMap; uniform sampler2D uLight; attribute vec4 aDrop; varying vec2 vQ; varying vec3 vC;
    void main() { vec3 box = vec3(46., 22., 40.), mid = vec3(cameraPosition.x, 10., cameraPosition.z - 24.); vec3 p = aDrop.xyz; float fast = 1. + .35 * aDrop.w; p.y = fract(p.y - uTime * .95 * fast); p.x = fract(p.x + uTime * .10 * uWind * fast + (1. - p.y) * .16 * uWind); p = mid + (p - .5) * box; vec3 along = normalize(vec3(.34 * uWind, -1., 0.)), side = normalize(cross(along, cameraPosition - p)); float far = length(cameraPosition - p);
      vQ = position.xy; vec4 l = texture2D(uLight, (p.xz - uMap.xy) / uMap.zw); vC = (vec3(.34, .46, .52) + l.rgb * 1.6 + vec3(1., .6, .3) * l.a * .7) * step(aDrop.w, uRain) * .16; p += along * position.y * .62 + side * position.x * max(.010, far * .00042); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    'varying vec2 vQ; varying vec3 vC; void main() { gl_FragColor = vec4(vC * (1. - abs(vQ.x)) * (1. - vQ.y * vQ.y), 1.); }', { ...ADD(THREE), side: THREE.DoubleSide }), 13); rain.visible = false;
  function storm(t, dt) {
    const want = bay.calm ? Math.min(gale, 0.18) : gale, k = bay.calm ? 0.5 : 1.1; U.uWind.value = damp(U.uWind.value, want, k, dt); U.uStorm.value = damp(U.uStorm.value, bay.calm ? want * 0.5 : gale > 0 ? 0.25 + 0.75 * gale : 0, k * 0.8, dt); U.uMoonSize.value = damp(U.uMoonSize.value, tide ? 0.054 : 0.037, 1.4, dt);
    U.uRain.value = clamp((U.uWind.value - 0.62) / 0.34); rain.visible = U.uRain.value > 0.01; rainGeo.instanceCount = Math.round(RAIN * Math.min(1, 0.45 * painter.tier.motes)); if (rain.visible && rnd() < U.uRain.value * 14 * dt) { const s = spot(0.1); if (s) fx.ripple(s[0], s[1], 0.20, 0.02, 0.7, 1.1); }
    hear.loop?.('gale', gale > 0 ? 0.10 + 0.32 * U.uWind.value : 0);
    // far lightning, soft and without a sound of its own; thunder follows when it has come over the sea
    boltWait -= dt * (gale > 0.5 && !bay.calm ? 1 : 0); if (boltWait < 0) { boltWait = 9 + rnd() * 12; bolt = 0; boltAt = (rnd() - 0.5) * 1.1; hear.play('thunder', { volume: 0.22 + 0.2 * gale, rate: 0.85 + rnd() * 0.3, delay: 1.6 + rnd() * 1.8, pan: clamp(boltAt * 1.4, -0.8, 0.8) }); }
    let on = 0; if (bolt >= 0) { bolt += dt; on = Math.max(ease(bolt / 0.07) * (1 - ease((bolt - 0.07) / 0.22)), 0.7 * ease((bolt - 0.30) / 0.08) * (1 - ease((bolt - 0.38) / 0.5))); if (bolt > 1) bolt = -1; } U.uBolt.value.set(boltAt, -Math.sqrt(1 - boltAt * boltAt), on * 0.55 * gale);
  }

  return {
    arrange(b, level, night = 0) {
      tide = level.mood === 'tide'; gale = tide ? 0.30 + 0.70 * Math.max(0, Math.sin(Math.PI * Math.min(1, night * 1.04))) ** 0.8 : 0; U.uTide.value = tide ? 0.14 : 0; U.uDark.value = tide ? 0.55 : 0;
      rnd = random((level.seed || 1) * 31 + 7); swim = null; leap = null; wait = 3 + rnd() * 4;
      for (let k = 0; k < 60 && !swim; k++) { const at = spot(1.2); if (!at) break; const turn = rnd() * TAU, size = [2.8, 2.1, 1.5][Math.floor(k / 20)]; swim = { x: at[0], z: at[1], a: size, b: size * 0.8, c: Math.cos(turn), s: Math.sin(turn), pace: 0.42 / size }; for (let i = 0; i < 16; i++) if (!free(...way(i * TAU / 16), 0.45)) { swim = null; break; } }
      flies = [...bay.things.filter((_, i) => i % 2 === 0).map((t) => [t.x, t.z, 1.5 * t.size]), ...bay.extras.filter((e) => /rocks_a|ruin|knoll|wreck|heron|fore/.test(e.model)).map((e) => [e.x, e.z, e.r * 0.7])].slice(0, 12).map(([x, z, r]) => ({ x, z, r, ph: rnd() * 40 }));
    },
    move(t, dt) {
      storm(t, dt);
      const here = ease(clamp(bay.up * 2 - 1)); ducks.count = swim && here > 0 && gale < 0.5 ? YOUNG + 1 : 0; ducks.geometry = painter.tier.low ? light : whole;
      if (ducks.count) for (let i = 0; i <= YOUNG; i++) {
        const p = t * swim.pace - (i ? 0.30 + i * 0.24 : 0) / swim.a * 1.6, a = way(p), b = way(p + 0.02), head = Math.atan2(b[1] - a[1], b[0] - a[0]), size = (i ? 0.52 : 1) * here, side = i ? Math.sin(i * 2.4 + t * 0.5) * 0.10 : 0, x = a[0] - Math.sin(head) * side, z = a[1] + Math.cos(head) * side;
        Q.setFromAxisAngle(Y, -head + Math.sin(t * 0.9 + i) * 0.06); R.setFromAxisAngle(Z, Math.sin(t * 2.1 + i * 1.3) * 0.04); ducks.setMatrixAt(i, M.compose(P.set(x, U.uTide.value + Math.sin(t * 1.7 + i) * 0.015 * (1 + 3 * U.uWind.value) - 0.035 * size, z), Q.multiply(R), S.setScalar(size * 1.15)));
        if (i === 0 && (wake -= dt) < 0) { wake = 0.55; fx.ripple(x - Math.cos(head) * 0.2, z - Math.sin(head) * 0.2, 0.16, 0.10, 0.55, 2.6); }
      }
      ducks.instanceMatrix.needsUpdate = true;
      // a fish leaps, turns in the moonlight and is gone
      wait -= dt; shoal.count = 0;
      if (wait < 0 && here === 1 && gale < 0.6) { wait = 5 + rnd() * 7; const at = spot(0.9); if (at) { const h = rnd() * TAU; leap = { x: at[0], z: at[1], h, age: 0, far: 1.0 + rnd() * 0.8, size: 0.8 + rnd() * 0.5 }; fx.ripple(at[0], at[1], 0.45, 0.1, 1.2, 2.6); hear.play('surface', { volume: 0.05, rate: 2.6, pan: hear.pan(at[0], 0, at[1]) }); } }
      if (leap) {
        leap.age += dt; const k = leap.age / 0.95; if (k >= 1) { const x = leap.x + Math.cos(leap.h) * leap.far, z = leap.z + Math.sin(leap.h) * leap.far; fx.ripple(x, z, 0.6, 0.1, 1.5, 3); fx.ripple(x, z, 0.3, 0.05, 1.1, 3, 0.18); for (let i = 0; i < 9; i++) { const a = rnd() * TAU; fx.spark(x, 0.05, z, Math.cos(a) * 0.7, 1.2 + rnd() * 1.3, Math.sin(a) * 0.7, 0.55, 0.05, FOAM, 6); } leap = null; }
        else { const up = 4 * k * (1 - k) * 0.95; Q.setFromAxisAngle(Y, -leap.h); R.setFromAxisAngle(Z, 1.0 - 2.0 * k); shoal.count = 1; shoal.setMatrixAt(0, M.compose(P.set(leap.x + Math.cos(leap.h) * leap.far * k, up - 0.12, leap.z + Math.sin(leap.h) * leap.far * k), Q.multiply(R), S.setScalar(leap.size))); shoal.instanceMatrix.needsUpdate = true; if (rnd() < 0.5) fx.spark(leap.x + Math.cos(leap.h) * leap.far * k, up, leap.z + Math.sin(leap.h) * leap.far * k, 0, 0.2, 0, 0.5, 0.035, FOAM, 5); }
      }
      const n = Math.round(3 * painter.tier.motes); for (const f of flies) for (let i = 0; i < n; i++) { const p = f.ph + i * 7.3, on = Math.max(0, Math.sin(t * (0.7 + i * 0.13) + p)) ** 3; if (on > 0.05) fx.sprite(f.x + Math.sin(t * 0.23 + p) * f.r, 1.0 + 0.75 * Math.sin(t * 0.31 + p * 1.7), f.z + Math.cos(t * 0.19 + p * 1.3) * f.r, 0.085, GLOW, 1.0 * on * here * (1 - Math.min(1, gale * 1.6)), MOTE); }
    },
  };
}
