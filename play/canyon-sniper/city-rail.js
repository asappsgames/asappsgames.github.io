// The high rails of the clockwork city as a net: where a tram goes when it reaches a set of points, how the lamps show the way, and the signal discs that turn them. Used by c14, and by the small trams that run through c13.
import * as THREE from 'three';
import { clamp, damp, sstep } from './core.js';
import { BIG, EYE, RAILS, SUMMIT, onHill } from './city-map.js';

const DEG = Math.PI / 180, near = (line, a, r) => { const [x, z] = onHill(r, a * DEG); return RAILS[line].near(x, z); };
/** where branches leave and come back, in metres along the line they leave */
const on = (name, p) => RAILS[name].near(p[0], p[2]), first = (n) => RAILS[n].P[0], last = (n) => RAILS[n].P.at(-1);
// the spiral passes each side of the hill three times: look only near the right turn
const turn = (a) => { const L = RAILS.climb; let best = 0, d = 1e9; const p = a; for (let i = 0; i < L.P.length; i++) { const e = Math.hypot(L.P[i][0] - p[0], (L.P[i][1] - p[1]) * 3, L.P[i][2] - p[2]); if (e < d) { d = e; best = L.S[i]; } } return best; };
export const JOIN = { gate: [on('quay', first('gate')), on('quay', last('gate'))], tower: [turn(first('tower')), turn(last('tower'))], crane: [turn(first('crane')), turn(last('crane'))], short: [on('summit', first('short'))] };
/** the crossing: metres along the ring of the summit, metres along the short way */
export const CROSS = (() => { const A = RAILS.summit, B = RAILS.short; let best = [0, 0], d = 1e9; for (let i = 0; i < B.P.length; i++) { if (B.S[i] < 60) continue; for (let j = 0; j < A.P.length; j++) { const e = Math.hypot(A.P[j][0] - B.P[i][0], A.P[j][2] - B.P[i][2]); if (e < d) { d = e; best = [A.S[j], B.S[i]]; } } } return best; })();
export const BROKEN = 122;      // metres of the old bridge that still stand
/** the points: [line, metres, the straight way, the other way] */
export const POINTS = [['west', RAILS.west.len, 'quay', 'old'], ['quay', JOIN.gate[0], 'quay', 'gate'], ['climb', JOIN.tower[0], 'climb', 'tower'], ['climb', JOIN.crane[0], 'climb', 'crane'], ['summit', JOIN.short[0], 'summit', 'short']];

