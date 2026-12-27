// The bullet camera: rides beside the bullet from the muzzle to the target. Only for shots that deserve it, worth() decides: the last machine of a group (the mission says so: ride(t) gives SHORT or a ride of its own),
// a very far one, one through a narrow gap, two with one bullet, a hidden bell. Each time from another side (PROGRAMS). One tap leaves it. The world goes on for exactly as long as the bullet needs, so that what was
// open when the shot was fired is open when it arrives. The very last shot of a mission has a ride of its own (film: true) and is always shown.
import * as THREE from 'three';
import { TAU, YUP, clamp, sstep } from './core.js';
import { V_B } from './rifle.js';
import { PREMUL } from './fx.js';
import { createFirst } from './first.js';

const SIZE = 24;   // the bullet is drawn this many times its size so that it stays steady far from the origin; the camera keeps the same proportion

/** smooth curve through [time, value...] without overshoot; c picks the column */
export function track(K, t, c = 1) {
  const n = K.length;
  if (t <= K[0][0]) return K[0][c];
  if (t >= K[n - 1][0]) return K[n - 1][c];
  let i = 0;
  while (K[i + 1][0] < t) i++;
  const h = K[i + 1][0] - K[i][0], d = (K[i + 1][c] - K[i][c]) / h, slope = (a, b) => (a * b <= 0 ? 0 : 2 * a * b / (a + b));
  const m0 = i ? slope((K[i][c] - K[i - 1][c]) / (K[i][0] - K[i - 1][0]), d) : d,
    m1 = i < n - 2 ? slope(d, (K[i + 2][c] - K[i + 1][c]) / (K[i + 2][0] - K[i + 1][0])) : d, x = (t - K[i][0]) / h, y = x * x, z = y * x;
  return (2 * z - 3 * y + 1) * K[i][c] + (z - 2 * y + x) * h * m0 + (3 * y - 2 * z) * K[i + 1][c] + (z - y) * h * m1;
}

/**
 * With less motion nobody rides along: two pictures that stand still, one beside the muzzle, one where the bullet arrives, and a cut between them. The world, the sounds and the hit are the same.
 * -> [when the first one ends, when the second one begins, the time in the ride whose camera it borrows, how fast it runs]. A ride may bring its own as `calm`
 */
function stills(ride, keys, D) {
  const end = keys.at(-1)[0], when = (m) => { let t = 0; while (t < end && track(keys, t) < D - m) t += 0.02; return Math.min(t, end); };
  return ride.calm || [ride.film ? 0.85 : 0.5, Math.max(when(160), end - 1.7, 0.5), ride.film ? when(45) : end, 1.2];
}

/** the short ride, for the last machine of a group. keys: [time, metres from the muzzle]; cams: [time, right, up, along, angle] around the bullet */
export const SHORT = {
  vary: true, keys: (D) => [[0, 40], [0.22, 56], [0.9, D * 0.78], [1.25, D * 0.95], [1.65, D]], slow: 0.12, arc: 1.6, side: 0, after: 1.0, rate: 1.15,      // vary: worth() may show it from another side
  cams: [[0, 1.5, 0.5, -3.6, 54], [0.8, -0.9, 0.7, -4.6, 70], [1.3, -1.3, 0.6, -6.0, 52], [1.65, -2.6, 1.4, -14.5, 46]]
};

