// The last puzzle of the game (k40) has an audience: from every bay somebody has come up in a small balloon to watch. While you play they hang beside the tower like people in the boxes of a theatre, and are
// glad about every lamp. In the finish they fly down to the front row; when the light of a bay answers from below, its guest turns round, and its balloon lights up in the colour of that bay.
// The models are in a file of their own (dev/lantern-bay/sky/guests.py), loaded only for this puzzle.
import { MOTE, SOFT } from './fx.js';
import { makeBalloons } from './balloon.js';
import { fetchModels } from './models.js';
import { TAU, clamp, damp, ease, lerp, lin, random } from './tools.js';

/** The six bays in the order in which they answer, with their colours. */
export const BAYS = [['harbour', '#ffc25a'], ['sound', '#8fd8ff'], ['lagoon', '#ff8fc0'], ['isle', '#ff6a3c'], ['deep', '#46e6cc'], ['sky', '#fff0c8']].map(([id, c]) => ({ id, colour: lin(c) }));
const FLAME = lin('#ffb25a');
/** Where they hang, in the picture: [to the right, up] from -1 to 1, and how far away. In the boxes, in the front row, and (bow) where the last page of the menu leaves room for them. */
const SEATS = {
  tall: { far: 41, size: 0.96, box: [[-0.84, 0.57], [-0.50, 0.63], [-0.15, 0.58], [-0.675, 0.345], [-0.32, 0.365], [0.84, 0.56]], row: [[-0.82, -0.56], [-0.50, -0.66], [-0.17, -0.71], [0.17, -0.71], [0.50, -0.66], [0.82, -0.56]], near: 21, back: 25, bow: [[-0.81, 0.27], [-0.50, 0.13], [-0.165, 0.07], [0.165, 0.07], [0.50, 0.13], [0.81, 0.27]] },
  wide: { far: 43, size: 1.15, box: [[-0.89, 0.40], [-0.72, 0.52], [-0.55, 0.42], [0.68, 0.40], [0.81, 0.53], [0.94, 0.38]], row: [[-0.91, -0.40], [-0.735, -0.53], [-0.555, -0.62], [0.595, -0.62], [0.765, -0.53], [0.93, -0.40]], near: 25, back: 25, bow: [[0.59, 0.22], [0.76, 0.34], [0.92, 0.20], [0.60, -0.58], [0.76, -0.46], [0.92, -0.60]] },
};

