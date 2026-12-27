// A lost mission gets a picture: within half a second the camera flies from the rifle to the machine and sees it triumph, 2.8 seconds in all; a tap ends it. The same picture goes on behind the card.
// SHOTS: one for every mission, made of what happens there anyway. Where its hero is not in sight just then (the bullets were gone early, or a mission has no shot of its own) the camera flies to a machine that is left.
// Also what the card says: why { kind, n } = what was still missing, from = the part from which "Try again" goes on (null: the beginning). The words belong to the page.
import * as THREE from 'three';
import { YUP, clamp, damp, lerp, sstep } from './core.js';

export const LONG_ = 2.8;
const FLY = 0.5;
/** what is counted in each part (stage of the mission): kind for the page. A number: the last part, where missing bullets are really what was missing */
const WHY = {
  c1: { watch: 'scout', train: 'wagon', hunt: 'drone', bridge: 'boiler' }, c2: { moor: 'rope', fans: 'fan', heart: 'heart' }, c3: { gallery: 'walker', bridge: 'walker', glacier: 'wedge' }, c4: { locks: 'lock', hunt: 'moth', gaze: 'eye' },
  c5: { lamps: 'lampship', mines: 'mine', dock: 'clamp' }, c6: { seals: 'plate', knees: 'knee', shutters: 'shutter', heart: 'heart' }, c7: { stride: 'ram', mortars: 'tube', moles: 'mole', disc: 'disc' }, c8: { leaders: 'band', locks: 'claw', serpent: 'knot', bird: 'bird' },
  c9: { haze: 'skate', race: 'clipper', ark: 'ark' }, c10: { moths: 'moth', weights: 'weight', chains: 'chain', swing: 'heart' }, c11: { cars: 'car', weights: 'pair', wheel: 'bolt' }, c12: { fires: 'fire', deep: 'chimney', rings: 'brake', sun: 'heart' },
  c13: { wheels: 'wheel', weights: 'weight', pendulum: 'shell' }, c14: { mail: 'tram', king: 'trap', tail: 'king' }, c15: { birds: 'pecker', toads: 'toad', auger: 'auger' }, c16: { fight: 'arm' },
};
/** the part that begins at each checkpoint */
const FROM = {
  c1: ['wagons', 'bridge'], c2: ['fans', 'heart'], c3: ['bridge', 'glacier'], c4: ['hunt', 'eye'], c5: ['mines', 'dock'], c6: ['knees', 'shutters', 'heart'], c6h: ['plates', 'shutters', 'heart'], c7: ['mortars', 'moles', 'disc'], c8: ['claws', 'serpent', 'bird'], c9: ['race', 'ark'],
  c10: ['weights', 'chains'], c11: ['pairs', 'wheel'], c11h: ['cars', 'wheel'], c12: ['deep', 'rings', 'sun'], c13: ['weights', 'heart'], c14: ['king', 'summit'], c15: ['toads', 'auger'], c16: ['saw', 'twins', 'anchor', 'head'],
};