// How one can ride along. cams(k, s): [time from 0 to 1, right, up, along, angle] around the bullet; k: how big the target is (1 = a drone), s: which side, 1 or -1. stand: for a while the camera stands somewhere and
// looks: eye(fl, k, s, out). keys: how far the bullet is, if not as usual. room: only for a target that has air around it
const usual = (D) => [[0, 40], [0.13, 56], [0.50, D * 0.74], [0.74, D * 0.93], [1, D]], back = (k, s) => [1, -2.6 * s * k, 1.4 * k, -14.5 * k, 46];
const PROGRAMS = {
  // beside it, from one side to the other
  chase: { cams: (k, s) => [[0, 1.5 * s, 0.5, -3.6, 54], [0.48, -0.9 * s, 0.7, -4.6, 70], [0.78, -1.3 * s, 0.6, -6.0, 52], back(k, s)] },
  // first beside it, so that nobody has to look at the wall behind the rifle; then from in front: one sees the ledge fall back, and the trail hang in the air all the way to the rifle; then it goes by
  front: { cams: (k, s) => [[0, 1.7 * s, 0.45, -2.6, 52], [0.12, 1.9 * s, 0.45, -0.6, 52], [0.27, 1.5 * s, 0.5, 4.2, 54], [0.40, 1.3 * s, 0.7, 4.4, 60], [0.56, 2.0 * s, 0.8, 0.2, 68], [0.74, -1.2 * s, 0.6, -5.6, 58], back(k, s)] },
  // below it, against the sky
  under: { cams: (k, s) => [[0, 0.5 * s, -0.9, -3.2, 58], [0.48, -0.5 * s, -1.3, -4.2, 76], [0.76, 0.9 * s, -0.6, -6, 56], [1, 2.6 * s * k, 0.5 * k, -13 * k, 46]] },
  // once around it
  orbit: { cams: (k, s) => [[0, 1.6 * s, 0.4, -3.0, 54], [0.20, 0.5 * s, 1.7, -3.3, 60], [0.42, -1.6 * s, 0.7, -3.8, 66], [0.60, -0.9 * s, -1.1, -4.4, 66], [0.78, 1.2 * s, -0.2, -6.0, 54], [1, 2.8 * s * k, 1.8 * k, -15 * k, 46]] },
  // high above it: the trail draws its line over the land
  eagle: { cams: (k, s) => [[0, 1.2 * s, 1.0, -4, 54], [0.42, 3.2 * s, 9, -13, 58], [0.72, 1.6 * s, 6, -14, 52], [1, -3 * s * k, 6.5 * k, -16 * k, 46]] },
  // it comes, is there, and is gone: for a moment one stands beside its way
  flyby: { keys: (D) => [[0, 40], [0.12, 56], [0.28, D * 0.30], [0.62, D * 0.68], [0.80, D * 0.93], [1, D]], cams: (k, s) => [[0, 1.5 * s, 0.5, -3.6, 54], [0.27, -0.9 * s, 0.7, -4.6, 70], [0.64, 1.2 * s, 0.6, -5.4, 62], [0.80, 1.5 * s, 0.7, -6.0, 52], back(k, -s)],
    stand: [{ from: 0.28, to: 0.63, fov: 50, eye: (fl, k, s, out) => out.copy(fl.from).lerp(fl.to, 0.50).addScaledVector(fl.r, 6.5 * s).addScaledVector(fl.u, 1.5) }] },
  // from where it will arrive: a spark over there, a line that grows, and then from the side how it strikes
  meet: { room: true, keys: (D) => [[0, 40], [0.13, 56], [0.36, D * 0.45], [0.60, D * 0.70], [0.82, D * 0.94], [1, D]], cams: (k, s) => [[0, 1.5 * s, 0.5, -3.6, 54], [0.36, -0.9 * s, 0.7, -4.6, 70], back(k, s)],
    stand: [{ from: 0.36, to: 0.76, fov: 40, eye: (fl, k, s, out) => out.copy(fl.to).addScaledVector(fl.r, 9 * k * s).addScaledVector(fl.u, 4.2 * k).addScaledVector(fl.dir, 15 * k), look: 0.42, glow: 5 },
      { from: 0.76, to: 2, fov: 42, eye: (fl, k, s, out) => out.copy(fl.to).addScaledVector(fl.r, 15 * k * s).addScaledVector(fl.u, 2.6 * k).addScaledVector(fl.dir, -5 * k), look: 0.75 }] }
};
const FITS = { last: ['chase', 'front', 'orbit', 'eagle', 'meet', 'under', 'flyby'], far: ['flyby', 'eagle', 'front', 'meet'], gap: ['under', 'chase', 'meet', 'orbit'], bell: ['orbit', 'front', 'under'], two: ['eagle', 'chase', 'front'] };
const SECONDS = { last: [1.9, 2.2], far: [2.3, 1.7], gap: [1.9, 1.6], bell: [1.7, 1.3], two: [2.1, 2.0] };      // of the ride, and of the look at what it did

