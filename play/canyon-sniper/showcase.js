// The rifle on show in the armoury: it lies on its ledge in the last light. Every tab of the menu has a part of the rifle; the camera glides there and stays, and the player turns the rifle with a finger or the mouse.
// Nothing here knows how long a rifle is or how large a screen: each view has a box around its part (rifle.js, box()), and the camera goes as near as the box still fits into what the menu leaves free.
import * as THREE from 'three';
import { RAD } from './core.js';
import { PIVOT } from './rifle.js';

// round: where the eye stands (0 = behind the butt, 90 = to the left of the rifle), down: how far it looks down, degrees. fill: how much of the free part of the picture the box may take. sway: how far the eye drifts.
// tall: the same for a phone, where the rifle lies more along the view
const VIEWS = {
  rifle: { round: 66, down: 9, fill: 0.95, sway: 8, tall: { round: 47, down: 13, fill: 0.97 } },
  scope: { round: 60, down: 13, fill: 0.80, sway: 4, tall: { round: 50, down: 15, fill: 0.88 } },
  muzzle: { round: 68, down: 7, fill: 0.62, sway: 4, tall: { round: 52, down: 10, fill: 0.80 } },
  stock: { round: 64, down: 10, fill: 0.84, sway: 4, tall: { round: 52, down: 12, fill: 0.92 } },
  ribbon: { round: 64, down: 4, fill: 0.70, sway: 3, tall: { round: 54, down: 6, fill: 0.82 } },
  charm: { round: 60, down: 7, fill: 0.74, sway: 4, tall: { round: 54, down: 8, fill: 0.86 } },
  mark: { round: 6, down: 3, fill: 0.74, sway: 1, tall: { round: 6, down: 3, fill: 0.86 } },
  trail: { round: 0.5, down: 7, fill: 0.95, sway: 1 },      // almost along the line: from the tip it runs up through the picture
};
const LINE = 2.9, GLIDE = 0.18, BACK = 5;      // seconds from one line to the next; how soft the camera glides (it arrives after about 0.5 s); seconds without a touch until it goes back