export function createLosses(G) {
  const { S, cam, core } = G, v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), P = v(), K = v(), A = v(), B = v(), C = v(), p0 = v(), pEnd = v(), kEnd = v(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), M4 = new THREE.Matrix4();
  const st = { on: false, t: 0, shot: null, fov0: 50, fov: 50, shake: 0 }, tall = () => core.view.tall, base = () => G.level.base || G.level.id;
  let why = null;

  // ================================================================ what the card says
  /** the flight from the rifle to the picture bows upwards and, where a rock stands in the way, to one side: the first bow that stays clear of the rock, or else the best one */
  const onBow = (q, e, [up, side]) => { const x = q.x - p0.x, z = q.z - p0.z, l = Math.hypot(x, z) || 1, k = Math.sqrt(Math.max(0, Math.sin(Math.PI * e))); q.lerpVectors(p0, q, e); q.y += k * up; q.x -= z / l * side * k; q.z += x / l * side * k; };
  function bowOf() {
    let best = null, most = -1e9; for (const side of [0, 30, -30, 60, -60, 90, -90]) for (const up of [22, 55, 100]) { let low = 1e9; for (let i = 3; i < 64 && low > 2.5; i++) { onBow(A.copy(P), i / 64, [up, side]); low = Math.min(low, A.y - G.place.ground(A.x, A.z)); } if (low > most) { most = low; best = [up, side]; } if (low > 2.5) return best; }
    return most > 0.5 ? best : [0, 0, 1]; // no way round: the film cuts straight to the picture
  }
  /** asked at the moment it is lost: the last picture still knows the part and what was left in it */
  function note(reason) {
    const L = G.level, s = G.state, M = G.mission, table = WHY[base()];
    if (!table || L.isRange || L.isWatch) { why = null; return; }
    const kinds = table[s.stage] || Object.values(table)[Math.min(S.check, Object.keys(table).length - 1)], last = S.check >= (L.checkpoints || 0);
    let n = Math.max(1, s.targetsLeft || 1), kind = kinds;
    if (base() === 'c14' && s.stage === 'mail') n = Math.max(1, (M.st.coal || 0) + (M.st.drowned || 0)); else if (base() === 'c14' && s.stage === 'king') n = Math.max(1, M.st.missed || 1);
    if (base() === 'c16') { if (S.check >= 4) kind = 'heart'; else n = Math.max(1, (s.targetsLeft || 1) - 3); }      // the last three of the eleven are the hearts of the head
    why = { kind: reason === 'bullets' && last ? 'bullet' : kind, n };
  }
  const said = () => why ? { why: { ...why }, from: S.check ? (FROM[G.level.id] || FROM[base()] || [])[S.check - 1] ?? null : null } : {};

  // ================================================================ the shots. Each gives (t, P, K) -> angle: where the camera is, what it looks at, t seconds after the loss; or null when its hero is not there. lost: the machine has won by itself; else only the bullets are gone, and it goes on with what it was doing
  const line = (s, out) => G.place.lineAt(s, out), at = (t, a, b) => sstep(a, b, t);
  const SHOTS = {
    /** the train is over the bridge and thunders past us, whistle, smoke, lamps in the lens */
    c1(M) {
      const e = M.cars[0].userData; if (!M.st.on || e.pos.y < 0 || e.hidden || e.state !== 'on') return null;
      const v0 = M.st.v; M.st.v = Math.max(v0, 58); const s = clamp(M.st.head + 128, 60, G.place.LINE_L - 40), I = v(), J = v(); line(s, I); line(s + 6, J); const dx = J.x - I.x, dz = J.z - I.z, l = Math.hypot(dx, dz) || 1, side = Math.sign((G.gun.EP.x - I.x) * (-dz / l) + (G.gun.EP.z - I.z) * (dx / l)) || 1;
      I.x += -dz / l * side * 10.5; I.z += dx / l * side * 10.5; I.y = e.pos.y + 3.4; G.play('horn', { volume: 0.6, rate: 1.05, delay: 0.7 });
      return (t, p, k) => { M.st.v = 58; p.copy(I); k.copy(e.pos).setY(e.pos.y + 7); if (t > 0.6) st.shake = 0.35 * sstep(110, 20, p.distanceTo(e.pos)); return tall() ? 72 : 58; };
    },
    /** the fortress of the air sails off with its prey */
    c2(M, lost) { if (!lost) return null; const b = M.B, I = b.p.clone().add(v(-128, -84, 112)); b.v.multiplyScalar(2.4); return (t, p, k) => { p.copy(I).addScaledVector(A.set(1, 0.05, 0.2), 13 * t); k.copy(b.p); k.y -= 10; return tall() ? 76 : 56; }; },
    /** they stamp through the gate, close enough to touch */
    c3(M) {
      const l = M.walkers.items.filter((w) => w.state !== 'gone' && w.pos.y > 0 && w.s > 0 && !w.body), h = l.sort((a, b) => b.s - a.s)[0]; if (!h) return null;
      const I = G.place.roadAt(h.s + 58, -15, G.place.RY, v()); I.y = Math.max(I.y, G.place.ground(I.x, I.z)) + 7; for (const w of l) w.want = Math.max(w.want || 0, 15);
      return (t, p, k) => { p.copy(I); k.copy(h.pos); k.y += 15; st.shake = 0.30 * Math.abs(Math.sin(t * 7.5)) ** 6; return tall() ? 74 : 60; };
    },
    /** the eye has found us: it opens, and fills the picture */
    c4(M) { const l = M.tower?.lens; if (!l) return null; const a = v(G.gun.EP.x - l.x, 0, G.gun.EP.z - l.z).normalize(), side = v(a.z, 0, -a.x); return (t, p, k) => { const d = lerp(170, 74, at(t, 0.3, 2.7)), w = lerp(0.62, 0.50, at(t, 0.3, 2.7)); p.copy(l).addScaledVector(a, d * Math.cos(w)).addScaledVector(side, -d * Math.sin(w)); p.y += lerp(16, 9, at(t, 0.3, 2.7)); k.copy(l).addScaledVector(a, 14); return tall() ? 70 : 54; }; },
    /** the great mine comes over the water, straight at us */
    c5(M, lost) { if (!lost) return null; const I = v(16, (G.place.SEA ?? 0) + 30, -34); return (t, p, k) => { p.copy(I); p.y += 10 * at(t, 1.6, 2.1); k.copy(M.chase()); if (t > 1.95) st.shake = 1.6 * Math.exp(-(t - 1.95) * 2.4); return tall() ? 74 : 62; }; },
    /** the giant bends over our rock, and there is nothing but its lamp */
    c6(M) { if (!M.face) return null; return (t, p, k) => { const f = M.face(B); C.copy(G.gun.EP).sub(f); C.y *= 0.4; C.normalize(); p.copy(f).addScaledVector(C, lerp(96, 40, at(t, 0.2, 2.5))); p.y -= 10; k.copy(f); st.shake = 0.25 * at(t, 0.6, 1.4); return tall() ? 72 : 58; }; },
    /** it is through the wall, the temple shakes */
    c7(M, lost) { if (!lost) return null; const h = G.place.hill, d = M.targets.find((q) => q.kind === 'disc'), q = h.world(v(0, 178, -300), v()), I = h.world(v(-128, 214, -392), v()), D0 = d ? d.pos.clone() : q; return (t, p, k) => { p.copy(I); p.y += 3 * t; k.copy(D0).lerp(q, 0.22 + 0.25 * at(t, 0.8, 2.8)); st.shake = 0.7 * Math.exp(-Math.max(0, t - 0.5) * 0.8); return tall() ? 82 : 66; }; },
    /** thousands of small lights close in on the ledge */
    c8(M, lost) { if (!lost) return null; return (t, p, k) => { p.set(-5, 461 + 1.5 * t, 15 + 2 * t); k.set(0, 455, -46); return tall() ? 80 : 68; }; },
    /** the ark goes by, higher than a church, and takes the wind with it */
    c9(M, lost) {
      const a = lost ? M.ark : [...M.skates, ...M.clippers, M.ark].filter((q) => q.p && q.p.x < 900 && q.p.x > -900 && q.v > 4 && q.p.y > -50).sort((p, q) => p.p.distanceTo(G.gun.EP) - q.p.distanceTo(G.gun.EP))[0]; if (!a) return null; const big = a === M.ark, f = v(-Math.sin(a.yaw), 0, -Math.cos(a.yaw)), e = big ? 34 : 13, I = a.p.clone().addScaledVector(f, big ? 128 : 30 + a.v * 1.5).add(v(f.z * e, 0, -f.x * e));
      I.y = G.place.ground(I.x, I.z) + (big ? 9 : 4); if (lost) a.want = 40; return (t, p, k) => { p.copy(I); k.copy(a.p); k.y += big ? 34 : 11; return tall() ? 78 : 62; };
    },
    /** the drill is through: from far below comes a red light, and it climbs */
    c10(M, lost) { const H = M.HOLE, y = M.SALT; if (!lost) return (t, p, k) => { p.set(H.x + 128 - 7 * t, y + 26, H.z + 170 - 9 * t); k.set(H.x, y + 62, H.z); return tall() ? 76 : 58; }; M.st.through = 2.2; return (t, p, k) => { p.set(H.x - 74 + 6 * t, y + 74 - 4 * t, H.z + 66); k.set(H.x + 26, y - 150, H.z - 24); const e = at(t, 0.5, 1.9) * (0.82 + 0.18 * Math.sin(t * 17)), d = A.set(H.x, y - 168, H.z); G.fx.lamp(d, 120, 5 * e, 1.1 * e, 0.16 * e, 20); G.fx.lamp(d, 46, 9 * e, 3.2 * e, 0.7 * e, 22); G.fx.flash(H.x, y - 120, H.z, 230 * e + 1, [7 * e, 1.7 * e, 0.4 * e]); st.shake = 0.5 * at(t, 0.4, 1.2); return tall() ? 80 : 66; }; },
    /** they have crossed: over the station the signal burns red */
    c11(M, lost) { const h = M.st.look; if (!lost || !h?.base) return null; const b = h.base, d = C.set(G.gun.EP.x - b.x, 0, G.gun.EP.z - b.z).normalize().clone(); return (t, p, k) => { p.copy(b).addScaledVector(d, 86 - 7 * t).add(A.set(d.z * 38, 14, -d.x * 38)); k.copy(b); k.y += 14; return tall() ? 70 : 52; }; },
    /** the fortress tears itself loose and climbs over our heads */
    c12(M, lost) { const c = M.C; if (!c) return null; if (!lost && c.y < G.place.SEA + 90) { const y0 = c.y, top = G.place.SEA; let wave = 0; return (t, p, k) => { c.y = lerp(y0, top + 205, at(t, 0.35, 3.1)); if (t > 0.7 + wave * 0.32 && wave < 6) { wave++; G.fx.skirt(c.x, top + 6, c.z, 95 + wave * 14, [0.95, 0.80, 0.86], true); } p.set(c.x - 96 + 8 * t, top + 74 + 10 * t, c.z + 322 - 10 * t); k.set(c.x, lerp(top + 60, c.y - 20, at(t, 0.8, 3)), c.z); st.shake = 0.35 * at(t, 0.6, 1.4); return tall() ? 78 : 60; }; }      /* it had dived; now that nobody can hurt it any more it comes up again out of the clouds */
      const I = v(c.x - 95, c.y - 120, c.z + 215); return (t, p, k) => { p.copy(I); p.y += 9 * t; k.copy(c); return tall() ? 78 : 62; }; },
    /** the last hand reaches the last stroke */
    c13(M) { const K_ = M.K; if (!K_?.world) return null; return (t, p, k) => { K_.world(A.set(0, 282, 25), k); K_.world(A.set(-16 + 5 * t, 274, lerp(150, 92, at(t, 0.3, 2.8))), p); return tall() ? 66 : 48; }; },
  };
  /** whatever is still there: a slow quarter around it. What moves goes on moving, although nobody aims at it any more */
  const HERO = { c2: 'heart', c7: 'disc', c12: 'fire' };
  function plain(M) {
    const l = M.targets.filter((t) => !t.bell && !t.ghost && t.kind !== 'lever' /* a sluice wheel is no hero */ && t.dist > 60 && t.pos.y > -400), t0 = l.find((t) => t.kind === HERO[base()]) || l.filter((t) => t.on).sort((a, b) => (a.rank || 0) - (b.rank || 0))[0] || l.find((t) => t.kind === S.wants) || l[0]; if (!t0) return null;
    const top = G.deaths.wet(t0.pos); if (top != null && t0.pos.y < top - 3 && M.opening?.hero) return null;      // under water or in the clouds: the hero instead
    const a0 = Math.atan2(G.gun.EP.x - t0.pos.x, G.gun.EP.z - t0.pos.z), d = clamp((t0.view || 24) * (HERO[base()] ? 2.6 : 1.5), 34, 130), from = t0.pos.clone(), vel = t0.on ? t0.vel.clone().clampLength(0, 60) : v(), at0 = v();
    return (t, p, k) => { if (t0.on || t0.pos.distanceTo(from) > 1) at0.copy(t0.pos); else at0.copy(from).addScaledVector(vel, t); k.copy(at0); const a = a0 + 0.55 - 0.14 * t; p.set(at0.x + Math.sin(a) * d, at0.y + d * 0.26, at0.z + Math.cos(a) * d); return tall() ? 66 : 50; };
  }

  // ================================================================ the film
  /** nothing to be seen that one could have hit: then the hero of the mission, from where the opening has shown it */
  const hero = (M) => { const o = M.opening; return !o ? null : o.hero ? (t, p, k) => o.hero(t, p, k) : (t, p, k) => { p.set(...o.from); k.set(...o.look); return tall() ? 66 : 52; }; };
  /** a mission may bring its own: lostShot(lost) -> null or (t, P, K) => angle, on it low: metres above water or ground (4), end(): called when the picture goes away. It shakes with G.losses.st.shake */
  function start() {
    const L = G.level; st.on = false; if (L.isRange || L.isWatch || L.id === 'daily') return false;
    const M = G.mission; let shot = null; try { shot = (M.lostShot ? M.lostShot(M.st.phase === 'lost') : SHOTS[base()]?.(M, M.st.phase === 'lost')) || plain(M) || hero(M); } catch (e) { shot = plain(M) || hero(M); G.lostShot = String(e); }
    if (!shot) return false;
    Object.assign(st, { on: true, t: 0, shot, fov0: cam.fov, shake: 0, bow: null }); p0.copy(cam.position); Q0.copy(cam.quaternion); if (S.sc > 0.4) st.fov0 = G.gun.fov;
    S.cam = 'lost'; S.kick = S.kickV = 0; return true;
  }
  function step(dt, ended) {
    const t = st.t += dt; cam.up.set(0, 1, 0);
    if (t < LONG_ + 0.4 || !ended) { st.fov = st.shot(Math.min(t, LONG_ + 0.4), P, K); pEnd.copy(P); kEnd.copy(K); st.far = t; }
    else {
      // behind the card the same picture, very slowly from a little further away
      const u = t - st.far, f = st.shot(LONG_ + 0.4, A, K), back = 1 + 0.10 * sstep(0, 14, u); K.lerp(kEnd, 0.5); P.copy(pEnd).sub(kEnd).multiplyScalar(back).applyAxisAngle(YUP, 0.10 * Math.sin(u * 0.16)).add(kEnd); P.y = Math.max(P.y, G.place.ground(P.x, P.z) + 3); K.copy(kEnd); st.fov = f; st.shake = damp(st.shake, 0, 2, dt);
    }
    P.y = Math.max(P.y, (G.deaths.wet(P) ?? G.place.ground(P.x, P.z)) + (st.shot.low ?? 4));      // never in the rock, in the water or in the clouds
    if (!st.bow && !G.reduced) st.bow = bowOf(); const e = G.reduced || st.bow[2] ? 1 : sstep(0, FLY, t);
    if (e < 1) onBow(P, e, st.bow);
    M4.lookAt(P, K, YUP); Q1.setFromRotationMatrix(M4); cam.position.copy(P); if (e < 1) cam.quaternion.slerpQuaternions(Q0, Q1, sstep(0, 0.75, e)); else cam.quaternion.copy(Q1);
    cam.fov = lerp(st.fov0, st.fov, e); cam.near = 1.2; G.FX.uStreak.value.set(0.5, 0.5, G.reduced ? 0 : 0.11 * Math.sin(Math.PI * Math.min(1, t / FLY)), 0.12);
    if (!G.reduced && st.shake > 0.01) { const s = st.shake * 0.006; cam.rotateX(Math.sin(t * 61) * s); cam.rotateY(Math.sin(t * 73 + 1) * s); }
    if (ended) G.aside();
  }
  return { note, said, start, step, st, reset() { const s = st.shot; why = null; st.on = false; st.shot = null; s?.end?.(); } };
}
