// Gates: stone buds that open while the lamp burns that wears the same sign. Any bay can use them that has the models gate_base and gate_petal: things: (api, hear) => makeGates(api, hear), and in its shaders `...runes(G)` for the signs.
import { FLARE, MOTE, SOFT } from './fx.js';
import { TAU, clamp, ease, lerp, lin, random } from './tools.js';

const PETALS = 6, HINGE = [0.46, -0.74], RED = lin('#ff4a1c'), HOT = lin('#ff9a3c'), GOLD = lin('#ffd48a'), SIGN = 6;     // SIGN: kind of sprite, see runes

export function makeGates({ THREE, fx, bay, prop, materials, sink }, hear) {
  const V3 = THREE.Vector3, most = 4, base = prop('gate_base', materials.wood, most), petal = prop('gate_petal', materials.wood, most * PETALS), M = new THREE.Matrix4(), T = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new V3(), S = new V3(), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1); let gates = [], rnd = random(1);
  for (let i = 0; i < most * PETALS; i++) petal.geometry.attributes.aInst.setXY(i, 0, 2); for (let i = 0; i < most; i++) base.geometry.attributes.aInst.setXY(i, 0, 2);
  /** The sign over a gate or lamp: 0 ring, 1 triangle, 2 square, 3 cross. */
  const sign = (x, y, z, size, k, lit) => fx.sprite(x, y, z, size, lit ? GOLD : RED, lit ? 2.2 : 2.4, SIGN, (k + 0.5) / 8);

  return {
    arrange(level, random_ = random((level.seed || 1) * 53 + 11)) {
      rnd = random_; const lamps = [...new Set(bay.things.filter((t) => t.kind === 'gate').map((t) => t.value))].sort(); gates = bay.things.filter((t) => t.kind === 'gate').map((t, n) => ({ t, n, lamp: bay.lamps[t.value], sign: lamps.indexOf(t.value), turn: rnd() * TAU, was: false, swing: 0, speed: 0 })); base.count = gates.length; petal.count = gates.length * PETALS;
    },
    move(t, dt) {
      const up = ease(clamp(bay.up * 2 - 1));
      for (const g of gates) {
        const { t: q, lamp } = g, low = q.y - sink(q), s = q.size, to = ease(q.open || 0); g.speed += ((to - g.swing) * 60 - g.speed * 9) * dt; g.swing += g.speed * dt;                       // heavy, with a little swing at the end
        base.setMatrixAt(g.n, M.compose(P.set(q.x, low, q.z), Q.setFromAxisAngle(Y, g.turn), S.setScalar(s)));
        for (let i = 0; i < PETALS; i++) { const a = g.turn + i * TAU / PETALS, c = Math.cos(a), n = Math.sin(a), breathe = q.on && to < 0.5 ? 0.02 * Math.sin(t * 9 + i) : 0; M.compose(P.set(q.x + c * HINGE[0] * s, low + HINGE[1] * s, q.z - n * HINGE[0] * s), Q.setFromAxisAngle(Y, a), S.setScalar(s)); petal.setMatrixAt(g.n * PETALS + i, M.multiply(T.makeRotationAxis(Z, -(g.swing * 1.62 + breathe)))); }
        const open = (q.open || 0) > 0.6; if (open !== g.was) { g.was = open; hear.play(open ? 'gate-open' : 'gate-shut', { volume: 0.5, pan: hear.pan(q.x, q.y, q.z) }); fx.ripple(q.x, q.z, 0.4, 1.4 * s, 1.8, 2.4); if (open) for (let i = 0; i < 22; i++) { const a = rnd() * TAU, v = 0.6 + rnd() * 1.8; fx.spark(q.x, low - 0.4 * s, q.z, Math.cos(a) * v, 1.4 + rnd() * 2.6, Math.sin(a) * v, 0.6 + rnd() * 0.8, 0.06 + rnd() * 0.06, HOT, 4); } }
        if (to > 0.02) { fx.sprite(q.x, low - 0.45 * s, q.z, 1.5 * s, GOLD, 0.30 * to, SOFT); fx.spot(q.x, q.z, 5 * s, 0.35 * to); } if (q.on && to > 0.6) fx.sprite(q.x, low, q.z, 1.3 * s, GOLD, 0.4, FLARE, 0.04); 
        if (q.on && to < 0.4) { // light beats against the shut stone: it splashes where it lands, and nothing glows behind
          const c = Math.cos(q.incoming), n = Math.sin(q.incoming), x = q.x - c * 0.86 * s, z = q.z - n * 0.86 * s, k = 0.85 + 0.15 * Math.sin(t * 17 + g.n) * Math.sin(t * 7.3); fx.sprite(x, q.y, z, 0.70 * s * k, GOLD, 1.0, SOFT); fx.sprite(x, q.y, z, 0.40 * s, [1, 0.93, 0.78], 2.6 * k, MOTE); fx.sprite(x, q.y, z, 1.5 * s, GOLD, 1.3 * k, FLARE, (t * 0.03) % 1); fx.spot(x - c * 0.5 * s, z - n * 0.5 * s, 2.6 * s, 0.5 * k);
          for (g.spray = (g.spray || 0) + dt * 46; g.spray > 1; g.spray--) { const side = (rnd() - 0.5) * 3.4, out = 0.7 + rnd() * 1.5; fx.spark(x, q.y + (rnd() - 0.5) * 0.2, z, -c * out - n * side, (rnd() - 0.25) * 2.4, -n * out + c * side, 0.30 + rnd() * 0.35, 0.08 + rnd() * 0.07, GOLD, 6); }
        }
        const beat = 0.8 + 0.2 * Math.sin(t * 2.2 + g.n), wake = lamp.awake; if (up > 0.5) { const big = (wake ? 1 : 0.94 + 0.06 * beat) * (1 + 0.45 * (q.asked || 0)); sign(q.x, low + lerp(1.76, 1.20, to) * s, q.z, 0.72 * s * big, g.sign, wake); sign(lamp.x, lamp.y - sink(lamp) + 1.88 * lamp.size, lamp.z, 0.66 * lamp.size * big, g.sign, wake); }       // asked: somebody has tapped on one of the two (guide.js)
        // a thread of embers runs from the lamp to its gate: asleep it only smoulders, awake it carries the fire over
        const dx = q.x - lamp.x, dz = q.z - lamp.z, l = Math.hypot(dx, dz), a = 0.8 * lamp.size / l, b = 1 - 0.8 * s / l, n = Math.ceil(l * 1.7); for (let i = 0; i <= n; i++) { const k = lerp(a, b, i / n), run = wake ? Math.max(0, Math.sin((k * l * 0.55 - t * 3.2) * 1.7)) ** 6 : 0; fx.sprite(lamp.x + dx * k, 0.55 + 1.0 * Math.sin(Math.PI * k) + 0.05 * Math.sin(t * 2 + i), lamp.z + dz * k, wake ? 0.15 + 0.10 * run : 0.135, wake ? GOLD : RED, up * (wake ? 1.2 + 3.4 * run : 1.9 + 0.6 * Math.sin(t * 1.4 + i * 0.9)), MOTE); }
      }
      for (const m of [base, petal]) m.instanceMatrix.needsUpdate = true;
    },
  };
}