export function createRails(G, own, pack, mat) {
  const { metals, core, R } = G, place = G.place, vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), A = vec(), B = vec(), Q = new THREE.Quaternion(), E = new THREE.Euler(), a6 = [], way = [0, 0, 0, 0, 0], ZA = vec(0, 0, 1);
  /** puts something on the rail: p gets the place, q how it stands */
  function stand(line, s, p, q, lift = 0) { const [x, y, z, dx, dy, dz] = RAILS[line].at(s, a6); p.set(x, y + lift, z); q.setFromEuler(E.set(-Math.asin(clamp(dy, -1, 1)), Math.atan2(dx, dz), 0, 'YXZ')); return p; }
  /** a vehicle goes on by ds metres and takes the way that is set when it reaches the points. passed(k, car): it has just gone over points k */
  function advance(o, ds, passed) {
    const s0 = o.s; o.s += ds; const L = RAILS[o.line], over = (at) => s0 < at && o.s >= at, take = (k, at, branch) => { passed?.(k, o); if (way[k]) { o.line = branch; o.s -= at; } };
    if (o.line === 'entry' && o.s >= L.len) { o.line = 'west'; o.s += RAILS.west.near(...last('entry').filter((_, i) => i !== 1)) - L.len; }
    else if (o.line === 'west' && o.s >= L.len) { passed?.(0, o); o.line = way[0] ? 'old' : 'quay'; o.s -= L.len; }
    else if (o.line === 'quay') { if (over(JOIN.gate[0])) take(1, JOIN.gate[0], 'gate'); else if (o.s >= L.len) { o.line = 'climb'; o.s -= L.len; } }
    else if (o.line === 'gate' && o.s >= L.len) { o.line = 'quay'; o.s += JOIN.gate[1] - L.len; }
    else if (o.line === 'climb') { if (over(JOIN.tower[0])) take(2, JOIN.tower[0], 'tower'); else if (over(JOIN.crane[0])) take(3, JOIN.crane[0], 'crane'); else if (o.s >= L.len) { o.line = 'summit'; o.s -= L.len; o.laps = 0; } }
    else if (o.line === 'tower' && o.s >= L.len) { o.line = 'climb'; o.s += JOIN.tower[1] - L.len; }
    else if (o.line === 'crane' && o.s >= L.len) { o.line = 'climb'; o.s += JOIN.crane[1] - L.len; }
    else if (o.line === 'summit') { if (over(JOIN.short[0])) take(4, JOIN.short[0], 'short'); else if (o.s >= L.len) { o.s -= L.len; o.laps = (o.laps || 0) + 1; } }
    return o;
  }
  // ---------------------------------------------------------------- points: a post with a disc and a cage, on the side of the rail that looks at the rifle
  const points = POINTS.map(([line, s, straight, branch], k) => {
    const [x, y, z, dx, , dz] = RAILS[line].at(Math.min(s, RAILS[line].len - 0.1)), l = Math.hypot(dx, dz), to = Math.atan2(EYE[0] - x, EYE[2] - z), e = Math.sign((EYE[0] - x) * (-dz / l) + (EYE[2] - z) * (dx / l)), foot = vec(x + -dz / l * e * 8.4, y - 1.2, z + dx / l * e * 8.4), up = new THREE.Quaternion().setFromAxisAngle(vec(0, 1, 0), to);
    // the arrow shows on the disc what the eye sees the rails do
    const seen = (name, at) => { const p = RAILS[name].at(at), q = RAILS[line].at(Math.min(s, RAILS[line].len - 0.1)), f = (v) => [Math.atan2(v[0], -v[2]), Math.atan2(v[1] - EYE[1], Math.hypot(v[0], v[2]))], a = f(p), b = f(q); return Math.atan2(a[1] - b[1], a[0] - b[0]) - Math.PI / 2; };
    const o = { k, line, s, straight, branch, foot, up, mid: foot.clone().add(A.set(0, 9 * BIG, 0.5).applyQuaternion(up)), a: [seen(straight, straight === line ? s + 46 : 46), seen(branch, 46)], turn: 0, open: 1, want: 1, big: 1, wish: 1, live: 0, pulse: 0, locked: false, near: 0, lamps: [0, 1, 2].map((j) => foot.clone().add(vec((j - 1) * 2.3, 13.3 + (j === 1 ? 0.5 : 0), 0.9).multiplyScalar(BIG).applyQuaternion(up))) };
    if (Math.abs(o.a[0] - o.a[1]) < 0.7) o.a[1] = o.a[0] - 0.9;       // two ways that look alike from here: the disc still shows two different signs
    o.post = metals.machine(own, pack, 'post', mat); o.disc = metals.machine(own, pack, 'disc', mat); o.half = [0, 1].map(() => metals.machine(own, pack, 'cage', mat));
    o.at = (j, out) => out.copy(o.lamps[j]).sub(o.mid).multiplyScalar(o.big).add(o.mid);      // where lamp j of the three hangs now
    metals.put(o.post, foot, up, BIG); for (const m of [o.post, o.disc, ...o.half]) { m.userData.pos = o.mid; m.userData.sand = 0; }
    o.disc.userData.heat = 1.1;
    return o;
  });
  const FLIP = new THREE.Quaternion().setFromAxisAngle(vec(0, 1, 0), Math.PI);
  // Seen without the glass the disc that counts stands there nearly twice as large, and breathes; the further one looks through the glass the more it has its true size, and only that is ever shot at.
  // It grows around its middle, so the mark on it stays where it is
  function show(o) {
    const k = BIG * o.big; o.disc.userData.heat = lerp_(0.42, 1.05 + 0.55 * o.pulse, o.live);
    Q.copy(o.up).multiply(new THREE.Quaternion().setFromAxisAngle(ZA, o.turn)); if (o.ring > 0.01) Q.multiply(new THREE.Quaternion().setFromAxisAngle(A.set(1, 0, 0), 0.55 * o.ring * Math.sin(o.ring * 60))); metals.put(o.disc, o.mid, Q, k);
    metals.put(o.post, A.copy(o.foot).sub(o.mid).multiplyScalar(o.big).add(o.mid), o.up, k);
    o.half.forEach((m, i) => { A.set((i ? -1 : 1) * o.open * 3.4 * k, 0, 0).applyQuaternion(o.up).add(o.mid); Q.copy(o.up); if (i) Q.multiply(FLIP); metals.put(m, A, Q, k); });
  }
  const lerp_ = (a, b, t) => a + (b - a) * t;
  /** the lamps along the rails say where a tram would go now */
  function light() {
    const w = (n, k) => place.way(n, k); w('west', 1); w('entry', 1); w('old', way[0]); w('quay', 1 - way[0]); w('gate', way[1]); w('tower', way[2]); w('crane', way[3]); w('climb', 1); w('summit', 1); w('short', way[4]);
    place.gap('quay', way[1] ? JOIN.gate : null); place.gap('climb', way[2] ? JOIN.tower : null, way[3] ? JOIN.crane : null); place.gap('summit', way[4] ? [JOIN.short[0], CROSS[0]] : null);
  }
  return {
    way, points, stand, advance, light,
    set(k, v, quiet) { way[k] = v ? 1 : 0; const o = points[k]; if (quiet) o.turn = o.a[way[k]]; else place.run(v ? o.branch : o.straight, v || o.straight !== o.line ? 0 : o.s); light(); },
    /** k: which points count now (-1: none), use: may they be hit; glass: 0 .. 1, how far one looks through it */
    live(k, use, glass, t) { for (const o of points) { o.wish = o.k === k ? lerp_(use ? 1.8 : 1.45, 1, sstep(0, 0.7, glass)) : 1; o.live = o.k === k ? 1 : 0; o.pulse = o.k === k && use ? 0.5 - 0.5 * Math.cos(t * Math.PI * 2 / 1.2) : 0; } },
    step(w) { for (const o of points) { o.big = damp(o.big, o.wish, o.wish < o.big ? 14 : 4, w || 1); let d = o.a[way[o.k]] - o.turn; o.turn += d * Math.min(1, w * 9); o.ring = damp(o.ring || 0, 0, 1.6, w); o.open = damp(o.open, o.want, 9, w); show(o); } },
    look(visible) { for (const o of points) { visible(o.post, true, 9, 0.03); visible(o.disc, true, 4, 0.03); for (const m of o.half) visible(m, o.want < 0.99 || o.open < 0.985, 4, 0.03); } },
    /** seconds of the ring: how high it lies */
    SUMMIT, R, sstep, core,
  };
}
void near;
