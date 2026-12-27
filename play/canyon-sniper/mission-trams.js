// c14, the tram king. High rails wind up around the crown hill; where the way is set, their lamps burn golden. A bullet on the disc of a set of points turns the way.
// 1 mail: trams come up the first rail. Red ones carry coal and shells to the king: onto the broken bridge with them. White ones belong to the city: they must get through. The second one that goes the wrong way loses.
// 2 king: an armoured train climbs around the hill, three times past the front. Two outriders run ahead and lock the disc if they get there. Three lamps count in, the cage opens, and whoever turns the points then sends the king into a trap.
// 3 tail: naked and furious it runs around the summit. Turned while the train runs over them, the points send its tail another way than its head, and at the crossing they meet.
// Files: city/king.bin (make_king.py). The rails: city-rail.js, city-map.js.
import * as THREE from 'three';
import { RAD, clamp, damp, lerp, sstep } from './core.js';
import { SMOKE, SPRAY, STONE } from './fx.js';
import { createTumbler } from './bodies.js';
import { BIG, CANAL, HILL, KING, RAILS, WATER, hillAngle, onHill } from './city-map.js';
import { BROKEN, CROSS, JOIN, createRails } from './city-rail.js';

const STEAM = [0.62, 0.64, 0.68], SOOT = [0.40, 0.34, 0.36], CARS = [0, 28.5, 52.5, 76.5, 100.5, 124.5].map((v) => v * KING);        // metres of each part of the king behind its front; rounds of the summit until he has won
export function createTrams(G, { king: pack }) {
  const { S, fx, core, metals, play, R, cam } = G, own = core.scope(), place = G.place, vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V3 = vec(), V4 = vec(), A1 = vec(), Q1 = new THREE.Quaternion(), FLIP = !!G.level.flip, LAPS = FLIP ? 2 : 3, HIDE = vec(0, -5000, 0), XA = vec(1, 0, 0), Q0 = new THREE.Quaternion();
  own.pack(pack);
  const paint = (o, defines = {}, own_ = null) => {
    const m = place.streetlit(metals.metal(own, defines), 1.2); if (own_) m.fragmentShader = m.fragmentShader.replace('vec3(4.4, .50, .045)', own_.window).replace('vec3(2.6, 1.0, .20)', own_.edge).replace('float cityP =', `if (id != 5) col += alb * ${own_.self}; float cityP =`); m.uniforms.uKit = metals.kitWith(o); return m; };
  const iron = paint({ 2: ['#30363c', 0.6, 0.42], 10: ['#15181c', 0.5, 0.44], 11: ['#d8cdb2', 0, 0.4], 1: ['#b98436', 1, 0.28] }), red = paint({ 2: ['#d42a12', 0, 0.34], 10: ['#2a0f0c', 0.2, 0.5], 11: ['#7a160c', 0, 0.5] }, {}, { window: 'vec3(5.2, .34, .07)', edge: 'vec3(2.4, .30, .10)', self: '.42' }), white = paint({ 2: ['#eceae2', 0, 0.34], 10: ['#4a525a', 0.2, 0.5], 11: ['#f6f4ec', 0, 0.4] }, {}, { window: 'vec3(3.1, 3.2, 3.0)', edge: 'vec3(1., 1.05, 1.1)', self: '.34' });
  const livery = paint({ 2: ['#a04a26', 0.35, 0.38], 10: ['#30343b', 0.5, 0.42], 0: ['#8d939c', 0.9, 0.35], 1: ['#e0ae54', 1, 0.26] }, { CUT: 1 });
  const net = createRails(G, own, pack, iron), tumble = createTumbler(G), { way, points } = net;
  const st = { holes: 0, zap: 0, eye: 1, show: false, phase: '', t: 0, danger: 0, slow: 0, fallen: -1, coal: 0, missed: 0, traps: [0, 0, 0], pass: 0, wave: 0, sent: false, since: 0 };

  // ================================================================ head lamps: a cone of light in the soot, one draw for all of them
  const MOST = 9, beamG = (() => { const g = own.keep(new THREE.InstancedBufferGeometry()), c = new THREE.ConeGeometry(1, 1, 14, 1, true); c.translate(0, -0.5, 0); c.rotateX(-Math.PI / 2); g.setIndex(c.index); g.setAttribute('position', c.attributes.position); for (const n of ['iP', 'iD', 'iC']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); } g.instanceCount = 0; return g; })();      // tip at 0, opens along +z
  const beams = own.add(new THREE.Mesh(beamG, own.shader({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: `in vec4 iP, iD, iC; out vec3 vP, vN, vC; out float vZ; void main() {
      vec3 f = iD.xyz, r = normalize(cross(vec3(0., 1., 0.), f)), u = cross(f, r); vZ = position.z; vC = iC.rgb; vN = r * position.x + u * position.y; vP = iP.xyz + vN * iD.w + f * position.z * iP.w; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    // bright where the shell looks at the eye, nothing at its rim: so it has no edge
    fragmentShader: 'in vec3 vP, vN, vC; in float vZ; void main() { float k = pow(abs(dot(normalize(vN + 1e-5), normalize(vP - uCam))), 1.7) * pow(max(1. - vZ, 0.), 1.5) * smoothstep(0., .04, vZ) * (.7 + .6 * texture(uNoise, vP.xz / 23. + vP.y / 17. - uTime * .02).r); o = vec4(vC * k, 0.); }' })), 6.5);
  beams.frustumCulled = false; let nb = 0;
  /** p: the lamp, d: where it shines, how long and how wide at its end, and its colour */
  function beam(p, d, len, r, c) { if (nb >= MOST) return; const [P, D, C] = ['iP', 'iD', 'iC'].map((n) => beamG.attributes[n].array), i = nb++ * 4; P.set([p.x, p.y, p.z, len], i); D.set([d.x, d.y, d.z, r], i); C.set([...c, 0], i); }
  // ================================================================ what runs on the rails
  const SITE = [RAILS.gate.at(RAILS.gate.len / 2), RAILS.tower.at(RAILS.tower.len / 2), RAILS.crane.at(RAILS.crane.len / 2)].map((p) => vec(p[0], p[1] + 22, p[2]));
  const veh = (name, mat, o = {}) => { const m = metals.machine(own, pack, name, mat); Object.assign(m.userData, { pos: vec(), q: new THREE.Quaternion(), line: 'west', s: 0, v: 0, on: false, sand: 0, laps: 0, ...o }); return m; };
  const ORDER = FLIP ? [1, 0, 1, 0, 1, 1, 0, 1] : [1, 0, 1, 1, 0, 1], GAP = FLIP ? 175 : 205, mail = ORDER.map((r, i) => veh('tram', r ? red : white, { red: !!r, i }));
  const riders = [0, 1].map((i) => veh('rider', livery, { i })), train = CARS.map((back, i) => veh(i ? 'wagon' : 'king', iron, { back, i, size: KING })), crown = veh('crown', iron, { size: KING }), armour = [1, 2, 3, 4, 5].map((i) => veh('armour', iron, { i, size: KING })), guns = [2, 4].map((i) => veh('gun', iron, { i, size: KING })), axle = veh('axle', iron, { size: KING });
  const put = (m) => { const o = m.userData; metals.put(m, o.pos, o.q, o.size || BIG); };
  const loose = [], drop = (m, v, w, half, o = {}) => { const u = m.userData; u.loose = true; loose.push({ m, p: u.pos, q: u.q, v, w, half, rest: 0, t: 0, ...o }); };
  function looseStep(w) {
    for (const o of loose) {
      o.t += w;
      if (o.stuck) { put(o.m); continue; }
      if (!o.wet) {
        const hard = tumble(o, o.half, Math.min(w, 0.03), { inertia: Math.max(46, o.half.lengthSq() / 3) });
        if (hard > 6 && o.t - (o.last || 0) > 0.25) { o.last = o.t; const k = Math.min(hard / 26, 1); play('crash', { volume: 0.3 + 0.5 * k, rate: 1.3 - 0.3 * k + R() * 0.1, delay: G.later(o.p) * 0.6, pan: G.pan(o.p) }); fx.dust(o.p.x, o.p.y - o.half.y, o.p.z, 4 * k, 2.4, 1, STONE); fx.debris([0, 1, 0], 12 * k, o.p, vec(0, 8, 0), 12, 0.7, 7); }
        if (o.p.y < WATER + 2.5) { o.wet = true; place.hole(1 + st.holes++ % 2, o.p.x, o.p.z, 11); fx.dust(o.p.x, WATER, o.p.z, 13, 6, 2.6, SPRAY); play('wave', { volume: 0.7, rate: 1.4, delay: G.later(o.p) * 0.6 }); if (o.letters) for (let i = 0; i < 40; i++) fx.scrap(5, o.p.x, o.p.y + 4, o.p.z, (R() - 0.5) * 16, 10 + R() * 14, (R() - 0.5) * 16, 0.5, 12); }
      } else { o.p.y -= w * 3.2; o.q.slerp(Q0, w * 0.4); if (o.p.y < WATER - 14) o.p.y = WATER - 14; if (R() < w * 5 && o.p.y > WATER - 9) fx.blow(o.p.x + (R() - 0.5) * 8, WATER + 0.5, o.p.z + (R() - 0.5) * 8, 0, 2, 0, 1.4, 2.4, 1.6, STEAM, { alpha: 0.6, rise: 3 }); }
      put(o.m);
    }
  }
  const boom = (p, k = 1, v = vec(0, 8, 10)) => { fx.burst(p, v, { n: 130 * k, speed: 36, size: 0.17, fire: 8, scale: 1.1 * k, dark: 3 }); fx.flash(p.x, p.y, p.z, 110 * k, [10, 5, 1.8]); fx.debris([0, 1, 2], 34 * k, p, v, 20, 1.0, 9); };

  // ================================================================ targets
  const T = (kind, k, o) => ({ kind, k, on: false, pos: vec(), vel: vec(), aim: vec(), rank: 0, ...o });
  /** the cage over the disc: seconds until it opens (0: open), or -1 when it will not open any more in this pass */
  const tDisc = points.map((o, k) => T('points', k, { r: 3.5, view: 19, worth: 110, guard: () => k > 0 && o.open < 0.6, wait: () => !sense(k) }));
  /** would a thinking player turn these points now? (only the tests ask) */
  const sense = (k) => k === 0 ? way[0] !== need() : !way[k];
  const tRider = riders.map((m, i) => T('rider', i, { r: 3.6, view: 22, worth: 120, m, follow: (t, out) => { riderAt(m.userData, m.userData.t + t, out, Q1); out.y += 4.2 * BIG; } }));
  own.bellMat = place.streetlit(metals.metal(own, {}), 1.4);
  const stump = RAILS.old.at(217), BELLS = [[stump[0], stump[1] + 4.2, stump[2]], place.perch(95, -709), place.perch(178, -334)], bells = BELLS.map((p, i) => G.bell(own, p, i)), targets = [...tDisc, ...tRider, ...bells.map((b) => b.target)];
  tDisc.forEach((t, k) => t.pos.copy(points[k].mid));
  const active = () => st.phase === 'mail' ? 0 : st.phase === 'king' ? (st.pass < 3 ? st.pass + 1 : -1) : st.phase === 'tail' ? 4 : -1;
  function aimTargets() {
    const k = active();
    for (const t of tDisc) { t.on = t.k === k && S.cam !== 'film' && (k !== 0 || st.t > 0.2) && (k === 0 || k === 4 || !st.done && !points[k].locked && points[k].near < V() * (OPEN() + 4.4) && points[k].near > 0); t.rank = k > 0 && points[k].want < 0.5 ? 0.6 : 0; }
    for (const t of tRider) { const o = t.m.userData; t.on = o.on && o.t > 0 && st.phase === 'king'; if (t.on) { t.pos.copy(o.pos).y += 4.2 * BIG; t.rank = 0.02 * (1 - o.k); } }
  }

  // ================================================================ mail
  const next = () => mail.map((m) => m.userData).filter((o) => o.on && !o.loose && o.line === 'west').sort((a, b) => b.s - a.s)[0];
  const need = () => { const o = next(); return o ? (o.red ? 1 : 0) : way[0]; };
  function mailStep(w) {
    for (const m of mail) {
      const o = m.userData; if (!o.on || o.loose) continue;
      net.advance(o, Math.min(o.v * 1.3, o.v * (0.92 + 0.0085 * st.t)) * w, (k) => { if (k === 0) o.gone = way[0] ? 'old' : 'quay'; });
      net.stand(o.line, o.s, o.pos, o.q);
      if (o.line === 'old' && o.s > BROKEN - 3) {
        // the rail ends over the water
        const v = vec(0, 0, 1).applyQuaternion(o.q).multiplyScalar(o.v); drop(m, v, vec(v.z * 0.03, 0, -v.x * 0.03).multiplyScalar(1), vec(3.2, 4.8, 11.5), { letters: !o.red }); o.fell = true;
        play('groan', { volume: 0.5, rate: 1.6 }); if (o.red) { G.bonus('extra', 0); } else { st.drowned++; G.penalty('friend'); }
      }
      if (o.line === 'quay' && o.s > 150 && !o.told) { o.told = true; if (o.red) { st.coal++; G.penalty('coal'); play('horn', { volume: 0.5, rate: 1.3 }); } }
      if (o.line === 'climb' && o.s > 160) o.on = false;
      if (R() < w * (o.red ? 9 : 3)) { V3.set(0, 9.2, 5.2).multiplyScalar(BIG).applyQuaternion(o.q).add(o.pos); fx.blow(V3.x, V3.y, V3.z, (R() - 0.5) * 2, 4, (R() - 0.5) * 2, 0.8, 2.6, 1.8, o.red ? SMOKE : STEAM, { alpha: 0.6, rise: 3 }); }
      put(m);
    }
  }

  // ================================================================ the king
  const J = [JOIN.gate, JOIN.tower, JOIN.crane], K = train[0].userData, V = () => (FLIP ? 60 : 52), CALL = () => (st.pass ? 11.8 : 13.4), SEEN = [0, 235, 190], OPEN = () => (FLIP ? [2.6, 2.1, 1.75] : [3.0, 2.4, 2.0])[Math.min(st.pass, 2)];      // metres a second; seconds before the king reaches the points: the outriders start, the cage opens; metres before the points on which one sees it come
  /** metres from the king's front to the points of this pass, along the rails */
  const ahead = () => { const k = st.pass, o = K; if (o.line === 'entry') return RAILS.entry.len - o.s + 300 + RAILS.west.len; if (k === 0) return o.line === 'west' ? RAILS.west.len - o.s + J[0][0] : o.line === 'quay' ? J[0][0] - o.s : -1; if (k > 2) return 1e4; const c = J[k][0]; return o.line === 'climb' ? c - o.s : o.line === 'quay' ? RAILS.quay.len - o.s + c : o.line === 'gate' ? RAILS.gate.len - o.s + RAILS.quay.len - J[0][1] + c : o.line === 'tower' ? RAILS.tower.len - o.s + c - J[1][1] : -1; };
  /** seconds until he is there in the first round: far out he goes quicker than on the hill */
  const HURRY = 98, eta = () => { const far = K.line === 'entry' ? RAILS.entry.len - K.s : 0, d = ahead(); return d < 0 || K.line === 'entry' && K.s < 640 ? 1e3 : far / HURRY + (d - far) / V(); };
  const hiddenNow = (o) => Math.hypot(o.pos.x - HILL.x, o.pos.z - HILL.z) < HILL.r + 60 && Math.abs(hillAngle(o.pos.x, o.pos.z)) > 1.75;
  /** an outrider goes in three rides, and stands still after each to look back */
  const RIDE = 1.1, WAITS = FLIP ? [1.15, 0.9, 0.75] : [1.9, 1.35, 1.0], HOPS = 3;      // every round they are in a greater hurry
  function riderAt(o, t, p, q) {
    const T1 = RIDE + WAITS[Math.min(st.pass, 2)], n = Math.floor(t / T1), u = t - n * T1, k = clamp((n + sstep(0, RIDE, u)) / HOPS, 0, 1), d = lerp(o.from_, 3, k); o.k = k;
    const c = st.pass; if (c === 0) { const s = J[0][0] - d; s >= 0 ? net.stand('quay', s, p, q) : net.stand('west', RAILS.west.len + s, p, q); } else net.stand('climb', J[c][0] - d, p, q);
    return p;
  }
  const DEG = RAD, climbS = RAILS.climb.S, TURN = (() => { let a = 90, was = null; return RAILS.climb.P.map((p) => { const h = hillAngle(p[0], p[2]) / DEG; if (was != null) a += ((h - was + 540) % 360) - 180; was = h; return a; }); })(), climbAt = (deg) => climbS[Math.max(0, TURN.findIndex((a) => a >= deg))];
  /** before the game begins he shows himself: once around the front of the hill, and whoever flies to the ledge has ridden beside him. deg: where on the winding rail */
  function showKing(deg) {
    st.show = true; st.eye = 1; const s0 = climbAt(deg);
    for (const m of train) { const u = m.userData; Object.assign(u, { on: true, loose: false, line: 'climb', s: s0 - u.back, wait: 0, laps: 0, fast: 1 }); net.stand(u.line, u.s, u.pos, u.q); put(m); }
    for (const m of [crown, ...armour, ...guns]) Object.assign(m.userData, { on: true, loose: false }); wear(0);
  }
  function hideKing() { st.show = false; for (const m of [...train, crown, ...armour, ...guns]) { m.userData.on = false; m.userData.pos.copy(HIDE); put(m); } }
  function showStep(w) {
    for (const m of train) { const u = m.userData; net.advance(u, V() * 0.92 * w); net.stand(u.line, u.s, u.pos, u.q); put(m); }
    wear(w); if (hiddenNow(train.at(-1).userData) && hiddenNow(K)) { if (S.cam === 'attract') showKing(R() < 0.5 ? 150 : 510); else if (S.cam === 'eye') hideKing(); }
  }
  /** a camera that rides beside his great eye. p: where it is, q: what it looks at */
  function beside(p, q, ahead_ = core.view.tall ? 104 : 74, out = core.view.tall ? 40 : 46, up = 17) {
    const f = V3.set(0, 0, 1).applyQuaternion(K.q), x = K.pos.x - HILL.x, z = K.pos.z - HILL.z, l = Math.hypot(x, z) || 1;
    p.set(K.pos.x + f.x * ahead_ + x / l * out, K.pos.y + up, K.pos.z + f.z * ahead_ + z / l * out); q.copy(K.pos).addScaledVector(f, 4).y += 15;
  }
  function kingStep(w) {
    if (st.show) return showStep(w);
    // behind the hill it hurries, so that it comes round again just when its outriders are through: nobody shall wait for it
    const far = ahead(), back = hiddenNow(K), left = CALL() - st.since - SEEN[Math.min(st.pass, 2)] / V();
    if (st.sent) st.since += w;
    const v = K.line === 'entry' ? (K.s < 640 ? 38 : HURRY) : st.phase === 'tail' ? V() * (0.86 + 0.07 * Math.max(K.laps, 0)) : !back ? V() : st.phase === 'king' && st.sent && st.pass < 3 ? clamp((far - SEEN[st.pass]) / Math.max(left, 0.4), V(), 170) : V() * 3.4;
    st.v = damp(st.v || v, v, 2, w);
    for (const m of train) {
      const u = m.userData; if (u.loose) continue;
      if (u.wait > 0) { u.wait -= st.v * w; if (u.wait > 0) continue; u.s = -u.wait; }
      net.advance(u, st.v * w * (u.fast || 1), (k, c) => { if (c.i === 0 && k < 4 && k === st.pass + 1 && st.phase === 'king') passed(k - 1); });
      net.stand(u.line, u.s, u.pos, u.q); put(m);
    }
    if (st.phase === 'king' && st.pass < 3) {
      const d = ahead(), o = points[st.pass + 1];
      if (!st.sent && (st.pass ? hiddenNow(K) : eta() < CALL())) { st.sent = true; st.since = 0; riders.forEach((m, i) => { const u = m.userData; G.deaths.whole(m); if (u.pos.y < -900) u.pos = vec(0, -5000, 0); Object.assign(u, { on: true, loose: false, t: -i * 1.6, from_: [215, 172, 138][st.pass] }); }); play('horn', { volume: 0.4, rate: 1.7 }); if (st.pass === 0) G.hint('riders', true); }
      for (const m of riders) {
        const u = m.userData; if (!u.on) continue; u.t += w; if (u.t < 0) { u.pos.copy(HIDE); put(m); continue; }
        riderAt(u, u.t, u.pos, u.q); put(m);
        if (u.k >= 1) { u.on = false; if (st.done) continue; o.locked = true; o.want = 0; G.penalty('locked'); play('clang', { volume: 0.8, rate: 0.7 }); }
      }
      // three lamps count in while it comes; then the cage opens, until it is there
      o.near = d; if (!o.locked && !st.done) o.want = d < V() * OPEN() && d > 4 ? 1 : 0;
    }
    if (st.phase === 'tail') { const p = points[4], head = K.line === 'summit' ? K.s : 1e4, at = JOIN.short[0], over = train.some((m) => m.userData.line === 'summit' && m.userData.s < at) && head > at + 4 && head < at + 170; p.want = over && !st.done ? 1 : 0; p.near = head < at ? at - head : at + RAILS.summit.len - head; }
    wear(w);
  }
  /** smoke and sparks, crown, armour and guns; and what the traps take of them */
  function wear(w) {
    st.zap = damp(st.zap, 0, 9, w);
    if (K.on && !K.loose && w > 0) {
      // iron on iron: the wheels grind sparks out of the rail, and they rain down between the houses; now and then the bow on his back strikes a blue star
      for (let i = Math.floor(w * 34 + R()); i > 0; i--) { const c = train[Math.floor(R() * train.length)].userData; if (c.loose || c.wait > 0) continue; V4.set(0, 0, 1).applyQuaternion(c.q); V3.set((R() < 0.5 ? -1 : 1) * 1.15, 0.4, (R() - 0.5) * 18).multiplyScalar(KING).applyQuaternion(c.q).add(c.pos); fx.spark(V3.x, V3.y, V3.z, -V4.x * 16 + (R() - 0.5) * 12, 2 + R() * 6, -V4.z * 16 + (R() - 0.5) * 12, 0.7 + R() * 1.1, 0.10); }
      if ((st.zapT = (st.zapT ?? 1) - w) < 0) { st.zapT = 0.5 + R() * 1.9; st.zap = 1; V3.set((R() - 0.5) * 5, 17.9, -10.4).multiplyScalar(KING).applyQuaternion(K.q).add(K.pos); for (let i = 0; i < 9; i++) fx.spark(V3.x, V3.y, V3.z, (R() - 0.5) * 18, R() * 12, (R() - 0.5) * 18, 0.3 + R() * 0.5, 0.10, 1); }
    }
    train.forEach((m) => { const u = m.userData; if (u.on && !u.loose && !(u.wait > 0) && R() < w * (u.i ? 1.0 : S.sc > 0.5 ? 8 : 11)) { V3.set(u.i ? 0 : (R() < 0.5 ? 1.9 : -1.9), u.i ? 9 : 15.4, u.i ? 0 : 3.4).multiplyScalar(KING).applyQuaternion(u.q).add(u.pos); if (u.i) fx.blow(V3.x, V3.y, V3.z, (R() - 0.5) * 3, 7, (R() - 0.5) * 3, 1.2, 3.2, 1.8, SMOKE, { alpha: 0.6, rise: 5 }); else fx.blow(V3.x, V3.y, V3.z, (R() - 0.5) * 2, 15, (R() - 0.5) * 2, 2.4, 3.1, 5.4, SOOT, { alpha: 0.95, rise: 12.5, drag: 0.5, heat: R() < 0.6 ? 1.0 : 0.25 }); } });
    if (crown.userData.on && !crown.userData.loose && (st.show || !st.traps[0])) { const c = crown.userData; c.q.copy(K.q).multiply(Q1.setFromAxisAngle(XA, 0.16)); c.pos.copy(V3.set(0, 11.4, 12.2).multiplyScalar(KING).applyQuaternion(K.q)).add(K.pos); put(crown); }
    armour.forEach((m) => { const u = m.userData; if (u.loose || !u.on) return; const c = train[u.i].userData; u.pos.copy(c.pos); u.q.copy(c.q); put(m); if (st.traps[1] && c.line === 'tower' && c.s > RAILS.tower.len / 2) burstShell(m, c); });
    guns.forEach((m, n) => { const u = m.userData; if (u.loose || !u.on) return; const c = train[u.i].userData; u.pos.copy(V3.set(0, 10.6, 0).multiplyScalar(KING).applyQuaternion(c.q)).add(c.pos); u.q.copy(c.q); put(m); if (st.traps[2] && c.line === 'crane' && c.s > RAILS.crane.len / 2) lift(m, n); });
    // the bottom of the water tower opens: cold water on hot boilers
    if (st.pour > 0) { st.pour -= w; const p = SITE[1]; for (let i = Math.ceil(w * 95); i > 0; i--) fx.blow(p.x + (R() - 0.5) * 9, p.y + 9, p.z + (R() - 0.5) * 9, (R() - 0.5) * 3, -7 - R() * 6, (R() - 0.5) * 3, 1.3, 1.5, 1.5, SPRAY, { alpha: 0.75, fall: 14, drag: 0.2 }); if (R() < w * 14) fx.blow(p.x + (R() - 0.5) * 22, p.y - 14, p.z + 6 + R() * 8, (R() - 0.5) * 8, 6 + R() * 6, 4 + R() * 6, 3, 6, 2.8, STEAM, { alpha: 0.8, rise: 7 }); }
    // the traps
    if (K.line === 'gate' && K.s > RAILS.gate.len / 2 - 8 && !st.traps[0]) { st.traps[0] = 1; shear(); }
    if (K.line === 'tower' && K.s > RAILS.tower.len / 2 - 18 && !st.traps[1]) { st.traps[1] = 1; st.pour = 2.6; play('slide', { volume: 0.6, rate: 1.6 }); play('groan', { volume: 0.7, rate: 1.4 }); }
    if (K.line === 'crane' && K.s > RAILS.crane.len / 2 - 20 && !st.traps[2]) { st.traps[2] = 1; play('cable', { volume: 0.6, rate: 0.7 }); }
  }
  function passed(k) { st.done = false; st.sent = false; points[k + 1].want = 0; points[k + 1].near = 1e4; if (!way[k + 1]) { st.missed++; G.penalty('missed'); } for (const m of riders) { m.userData.on = false; m.userData.pos.copy(HIDE); put(m); } st.pass = k + 1; }
  /** the gate is too low for a crown */
  function shear() { const u = crown.userData, p = u.pos.clone(); drop(crown, vec(0, 0, 1).applyQuaternion(K.q).multiplyScalar(-6).add(vec(0, 6, 10)), vec(2, 1, 0.6), vec(6.4, 4, 6.4)); boom(p, 1.3); play('crash', { volume: 1, rate: 0.9 }); play('clang', { volume: 0.8, rate: 0.6 }); G.bonus('extra', 2); G.kick(1.2, 0.4); }
  function burstShell(m, c) { drop(m, vec((R() - 0.5) * 8, 9, 16 + R() * 6), vec((R() - 0.5) * 2, (R() - 0.5), 1.4), vec(5.3, 6.4, 14.8)); const p = c.pos.clone().add(vec(0, 6, 0)); for (let i = 0; i < 14; i++) fx.blow(p.x + (R() - 0.5) * 16, p.y, p.z + (R() - 0.5) * 6, (R() - 0.5) * 14, 8 + R() * 10, 6 + R() * 8, 3, 7, 2.2, STEAM, { alpha: 0.9, rise: 7 }); fx.flash(p.x, p.y, p.z, 60, [4, 3, 2]); play('burst', { volume: 0.7, rate: 1.3 }); }
  function lift(m, n) { const u = m.userData; u.loose = true; u.up = 0; u.n = n; loose.push({ m, p: u.pos, q: u.q, stuck: true }); play('clang', { volume: 1, rate: 0.5 }); G.bonus('extra', 1); }

  // ================================================================ hits
  function hit(t, dir) {
    if (t.bell) return t.bell.ring(dir);
    const p = t.pos.clone();
    if (t.kind === 'rider') return riderEnds(t, p);
    const k = t.k; for (let i = 0; i < 26; i++) fx.spark(p.x, p.y, p.z, (R() - 0.5) * 26, R() * 22, 6 + R() * 18, 0.6 + R() * 0.8, 0.1); fx.shock(p, 0.012);
    play('clang', { volume: 0.7, rate: 1.2, delay: G.later(p) * 0.4 }); play('range-gong', { volume: 0.5, rate: way[k] ? 1.2 : 1.5, delay: 0.05 });
    net.set(k, !way[k]);
    // it only turns, but never quite the same: a quarter turn, a whirl, a gong that trembles, a lamp that comes off, a post that sways. Which way it shows is true at once: the lamps along the rail have changed already
    { const D = G.deaths, o = points[k], how = D.way('points', { heart: ['turn', 'gong'], side: ['whirl'], top: ['lamp'], low: ['whirl', 'gong'] }, t);
      if (how === 'whirl') { o.turn -= D.side(t) * Math.PI * 4; play('range-up', { volume: 0.35, rate: 1.4 }); }
      else if (how === 'gong') { play('range-gong', { volume: 0.6, rate: 0.9 }); o.ring = 1; fx.flash(p.x, p.y, p.z, 40, [7, 5, 2]); }
      else if (how === 'lamp') { const j = D.side(t) < 0 ? 0 : 2; o.dead = j; D.fling('lamp', o.lamps[j].clone(), vec((j - 1) * 4, 9, 7), { k: 1.9, life: 10, glow: { r: 3.4, c: [3.0, 1.1, 0.2], end: 8 } }); if (D.joke(0.3)) D.chute(p, vec(0, 5, 3), 3); }
      else D.brass(p, vec(0, 4, 12), 2, 1.2); }
    if (k > 0) { st.done = true; points[k].want = 0; }
    if (k === 4) bite();
  }
  /** an outrider: blown up, torn in two at the hips, over the edge, his lantern goes up like a rocket and he rolls home without it, or he slides on without wheels until he sits */
  function riderEnds(t, p) {      // only thin trails: thick ones hid the next outrider and the disc for more than a second
    const m = t.m, u = m.userData, D = G.deaths, how = D.way('rider', { heart: ['blast', 'half'], side: ['edge'], top: ['lantern'], low: ['sledge'] }, t), e = D.side(t), f = vec(0, 0, 1).applyQuaternion(u.q), off = () => { u.loose = false; u.pos = vec(0, -5000, 0); };
    u.on = false; u.loose = true; boom(p, how === 'lantern' || how === 'sledge' ? 0.35 : 0.7); play('burst', { volume: 0.7, rate: 1.3, delay: G.later(p) * 0.5, pan: G.pan(p) });
    if (how === 'half') { const b = D.tear(m, [0.15, 1, 0], 3.6, { rag: 0.5, hot: 1.2 }); D.part(m, { c: [0, 1.2, 0], v: f.clone().multiplyScalar(9).setY(5), w: vec(2, 0.4, 1), r: 2.4, off }); D.part(b, { c: [0, 5.6, 0.3], v: vec(e * 7, 17, 9), w: vec(3, 1, -2 * e), r: 2.2, trail: 'thin', burns: 0.7, burns: 0.7 }); D.brass(p, vec(0, 5, 8), 3, 1.4); }
    else if (how === 'edge') D.part(m, { c: [0, 3.6, 0], v: vec(e * 13, 7, 9), w: vec(0.6, 0.5, -3.2 * e), r: 3.6, trail: 'thin', burns: 0.7, burns: 0.7, off });
    else if (how === 'lantern' || how === 'sledge') {
      // he stays on the rail for a while: backwards and lamenting, or on his belly in a tail of sparks
      let q = 0, v = how === 'lantern' ? 3 : 30; const c = st.pass, d0 = lerp(u.from_, 3, u.k), at = u.pos.clone(), back = how === 'lantern' ? 1 : -1; let d = d0;
      if (how === 'lantern') D.rocket(V3.set(0.7, 8.9, 2.6).multiplyScalar(BIG).applyQuaternion(u.q).add(u.pos).clone(), vec(0, 12, 2), { k: 2.2, t: 1.1 }); else for (const s of [-1, 1]) D.fling('wheel', p, vec(s * 11, 6, 10), { k: 1.7, life: 10 });
      ends.push((w) => {
        q += w; v = how === 'lantern' ? Math.min(26, v + 20 * w) : Math.max(0, v - 16 * w); d += back * v * w; const J0 = J[c][0] - d; c === 0 && J0 < 0 ? net.stand('west', RAILS.west.len + J0, at, u.q) : net.stand(c ? 'climb' : 'quay', J0, at, u.q);
        if (how === 'sledge') { at.y -= 1.2 * BIG; for (let i = 0; i < 4; i++) fx.spark(at.x + (R() - 0.5) * 3, at.y + 1.4, at.z + (R() - 0.5) * 3, -f.x * 9 + (R() - 0.5) * 10, 2 + R() * 7, -f.z * 9 + (R() - 0.5) * 10, 0.5 + R() * 0.4, 0.09); u.q.multiply(Q1.setFromAxisAngle(XA, 0.16)); } else u.q.multiply(Q1.setFromAxisAngle(XA, 0.10 * Math.sin(q * 17)));
        u.pos.copy(at); put(m); if (q < 1.7 && d > 6) return true;
        boom(at.clone().setY(at.y + 5), 0.5); D.part(m, { c: [0, 3, 0], v: vec(e * 9, 9, 10), w: vec(2, 0.4, -2 * e), r: 3, trail: 'thin', burns: 0.7, off }); return false;
      });
    } else D.part(m, { c: [0, 3.6, 0], v: vec((R() - 0.5) * 8, 13, 14), w: vec(3, 1, 2), r: 3.2, trail: 'thin', burns: 0.7, burns: 0.7, off });
  }
  const ends = [];
  function blocked(t, dir, p) { for (let i = 0; i < 14; i++) fx.spark(p.x, p.y, p.z, (R() - 0.5) * 30, R() * 24, (R() - 0.2) * 30, 0.5 + R() * 0.7, 0.09); }

  // ================================================================ the story
  /** the rails that matter now shine, all others only show that they are there: first the way of the next tram, then the way of the king up to his next points */
  function hot() {
    const p = st.phase, H = (n, a, b, rest = 0.16) => place.hot(n, a, b, rest), none = (...l) => l.forEach((n) => H(n, -2e5, -1e5)), L = RAILS, k = st.pass;
    if (p === 'mail' || p === 'attract') { H('west', 120, 1e5); H('old', -1, 1e5); H('quay', -1, 1e5); H('climb', -1, 330); none('entry', 'gate', 'tower', 'crane', 'summit', 'short'); }
    else if (p === 'king' && k < 3) { none('old', 'short'); H('entry', K.line === 'entry' ? K.s - 260 : -2e5, K.line === 'entry' ? 1e5 : -1e5); H('west', k ? -2e5 : -1, k ? -1e5 : 1e5); H('quay', k ? -2e5 : -1, k ? -1e5 : 1e5); H('gate', k ? -2e5 : -1, k ? -1e5 : 1e5); const J_ = k === 1 ? JOIN.tower : k === 2 ? JOIN.crane : null; H('climb', J_ ? J_[0] - 420 : -2e5, J_ ? J_[1] + 160 : -1e5); H('tower', k === 1 ? -1 : -2e5, k === 1 ? 1e5 : -1e5); H('crane', k === 2 ? -1 : -2e5, k === 2 ? 1e5 : -1e5); H('summit', -2e5, -1e5); }
    else { none('entry', 'west', 'old', 'quay', 'gate', 'tower', 'crane'); H('climb', L.climb.len - 200, 1e5); H('summit', -1, 1e5); H('short', -1, 1e5); }
  }
  const go = (p) => { st.phase = p; st.t = 0; }, calm = () => !G.flight.fl.on && G.flight.fl.after < 0;
  /** while nothing is to be hit the rifle is loaded, as between the waves of the long watch: an empty magazine shall not decide a round */
  const fill = () => { if (S.sc === 0 && S.bullets < G.hand.clip && S.reload < 0 && !G.gun.shot.on) G.gun.key('reload', true); };
  function story(dt) {
    st.t += dt; if (!S.play) return; const p = st.phase;
    if (p === 'mail') {
      if (st.t > 0.6) G.hint('points', true);
      const o = next(); if (o && !o.red && o.i === ORDER.indexOf(0)) { G.hintDone('points'); G.hint('white'); }
      st.danger = clamp((st.coal + st.drowned) * 0.5 + (o ? 0.25 * sstep(280, 0, RAILS.west.len - o.s) : 0), 0, 1);
      if (st.coal + st.drowned > 1) return lose('tracks');      // the second tram that goes the wrong way is one too many
      if (mail.every((m) => m.userData.told || m.userData.fell) && calm()) { go('king'); callKing(0); G.checkpoint(1); play('horn', { volume: 0.8, rate: 0.55 }); }
    } else if (p === 'king') {
      if (!st.sent && st.t > 0.7) fill();
      const d = ahead(); if (d < 200 && st.pass === 0 && points[1].want > 0.5) G.hint('king', true); if (st.pass > 0) { G.hintDone('riders'); G.hintDone('king'); }
      st.danger = clamp(0.2 + 0.25 * st.pass + 0.2 * st.missed + 0.2 * sstep(300, 0, d), 0, 1);
      if (K.line === 'summit' && K.s > 60) { if (st.missed > 1) return lose('summit'); go('tail'); K.laps = 0; st.done = false; G.checkpoint(2); G.hint('tail', true); play('horn', { volume: 0.7, rate: 0.75 }); }
    } else if (p === 'tail') { st.danger = clamp(0.35 + 0.65 * (K.laps + K.s / RAILS.summit.len) / LAPS, 0, 1); if (K.laps >= LAPS) lose('summit'); }
  }
  /** the king stands far out in the west, or already on the summit */
  function callKing(n) {
    st.show = false; st.eye = 1;
    net.set(0, 0, true); st.pass = n ? 3 : 0; st.sent = st.done = false; st.v = V(); st.since = 0;
    train.forEach((m) => {
      const u = m.userData, s = (n ? 330 : 70) - u.back; Object.assign(u, { on: true, loose: false, line: n ? 'summit' : 'entry', s, wait: 0, laps: 0, fast: 1 });
      if (s < 0) { if (n) { u.s = s + RAILS.summit.len; u.laps = -1; } else { u.wait = -s; u.s = 0; } }
      net.stand(u.line, u.s, u.pos, u.q); if (u.wait) u.pos.copy(HIDE); put(m);
    });
    for (const m of [crown, ...armour, ...guns]) Object.assign(m.userData, { on: true, loose: false });
  }
  function lose(why) { if (st.phase === 'lost') return; go('lost'); play('horn', { volume: 0.8, rate: 0.6 }); if (why === 'summit') place.reachTo?.(-200); G.fail(why); }

  // ================================================================ the end: his tail goes another way than his head, and they meet. He tears himself loose, races on alone, flies off the last curve, past the moon, and lands in the ice
  const NOT = -1e3;      // he has not flown yet; 0 or a little less may be a real beginning, because a cut leaps on in time
  const wk = { real: 0, t: 0, cut: 0, hit: -1, off: NOT, land: -1, T: 1, v: 0, yaw: 0, said: 0, p0: vec(), to: vec(), eye: vec(), smash: false, e: new THREE.Euler() }, qt = { t: 0 }, look = vec(), X = vec(...RAILS.summit.at(CROSS[0]).slice(0, 3));
  const OFF = RAILS.summit.len * (550 - 286) / 360, UP = 12, ALONG = Math.atan2(-CANAL.dir[0], -CANAL.dir[1]);      // metres of the ring where he flies off (behind the hill, on the left); metres a second upwards; how he lies in the canal: his face to the rifle
  function bite() {
    S.cam = 'film'; S.play = false; go('end'); G.finish(); st.fallen = 0; Object.assign(wk, { real: 0, t: 0, cut: 0, hit: -1, off: NOT, land: -1, said: 0, smash: false });
    // the head of the tail must meet a part of the front: it runs a little faster or slower than it would
    const front = train.filter((m) => m.userData.line === 'summit' && m.userData.s >= JOIN.short[0] && m.userData.s < JOIN.short[0] + 170), tail = train.filter((m) => !front.includes(m)); wk.front = front; wk.tail = tail;
    if (tail.length) { const h = tail[0].userData, dt = (JOIN.short[0] - h.s + CROSS[1] - 12) / st.v, back = front.map((m) => (CROSS[0] - m.userData.s) / st.v).filter((q) => q > 0.4), want = back.length ? back.reduce((a, b) => Math.abs(b - dt) < Math.abs(a - dt) ? b : a) : dt; for (const m of tail) m.userData.fast = clamp(dt / want, 0.6, 1.7);
      // the cut to the film hides that all of them go on by what would only be waiting: they meet one second after it
      for (let t = Math.max(0, Math.min(want, dt / 0.6) - 1.0); t > 0; t -= 1 / 30) for (const m of train) if (!m.userData.loose) net.advance(m.userData, st.v * Math.min(t, 1 / 30) * (m.userData.fast || 1)); }
  }
  const fly = () => wk.off === NOT ? -1 : wk.t - wk.off, MEET = 1.75;       // seconds since he left the rail; when he passes the moon
  const filmRate = () => S.cam !== 'film' ? 1 : wk.hit < 0 ? 1 : wk.t - wk.hit < 0.5 ? 0.25 : wk.off !== NOT && fly() < 3 ? 0.42 + 0.58 * sstep(0.1, 0.7, Math.abs(fly() - MEET)) : wk.land >= 0 && wk.t - wk.land < 0.4 ? 0.5 : 1;
  /** where he is so many seconds after he left the rail */
  function flight(t, p) { const k = Math.min(t, wk.T); return p.set(wk.p0.x + wk.to.x * k, wk.p0.y + UP * k - 4.905 * k * k, wk.p0.z + wk.to.z * k); }
  function leap() {
    wk.off = wk.t; K.loose = true; wk.p0.copy(K.pos); const f = V3.set(0, 0, 1).applyQuaternion(K.q), l = Math.hypot(f.x, f.z), dx = f.x / l, dz = f.z / l, k = CANAL.dir[0] / CANAL.dir[1], d = (k * wk.p0.z - wk.p0.x) / (dx - k * dz); wk.yaw = Math.atan2(dx, dz);
    wk.T = (UP + Math.sqrt(UP * UP + 2 * 9.81 * (wk.p0.y - WATER - 2))) / 9.81; wk.v = d / wk.T; wk.to.set(dx * wk.v, 0, dz * wk.v);
    // a camera far out over the roofs, on one line with him and the moon
    flight(MEET, wk.eye).y += 19 * KING; wk.eye.addScaledVector(place.L.uMoon.value, -500); play('horn', { volume: 0.8, rate: 0.8 }); play('groan', { volume: 0.7, rate: 1.5 }); boom(wk.p0.clone(), 0.8);
  }
  function kingFlies() {
    const t = fly(), T0 = wk.T; if (t < 0) return; const k = clamp(t / T0, 0, 1), turn = ((ALONG - wk.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    let rx = lerp(0, -0.52, sstep(0.25, 1, k)), y = wk.yaw + turn * sstep(0.12, 1, k), rz = 0.34 * Math.sin(Math.PI * k) * Math.sign(turn);
    flight(t, K.pos);
    if (t > T0) { const u = t - T0; K.pos.y = WATER + 2 - 17 * (1 - Math.exp(-u * 3)) + 2.0 * Math.sin(u * 2.6) * Math.exp(-u * 0.9); rx += -0.12 * (1 - Math.exp(-u * 2)) + 0.07 * Math.sin(u * 2.2) * Math.exp(-u * 0.8); y += 0.03 * Math.sin(u * 1.3) * Math.exp(-u * 0.6); }
    K.q.setFromEuler(wk.e.set(rx, y, rz, 'YXZ')); put(train[0]);
    if (t < T0) for (let i = 0; i < 2; i++) { V3.set((R() < 0.5 ? 1.9 : -1.9), 15.4, 3.4).multiplyScalar(KING).applyQuaternion(K.q).add(K.pos); fx.blow(V3.x, V3.y, V3.z, wk.to.x * 0.4 + (R() - 0.5) * 3, 3, wk.to.z * 0.4 + (R() - 0.5) * 3, 1.8, 4.6, 2.4, SMOKE, { alpha: 0.8, rise: 4, heat: 0.7 }); }
    // the last chimneys before the water do not survive him
    if (!wk.smash && t < T0 && t > 4 && K.pos.y - 5 < place.ground(K.pos.x, K.pos.z)) { wk.smash = true; const p = K.pos.clone(); fx.debris([3, 4, 3, 0], 46, p, vec(wk.to.x * 0.5, 6, wk.to.z * 0.5), 16, 1.2, 8); fx.dust(p.x, p.y, p.z, 12, 5, 1, STONE); play('crash', { volume: 0.7, rate: 1.1 }); }
    if (t >= T0) {
      const u = t - T0, r = 21.5 * (1 - Math.exp(-u * 9)); place.hole(0, K.pos.x, K.pos.z, r);
      if (wk.land < 0) {
        wk.land = wk.t; const p = V4.set(K.pos.x, WATER, K.pos.z).clone(); fx.dust(p.x, WATER, p.z, 34, 11, 3.2, SPRAY); fx.dust(p.x, WATER, p.z, 16, 5, 6, SPRAY); for (let i = 0; i < 46; i++) { const a = R() * 6.283, s = 6 + R() * 22; fx.scrap(5, p.x + Math.cos(a) * 12, WATER + 1, p.z + Math.sin(a) * 12, Math.cos(a) * s, 12 + R() * 26, Math.sin(a) * s, 0.8 + R() * 2.4, 7); }
        fx.shock(p.setY(WATER + 8), 0.05); play('crash', { volume: 1, rate: 0.55 }); play('wave', { volume: 1, rate: 0.7 }); play('collapse', { volume: 0.8, rate: 1.5 }); G.kick(3, 1);
      }
      st.eye = u < 1.4 ? 1.2 : (0.22 + 0.10 * Math.sin(S.w * 1.7)) + 0.9 * Math.exp(-(u - 1.4) * 1.1) * (Math.sin(S.w * 31) > 0 ? 1 : 0.25);
    }
  }
  /** steam where hot iron lies in cold water */
  const steam = (w) => { if (wk.land >= 0 && R() < w * 15) { const a = R() * 6.283, q = 6 + R() * 13; fx.blow(K.pos.x + Math.cos(a) * q, WATER + 0.5, K.pos.z + Math.sin(a) * q, 0, 3 + R() * 3, 0, 2.6, 4.2, 3.4, STEAM, { alpha: 0.55, rise: 5 }); } };
  /** one pair of his wheels rolls on alone, up to the last buffer, and rings it */
  function lastWheels(u) {
    const L = RAILS.short.len, E = 1.15, s = u < E ? lerp(L - 42, L - 5.2, 1 - (1 - u / E) ** 1.35) : L - 5.2 - 3.4 * Math.sin(Math.min((u - E) * 1.6, Math.PI / 2)); const o = axle.userData; o.on = true; net.stand('short', s, o.pos, o.q); o.q.multiply(Q1.setFromAxisAngle(XA, s / (1.5 * KING))); o.pos.y += 1.5 * KING; put(axle);
    if (u >= E && wk.said < 1) { wk.said = 1; play('range-gong', { volume: 0.8, rate: 1.9 }); V3.set(...RAILS.short.at(L).slice(0, 3)); for (let i = 0; i < 16; i++) fx.spark(V3.x, V3.y + 4, V3.z, (R() - 0.5) * 14, 4 + R() * 9, (R() - 0.5) * 14, 0.6 + R() * 0.7, 0.09); }
  }
  function film(dt) {
    const w = dt * filmRate(), tall = core.view.tall; wk.real += dt; wk.t += w; st.fallen = wk.t; cam.up.set(0, 1, 0);
    if (wk.hit < 0) { const h = wk.tail[0]?.userData; if (!h || h.line === 'short' && h.s > CROSS[1] - 13 || wk.t > 8) { wk.hit = wk.t; boom(X.clone().add(vec(0, 5, 0)), 2); play('crash', { volume: 1, rate: 0.7 }); play('burst', { volume: 1, rate: 0.8 }); G.kick(2, 0.8); } }
    else for (const m of train) {
      // whatever reaches the crossing now goes down the hill; only the king himself gets through
      const u = m.userData; if (u.loose || !u.i) continue; const d = u.line === 'short' ? CROSS[1] - u.s : CROSS[0] - u.s; if (d < 14 && d > -30 || wk.cut > 0) { if (wk.cut > 0) { u.loose = true; u.on = false; u.pos.copy(HIDE); put(m); continue; } const v = vec(0, 0, 1).applyQuaternion(u.q).multiplyScalar(st.v * 0.6).add(vec(6, 5 + R() * 5, 20 + R() * 8)); drop(m, v, vec(1 + R(), R() - 0.5, (R() - 0.5) * 2), vec(4.7, 6, 15)); boom(u.pos.clone(), 0.9); play('crash', { volume: 0.8, rate: 0.9 + R() * 0.3 }); }
    }
    const u = wk.hit < 0 ? -1 : wk.t - wk.hit;
    if (wk.cut === 0 && u > 1.8) { wk.cut = 1; Object.assign(K, { line: 'summit', s: OFF - 98, fast: 1, loose: false }); st.v = 66; net.stand(K.line, K.s, K.pos, K.q); put(train[0]); }
    if (wk.cut === 1 && K.s >= OFF - 1 && wk.off === NOT) { leap(); }
    if (wk.cut === 1 && fly() > 0.35) wk.cut = 2;
    if (wk.cut === 2 && fly() > 2.6) { wk.cut = 3; wk.off = wk.t - (wk.T - 1.15); }
    if (wk.cut === 3 && wk.land >= 0 && wk.t - wk.land > 2.2) { wk.cut = 4; wk.last = wk.t; }
    kingFlies(); steam(w);
    if (wk.cut === 0) { cam.position.set(X.x - 40, X.y + 46, X.z + 170 + wk.real * 6); look.set(X.x - 26, X.y - 26 * sstep(1, 6, wk.t - Math.max(wk.hit, 0)), X.z); cam.fov = tall ? 62 : 46; }
    else if (wk.cut === 1) { beside(cam.position, look, tall ? 84 : 64, 24, 21); cam.fov = tall ? 60 : 46; }
    else if (wk.cut === 2) { cam.position.copy(wk.eye); flight(MEET, look).y += 15 * KING; V3.copy(K.pos).y += 12 * KING; look.lerp(V3, 0.30); cam.fov = tall ? 23 : 15; }
    else if (wk.cut === 3) { const D = CANAL.dir, q = V3.set(wk.p0.x + wk.to.x * wk.T, WATER, wk.p0.z + wk.to.z * wk.T), v = wk.land < 0 ? 0 : wk.t - wk.land; cam.position.set(q.x - D[0] * (112 + v * 3) - D[1] * 9, WATER + 9 + v * 1.4, q.z - D[1] * (112 + v * 3) + D[0] * 9); look.copy(q).y += 14; V4.copy(K.pos).y += 10; look.lerp(V4, wk.land < 0 ? 0.62 : 0.62 * Math.exp(-v * 2)); cam.fov = tall ? 62 : 46; }
    else { const L = RAILS.short.at(RAILS.short.len), d = V3.set(L[3], 0, L[5]).normalize(); lastWheels(wk.t - wk.last); cam.position.set(L[0] + d.x * 24 - d.z * 15, L[1] + 11, L[2] + d.z * 24 + d.x * 15); look.set(L[0] - d.x * 16, L[1] + 5, L[2] - d.z * 16); cam.fov = tall ? 58 : 38; }
    const s = G.reduced ? 0 : Math.min(1.2, Math.abs(S.kick) * 0.35); cam.position.x += Math.sin(wk.t * 71) * s; cam.position.y += Math.sin(wk.t * 83 + 1) * s; cam.lookAt(look);
    if (wk.cut === 4 && wk.t - wk.last > 1.8 || wk.real > 40) { S.cam = 'quiet'; go('quiet'); qt.t = 0; S.kick = S.kickV = 0; }
  }
  /** his eye looks along the ice, steam stands over it, and the sky gets light */
  function quiet(dt) {
    qt.t += dt; const D = CANAL.dir, k = sstep(0, 16, qt.t); kingFlies(); steam(dt); lastWheels(9); place.dawn(sstep(0, 14, qt.t));
    cam.position.set(K.pos.x - D[0] * (100 + 60 * k) - D[1] * (13 - 5 * k), WATER + 13 + 30 * k, K.pos.z - D[1] * (100 + 60 * k) + D[0] * (13 - 5 * k)); cam.up.set(0, 1, 0); cam.lookAt(look.set(K.pos.x, WATER + 20 + 8 * k, K.pos.z)); cam.fov = core.view.tall ? 60 : 44; if (qt.t > 0.7) G.end();
  }
  function attract(dt) {
    st.t += dt; cam.up.set(0, 1, 0); cam.fov = core.view.tall ? 56 : 46;
    if (st.show && Math.abs(hillAngle(K.pos.x, K.pos.z)) < 1.45) { beside(cam.position, look); } else { cam.position.set(20, 440, -170); look.set(120, 360, -740); }
    cam.lookAt(look); G.aside();
  }

  /** six lamps that hang on the machines themselves, so that nothing one aims at is a black shape: over the disc, at the outrider, before and beside the king, at the trap that waits for him, on the next tram */
  function light() {
    const s = (i, p, reach, r, g, b) => place.spot(i, p, reach, r, g, b), k = active(), o = k >= 0 ? points[k] : null, r = riders.find((m) => m.userData.on && m.userData.t > 0)?.userData; for (let i = 0; i < 6; i++) s(i, HIDE, 1, 0, 0, 0);
    if (o) s(0, V3.set(0, 7, 9).applyQuaternion(o.up).multiplyScalar(BIG).add(o.mid), 34, 2.6, 2.1, 1.5);
    if (r) { V4.copy(G.gun.EP).sub(r.pos).setY(0).normalize(); s(1, V3.copy(r.pos).addScaledVector(V4, 13).setY(r.pos.y + 15), 34, 4.4, 3.0, 1.9); }
    if (K.on && !(K.wait > 0)) { const e = st.eye; s(2, V3.set(0, 13, 25).multiplyScalar(KING).applyQuaternion(K.q).add(K.pos), 62, 3.0 * e, 1.25 * e, 0.4 * e); V3.set(0, 22, -14).multiplyScalar(KING).applyQuaternion(K.q).add(K.pos); V4.copy(G.gun.EP).sub(V3).setY(0).normalize(); s(3, V3.addScaledVector(V4, 34), 120, 1.5 + 0.8 * st.zap, 1.25 + 1.6 * st.zap, 1.1 + 3 * st.zap); }
    if (st.phase === 'king' && st.pass < 3) s(4, V3.copy(SITE[st.pass]).add(V4.set(0, 6, 20)), 70, 1.6, 1.1, 0.6);
    if (axle.userData.on) s(4, V3.set(6, 9, 4).add(axle.userData.pos), 34, 2.6, 1.6, 0.8);
    const m = st.phase === 'mail' ? next() : null; if (m) { V4.copy(G.gun.EP).sub(m.pos).setY(0).normalize(); s(5, V3.copy(m.pos).addScaledVector(V4, 17).setY(m.pos.y + 17), 40, m.red ? 3.0 : 2.0, m.red ? 0.9 : 1.9, m.red ? 0.5 : 1.5); }
  }

  return {
    id: 'c14', own, targets, st, net, train, mail, riders, wk, need, light: 'embers', help: 1.2, windMarks: 0, pause: 0.7, bells,
    get cut() { return { n: wk.cut, seconds: wk.real }; }, get danger() { return st.danger; }, get stage() { return st.phase; },
    count(s) { const p = st.phase; if (p === 'mail') { s.targets = ORDER.length; s.targetsLeft = mail.filter((m) => !m.userData.told && !m.userData.fell).length; } else if (p === 'king') { s.targets = 3; s.targetsLeft = 3 - st.pass; } else { s.targets = 1; s.targetsLeft = st.fallen >= 0 ? 0 : 1; } },
    wind: (w) => 1.0 + Math.sin(w * 0.15) * 0.9, slowmo: () => 1, pulse: () => 0, filmRate, hit, blocked, story, aimTargets, ride: () => null,
    /** what a thinking player would shoot at now (tests, autoplay) */
    ready: (t) => t.kind !== 'points' || sense(t.k),
    pick: () => targets.filter((t) => t.on && !t.hidden && (t.kind !== 'points' || sense(t.k))).sort((a, b) => a.rank - b.rank)[0],
    move(w) { if (st.phase === 'mail' || mail.some((m) => m.userData.on)) mailStep(w); if ((st.show || /king|tail|end|quiet|lost/.test(st.phase)) && K.on) kingStep(w); { const k = active(); net.live(S.cam === 'eye' && S.play ? k : -1, k === 0 || k > 0 && points[k].want > 0.5 && !points[k].locked && !st.done, S.cam === 'eye' ? S.sc : 1, S.w); hot(); } net.step(w); looseStep(w); for (let i = ends.length - 1; i >= 0; i--) if (!ends[i](w)) ends.splice(i, 1); for (const b of bells) b.step(w); for (const m of guns) { const u = m.userData; if (u.up != null && u.loose) { u.up += w; place.magnet?.(V3); const p = V3; u.pos.lerp(V4.set(p.x + (u.n - 0.5) * 5, p.y - 2.4, p.z), Math.min(1, w * 4)); } } },
    begin(n) {
      place.breakBridge?.(true); loose.length = ends.length = 0; for (const o of points) o.dead = -1; Object.assign(st, { phase: ['mail', 'king', 'tail'][n], t: 0, danger: 0, fallen: -1, coal: 0, drowned: 0, missed: 0, traps: n > 1 ? [1, 1, 1] : [0, 0, 0], pass: 0, sent: false, done: false, show: false, holes: 0, eye: 1, zap: 0, pour: 0 }); for (let k = 0; k < 3; k++) place.hole(k, 0, 0, 0); place.dawn(0);
      for (const m of [...mail, ...riders, ...train, crown, ...armour, ...guns, axle]) { Object.assign(m.userData, { on: false, loose: false, up: null, told: false, fell: false, gone: null, wet: false }); m.userData.pos.copy(HIDE); put(m); }
      for (let k = 0; k < 5; k++) { net.set(k, 0, true); Object.assign(points[k], { want: k ? 0 : 1, open: k ? 0 : 1, locked: false, near: 1e4 }); }
      if (!n) mail.forEach((m, i) => { const o = m.userData; Object.assign(o, { on: true, line: 'west', s: RAILS.west.len - 250 - i * GAP, v: FLIP ? 36 : 29 }); if (o.s < 0) o.s = o.s; net.stand(o.line, Math.max(o.s, 0), o.pos, o.q); put(m); });
      if (n) callKing(n - 1); if (n > 1) for (const m of [crown, ...armour, ...guns]) { m.userData.on = false; m.userData.loose = true; }
      if (!n) showKing(318); net.step(0); for (const b of bells) b.reset(n > 0);
    },
    remember() {},
    frame() { const tall = core.view.tall, p = st.phase, k = active(); if (p === 'king' && K.line === 'entry' && K.s < 600) return { y: clamp(G.gun.yawOf(K.pos) - 0.06, -0.62, 0.62), p: -15 * RAD };      // it comes by close below: one look after it
      const a = k >= 0 ? points[k].mid : p === 'king' ? points[4].mid : K.pos, y = G.gun.yawOf(a), q = G.gun.pitchOf(a); return { y: p === 'mail' ? (tall ? y + 0.03 : -0.06) : y * (tall ? 0.85 : 0.6) + (tall ? 0.02 : 0.03), p: lerp(q, -7 * RAD, tall ? 0.25 : 0.4) }; },
    film, quiet, attract, opening: { hero(t, P, K) { beside(P, K); return 54; } },
    lamps(glow) {
      const c = S.sc > 0.5 ? 0.55 : 1;
      nb = 0; const far = (p) => sstep(60, 420, p.distanceTo(cam.position));
      for (const m of mail) { const o = m.userData; if (!o.on || o.loose && o.pos.y < WATER) continue; V4.set(0, -0.10, 1).normalize().applyQuaternion(o.q); V3.set(0, 3, 9).multiplyScalar(BIG).applyQuaternion(o.q).add(o.pos); beam(V3, V4, o.red ? 40 : 32, o.red ? 8 : 6.5, o.red ? [1.5 * c, 0.34 * c, 0.07 * c] : [0.62 * c, 0.66 * c, 0.64 * c]); for (const e of [1, -1]) { V3.set(0, 3, 9 * e).multiplyScalar(BIG).applyQuaternion(o.q).add(o.pos); const r = (e > 0 ? 9.5 : 5) * (1 + 0.5 * far(V3)); o.red ? glow(V3, r, 4.2 * c, 0.30 * c, 0.05, 4) : glow(V3, r, 2.3 * c, 2.4 * c, 2.3 * c, 4); } }
      for (const m of riders) { const o = m.userData; if (o.on && o.t > 0) { V3.set(0.7, 8.9, 2.6).multiplyScalar(BIG).applyQuaternion(o.q).add(o.pos); glow(V3, 6, 3.4 * c, 0.5 * c, 0.06, 3); } }
      if (K.on && !(K.wait > 0)) { const e = st.eye; V3.set(0, 7.2, 17.6).multiplyScalar(KING).applyQuaternion(K.q).add(K.pos); const f = sstep(30, 170, V3.distanceTo(cam.position)); V4.set(0, -0.13, 1).normalize().applyQuaternion(K.q); if (st.phase !== 'quiet') beam(V3, V4, 92, 17, [1.35 * c * e, 0.52 * c * e, 0.10 * c * e]); glow(V3, 12 + 14 * f, (1.2 + 2.4 * f) * c * e, (0.36 + 0.64 * f) * c * e, 0.10 * e, 8); if (st.zap > 0.05) { V3.set(0, 17.9, -10.4).multiplyScalar(KING).applyQuaternion(K.q).add(K.pos); glow(V3, 20, 1.4 * st.zap, 2.4 * st.zap, 4.2 * st.zap, 5); } }
      const k = active(); if (k > 0 && !points[k].locked) { const o = points[k], open = o.want > 0.5, d = o.near, left = Math.max(0, Math.ceil((d / V() - OPEN()) / 1.4)), lit = k === 4 ? (d > 170 ? 0 : d > 115 ? 1 : d > 60 ? 2 : 3) : 3 - Math.min(left, 3); const g = o.big; [0, 1, 2].forEach((j) => { const p = o.at(j, A1); if (j === o.dead) return; if (open) glow(p, 5 * g, 2.6 * c, 3.0 * c, 2.8 * c, 2); else if (j < lit) glow(p, 4.4 * g, 3.0 * c, 1.15 * c, 0.16 * c, 2); }); }
      // the disc that counts breathes: a ring of light around it, once in 1.2 seconds, as long as it can be hit
      if (k >= 0 && points[k].live) { const o = points[k], u = o.pulse, w = 1 - S.sc; glow(o.mid, 8 * o.big * (1 + 0.45 * u), (1.1 + 1.5 * u) * c, (0.42 + 0.62 * u) * c, (0.08 + 0.16 * u) * c, 3); if (w > 0.05) glow(o.mid, 26 * (0.8 + 0.5 * u), 0.55 * u * w, 0.24 * u * w, 0.05 * w, 3); }
      beamG.instanceCount = nb; beams.visible = nb > 0; for (const n of ['iP', 'iD', 'iC']) beamG.attributes[n].needsUpdate = true;
    },
    look(visible) { net.look(visible); for (const m of mail) visible(m, m.userData.on, 14, 0.035); for (const m of riders) visible(m, m.userData.on || m.userData.loose, 10, 0.03); for (const m of [...train, crown, ...armour, ...guns, axle]) visible(m, m.userData.on, 24, 0.05); train[0].userData.heat = 0.25 + 0.85 * st.eye; light(); for (const b of bells) visible(b.mesh, true, 3, 0); },
    shadowAt(out) { const p = st.phase; if (p === 'mail') { const o = next(); out.copy(o ? o.pos : points[0].mid); return 60; } out.copy(K.pos); return 90; },
    sounds() { const p = st.phase, o = K; return { train: [K.on && !K.loose ? (S.cam === 'eye' ? 0.42 : 0.5) * (hiddenNow(K) ? 0.4 : 1) : p === 'mail' ? 0.16 : 0, K.on ? 0.9 : 1.25, G.pan(o.pos)] }; },
    dispose() { G.stopLoop('train', 0.4); own.dispose(); },
  };
}