/** The sprite shaders of a bay with the signs of gates and their lamps in them. */
export function runes(G) {
  const put = (s, a, b) => { if (!s.includes(a)) throw new Error('gates: the sprite shader has no "' + a + '"'); return s.replace(a, b); };
  return { SPRITE_FRAG: put(G.SPRITE_FRAG, '  else { float e = (r - .86) / .06', `  else if (vKind > 5.5) { // the signs of gates and their lamps: ring, triangle, square, cross
    float k = floor(vTurn * 8.), e; vec2 q = vQ * 1.5; if (k < 1.) e = abs(length(q) - .72); else if (k < 2.) { q.y += .18; e = abs(max(abs(q.x) * .866 + q.y * .5, -q.y) - .46); } else if (k < 3.) e = abs(max(abs(q.x), abs(q.y)) - .62); else e = max(min(abs(q.x), abs(q.y)), max(abs(q.x), abs(q.y)) - .80);
    a = smoothstep(.115, .055, e) * 1.25 + exp(-e * 9.) * .34; a *= smoothstep(1., .72, r) * step(uClip, -5.); }         // never in the puddles
  else { float e = (r - .86) / .06`), SPRITE_VERT: put(G.SPRITE_VERT, 'if (vKind > 3.5) {', 'if (vKind > 3.5 && vKind < 5.5) {') };
}