export function createShow(G) {
  const { S, core, FX, rifle } = G, { cam, view } = core, X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), p = new THREE.Vector3(), at = new THREE.Vector3(), box = new THREE.Box3(), C = Array.from({ length: 8 }, () => new THREE.Vector3());
  // the camera: where it looks (from the swivel of the rifle), how far away it is (as a logarithm), its two angles. v: how fast each of them moves
  const now = { x: 0, y: 0, z: 0, far: 0, round: 60, down: 10, lean: 0, soft: 1 }, v = { x: 0, y: 0, z: 0, far: 0, round: 0, down: 0, lean: 0, soft: 0 }, to = { ...now };
  let t = 0, kind = 'rifle', fresh = true, fly = 9, lit = 0, drift = 1;
  // what the player has turned it by, in degrees; id: the finger that does it
  const turn = { sx: 0, sy: 0, x: 0, y: 0, vx: 0, vy: 0, id: null, px: 0, py: 0, when: 0, idle: 9, back: false, bx: 0, by: 0 };
  /** the view of the open tab on this screen */
  const side = () => (view.tall ? { ...VIEWS[kind], ...VIEWS[kind].tall } : VIEWS[kind]);
  /** a soft way to a goal that may change at any time: no jerk at the start, none on the way, no swinging over */
  function glide(n, goal, dt, time) {
    const w = 2 / time, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = now[n] - goal, q = (v[n] + w * d) * dt;
    v[n] = (v[n] - w * q) * e;
    now[n] = goal + (d + q) * e;
  }
  const axes = (round, down, lean) => {
    const a = round * RAD, d = down * RAD;
    Z.set(-Math.sin(a) * Math.cos(d), Math.sin(d), Math.cos(a) * Math.cos(d));      // from what it looks at to the eye
    X.set(0, 1, 0).cross(Z).normalize();
    Y.crossVectors(Z, X);
    p.copy(X);
    X.multiplyScalar(Math.cos(lean)).addScaledVector(Y, -Math.sin(lean));
    Y.multiplyScalar(Math.cos(lean)).addScaledVector(p, Math.sin(lean));
  };
  /** how far away the eye must be, and what it must look at (out), so that the box fills its share of the free part of the picture */
  function fit(round, down, fill, out) {
    axes(round, down, to.lean);
    const s = view.safe, bar = s.top || s.left || s.bottom ? view.tall ? 0.085 : 0.105 : 0, tan = Math.tan(cam.fov * RAD / 2), pad = s.left ? 0.07 * view.W : 0, half = tan * fill, w = half * (view.W - s.left - s.right - pad) / view.H, h = half * ((view.H - s.top - s.bottom) / view.H - bar);      // bar: the title and the purse along the top; pad: beside the menu its shadow runs out
    out.addVectors(C[0], C[7]).multiplyScalar(0.5);
    let far = 1;
    for (let k = 0; k < 4; k++) {
      far = 0.05;
      for (const c of C) { p.copy(c).sub(out); far = Math.max(far, p.dot(Z) + Math.max(Math.abs(p.dot(X)) / w, Math.abs(p.dot(Y)) / h)); }
      // what is nearer looks larger: put the middle of the picture where the middle of it all is seen
      let l = 9, r = -9, u = -9, b = 9;
      for (const c of C) { p.copy(c).sub(out); const d = far - p.dot(Z), x = p.dot(X) / d, y = p.dot(Y) / d; l = Math.min(l, x); r = Math.max(r, x); b = Math.min(b, y); u = Math.max(u, y); }
      out.addScaledVector(X, (l + r) / 2 * far).addScaledVector(Y, (b + u) / 2 * far);
    }
    out.addScaledVector(Y, bar * tan * far).addScaledVector(X, -pad / view.H * tan * far);
    return far;
  }
  /** the turning by hand: it goes on for a while when the finger lets go, and some seconds later it glides back */
  function spin(dt) {
    turn.idle += dt;
    if (turn.sx || turn.sy) {
      // a stick does not know where it is, only how fast
      const k = 1 - Math.exp(-dt * 9);
      turn.vx += (turn.sx * 190 - turn.vx) * k;
      turn.vy += (turn.sy * 75 - turn.vy) * k;
      turn.x += turn.vx * dt;
      turn.y += turn.vy * dt;
      turn.idle = 0;
    } else if (turn.id === null && !turn.back) {
      const k = Math.exp(-4.4 * dt);
      turn.x += turn.vx * dt;
      turn.y += turn.vy * dt;
      turn.vx *= k;
      turn.vy *= k * k;
      if (turn.idle > BACK && (turn.x || turn.y)) home();
    }
    const { down } = side();
    turn.y = Math.min(52 - down, Math.max(-down - 3, turn.y));      // not into the stone, not over the top
    drift = Math.min(1, Math.max(0, drift + (turn.id === null && !turn.x && !turn.y ? dt * 0.5 : -dt * 4)));
  }
  /** what was turned by hand becomes a part of the way the camera has still to go */
  function home() {
    now.round += ((turn.x + 180) % 360 + 360) % 360 - 180;
    now.down += turn.y;
    Object.assign(turn, { x: 0, y: 0, vx: 0, vy: 0 });
    slow = 1;
  }
  const hand = (c) => { G.ctx.canvas.style.cursor = c; };      // an open hand over the rifle: it can be turned
  let slow = 0;      // 1: on the way back from a turn, which may take its time
  return {
    peek: null,   // tests look at details with it: { box: [x0, y0, z0, x1, y1, z1], round, down, fill }
    get kind() { return kind; }, get turned() { return [turn.x, turn.y]; }, /** how far the eye still is from its best side, degrees */ get off() { return Math.hypot(now.round + turn.x - to.round, now.down + turn.y - to.down); },
    /** what: the part to show. first: the armoury opens, the camera is there at once */
    look(what, first) {
      const next = VIEWS[what] ? what : 'rifle';
      if (first) { fresh = true; hand('grab'); Object.assign(turn, { x: 0, y: 0, vx: 0, vy: 0, id: null }); }
      else if (next !== kind) { home(); turn.id = null; slow = 0; }
      if (next !== kind || first || next === 'trail') fly = LINE - 0.55;                // the first line comes as soon as the camera has arrived
      kind = next;
    },
    /** the stick of a gamepad: how far it is pushed. 0, 0 when it is let go */
    push(x, y) { turn.sx = Math.max(-1, Math.min(1, x || 0)); turn.sy = Math.max(-1, Math.min(1, y || 0)); },
    /** fingers and mouse on the free part of the picture */
    pointer(e) {
      if (e.type === 'down' && turn.id === null && (e.kind !== 'mouse' || !e.button)) hand('grabbing'), Object.assign(turn, { id: e.id, px: e.px, py: e.py, vx: 0, vy: 0, when: performance.now(), idle: 0, moved: 0 });
      else if (e.id !== turn.id || turn.id === null) return;
      else if (e.type === 'move') {
        const s = view.safe, gain = 190 / Math.min(760, view.W - s.left - s.right), dx = (e.px - turn.px) * gain, dy = (e.py - turn.py) * gain * 0.6, when = performance.now(), dt = Math.max(0.004, (when - turn.when) / 1000), k = Math.min(1, dt * 22);
        turn.x += dx;
        turn.y += dy;
        turn.vx += (Math.max(-420, Math.min(420, dx / dt)) - turn.vx) * k;
        turn.vy += (Math.max(-160, Math.min(160, dy / dt)) - turn.vy) * k;
        Object.assign(turn, { px: e.px, py: e.py, when, idle: 0 });
      } else if (e.type === 'up') {
        if (performance.now() - turn.when > 90) turn.vx = turn.vy = 0;      // it was held still before it let go
        turn.id = null;
        turn.idle = 0;
        hand('grab');
      }
    },
    step(dt) {
      t += dt;
      if (this.peek) fresh = true;
      // its own light comes up as the camera arrives
      lit = Math.min(1, lit + dt * 2.2);
      const on = lit * lit * (3 - 2 * lit), s_ = view.safe;
      rifle.studio(on, G.place.light.exposure);
      FX.uStage.value.set(kind === 'trail' || this.peek ? 0 : on, 0.5 + (s_.left - s_.right) / 2 / view.W, 0.5 + (s_.bottom - s_.top) / 2 / view.H, 0);
      cam.fov = view.tall ? 34 : 30;
      cam.near = kind === 'trail' ? 0.4 : 1.2;      // the line begins at the tip, less than a metre from the eye
      spin(dt);
      const W = this.peek || side(), calm = (G.reduced ? 0.25 : 1) * drift * (this.peek ? 0 : 1);
      if (this.peek) box.min.fromArray(this.peek.box), box.max.fromArray(this.peek.box, 3);
      else rifle.box(kind, box);
      // the rifle does not lie level on its swivel
      for (let i = 0; i < 8; i++) C[i].set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyQuaternion(rifle.rig.quaternion);
      to.lean = view.tall && !/mark|trail/.test(kind) && !this.peek ? 0.13 : 0;      // on a phone the picture leans a little, so that the long thing finds more room
      to.round = W.round + Math.sin(t * 0.23) * W.sway * calm || W.round;
      to.down = W.down + Math.sin(t * 0.31 + 1) * W.sway * 0.28 * calm || W.down;
      // turned by hand it never comes nearer than from its best side, and goes back when the length swings into the picture
      let far = fit(to.round, to.down, W.fill, at);
      if (turn.x || turn.y) far = Math.max(far, fit(to.round + turn.x, to.down + turn.y, W.fill, at));
      Object.assign(to, { x: at.x, y: at.y, z: at.z, far: Math.log(far), soft: kind === 'trail' ? 0.22 : 1 });       // the line of a bullet lies far out, where all else is out of focus
      if (fresh) { for (const n in now) { now[n] = to[n]; v[n] = 0; } fresh = false; }
      else {
        const time = slow ? 0.42 : GLIDE;
        for (const n in now) glide(n, to[n], Math.min(dt, 0.05), time);
        if (slow && Math.abs(now.round - to.round) < 0.5) slow = 0;
      }
      axes(now.round + turn.x, now.down + turn.y, now.lean);
      at.set(now.x, now.y, now.z).add(PIVOT);
      cam.position.copy(at).addScaledVector(Z, Math.exp(now.far));
      cam.up.copy(Y);
      cam.lookAt(at);
      FX.uStreak.value.z = 0;
      FX.uDof.value = 0.013 * now.soft * view.H * view.DPR;
      // the line of the bullet: a silent shot now and then
      if (kind !== 'trail') { rifle.trail.visible = rifle.glow.visible = false; return; }
      fly += dt;
      const U = rifle.trailMat.uniforms, G0 = rifle.glowMat.uniforms, speed = 620;
      if (fly > LINE) { fly = 0; U.uGo.value.y = S.wind; rifle.blink(); }
      U.uFrom.value.set(0, 0, rifle.tip).applyQuaternion(rifle.rig.quaternion).add(PIVOT);
      U.uDir.value.set(-0.035, 0.012, -1).normalize();
      const q = Math.min(fly * speed, 1500);
      U.uGo.value.x = Math.max(q, 1);
      U.uGo.value.z = fly * 0.30;
      U.uGo.value.w = 1.7;
      U.uNear.value.set(0.10, 0.008);
      rifle.trail.visible = fly < 2.6;
      rifle.glow.visible = fly < 0.8;
      G0.uAt.value.copy(U.uFrom.value).addScaledVector(U.uDir.value, q);
      G0.uK.value.set(6, 3.4, 1.4, 0.10);
    },
    leave() {
      lit = 0;
      hand('');
      turn.sx = turn.sy = 0;
      cam.up.set(0, 1, 0);
      turn.id = null;
      rifle.studio(0);
      FX.uDof.value = 0;
      FX.uStage.value.x = 0;
      rifle.trail.visible = rifle.glow.visible = false;
      rifle.trailMat.uniforms.uNear.value.set(26, 0.035);
    },
  };
}
