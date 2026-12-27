// The body of the walker: a skeleton of 49 pieces that walks, wades, protects its heart, strikes and falls. The mission says what it wants (goals), this file finds the joints for it and puts the pieces there.
// Model: fjord/walker.bin (make_walker.py): soles at y = 0, it looks to +z, +x is the right-hand side of the picture. Everything here is in that space; root carries it into the world.
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, sstep } from './core.js';

const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const BED = 62;   // how deep it stands in the calm sea
const STEP = 25, STAND = 0.62, LIFT = 45;   // half a stride in metres; share of the time a foot stands; how high it is lifted

export function createRig(core, metals, own, pack) {
  const info = pack.js, pieces = info.pieces, id = {};
  pieces.forEach((p, i) => { if (p) id[p.name] = i; });
  const body = metals.skeleton(own, pack, ['body', 'limbs', 'hands', 'far'], pieces, { PLATES: 1, SEAM: 1 }), { root } = body, joint = (n) => vec(...pieces[id[n]].c);
  body.mat.uniforms.uSand.value = 0.05;
  own.shadowOf(body.caster(pack.geo.far));
  const PARENT = { belly: 'pelvis', chest: 'belly', petal0: 'chest', petal1: 'chest', petal2: 'chest', core: 'chest', head: 'chest', lens: 'head', seall1: 'pelvis', sealr1: 'pelvis' };
  for (const s of ['l', 'r']) {
    Object.assign(PARENT, { ['uarm' + s]: 'chest', ['farm' + s]: 'uarm' + s, ['palm' + s]: 'farm' + s, ['thigh' + s]: 'pelvis', ['shin' + s]: 'thigh' + s, ['foot' + s]: 'shin' + s, ['cap' + s]: 'shin' + s, ['pad' + s]: 'chest', ['seal' + s + '0']: 'pad' + s });
    for (const f of ['f1', 'f2', 'f3', 'f4', 'th']) {
      PARENT[f + 'a' + s] = 'palm' + s;
      PARENT[f + 'b' + s] = f + 'a' + s;
    }
  }
  const order = ['pelvis', 'belly', 'chest', 'head', 'lens', 'core', 'petal0', 'petal1', 'petal2', 'seall1', 'sealr1', ...['l', 'r'].flatMap((s) => ['uarm' + s, 'pad' + s, 'farm' + s, 'palm' + s, 'seal' + s + '0', 'thigh' + s, 'shin' + s, 'foot' + s, 'cap' + s, ...['f1', 'f2', 'f3', 'f4', 'th'].flatMap((f) => [f + 'a' + s, f + 'b' + s])])];
  const J = {};   // every piece: rest joint c, joint now p, turn now q; free: it has come off and flies by itself
  for (const n of order) J[n] = { n, i: id[n], c: joint(n), p: vec(), q: new THREE.Quaternion(), l: new THREE.Quaternion(), free: null, hide: false };
  // the lengths of arms and legs, and how they hang in the drawing
  const bone = (a, b) => J[b].c.clone().sub(J[a].c), L = {
    thigh: bone('thighl', 'shinl').length(), shin: bone('shinl', 'footl').length(), uarm: bone('uarml', 'farml').length(), farm: bone('farml', 'palml').length()
  };
  const M = new THREE.Matrix4(), X = vec(), Y = vec(), Z = vec(), A = vec(), B = vec(), C = vec(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler();
  /** the turn whose y axis points against `down` and whose z axis leans towards `front` */
  const aim = (down, front, out) => {
    Y.copy(down).negate().normalize();
    X.crossVectors(Y, front).normalize();
    Z.crossVectors(X, Y);
    return out.setFromRotationMatrix(M.makeBasis(X, Y, Z));
  };
  const FRONT = vec(0, 0, 1), rest = {};
  for (const s of ['l', 'r']) for (const [a, b] of [['thigh', 'shin'], ['shin', 'foot'], ['uarm', 'farm'], ['farm', 'palm']]) rest[a + s] = aim(bone(a + s, b + s), FRONT, new THREE.Quaternion()).invert();
  // how the drawing holds its hands: thumb to the front, fingers down, palm to the leg. handTurn(): fingers along f, palm towards n
  const handRest = { l: new THREE.Quaternion(), r: new THREE.Quaternion() };
  const handBasis = (f, n, s, out) => {
    Y.copy(f).normalize();
    X.crossVectors(Y, n).normalize();
    Z.crossVectors(X, Y).normalize();
    return out.setFromRotationMatrix(M.makeBasis(X, Y, Z));
  };
  handBasis(vec(0, -1, 0), vec(-1, 0, 0), 'l', handRest.l).invert();
  handBasis(vec(0, -1, 0), vec(1, 0, 0), 'r', handRest.r).invert();

  const G1 = vec(), G2 = vec(), POLE = vec(), inv = new THREE.Matrix4(), back = new THREE.Quaternion();
  /** two bones from joint a towards goal, bending to the side of pole. Sets the turns of a and b */
  function reach(a, b, from, goal, pole, la, lb) {
    A.copy(goal).sub(from);
    const d = clamp(A.length(), Math.abs(la - lb) + 1, (la + lb) * 0.9995);
    A.normalize();
    B.copy(pole).addScaledVector(A, -pole.dot(A)).normalize();
    const c = (la * la + d * d - lb * lb) / (2 * la * d), s = Math.sqrt(Math.max(0, 1 - c * c));
    J[b].p.copy(from).addScaledVector(A, la * c).addScaledVector(B, la * s);
    const end = C.copy(from).addScaledVector(A, d);
    return end;
  }

  // ================================================================ what it wants, and how fast it gets there
  const arm = (s) => ({ goal: vec(s * 66, 92, 10), at: vec(s * 66, 92, 10), f: vec(0, -1, 0), n: vec(-s, 0, 0), fg: vec(0, -1, 0), ng: vec(-s, 0, 0), curl: 0.35, curlG: 0.35, spread: 0, spreadG: 0, pole: vec(s * 0.8, -0.25, -0.75), rate: 2.2, limp: 0 });
  const R = {
    J, id, root, body, pieces, info, /** where it stands (world), and how it is turned */ x: 0, z: -1200, y: 0, yaw: 0, walk: 0, speed: 0, phase: 0, pace: 1, crouch: 0, crouchG: 0, lean: 0, leanG: 0, bend: 0, bendG: 0, twist: 0, twistG: 0, tilt: 0, tiltG: 0, headP: 0, headPG: 0, headY: 0, headYG: 0, lensTurn: 0, lensSpin: 0.55, /** the turbine before the heart: turns, and how fast */ coreTurn: 0, coreSpin: 1.1, stumble: 0, stumbleV: 0, side: 0,
    arms: { l: arm(1), r: arm(-1) }, legs: { l: { foot: vec(), lift: 0, broken: 0 }, r: { foot: vec(), lift: 0, broken: 0 } }, over: vec(), /** a free hand of the director: extra turn and shift of the whole body around the soles */ fall: new THREE.Quaternion(), shift: vec(), sea: 0
  };
  const phaseOf = (s) => (R.phase + (s === 'l' ? 0 : 0.5)) % 1;
  /** one step in time. w: seconds of the world */
  function step(w) {
    const go = R.walk * R.pace, two = 2 * STEP / STAND;
    R.speed = damp(R.speed, go, 1.4, w);
    R.phase = (R.phase + R.speed * w / two) % 1;
    R.z += R.speed * w * Math.cos(R.yaw);
    R.x += R.speed * w * Math.sin(R.yaw);
    for (const [k, r] of [['crouch', 1.6], ['lean', 1.6], ['bend', 1.5], ['twist', 1.4], ['tilt', 1.5], ['headP', 2.4], ['headY', 2.0]]) R[k] = damp(R[k], R[k + 'G'], r, w);
    if (w > 0) {
      R.stumbleV += (-R.stumble * 7.5 - R.stumbleV * 2.7) * w;
      R.stumble += R.stumbleV * w;
    }
    R.lensTurn += R.lensSpin * w;
    R.coreTurn += R.coreSpin * w;
    for (const s of ['l', 'r']) {
      const a = R.arms[s];
      a.at.set(damp(a.at.x, a.goal.x, a.rate, w), damp(a.at.y, a.goal.y, a.rate, w), damp(a.at.z, a.goal.z, a.rate, w));
      a.f.lerp(a.fg, 1 - Math.exp(-a.rate * w)).normalize();
      a.n.lerp(a.ng, 1 - Math.exp(-a.rate * w)).normalize();
      a.curl = damp(a.curl, a.curlG, a.rate * 1.3, w);
      a.spread = damp(a.spread, a.spreadG, a.rate, w);
    }
    pose();
  }
  /** finds every joint for the present state */
  function pose() {
    root.compose(A.set(R.x, R.y - BED + R.sea, R.z).add(R.shift), Q.setFromAxisAngle(B.set(0, 1, 0), R.yaw).multiply(R.fall), C.set(1, 1, 1));
    inv.copy(root).invert();
    back.setFromRotationMatrix(inv);
    const ph = R.phase * TAU, go = clamp(R.speed / 9, 0, 1), dip = R.crouch + 26 * Math.max(0, R.stumble) + (5.5 + 2.6 * Math.cos(ph * 2)) * go, sway = Math.sin(ph) * 6.5 * go;
    // the hips
    const P = J.pelvis;
    P.p.copy(P.c).add(A.set(sway + R.side, -dip, 0)).add(R.over);
    P.q.setFromEuler(E.set(R.lean + 0.34 * R.stumble + 0.03 * go, Math.cos(ph) * 0.09 * go, -Math.sin(ph) * 0.045 * go + R.tilt * 0.5, 'YXZ'));
    const child = (n) => {
      const j = J[n], p = J[PARENT[n]];
      j.p.copy(j.c).sub(p.c).applyQuaternion(p.q).add(p.p);
      j.q.copy(p.q);
      return j;
    };
    child('belly').q.multiply(Q.setFromEuler(E.set(R.bend * 0.4, R.twist * 0.4 - Math.cos(ph) * 0.05 * go, R.tilt * 0.25, 'YXZ')));
    child('chest').q.multiply(Q.setFromEuler(E.set(R.bend * 0.6 - 0.02 * go, R.twist * 0.6 - Math.cos(ph) * 0.09 * go, R.tilt * 0.25 + Math.sin(ph) * 0.03 * go, 'YXZ')));
    child('head').q.multiply(Q.setFromEuler(E.set(R.headP - (R.lean + R.bend) * 0.75, R.headY, -R.tilt * 0.6, 'YXZ')));
    child('lens').q.multiply(Q.setFromAxisAngle(A.set(0, 1, 0), R.lensTurn));
    child('core').q.multiply(Q.setFromAxisAngle(A.set(0, 0, 1), R.coreTurn));
    for (const n of ['petal0', 'petal1', 'petal2', 'seall1', 'sealr1']) child(n).q.multiply(J[n].l);
    for (const s of ['l', 'r']) legStep(s, go);
    for (const s of ['l', 'r']) armStep(s, go);
    write();
  }
  function legStep(s, go) {
    const g = R.legs[s], side = s === 'l' ? 1 : -1, p = phaseOf(s), hip = J['thigh' + s], knee = J['shin' + s], foot = J['foot' + s];
    hip.p.copy(hip.c).sub(J.pelvis.c).applyQuaternion(J.pelvis.q).add(J.pelvis.p);
    let z, y = 0, tip = 0;
    if (p < STAND) z = lerp(STEP, -STEP, p / STAND);
    else {
      const u = (p - STAND) / (1 - STAND), e = u * u * (3 - 2 * u);
      z = lerp(-STEP, STEP, e);
      y = Math.sin(Math.PI * Math.min(1, u * 1.04)) * LIFT * (1 - 0.72 * g.broken);
      tip = Math.sin(TAU * u) * 0.32;
    }
    g.lift = y / LIFT * clamp(R.speed / 2.2, 0, 1);
    // standing still it has both feet under it
    const on = clamp(R.speed / 2.2, 0, 1);   // planted feet do not slide, however slowly it walks
    g.foot.set(foot.c.x + side * 1.5, foot.c.y + y * on, lerp(side * 9, z, on) + foot.c.z);
    const end = reach('thigh' + s, 'shin' + s, hip.p, g.foot, POLE.set(side * 0.10, 0, 1), L.thigh, L.shin);
    foot.p.copy(end);
    hip.q.copy(aim(B.copy(knee.p).sub(hip.p), FRONT, Q)).multiply(rest['thigh' + s]);
    knee.q.copy(aim(B.copy(foot.p).sub(knee.p), FRONT, Q)).multiply(rest['shin' + s]);
    foot.q.setFromEuler(E.set(tip * go, side * 0.10, 0, 'YXZ'));
    const cap = J['cap' + s];
    cap.p.copy(cap.c).sub(knee.c).applyQuaternion(knee.q).add(knee.p);
    cap.q.copy(knee.q);
  }
    function armStep(s, go) {
    const a = R.arms[s], side = s === 'l' ? 1 : -1, sh = J['uarm' + s], el = J['farm' + s], ha = J['palm' + s], chest = J.chest;
    sh.p.copy(sh.c).sub(chest.c).applyQuaternion(chest.q).add(chest.p);
    // goals live in the space of the body as it stands (so a stumble or a lean carries them along)
    G1.copy(a.at).sub(chest.c).applyQuaternion(chest.q).add(chest.p);
    if (a.world) G1.copy(a.world).applyMatrix4(inv);   // or it is told a place in the world
    G2.copy(a.pole).applyQuaternion(a.world ? back : chest.q);
    const end = reach('uarm' + s, 'farm' + s, sh.p, G1, G2, L.uarm, L.farm);
    ha.p.copy(end);
    // elbows bend backwards: the front of the arm is the side away from the bend
    A.copy(sh.p).add(ha.p).multiplyScalar(0.5).sub(el.p);
    if (A.lengthSq() < 4) A.copy(FRONT).applyQuaternion(chest.q);
    G2.copy(A);
    sh.q.copy(aim(B.copy(el.p).sub(sh.p), G2, Q)).multiply(rest['uarm' + s]);
    el.q.copy(aim(B.copy(ha.p).sub(el.p), G2, Q)).multiply(rest['farm' + s]);
    handBasis(G1.copy(a.f), G2.copy(a.n), s, ha.q);
    ha.q.premultiply(a.world ? back : chest.q);
    ha.q.multiply(handRest[s]);
    // the shoulder goes a third of the way with the arm (what stands on it must not fall off)
    const pad = J['pad' + s], seal = J['seal' + s + '0'];
    pad.p.copy(sh.p);
    pad.q.copy(chest.q).slerp(sh.q, 0.22);
    seal.p.copy(seal.c).sub(pad.c).applyQuaternion(pad.q).add(pad.p);
    seal.q.copy(pad.q).multiply(seal.l);
    // fingers: they close around the axis across the palm; the thumb around its own
    for (const [k, f] of ['f1', 'f2', 'f3', 'f4', 'th'].entries()) {
      const p = J[f + 'a' + s], q = J[f + 'b' + s], c = a.curl * (1 + (k - 1.5) * 0.10), th = f === 'th', own_ = a.curls?.[k];
      // in the drawing the fingers hang down, the palm looks to the leg (-side), the axis across is z
      const bendA = own_ ? own_[0] : c * (th ? 0.55 : 0.95), bendB = own_ ? own_[1] : c * (th ? 0.8 : 1.25), out = a.spread * (th ? 0.35 : (1.5 - k) * 0.13);
      p.p.copy(p.c).sub(ha.c).applyQuaternion(ha.q).add(ha.p);
      p.q.copy(ha.q).multiply(Q.setFromEuler(E.set(-out, 0, -side * bendA, 'XYZ')));
      q.p.copy(q.c).sub(p.c).applyQuaternion(p.q).add(p.p);
      q.q.copy(p.q).multiply(Q2.setFromEuler(E.set(0, 0, -side * bendB, 'XYZ')));
    }
  }
  /** joints -> bones. A piece that came off keeps its own way in the world */
  function write() {
    for (const n of order) {
      const j = J[n];
      if (j.hide) {
        body.bone(j.i, A.set(0, -4000, 0), j.q);
        continue;
      }
      if (j.free) {
        // the piece is known by its middle there
        const m = pieces[j.i].m;
        A.set(j.c.x - m[0], j.c.y - m[1], j.c.z - m[2]).applyQuaternion(j.free.q).add(j.free.p).applyMatrix4(inv).sub(j.c);
        body.bone(j.i, A, Q.copy(back).multiply(j.free.q));
        continue;
      }
      body.bone(j.i, A.copy(j.p).sub(j.c), j.q);
    }
  }
  /** a point of the drawing that sits on piece n, now, in the world */
  const point = (n, local, out) => {
    const j = J[n];
    return out.copy(local).sub(j.c).applyQuaternion(j.q).add(j.p).applyMatrix4(root);
  };
  const turn = (n, out) => out.setFromRotationMatrix(root).multiply(J[n].q);
  /** the middle and the turn of a piece in the world, for one that comes off */
  const middle = (n, p, q) => {
    point(n, A.set(...pieces[J[n].i].m), p);
    turn(n, q);
    return p;
  };
  /** k from 0 to 1: this piece is what counts now, a glowing seam runs along its edge */
  const mark = (n, k) => { body.marks[id[n]] = k; };
  return Object.assign(R, { step, pose, write, point, turn, middle, phaseOf, mark, reset() {
    for (const n of order) Object.assign(J[n], { free: null, hide: false }), J[n].l.identity();
    Object.assign(R, { yaw: 0, y: 0, walk: 0, speed: 0, phase: 0, pace: 1, crouch: 0, crouchG: 0, lean: 0, leanG: 0, bend: 0, bendG: 0, twist: 0, twistG: 0, tilt: 0, tiltG: 0, headP: 0, headPG: 0, headY: 0, headYG: 0, stumble: 0, stumbleV: 0, side: 0, sea: 0, lensSpin: 0.55 });
    R.over.set(0, 0, 0);
    R.shift.set(0, 0, 0);
    R.fall.identity();
    for (const s of ['l', 'r']) {
      Object.assign(R.arms[s], arm(s === 'l' ? 1 : -1), { world: null, curls: null });
      R.legs[s].broken = 0;
    }
    body.reset();
  } });
}