export function makeGuests(api) {
  const { hear, THREE, prop, models, bay, cam, fx, materials: { wood } } = api, silk = makeBalloons(api, 6, 24, 9), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), R = new THREE.Vector3(), U = new THREE.Vector3(), F = new THREE.Vector3();
  const rnd = random(6); let basket = null, asked = false, want = false, clock = 0, shown = 0; const people = BAYS.map((b, i) => ({ ...b, i, x: 0, y: 0, z: 0, yaw: 0, hop: -1, lit: 0, awake: false, there: false, ph: i * 1.7, mesh: null }));
  silk.mesh.count = 0;
  function dress(m) { Object.assign(models, m); basket = prop('basket', wood, 6); for (const p of people) { p.mesh = prop('guest_' + p.id, wood, 1); p.mesh.count = 0; } basket.count = 0; }
  return {
    people, get ready() { return !!basket; },
    /** come: this is their puzzle. */
    arrange(come, base) { want = come; shown = 0; for (const p of people) { p.awake = false; p.lit = 0; p.hop = -1; p.there = false; } if (want && !asked) { asked = true; fetchModels(base).then(dress).catch(() => { asked = false; }); } },
    cheer(i = -1) { if (i < 0 && basket && want) hear?.play('guests', { volume: 0.22, rate: 0.96 + 0.08 * rnd() }); for (const p of people) if (i < 0 || p.i === i) p.hop = i < 0 ? -0.10 * ((p.i * 5) % 6) : 0; },
    wake(i) { people[i].awake = true; this.cheer(i); },
    /** row: 0 in the boxes, 1 in the front row, 2 when the menu is there. all: everybody looks at the player. */
    move(t, dt, row, all) {
      if (!basket) return; const n = want ? 6 : 0; basket.count = silk.count = n; for (const p of people) p.mesh.count = want ? 1 : 0; if (!n) return; clock += dt; shown = Math.min(1, shown + dt / 2.5);
      const seat = SEATS[bay.lay.kind], tan = Math.tan(cam.fov * TAU / 720), wide = tan * cam.aspect; cam.matrixWorld.extractBasis(R, U, F); const mid = bay.things.reduce((s, q) => [s[0] + q.x / bay.things.length, s[1] + q.z / bay.things.length], [0, 0]);
      for (const p of people) {
        const k = ease(clamp(row * 1.6 - p.i * 0.12)), [a, b] = seat.box[p.i], [c, d] = (row > 1 ? seat.bow : seat.row)[p.i], D = lerp(seat.far, row > 1 ? seat.back : seat.near, k), u = lerp(a, c, k) * wide * D, v = (lerp(b, d, k) + (1 - ease(shown)) * 0.9) * tan * D + 0.16 * Math.sin(clock * 0.8 + p.ph), x = cam.position.x + R.x * u + U.x * v - F.x * D, y = cam.position.y + R.y * u + U.y * v - F.y * D, z = cam.position.z + R.z * u + U.z * v - F.z * D;
        if (!p.there) { p.there = true; p.x = x; p.y = y; p.z = z; } const g = row > 1 ? 2 : row > 0 ? 5 : 3; p.x = damp(p.x, x, g, dt); p.y = damp(p.y, y, g, dt); p.z = damp(p.z, z, g, dt); p.lit = damp(p.lit, p.awake ? 1 : 0, 3, dt);
        const toUs = Math.atan2(cam.position.x - p.x, cam.position.z - p.z), toIt = Math.atan2(mid[0] - p.x, mid[1] - p.z), away = toUs + Math.PI * 0.80 * (p.i < 3 ? 1 : -1), goal = p.awake || all ? toUs + (p.i === 2 ? 0.62 : 0) : lerp(toIt, away, k); let turn = goal - p.yaw; turn -= TAU * Math.round(turn / TAU); p.yaw += turn * (1 - Math.exp(-3.2 * dt)) + 0.002 * Math.sin(clock * 0.7 + p.ph);
        if (p.hop > -1) { p.hop += dt; if (p.hop > 1.5) p.hop = all ? 0 : -1; } const h = p.hop > 0 ? Math.abs(Math.sin(p.hop * 7.2)) * (1 - p.hop / 1.5) : 0, s = seat.size * lerp(1, 0.98, k), sway = 0.05 * Math.sin(clock * 1.1 + p.ph) + 0.05 * h * Math.sin(p.hop * 7);
        Q.setFromEuler(E.set(sway * 0.6, p.yaw, sway, 'YXZ')); basket.setMatrixAt(p.i, M.compose(P.set(p.x, p.y, p.z), Q, S.setScalar(s))); basket.geometry.attributes.aInst.setXY(p.i, 0.10 + 0.32 * p.lit, 2);
        Q.setFromEuler(E.set(sway * 0.6 - 0.10 * h, p.yaw, sway + 0.10 * Math.sin(clock * 0.9 + p.ph * 2) * 0.5, 'YXZ')); p.mesh.setMatrixAt(0, M.compose(P.set(p.x, p.y + (0.04 + 0.30 * h) * s, p.z), Q, S.set(s * (1 - 0.06 * h), s * (1 + 0.10 * h), s * (1 - 0.06 * h)))); p.mesh.geometry.attributes.aInst.setXY(0, 0.12 + 0.42 * p.lit, 2);
        silk.put(p.i, p.x, p.y + 2.36 * s, p.z, s * 1.18, 1, 0.10 + 1.15 * p.lit, p.i % 4, p.colour); const e = 0.35 + 0.65 * p.lit; fx.sprite(p.x, p.y + 1.62 * s, p.z, 1.3 * s, FLAME, 0.22 * e, SOFT); fx.sprite(p.x, p.y + (1.66 + 0.03 * Math.sin(clock * 21 + p.ph)) * s, p.z, 0.22 * s, FLAME, 1.6 * e, MOTE);
        if (p.lit > 0.02) fx.sprite(p.x - F.x * 2.2, p.y + 2.7 * s - F.y * 2.2, p.z - F.z * 2.2, 4.0 * s, p.colour, 0.24 * p.lit, SOFT); p.mesh.instanceMatrix.needsUpdate = p.mesh.geometry.attributes.aInst.needsUpdate = true;
      }
      silk.done(); basket.instanceMatrix.needsUpdate = basket.geometry.attributes.aInst.needsUpdate = true;
    },
  };
}
