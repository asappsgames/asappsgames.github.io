// Who lives in the Echo grotto. Drops that fall from the roof and ring on the water; a hermit crab who carries a tiny twin of the great shells and hides in it; bats that sleep under the edge of the hole and fly out into the night when the cave wakes;
// and the one below: a manta ray with stars on her back. After every puzzle she passes under the black water, and after the last one she rises out of it, glides among the glow-worms and out through the hole.
import { FLARE, MOTE, SOFT } from './fx.js';
import { TAU, clamp, damp, ease, lerp, random } from './tools.js';

const BATS = 11, SEA = [0.16, 0.95, 1.0];
/** A soft way through points: [x, y, z] at u from 0 to 1. */
function way(points, u) { const s = points.length - 1, k = clamp(u) * s, i = Math.min(s - 1, Math.floor(k)), f = k - i, p = (j) => points[clamp(j, 0, s)], [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)]; return [0, 1, 2].map((n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * f + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * f * f + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * f ** 3)); }

export function makeLife(api, hear) {
  const { THREE, fx, bay, mat, many, geometry, live, models, G, painter: { U }, look } = api, rnd = random(31), one = (name, m, n, order) => many(geometry(models[name], { aInst: live(n, 2) }), m, n, order), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0);
  const ray = one('manta', mat(G.MANTA_VERT, G.MANTA_FRAG, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }, { INST: 1 }), 1, 5.7), bats = one('bat', mat(G.BAT_VERT, G.SOLID_FRAG, { side: THREE.DoubleSide }, { INST: 1, PLAIN: 1 }), BATS, 5.3), crab = one('crab', api.materials.wood, 1, 5); ray.count = crab.count = 1; ray.visible = false; bats.count = BATS;
  const she = { t: -1, long: 7, path: null, size: 1, roll: 0, beat: 0, out: 0, was: null }; let drops = [], drips = [], next = 1, roost = [], fly = -1, home = null, hide = 0, stroll = 0, stay = 4;

  /** Where she swims when a puzzle is solved: under the open water in front of everything, from the left or from the right. */
  const near = () => { const w = bay.lay.kind === 'wide' ? 1.8 : 1, k = bay.lay.puzzle.things.length % 2 ? 1 : -1; return [[-15 * w * k, -5, -13], [-9 * w * k, -2.5, -3], [-3 * w * k, -1.9, 4], [4 * w * k, -2.0, 6.5], [12 * w * k, -3.0, 3], [21 * w * k, -6, -5]]; };
  /** Behind the menus: far out, between the things. */
  const under = () => { const w = bay.lay.kind === 'wide' ? 1.7 : 1, k = bay.lay.puzzle.things.length % 2 ? 1 : -1; return [[-18 * w * k, -5, -48], [-10 * w * k, -2.6, -35], [-2 * w * k, -1.9, -22], [6 * w * k, -1.9, -9], [16 * w * k, -4.5, 5]]; };
  /** The great flight: up out of the water behind the lamps, once round under the roof, and out into the night. */
  const over = () => { const { hole: [hx, hy, hz], source: [sx, , sz] } = bay.lay.plan, w = bay.lay.kind === 'wide' ? 1.5 : 1; return [[-9 * w, -5, -58], [-6 * w, -1.6, -47], [-1 * w, 2.5, -40], [5 * w, 10, -36], [sx + 2, 20.5, sz - 4], [sx - 6 * w, 25.5, sz - 14], [hx - 6, 24.5, -54], [hx - 4, 23.5, hz + 14], [hx + 3, hy + 1, hz - 2], [hx + 8, hy + 6, hz - 40]]; };
  function swim(path, long, size) { Object.assign(she, { t: 0, path, long, size, out: 0, was: null }); }
  function moveHer(t, dt) {
    if (she.t < 0) { ray.visible = false; return; } she.t += dt; const u = she.t / she.long; if (u >= 1) { she.t = -1; ray.visible = false; return; }
    const at = way(she.path, u), on = way(she.path, Math.min(1, u + 0.02)), d = on.map((v, i) => v - at[i]), flat = Math.hypot(d[0], d[2]) || 1e-3, head = Math.atan2(d[2], d[0]), climb = Math.atan2(d[1], flat), before = way(she.path, Math.max(0, u - 0.03)), turn = Math.atan2(d[2], d[0]) - Math.atan2(at[2] - before[2], at[0] - before[0]), bank = clamp(Math.atan2(Math.sin(turn), Math.cos(turn)) * 2.6, -0.7, 0.7); she.roll = damp(she.roll, bank, 2, dt); she.beat += dt * (1.55 + 1.2 * clamp(climb * 1.6) + (at[1] > 0 ? 0.5 : 0));
    ray.visible = true; Q.setFromAxisAngle(Y, -head); Q2.setFromAxisAngle(Z, climb * (at[1] < 0 ? 0.3 : 0.85)); Q.multiply(Q2); Q2.setFromAxisAngle(X, she.roll); Q.multiply(Q2); ray.setMatrixAt(0, M.compose(P.set(...at), Q, S.setScalar(she.size))); ray.geometry.attributes.aInst.setXY(0, she.beat, ease(Math.min(u * 6, (1 - u) * 8))); ray.instanceMatrix.needsUpdate = ray.geometry.attributes.aInst.needsUpdate = true;
    // the water knows about her: a slow swell above her while she is below, rings and drops when she comes through
    if (at[1] < 0) { fx.glow(at[0], at[2], 7 * she.size, SEA, 0.20 * ease(Math.min(u * 6, (1 - u) * 6))); if (rnd() < dt * 1.4) fx.ripple(at[0] - d[0] * 14 + (rnd() - 0.5) * 6, at[2] - d[2] * 14 + (rnd() - 0.5) * 6, 0.20, 0.8, 1.3, 3.4); }
    if (she.was !== null && she.was < 0 && at[1] >= 0) { hear.play('surface', { volume: 0.55, rate: 0.55 }); for (let k = 0; k < 4; k++) fx.ripple(at[0], at[2], 0.75 - 0.14 * k, 2.4, 3.4, 4.2, k * 0.2); for (let k = 0; k < 70; k++) { const a = rnd() * TAU, r = 1 + rnd() * 4; fx.spark(at[0] + Math.cos(a) * r, 0.2, at[2] + Math.sin(a) * r, Math.cos(a) * 1.4, 2.5 + rnd() * 5, Math.sin(a) * 1.4, 0.9 + rnd() * 0.8, 0.07 + 0.09 * rnd(), [0.55, 0.85, 1], 7); } } she.was = at[1];
    if (at[1] > 0 && rnd() < dt * 46) { const a = (rnd() - 0.5) * 9 * she.size, c = Math.cos(head), s = Math.sin(head); fx.spark(at[0] - s * a - c * 1.2, at[1] - 0.2, at[2] + c * a - s * 1.2, 0, -0.4, 0, 1.6, 0.05 + 0.08 * rnd(), rnd() < 0.5 ? SEA : [0.6, 0.85, 1], 2.4, 0.2); }          // water runs off her wings, and stars with it
  }

  /** The crab goes for a walk on the flat top of a rock, and draws in its head when the light comes near or somebody taps close by. */
  function moveCrab(t, dt) {
    if (!home) { crab.visible = false; return; } crab.visible = bay.up > 0.98; const l = bay.things.some((q) => (q.incoming !== null || q.awake) && Math.hypot(q.x - home.x, q.z - home.z) < 3.4); hide = damp(hide, l && !U.uWake.value ? 1 : 0, l ? 9 : 1.2, dt); stay -= dt * (1 - hide); if (stay < 0) { stay = 3 + rnd() * 6; stroll += (rnd() - 0.4) * 1.7; }
    home.a = damp(home.a, stroll, 0.8, dt); const r = home.r, x = home.x + Math.cos(home.a) * r, z = home.z + Math.sin(home.a) * r * 0.8, going = Math.abs(stroll - home.a) > 0.05 ? 1 : 0; Q.setFromAxisAngle(Y, -(home.a + Math.sign(stroll - home.a) * TAU / 4)); Q2.setFromAxisAngle(X, 0.10 * going * Math.sin(t * 13)); crab.setMatrixAt(0, M.compose(P.set(x, home.y + 0.02 * going * Math.abs(Math.sin(t * 13)) - 0.10 * hide, z), Q.multiply(Q2), S.set(1 - 0.12 * hide, 1 - 0.22 * hide, 1 - 0.12 * hide).multiplyScalar(home.size))); crab.geometry.attributes.aInst.setXY(0, 0, 0); crab.instanceMatrix.needsUpdate = crab.geometry.attributes.aInst.needsUpdate = true;
  }

  function moveBats(t, dt) {
    if (fly >= 0) fly += dt; const [hx, hy, hz, ha] = bay.lay.plan.hole; roost.forEach((b, i) => {
      const k = fly < 0 ? 0 : clamp((fly - b.wait) / 4.6), e = ease(k); if (k >= 1) { M.makeScale(0, 0, 0); bats.setMatrixAt(i, M); return; }
      const a = b.a + e * 7.5 * b.way, r = 9 * Math.sin(Math.PI * Math.min(1, k * 1.05)), x = lerp(b.x, hx + (b.a % 1 - 0.5) * ha, e) + Math.cos(a) * r, y = lerp(b.y, hy + 2, e) - 5.5 * Math.sin(Math.PI * k) + Math.sin(a * 1.7) * 1.4 * Math.sin(Math.PI * k), z = lerp(b.z, hz - 9, e) + Math.sin(a) * r * 0.6 + 7 * Math.sin(Math.PI * k), p = b.last || [x, y, z], head = k ? Math.atan2(z - p[2], x - p[0]) : 0; b.last = [x, y, z]; b.head = k ? head : 0;
      Q.setFromAxisAngle(Y, -b.head); if (!k) { Q2.setFromAxisAngle(Z, Math.PI * 0.5 + 0.05 * Math.sin(t * 0.7 + i)); Q.multiply(Q2); } bats.setMatrixAt(i, M.compose(P.set(x, y, z), Q, S.setScalar(b.size))); bats.geometry.attributes.aInst.setXY(i, t * (13 + i % 3) + i, k ? 1 : 0);
    }); bats.instanceMatrix.needsUpdate = bats.geometry.attributes.aInst.needsUpdate = true;
  }

  function moveDrops(t, dt) {
    next -= dt; if (next < 0 && drips.length && bay.up > 0.9) { next = 0.7 + rnd() * 2.4; const [x, z] = drips[Math.floor(rnd() * drips.length)]; drops.push({ x, z, y: 21, v: 0 }); }
    for (let i = drops.length - 1; i >= 0; i--) { const q = drops[i]; q.v += 9.8 * dt; q.y -= q.v * dt; if (q.y > 0) { for (let k = 0; k < 4; k++) fx.sprite(q.x, q.y + k * 0.022 * q.v, q.z, 0.12, look.moon, 0.9 - 0.2 * k, MOTE); continue; } drops.splice(i, 1); fx.ripple(q.x, q.z, 0.42, 0.08, 1.7, 3.2); fx.ripple(q.x, q.z, 0.26, 0.04, 1.4, 3.2, 0.2); for (let k = 0; k < 4; k++) fx.spark(q.x, 0.05, q.z, (rnd() - 0.5) * 1.2, 1.4 + rnd(), (rnd() - 0.5) * 1.2, 0.4, 0.05, look.moon, 6); const pitch = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3][Math.floor(rnd() * 5)] * 0.8, pan = hear.pan(q.x, 0, q.z); hear.play('drip', { volume: 0.20, rate: pitch, pan }); hear.play('drip', { volume: 0.07, rate: pitch, pan: -pan * 0.6, delay: 0.34 }); }     // every drop has an echo from the other wall
  }

  return {
    arrange(level) {
      const { plan } = bay.lay, r = random((level.seed || 1) * 17 + 3), [hx, hy, hz, ha, hb] = plan.hole; drops = []; fly = -1; she.t = -1; ray.visible = false;
      drips = plan.drips.concat(bay.extras.filter((e) => /gours|nest/.test(e.model)).map((e) => [e.x + 0.2, e.z]));
      roost = Array.from({ length: BATS }, (_, i) => ({ x: hx + ha * lerp(-0.8, 0.95, i / (BATS - 1)) + (r() - 0.5), y: hy + hb * (1.02 + 0.10 * r()) - 0.9 * Math.abs(i / (BATS - 1) - 0.5), z: hz + 2.2 + r() * 1.5, a: r() * TAU, way: r() < 0.5 ? 1 : -1, wait: r() * 1.6, size: 1.05 + 0.5 * r(), head: 0, last: null }));
      const rock = bay.extras.find((e) => e.model === 'cobbles') || bay.extras.find((e) => e.model === 'geode'); home = rock ? { x: rock.x - 0.25 * (rock.size || 1), y: (rock.model === 'cobbles' ? 0.40 : 0.62) * (rock.size || 1), z: rock.z, r: 0.22 * (rock.size || 1), a: r() * TAU, size: 1.0 } : null; stroll = home?.a || 0; hide = 0;
    },
    /** All lamps burn. great: the flight after the last puzzle. */
    wake(great) { if (great) { fly = -1.2; } else fly = -0.4; if (fly < 0) fly = 0; swim(near(), 5.6, bay.lay.kind === 'wide' ? 1.35 : 1.1); },
    rise() { swim(over(), 12, bay.lay.kind === 'wide' ? 1.9 : 1.55); },
    pass() { if (she.t < 0) swim(under(), 13, bay.lay.kind === 'wide' ? 1.5 : 1.25); },
    rest() { she.t = -1; ray.visible = false; fly = -1; for (const b of roost) b.last = null; },
    get flying() { return she.t >= 0; },
    move(t, dt) { moveHer(t, dt); moveBats(t, dt); moveCrab(t, dt); moveDrops(t, dt); },
  };
}