export function createFlight(G) {
  const { S, core, FX, fx, metals, gear, gun, rifle, play, R } = G, { cam, view, base: own } = core, { shader, keep } = own,
    V4 = new THREE.Vector3(), M4 = new THREE.Matrix4();
  const slug = new THREE.Mesh(gear.geo.bullet, metals.metal(own, { RIFLE: 1, SLUG: 1 }));
  slug.matrixAutoUpdate = slug.matrixWorldAutoUpdate = false;
  slug.frustumCulled = false;
  slug.visible = false;
  slug.onBeforeRender = () => {
    const u = slug.material.uniforms;
    u.uQ.value.copy(gear.geo.bullet.userData.q);
    u.uSand.value = 0;
  };
  own.group.add(slug);
  const coneMat = shader({
    ...PREMUL, side: THREE.DoubleSide, uniforms: { uK: { value: 0 } }, vertexShader: `
    in vec2 aT; out vec3 vP, vN; out vec2 vT;
    void main() {
      vT = aT; vP = (modelMatrix * vec4(position, 1.)).xyz;
      vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: `
    uniform float uK; in vec3 vP, vN; in vec2 vT;
    void main() {
      vec3 V = normalize(uCam - vP);
      float e = pow(1. - abs(dot(normalize(vN), V)), 2.5), n = texture(uNoise, vec2(vT.x * 1.5, vT.y * .8 - uTime * 2.6)).r, a = (e * .85 + .05) * smoothstep(1., .15, vT.y) * smoothstep(0., .06, vT.y) * (.45 + 1.1 * smoothstep(.35, .65, n)) * uK;
      o = vec4((uAmbSky * .7 + uSunCol * .42) * a, a * .35);
    }
  `
  });
  const cone = (() => {
    const P = [], N = [], T = [], I = [], n = 36, m = 14;
    for (const [r0, k, z0, L] of [[0.012, 0.42, -0.95, 5.2], [0.10, 0.30, 0.30, 4.4]]) {
      const b = P.length / 3;
      for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) {
        const a = j / n * TAU, t = i / m, r = r0 + k * L * t ** 0.82;
        P.push(Math.cos(a) * r, Math.sin(a) * r, z0 + L * t);
        N.push(Math.cos(a), Math.sin(a), -k);
        T.push(j / n, t);
        if (i < m && j < n) {
          const q = b + i * (n + 1) + j;
          I.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1);
        }
      }
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 2));
    g.setIndex(I);
    const o = new THREE.Mesh(g, coneMat);
    o.frustumCulled = false;
    o.renderOrder = 16;
    o.visible = false;
    o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false;
    own.group.add(o);
    return o;
  })();

  const fl = {
    on: false, t: 0, D: 0, ride: null, keys: null, dir: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3(),
    from: new THREE.Vector3(), to: new THREE.Vector3(), at: new THREE.Vector3(), eye: new THREE.Vector3(), target: null, spin: 0, s: 0, v: 0,
    after: -1, said: 0, why: '', left: false, sound: null, also: null
  };
  const LOOK = new THREE.Matrix4(), look = new THREE.Vector3();
  const hide = () => {
    slug.visible = cone.visible = rifle.glow.visible = false;
    FX.uStreak.value.z = 0;
    FX.uCone.value.w = 0;
  };
  const aimAt = () => {
    const t = fl.target, { ride } = fl;
    if (ride.aim) ride.aim(fl.to);
    else if (ride.true_ && !t.bell) {
      // where it will be when the bullet arrives, and there the place the player has hit
      const T = Math.max(0, ride.T - fl.t) * ride.slow;
      if (t.follow) t.follow(T, fl.to); else fl.to.copy(t.pos).addScaledVector(t.vel, T);
      if (fl.hole && fl.D) fl.to.addScaledVector(fl.r, fl.hole[0] * t.r * 0.7).addScaledVector(fl.u, -fl.hole[1] * t.r * 0.7);
    } else fl.to.copy(t.aim);
    fl.dir.copy(fl.to).sub(fl.from);
    fl.D = fl.dir.length();
    fl.dir.divideScalar(fl.D);
    fl.r.crossVectors(fl.dir, YUP).normalize();
    fl.u.crossVectors(fl.r, fl.dir);
  };

  // ================================================================ which shot is worth it, and from where one sees it
  const been = { at: -99, cam: '', side: 1, told: new Map() }, E = new THREE.Vector3(), free = (p) => G.place.ground(p.x, p.z) < p.y - 2.5;
  /** how narrow the gap was that the bullet goes through, in seconds: how long it had been open, and how long it will be. 9: none */
  function gapOf(t) {
    if (!t.guard) return 9;
    const T = gun.airTime(t.dist); let a = 0, b = 0;
    while (a < 0.75 && !t.guard(T - a)) a += 0.03;
    while (b < 0.75 && !t.guard(T + b)) b += 0.03;
    return a + b < 0.8 ? a + b : 9;
  }
  /** -> the ride for a hit on t, or null. also: another one that the same bullet will hit */
  function worth(t, also) {
    const M = G.mission, own_ = M.ride?.(t) || null, level = G.level;
    if (own_ && !own_.vary) return own_.film ? own_ : { why: 'last', ...own_ };
    let why = own_ ? 'last' : '';
    if (!why) {
      // the others are rare: not in trials and watches, not while time is short, and not one soon after the other
      if (level.isRange || level.isWatch || level.id === 'daily' || !S.play || t.flat || M.danger > 0.8 || S.t - been.at < 14 || t.dist < 200) return null;
      if (also) why = 'two';
      else if (t.bell) why = t.bell.found ? '' : 'bell';
      else if (t.dist > Math.max(650, (level.distance || 1e9) * 0.8) && t.dist > S.longest) why = 'far';
      else if (gapOf(t) < 1) why = 'gap';
      const n = been.told.get(why) || 0;
      if (!why || why !== 'bell' && n >= (why === 'two' ? 3 : 1)) return null;
      been.told.set(why, n + 1);
    }
    been.at = S.t;
    const [T, after] = SECONDS[why], k = clamp(Math.max((t.view || 14) / 13, t.wide || 0, own_ && own_ !== SHORT && own_.cams ? -own_.cams.at(-1)[3] / 14.5 : 0), 0.8, 4), D = t.dist;
    let list = FITS[why].filter((n) => n !== been.cam && (D > 260 || !/meet|flyby/.test(n))), s = been.side = -been.side;
    if (view.tall) list = list.filter((n) => n !== 'flyby');
    // is there air where the camera would stand?
    fl.from.copy(gun.EP); fl.to.copy(t.aim); fl.dir.copy(fl.to).sub(fl.from).normalize(); fl.r.crossVectors(fl.dir, YUP).normalize(); fl.u.crossVectors(fl.r, fl.dir);
    const stands = (n) => (PROGRAMS[n].stand || []).every((q) => { q.eye(fl, k, s, E); if (!free(E)) return false; for (let i = 1; i < 4; i++) if (!free(V4.copy(E).lerp(fl.to, i / 5))) return false; return true; });
    list = list.filter((n) => (!PROGRAMS[n].room || k < 1.5) && (stands(n) || (s = -s, stands(n))));
    const name = flight.force || list[Math.floor(R() * list.length)] || 'chase', P = PROGRAMS[name];
    been.cam = name;
    return { true_: true, name, why, T, k, side_: s, follow: true, arc: 0, side: 0, after, rate: 1.15, slow: clamp(gun.airTime(D) / T, 0.015, 0.4),
      keys: (d) => { let last = 0; return (P.keys || usual)(d).map(([a, m]) => [a * T, last = Math.max(last + 1, Math.min(m, d))]); }, cams: P.cams(k, s).map(([a, ...c]) => [a * T, ...c]), stand: P.stand?.map((q) => ({ ...q, from: q.from * T, to: q.to * T })) };
  }
  // ================================================================ the trail the player has chosen, drawn along the way of the ride
  const line = (on) => {
    const u = rifle.trailMat.uniforms, h = u.uFall.value, n = u.uNear.value;
    if (on) { fl.was ||= [h.x, h.y, n.x, n.y]; h.set(0, 0); n.set(30, 0.10); u.uFrom.value.copy(fl.from); u.uDir.value.copy(fl.dir); }
    else if (fl.was) { h.set(fl.was[0], fl.was[1]); n.set(fl.was[2], fl.was[3]); fl.was = null; rifle.trail.visible = false; }
  };
  /** C7: whoever has lost twice at the same place is shown once, from the bullet, what can be hit there: nobody shoots, nothing is counted, the clocks stand still. One tap leaves it */
  function teach(t) {
    const T = 1.7, D = t.dist, k = clamp(Math.max((t.view || 14) / 13, t.wide || 0), 0.8, 4);
    flight.start(t, { true_: true, name: 'teach', why: 'teach', T, k, side_: t.ay > 0 ? -1 : 1, follow: true, arc: 0, side: 0, after: 7.5, rate: 1.3, slow: 0.03, keys: (d) => usual(d).map(([a, m]) => [a * T, Math.min(m, d - 1)]), cams: (t.flat ? [[0, 1.5, 0.5, -3.6, 54], [0.44, -0.9, 0.7, -4.6, 60], [0.66, 0, 1.6, -D * 0.22, 26], [1, 0, 2, -D * 0.55, 2 * Math.atan((t.view || 14) * 1.3 / (D * 0.55)) * 180 / Math.PI]]
      : [...PROGRAMS.chase.cams(k, t.ay > 0 ? -1 : 1).slice(0, 3), [1, 5.5 * k * (t.ay > 0 ? 1 : -1), (k > 1.6 ? 6 : 2.2) * k, -23 * k, 46]]).map(([a, ...c]) => [a * T, ...c]) }, 0, [0, 0]);
    Object.assign(fl, { teach: true, open: 0, seen: new THREE.Vector3().copy(t.pos) });
    G.emit('teach', { kind: t.kind, distance: Math.round(D) });
  }
  const sign = createFirst(G, own);
  /** the sign that newcomers know (first.js): arcs around the place that counts, and a ring that runs in onto it */
  function point(t, dt) {
    sign.show(t);
    sign.step(dt, true);
    // the camera goes along with it; and it stays until what covers the place has moved out of the way, and a moment longer
    fl.eye.add(V4.copy(t.pos).sub(fl.seen)); fl.to.copy(t.pos); fl.seen.copy(t.pos);
    fl.eye.y = Math.max(fl.eye.y, G.place.ground(fl.eye.x, fl.eye.z) + 5);
    if (!t.guard?.(0)) fl.open += dt;
    if (fl.open > (t.guard ? 1.9 : 2.8)) fl.after = Math.max(fl.after, fl.ride.after + 0.01);
  }
  const flight = {
    teach,
    /** for tests: always this camera */ force: '',
    fl, worth, gapOf, PROGRAMS, start(target, ride, close, hole, also = null) {
      Object.assign(fl, { on: true, t: 0, target, ride, close, hole, also, why: ride.why || (ride.film ? 'end' : ''), after: -1, spin: 0, s: 0, said: 0, D: 0, left: false, stood: null, teach: false });
      gun.keep();
      S.cam = 'flight';
      fl.from.copy(gun.EP);
      aimAt();
      fl.keys = ride.keys(fl.D);
      fl.still = G.reduced ? stills(ride, fl.keys, fl.D) : null;
      fl.sound = play('flight', { volume: 0.75, rate: ride.rate || 1 });
      G.emit('ride', { on: true, why: fl.why, distance: Math.round(fl.D) });
      for (let i = 0; i < 12; i++) {
        const a = R() * TAU, s = 1 + R() * 3, d = fl.dir;
        fx.blow(
          gun.EP.x + d.x * 9 + Math.cos(a) * 0.8, gun.EP.y + d.y * 9 + Math.sin(a) * 0.8, gun.EP.z + d.z * 9, Math.cos(a) * s + d.x * 14 * R(),
          Math.sin(a) * s, d.z * 14 * R(), 0.6, 2.6, 1.6, [0.6, 0.54, 0.5], { heat: i < 5 ? 1.6 : 0.2, drag: 2.5 }
        );
      }
    },
    stop() {
      fl.on = false;
      fl.after = -1;
      hide();
      line(false);
      been.told.clear();
      fl.teach = false;
      sign.reset();
      been.at = -99;
    },
    /** one tap leaves it: straight to the hit, a glimpse of it, and back. Of the last ride of a mission it leaves the way, not the end */
    hurry() {
      const end = fl.on ? fl.keys.at(-1)[0] : 0;
      if (fl.on && fl.ride.film) { if (fl.t > 0.6) fl.t = Math.max(fl.t, end - 0.5); }
      else if (fl.on && fl.t > 0.2) { fl.t = Math.max(fl.t, end - 0.03); fl.left = true; fl.sound?.stop?.(0.2); }
      else if (fl.after > 0.15) fl.after = 99;
    },
    /** how fast the world goes: as long as the bullet flies, as long as it needs; then a moment that stands still, and then what falls may fall */
    get slow() {
      return fl.on ? fl.ride.slow : fl.teach ? fl.target.guard?.(0) ? 1 : 0.3 : fl.ride?.true_ ? 0.10 + 0.80 * sstep(0.12, 0.75, fl.after) : 0.16;
    },
    step(dt) {
      if (fl.after >= 0) {
        // it has hit: fall back and watch
        const a = fl.after += dt, { ride } = fl, k = ride.k || 1, s = ride.side_ || -1;
        if (fl.teach) { point(fl.target, dt); if (!G.reduced && !fl.target.flat) fl.eye.addScaledVector(fl.r, dt * 1.6 * k * s); }
        else if (!G.reduced) fl.eye.addScaledVector(fl.dir, -dt * 7 * k).addScaledVector(fl.r, dt * 3.5 * k * s).addScaledVector(fl.u, dt * 1.5 * k);
        if (ride.true_) fl.eye.y = Math.max(fl.eye.y, G.place.ground(fl.eye.x, fl.eye.z) + 3);
        cam.position.copy(fl.eye);
        cam.up.set(0, 1, 0);
        V4.copy(fl.to).lerp(fl.target.pos, 0.8);
        if (ride.true_) look.lerp(V4, 1 - Math.exp(-dt * 7)); else look.copy(V4);
        cam.lookAt(look);
        const g = rifle.trailMat.uniforms.uGo.value;
        g.z += dt * 0.5; g.w = Math.max(0, 1.2 - a * 0.7);
        cam.fov = (fl.teach ? ride.cams.at(-1)[4] : 46 + (G.reduced ? 0 : a * 5)) * (view.tall ? 1 : 0.86);
        if (a > (fl.left ? 0.45 : fl.ride.after)) {
          fl.after = -1;
          fl.teach = false;
          sign.reset();
          line(false);
          fx.clearNear(gun.EP, 40);
          S.cam = 'eye';
          if (!gun.back()) {
            S.sc = 0;
            S.follow = 0;
            S.yaw = gun.yawOf(fl.to);
            S.pitch = gun.pitchOf(fl.to) - 0.03;
          }
          S.lookV = S.lookPV = 0;
          G.emit('ride', { on: false });
        }
        return;
      }
      const { ride } = fl;
      if (ride.follow) aimAt();
      const still = fl.still, second = still && fl.t >= still[1];
      fl.t += dt * (second ? still[3] : 1);
      if (still && !second && fl.t >= still[0]) fl.t = Math.max(fl.t, still[1]);
      const end = fl.keys.at(-1)[0], t = Math.min(fl.t, end), s = track(fl.keys, t);
      fl.v = dt > 0 ? (s - fl.s) / dt : fl.v;
      fl.s = s;
      fl.spin += dt * (7 + Math.min(40, Math.max(fl.v, 0) * 0.10));
      const lift = Math.sin(Math.PI * s / fl.D) * ride.arc, at = fl.at.copy(fl.from).lerp(fl.to, s / fl.D);
      at.y += lift;
      const c = (k) => track(ride.cams, t, k), fast = sstep(60, 700, fl.v), shake = 0.05 * fast * (G.reduced ? 0 : 1);
      fl.eye.copy(at).addScaledVector(fl.r, c(1) - ride.side * Math.sin(Math.PI * clamp((t - 0.8) / 0.6, 0, 1))).addScaledVector(fl.u, c(2)).addScaledVector(fl.dir, c(3));
      fl.eye.x += Math.sin(fl.t * 61) * shake;
      fl.eye.y += Math.sin(fl.t * 73 + 1) * shake;
      if (fl.target?.miss || ride.true_) fl.eye.y = Math.max(fl.eye.y, G.place.ground(fl.eye.x, fl.eye.z) + 3);      // a shot into nowhere may graze the rock: the eye stays above it
      cam.position.copy(fl.eye);
      cam.up.set(Math.sin(fl.t * 0.9) * 0.10, 1, 0);
      cam.lookAt(look.copy(at).addScaledVector(fl.dir, 9 * sstep(0.5, -3, c(3))));
      cam.fov = c(4) * (view.tall ? 1 : 0.86);
      const spot = !still && ride.stand?.find((q) => t >= q.from && t < q.to);
      if (spot) {
        // for a while it stands, and only turns its head
        if (fl.stood !== spot) { fl.stood = spot; spot.eye(fl, ride.k, ride.side_, fl.stoodAt ||= new THREE.Vector3()); fl.stoodAt.y = Math.max(fl.stoodAt.y, G.place.ground(fl.stoodAt.x, fl.stoodAt.z) + 2.5); }
        cam.position.copy(fl.eye.copy(fl.stoodAt));
        cam.up.set(0, 1, 0);
        cam.lookAt(look.copy(at).lerp(fl.to, spot.look || 0));
        cam.fov = spot.fov * (view.tall ? 1.25 : 1);
      } else fl.stood = null;
      if (still) {
        // where the camera of the ride would be at that moment, and there it stays
        const T = fl.t >= still[1] ? still[2] : ride.film ? 0.4 : 0.05, k = (n) => track(ride.cams, T, n), q = track(fl.keys, T);
        look.copy(fl.from).lerp(fl.to, q / fl.D);
        look.y += Math.sin(Math.PI * q / fl.D) * ride.arc;
        fl.eye.copy(look).addScaledVector(fl.r, k(1)).addScaledVector(fl.u, k(2)).addScaledVector(fl.dir, k(3));
        cam.position.copy(fl.eye);
        cam.up.set(0, 1, 0);
        cam.lookAt(fl.t >= still[1] ? fl.to : look.addScaledVector(fl.dir, 9 * sstep(0.5, -3, k(3))));
        cam.fov = k(4) * (view.tall ? 1 : 0.86);
      }
      const blink = !still && !!ride.blink && fl.t > ride.blink[0] && fl.t < ride.blink[1];
      // seen from the target, for a blink
      if (blink) {
        cam.position.copy(fl.to).addScaledVector(fl.dir, -2.2).add(V4.set(0.5, 0.35, 0));
        cam.up.set(0, 1, 0);
        cam.lookAt(at);
        cam.fov = 11;
      }
      // the line behind it: thin at the rifle, broad and bright where it is
      line(!ride.film && !blink);
      rifle.trail.visible = !ride.film && !blink;
      if (!ride.film) rifle.trailMat.uniforms.uGo.value.set(Math.max(31, s - 0.7), 0, s / V_B + 0.03, 1.25);
      rifle.glow.visible = blink || !!spot;
      if (spot) { rifle.glowMat.uniforms.uAt.value.copy(at); rifle.glowMat.uniforms.uK.value.set(6, 3.4, 1.4, spot.glow || 0.9); }
      if (blink) {
        rifle.glowMat.uniforms.uAt.value.copy(gun.EP);
        rifle.glowMat.uniforms.uK.value.set(5, 7, 9, 7 * (1 + Math.sin(fl.t * 50) * 0.3));
      }
      slug.visible = cone.visible = true;
      LOOK.makeBasis(fl.r, fl.u, V4.copy(fl.dir).negate()).setPosition(at);
      slug.matrix.copy(LOOK).multiply(M4.makeRotationZ(fl.spin)).multiply(M4.makeScale(SIZE, SIZE, SIZE));
      slug.matrixWorld.copy(slug.matrix);
      cone.matrix.copy(LOOK);
      cone.matrixWorld.copy(LOOK);
      coneMat.uniforms.uK.value = 0.015 + 0.70 * fast;
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      V4.copy(at).project(cam);
      const x = V4.x * 0.5 + 0.5, y = V4.y * 0.5 + 0.5;
      FX.uStreak.value.set(x, y, blink || spot || G.reduced ? 0 : fast * 0.20, 0.10);
      FX.uCone.value.set(x, y, blink ? 0.02 : 0.13, blink || spot ? 0 : (0.6 + 0.4 * fast) * (G.reduced ? 0.4 : 1));
      for (const [when, f] of (ride.events || []).slice(fl.said)) {
        if (fl.t < when) break;
        fl.said++;
        f(fl);
      }
      ride.each?.(fl, dt);
      if (fl.t < end) return;
      fl.on = false;
      hide();
      if (fl.teach) { fl.after = 0; return; }
      S.hitT = 0;
      S.misses = 0;
      G.score(fl.target, fl.D, fl.close, fl.hole);
      G.mission.hit(fl.target, fl.dir, fl.D);
      gun.stylish();
      gun.second(fl.also, fl.dir, fl.D);
      if (!ride.film) {
        fl.after = 0;
        S.stop = 0.07;
        fx.shock(fl.to, 0.022);
        play('clang', { volume: 0.55, rate: 1.1 });
      }
    },
  };
  return flight;
}
