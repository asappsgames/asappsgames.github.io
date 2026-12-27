// The digger of mission c7: a tunnel machine as big as a row of houses. It moves like a caterpillar: the shield with the drill stretches forward while the hind shoes hold, then the hull is pulled after it. Between the two, and only while it is stretched, one sees its rams.
// This file knows how it stands, moves, falls apart and smokes; what the player has to do with it is in mission-digger.js. Model: ravine/digger.bin (make_digger.py).
import * as THREE from 'three';
import { TAU, YUP, clamp, damp, lerp, sstep } from './core.js';
import { SMOKE, STONE } from './fx.js';

export const K = 1.35, EARTH = [0.185, 0.108, 0.064], STROKE = 18 * K, TIP = 57 * K;   // how much bigger it is than it was drawn (make_digger.py); colour of the soil; metres of one stretch; metres from its middle to the front of the drill
const CLOSED = 12.5 * K;   // how far the shield is slid back over the rams when it is closed

export function createMachine(G, own, pack, road) {
  const { metals, fx, R, core, S } = G, vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V3 = vec(), V4 = vec(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E3 = new THREE.Euler(), XA = vec(1, 0, 0), ZA = vec(0, 0, 1), info = pack.js, Y0 = info.axis;
  const id = {};
  info.pieces.forEach((p, i) => { if (p) id[p.name] = i; });
  const ship = metals.skeleton(own, pack, ['digger', 'digger_far'], info.pieces, {});
  // its own palette: oxide red instead of teal, dark brown instead of deep teal, yellower cream
  const kit = ship.mat.uniforms.uKit.value.map((m) => m.clone()), paint = (i, hex, metal, rough) => { const c = new THREE.Color(hex); kit[i].set(c.r, metal, 0, c.g, rough, 0, c.b, 0, 0); };
  paint(2, '#8a2413', 0, 0.36); paint(10, '#241b17', 0, 0.42); paint(11, '#d9a73a', 0, 0.44); paint(0, '#5a5856', 0.9, 0.42);
  const uKit = { value: kit };
  ship.mat.uniforms.uKit = uKit;
  ship.mat.uniforms.uSand.value = 0.55;
  own.shadowOf(ship.caster(pack.geo.digger_far));

  const D = {
    s: 0, e: 0, phase: 0, period: 7.8, speed: 1, spin: 0, turn: 0.5, droop: 0, shake: 0, lean: 0, held: false, hot: 1,
    H: { p: vec(), q: new THREE.Quaternion() }, F: { p: vec(), q: new THREE.Quaternion() }, lid: [0, 0, 0], gone: new Set(), smoke: 0, spray: 0, step: 0, chute: true,
  };
  const yaw = Math.atan2(-road.dir.x, -road.dir.z);
  /** a point of the road: metres from the mouth of the tunnel, metres to the side, height over the road */
  const onRoad = (s, side, up, out) => out.set(road.mouth.x + road.dir.x * s - road.dir.z * side, road.y + up, road.mouth.z + road.dir.z * s + road.dir.x * side);
  /** puts piece i where the group g has it. more: an own turn around its middle, off: an own shift (both in the space of the machine) */
  const bone = (i, g, more, off) => {
    const c = V3.set(...info.pieces[i].c), q = more ? Q2.copy(g.q).multiply(more) : g.q;
    V4.copy(c);
    if (off) V4.add(off);
    V4.applyQuaternion(g.q).add(g.p).sub(c);
    ship.bone(i, V4, q);
  };
  const HIDE = { p: vec(0, -4000, 0), q: new THREE.Quaternion() }, OFF = vec();
  // seen in the lake (high quality draws the world a second time for that) the plain mesh will do
  ship.meshes.forEach((m, i) => { const f = m.onBeforeRender; m.onBeforeRender = (r, s, eye) => { f(); m.geometry.setDrawRange(0, eye === core.cam ? (m.userData.main ? Infinity : 0) : i ? Infinity : 0); }; });
  /** a point of a group in the world */
  const world = (g, p, out) => out.copy(p).applyQuaternion(g.q).add(g.p);
  const RAMS = info.rams.map((p) => vec(...p)), TUBES = info.tubes.map((p) => vec(...p)), TD = vec(...info.tubeDir), CHUTE = vec(-19, 36, 63).multiplyScalar(K), STACKS = [[-9.5, 34 + 21, 38.5], [-3.4, 40 + 21, 40.5], [3.4, 40 + 21, 40.5], [9.5, 34 + 21, 38.5]].map((p) => vec(...p).multiplyScalar(K));
  const groups = {}, HULL = ['ram0', 'ram1', 'ram2', 'rams', 'hullA', 'hullB', 'tube0', 'tube1', 'tube2', 'tail'], FRONT = ['shield'];

  /** where everything is, from s (how far the drill has come), e (how far it is stretched) and what is broken */
  function stand() {
    const sh = D.shake, t = S.w;
    if (!D.held) {
      // the drill is at s; the hull hangs back by what is stretched
      const back = D.s - TIP + CLOSED - D.e;
      onRoad(back, 0, 0, D.H.p);
      D.H.q.setFromEuler(E3.set(Math.sin(t * 23) * 0.0016 * sh, yaw + D.lean, Math.sin(t * 31 + 1) * 0.0030 * sh, 'YXZ'));
      D.H.p.y += Math.sin(t * 37) * 0.06 * sh;
      D.F.q.copy(D.H.q).multiply(Q1.setFromAxisAngle(XA, -D.droop));
      D.F.p.copy(D.H.p).add(V3.set(0, 0, CLOSED - D.e).applyQuaternion(D.H.q));
      D.F.p.y -= D.droop * 40;
      groups.hull = D.H; groups.front = D.F; groups.drill = D.F; groups.tail = D.H; groups.back = D.H;
    }
    for (const n of HULL) bone(id[n], D.gone.has(n) ? HIDE : n === 'tail' ? groups.tail : n === 'hullB' ? groups.back : groups.hull);
    for (let k = 0; k < 3; k++) {
      const n = 'lid' + k;
      Q1.setFromAxisAngle(XA, D.lid[k] * 1.9);
      OFF.set(0, 1.0, 3.6).multiplyScalar(D.lid[k] * K);
      bone(id[n], D.gone.has('tube' + k) || D.gone.has(n) ? HIDE : groups.hull, Q1, OFF);
    }
    bone(id.shield, D.gone.has('shield') ? HIDE : groups.front);
    bone(id.drill, D.gone.has('drill') ? HIDE : groups.drill, Q1.setFromAxisAngle(ZA, D.spin));
    // shoes: the pair that is moving is lifted a little
    const c = D.phase, liftF = Math.sin(Math.PI * clamp(c / 0.42, 0, 1)) * (c < 0.42 ? 1 : 0), liftB = Math.sin(Math.PI * clamp((c - 0.5) / 0.4, 0, 1)) * (c > 0.5 && c < 0.9 ? 1 : 0);
    for (const [n, g, l] of [['shoeFR', groups.front, liftF], ['shoeFL', groups.front, liftF], ['shoeBR', groups.back, liftB], ['shoeBL', groups.back, liftB]]) bone(id[n], D.gone.has(n) ? HIDE : g, null, OFF.set(0, D.held ? 0 : l * 3.4, 0));
  }

  /** one stroke of the caterpillar. w: seconds of the world. Returns true when a pair of shoes comes down */
  function stride(w) {
    const old = D.phase, T = D.period;
    D.phase = (D.phase + w * D.speed / T) % 1;
    const c = D.phase, was = D.e;
    D.e = STROKE * D.reach * (c < 0.42 ? sstep(0, 0.42, c) : c < 0.50 ? 1 : c < 0.90 ? 1 - sstep(0.50, 0.90, c) : 0);
    if (D.e > was) D.s += D.e - was;   // while it stretches the drill goes forward, afterwards the hull comes after it
    return old < 0.42 && c >= 0.42 || old < 0.90 && c >= 0.90;
  }
  D.reach = 1;
  /** how far it will be stretched T seconds from now, 0..1 */
  const openIn = (T) => { const c = (D.phase + T * D.speed / D.period) % 1; return D.reach * (c < 0.42 ? sstep(0, 0.42, c) : c < 0.50 ? 1 : c < 0.90 ? 1 - sstep(0.50, 0.90, c) : 0); };

  // ================================================================ earth, smoke, steam
  /** what the drill throws about. k: how hard it works */
  function chew(w, k) {
    if ((D.spray -= w * k) > 0) return;
    D.spray = 0.055;
    const a = R() * TAU, r = 10 + R() * 21;
    world(D.F, V3.set(Math.cos(a) * r, Math.max(1.5, Y0 + Math.sin(a) * r), -TIP - 2), V4);
    const x = V4.x, y = V4.y, z = V4.z, d = road.dir, out = (R() - 0.35) * 16;
    fx.blow(x, y, z, -d.z * -out + (R() - 0.5) * 8, 4 + R() * 8, d.x * out + 5 * R(), 5.4 + R() * 4.5, 7, 2.6 + R() * 1.6, EARTH, { heat: -0.75, alpha: 0.85, drag: 1.0 });
    if (R() < 0.8) fx.scrap(4, x, y, z, -d.z * out * 1.3 + (R() - 0.5) * 12, 8 + R() * 15, d.x * out * 1.3 + R() * 10, 0.6 + R() * 0.95, 5);
    if (R() < 0.35) for (let i = 0; i < 4; i++) fx.spark(x, y, z, (R() - 0.5) * 26, R() * 20, (R() - 0.5) * 26, 0.4 + R() * 0.6, 0.09);
  }
  /** chimneys, and the chute that throws the earth away behind */
  function smoke(w, k, throws) {
    if ((D.smoke -= w) > 0) return;
    D.smoke = 0.15;
    const i = Math.floor(R() * 4);
    world(D.H, STACKS[i], V3);
    fx.blow(V3.x, V3.y, V3.z, -road.dir.x * 2 + S.wind * 0.4, 8 + 5 * k, -road.dir.z * 2, 2.8 + 1.4 * k, 5.6, 4.4, SMOKE, { heat: 0.25 * k, rise: 5, alpha: 0.72 + 0.2 * k, drag: 0.7 });
    if (!throws || !D.chute) return;
    world(D.H, CHUTE, V3);
    for (let j = 0; j < 2; j++) fx.scrap(4, V3.x, V3.y, V3.z, -road.dir.x * (12 + R() * 7) + road.dir.z * (5 + R() * 6), 7 + R() * 5, -road.dir.z * (12 + R() * 7) - road.dir.x * (5 + R() * 6), 0.7 + R() * 0.85, 4);
    fx.blow(V3.x, V3.y, V3.z, -road.dir.x * 10, 4, -road.dir.z * 10, 2.6, 4, 2.4, EARTH, { heat: -0.8, alpha: 0.7, drag: 0.8, fall: 4 });
  }
  return {
    D, ship, id, info, uKit, groups, RAMS, TUBES, TD, CHUTE, yaw, onRoad, stand, stride, openIn, chew, smoke, world, bone, HIDE,
    look(see, fine) { const [a, b] = ship.meshes; a.visible = a.userData.main = see && fine; b.userData.main = see && !fine; b.visible = b.userData.main || fine && core.tier.mirror > 0; },
    reset(s) { Object.assign(D, { s, e: 0, phase: 0, period: 7.8, speed: 1, reach: 1, droop: 0, shake: 0, lean: 0, held: false, turn: 0.5, chute: true, smoke: 0, spray: 0 }); D.lid.fill(0); D.gone.clear(); ship.mat.uniforms.uHeat.value = 1; },
  };
}
