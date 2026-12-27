// What both missions of the sky needles need: the colours of the machines, rope lines that sag and swing under what hangs on them, things that fall into the clouds and light them from within, and needles that topple.
import * as THREE from 'three';
import { TAU, clamp, damp, rng, sstep } from './core.js';
import { SEA } from './needles-sea.js';
import { createRopes } from './ropes.js';
export { lit } from './village-kit.js';

/** torn cloud, and dust of the lilac stone */
export const CLOUD = [0.66, 0.62, 0.76], STONE = [0.17, 0.165, 0.215],   // bluish on purpose: the sun of this place is all gold
  SOOT = [0.085, 0.070, 0.090];
/** porcelain, plum and rose gold: over the common table of metal.js (its order: steel, brass, teal, wood, rubber, ember, glass, chrome, stone, copper, deep, cream, soot, leaf, timber, cell) */
export const PAINT = { 0: ['#6a626e', 0.9, 0.38], 1: ['#e2b87c', 1, 0.24], 2: ['#4a1f45', 0, 0.26], 9: ['#d98d78', 1, 0.24], 10: ['#251430', 0, 0.30], 11: ['#efe4e4', 0, 0.24], 14: ['#6b4a42', 0, 0.8], 8: ['#a497a6', 0, 0.85] };

/** the cable run alone: red lacquer, ivory and gold. Against a blue and golden morning nothing else is red, so whatever is red is what one has come for */
export const LACQUER = { ...PAINT, 0: ['#5b5660', 0.9, 0.40], 1: ['#f0b24a', 1, 0.24], 2: ['#c81e12', 0, 0.24], 9: ['#e08a5a', 1, 0.26], 10: ['#4a0d12', 0, 0.34], 11: ['#f3e6cf', 0, 0.30], 14: ['#7a4630', 0, 0.8] };

/** the village that has nothing to do with the machines: whitewash and blue roofs */
export const VILLAGE = { ...PAINT, 1: ['#e8b45a', 1, 0.28], 2: ['#1f6f9c', 0, 0.42], 9: ['#c98a62', 1, 0.3], 10: ['#20324a', 0, 0.6], 11: ['#f4efe6', 0, 0.75], 14: ['#7d5238', 0, 0.85], 8: ['#8d8494', 0, 0.9] };

const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), V4 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), YAX = new THREE.Vector3(0, 1, 0);

export function createNeedlesKit(G, own, colours = PAINT) {
  const { fx, place, core, metals, play } = G, { sea } = place, R = fx.R, many = () => Math.max(1, core.tier.many);
  const uKit = metals.kitWith(colours), paint = (defines = {}, extra = {}) => metals.metal(own, defines, { uKit, ...extra });

  // ================================================================ rope lines
  /** defs: [{ a, b (Vector3), sag, thick }]. A line knows where every point of it is, now and in T seconds: at(s 0..1, out, T). Loads bend it, a load that is suddenly gone lets it swing */
  function lines(defs) {
    const links = 44, set = createRopes(own, defs.map((d) => ({ from: d.a, to: d.b, slack: 1.004, thick: d.thick || 0.16 })), { links });
    const list = defs.map((d, k) => {
      const L = d.a.distanceTo(d.b), l = { ...d, L, k, dir: V1.clone().copy(d.b).sub(d.a).normalize(), loads: [], waves: [], t: 0, loose: false,
        /** how far a load of weight 1 at s0 pulls the line down at s */
        dip: (s, s0) => (s < s0 ? s * (1 - s0) : s0 * (1 - s)) * L * 0.055,
        drop(s, T = 0) {
          let y = d.sag * 4 * s * (1 - s);
          for (const o of l.loads) y += o.w * l.dip(s, clamp(o.s + (o.v || 0) * T / L, 0, 1));
          for (const w of l.waves) { const t = l.t - w.t0 + T, e = Math.exp(-t * 0.42) * w.w; for (let n = 1; n < 5; n++) y += e * 0.055 * L * 2 / (n * n * 9.87) * Math.sin(n * Math.PI * w.s) * Math.sin(n * Math.PI * s) * Math.cos(n * 2.1 * t); }
          return y;
        },
        at(s, out, T = 0) { return out.lerpVectors(d.a, d.b, s).setY(d.a.y + (d.b.y - d.a.y) * s - l.drop(s, T)); },
        /** the load o is gone at once: the line jumps up and swings */
        release(o) {
          const i = l.loads.indexOf(o);
          if (i < 0) return;
          l.loads.splice(i, 1);
          l.waves.push({ s: o.s, w: o.w, t0: l.t });
          if (l.waves.length > 3) l.waves.shift();
        } };
      return l;
    });
    return { list, ropes: set.ropes, mesh: set.mesh, cut: set.cut, reset() {
      set.reset();
      for (const l of list) { l.loads.length = l.waves.length = 0; l.t = 0; l.loose = false; }
    }, step(w) {
      for (const l of list) {
        l.t += w;
        if (l.loose) continue;
        const o = set.ropes[l.k];
        for (let i = 0; i <= links; i++) { l.at(i / links, o.p[i]); o.q[i].copy(o.p[i]); }
      }
      if (w > 0) for (const l of list) if (l.loose && !set.ropes[l.k].gone) set.stepOne(set.ropes[l.k], w);
      set.step(0);
    } };
  }

  // ================================================================ into the clouds
  /** something of size k (1 = a car) goes under at x, z. fire: it burns down there and goes up */
  function plunge(x, z, k = 1, { fire = 1, v = 0, late = 0.55, quiet = false } = {}) {
    const n = Math.ceil(9 * Math.sqrt(k) * Math.sqrt(many()));
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, s = (3 + R() * 9) * Math.sqrt(k);
      fx.blow(x + Math.cos(a) * 3 * k, SEA + 4 + R() * 8, z + Math.sin(a) * 3 * k, Math.cos(a) * s, (7 + R() * 13) * Math.sqrt(k), Math.sin(a) * s, 5 * Math.sqrt(k) * (0.7 + R() * 0.6), 7 * Math.sqrt(k), 2.6 + R() * 1.8, CLOUD, { heat: -0.9, drag: 0.9, fall: 3, alpha: 0.62 });
    }
    sea.ring(x, z, 9 + 7 * Math.sqrt(k), 34 + 10 * Math.sqrt(k), 5 + Math.sqrt(k), 6 * k);
    if (!quiet) play('needles-plunge', { volume: Math.min(1, 0.45 + 0.2 * k), rate: 1.1 / Math.sqrt(Math.max(1, k * 0.7)), delay: G.later(V1.set(x, SEA, z)) * 0.5, pan: G.pan(V1) });
    if (fire) under.push({ x, z, k, fire, t: -late });
  }
  const under = [];
  function underStep(w) {
    for (let i = under.length - 1; i >= 0; i--) {
      const o = under[i];
      if ((o.t += w) < 0) continue;
      under.splice(i, 1);
      const { x, z, k } = o, r = 62 * Math.sqrt(k);
      // it bursts below: the clouds glow like a lantern, bulge, and let a little smoke out
      sea.glow(V1.set(x, SEA - 16, z), r * 0.85, [11 * o.fire, 4.6 * o.fire, 1.25 * o.fire], 2.6 + k * 0.6, { grow: r * 0.22 });
      sea.glow(V1.set(x + (R() - 0.5) * 20, SEA - 30, z + (R() - 0.5) * 20), r * 0.6, [4.2 * o.fire, 0.95 * o.fire, 0.35 * o.fire], 7 + k, { flicker: 0.5 });
      sea.ring(x, z, 14 + 8 * Math.sqrt(k), 60 + 14 * Math.sqrt(k), 6, 14 * k);
      fx.flash(x, SEA + 14, z, 150 * Math.sqrt(k), [5, 2.2, 0.8]);
      for (let j = 0; j < 7 * Math.sqrt(k); j++) { const a = R() * TAU, q = 14 * Math.sqrt(k) * Math.sqrt(R()); fx.blow(x + Math.cos(a) * q, SEA + 2, z + Math.sin(a) * q, Math.cos(a) * 3, 9 + R() * 10, Math.sin(a) * 3, 6 * Math.sqrt(k), 7, 3 + R() * 2, [0.34, 0.32, 0.40], { heat: 0.5 * R(), rise: 4, drag: 0.6, alpha: 0.7 }); }
      play('needles-below', { volume: Math.min(1, 0.5 + 0.2 * k), rate: 1.15 / Math.max(1, k) ** 0.25 + R() * 0.08, delay: G.later(V1) * 0.5, pan: G.pan(V1) });
      G.kick(0.6 + 0.5 * k, (R() - 0.5) * k);
    }
  }

  // ================================================================ machines that let go
  const falling = [];
  /** m: mesh of metals.machine(); p, q its place; v, w how it leaves; k its size; hang: how far its middle lies under its origin */
  function fall(m, p, q, v, w, k = 1, { hang = 0, fire = 1, smoke = true, scale = 1, done } = {}) {
    const o = { m, q: q.clone(), v: v.clone(), w: w.clone(), k, fire, smoke, done, hang, scale, c: new THREE.Vector3(0, -hang, 0).applyQuaternion(q).add(p), wet: false, puff: 0 };
    falling.push(o);
    return o;
  }
  function fallStep(w) {
    for (let i = falling.length - 1; i >= 0; i--) {
      const o = falling[i];
      o.v.y -= 9.81 * w;
      o.v.multiplyScalar(Math.exp(-0.05 * w));
      o.c.addScaledVector(o.v, w);
      const l = o.w.length();
      if (l > 1e-3) o.q.premultiply(Q1.setFromAxisAngle(V1.copy(o.w).multiplyScalar(1 / l), l * w)).normalize();
      V2.set(0, o.hang, 0).applyQuaternion(o.q).add(o.c);
      metals.put(o.m, V2, o.q, o.scale);
      o.m.userData.pos.copy(o.c);
      if (o.smoke && w > 0 && (o.puff -= w) < 0) {
        o.puff = 0.07;
        fx.blow(o.c.x, o.c.y + 2, o.c.z, o.v.x * 0.3, o.v.y * 0.25, o.v.z * 0.3, 1.8 * Math.sqrt(o.k), 4, 2.4, SOOT, { heat: 0.9, rise: 3 });
        fx.spark(o.c.x, o.c.y, o.c.z, o.v.x * 0.4 + (R() - 0.5) * 9, o.v.y * 0.4, o.v.z * 0.4 + (R() - 0.5) * 9, 0.9, 0.11);
      }
      if (!o.wet && o.c.y < sea.at(o.c.x, o.c.z) + 3 * o.k) {
        o.wet = true;
        plunge(o.c.x, o.c.z, o.k, { fire: o.fire });
      }
      if (o.c.y < SEA - 90) {
        o.m.userData.lost = true;
        falling.splice(i, 1);
        o.done?.();
      }
    }
  }

  // ================================================================ a needle that has stood long enough
  const toppling = [];
  /** n: name, dir: [x, z] the way it falls, k: how fast it begins. foot: how high the stump is that stays */
  function topple(n, dir, { push = 0.02, brk = 0.30, delay = 0, big = 1 } = {}) {   // big: how much bigger its dust is, for one that is far away
    const l = Math.hypot(...dir), d = [dir[0] / l, dir[1] / l], o = { n, t: -delay, a: 0, v: push, d, brk, big, P: place.pieces[n], begun: false, axis: new THREE.Vector3(d[1], 0, -d[0]), foot: new THREE.Vector3(place.needles[n][0], SEA - 30, place.needles[n][1]), H: place.needles[n][3] - SEA + 30, freed: 0, r: place.needles[n][2] };
    toppling.push(o);
    return o;
  }
  const turned = (o, p, a, out) => out.copy(p).sub(o.foot).applyAxisAngle(o.axis, a).add(o.foot);
  function toppleStep(w) {
    for (const o of toppling) {
      if ((o.t += w) < 0) continue;
      const n = o.P.length;
      if (!o.begun) {
        o.begun = true;
        place.broken(o.n, true);
        dustAt(o, 0.12, 1.2);
        play('needles-crack', { volume: 1, rate: 0.9 + R() * 0.2, delay: G.later(o.foot) * 0.4, pan: G.pan(o.foot) });
      }
      o.v += (0.55 * Math.sin(o.a) + 0.012) * w;
      o.a = Math.min(o.a + o.v * w, 2.2);
      // the upper blocks part first: what lies above a break flies on with the speed it had
      const want = o.a < o.brk ? 0 : Math.min(n - 1, 1 + Math.floor((o.a - o.brk) / 0.13));
      while (o.freed < want) {
        const i = n - 1 - o.freed++, q = o.P[i];
        q.free = true;
        turned(o, q.c, o.a, q.p);
        q.q.setFromAxisAngle(o.axis, o.a);
        q.w.copy(o.axis).multiplyScalar(o.v * (1.0 + R() * 0.5)).add(V1.set((R() - 0.5) * 0.16, (R() - 0.5) * 0.12, (R() - 0.5) * 0.16));
        q.v.crossVectors(V1.copy(o.axis).multiplyScalar(o.v), V2.copy(q.p).sub(o.foot)).multiplyScalar(0.96);
        dustAt(o, (q.c.y - q.h.y - SEA) / (o.H - 30), 0.8, q.p);
        if (o.freed & 1) play('needles-crack', { volume: 0.7, rate: 0.75 + R() * 0.3, delay: G.later(q.p) * 0.4, pan: G.pan(q.p) });
      }
      o.P.forEach((q, i) => {
        if (q.wet === 'gone') return;
        if (q.free) {
          q.v.y -= 9.81 * w;
          q.p.addScaledVector(q.v, w);
          const l = q.w.length();
          if (l > 1e-4) q.q.premultiply(Q1.setFromAxisAngle(V1.copy(q.w).multiplyScalar(1 / l), l * w)).normalize();
        } else if (i || o.a < 0.2) {
          turned(o, q.c, i ? o.a : o.a * 0.25, q.p);
          q.q.setFromAxisAngle(o.axis, i ? o.a : o.a * 0.25);
        }
        if (w > 0 && q.p.y > SEA - 20 && R() < w * 5) fx.blow(q.p.x + (R() - 0.5) * o.r, q.p.y + (R() - 0.5) * q.h.y, q.p.z + (R() - 0.5) * o.r, q.v.x * 0.2, q.v.y * 0.2, q.v.z * 0.2, 6 * o.big, 7 * o.big, 3.4, STONE, { heat: -0.8, drag: 0.8, alpha: 0.6 });
        if (!q.wet && i && q.p.y - q.h.y * 0.6 < SEA + 6) {
          q.wet = true;
          plunge(q.p.x, q.p.z, 3.2 * o.big, { fire: 0 });
          play('needles-thud', { volume: 0.9, rate: 0.7 + R() * 0.2, delay: G.later(q.p) * 0.45, pan: G.pan(q.p) });
          G.kick(1.6, (R() - 0.5) * 2);
        }
        if (q.p.y < SEA - 170) { q.wet = 'gone'; q.mesh.visible = false; }
        place.lay(q);
      });
    }
  }
  /** a belt of dust and stones where stone breaks. t: 0 foot .. 1 top */
  function dustAt(o, t, k, p) {
    const y = SEA + t * (o.H - 30), c = p ? V3.copy(p) : V3.set(o.foot.x, y, o.foot.z);
    for (let i = 0; i < 12 * Math.sqrt(many()) * k; i++) { const a = R() * TAU; fx.blow(c.x + Math.cos(a) * o.r * 0.8, c.y + (R() - 0.5) * 9, c.z + Math.sin(a) * o.r * 0.8, Math.cos(a) * (6 + R() * 9), 1 + R() * 6, Math.sin(a) * (6 + R() * 9), 6 * k * o.big, 9 * o.big, 3.6 + R() * 2, STONE, { heat: -0.8, drag: 1.0, alpha: 0.82 }); }
    fx.debris([3], 14 * k, c, V4.set(0, 4, 0), 17, 1.5, 9);
  }

  // ================================================================ pennants on the ropes: small flags that show the wind and the size of things
  function pennants(list, { square = false, size = 1, tints = [[0.90, 0.80, 0.80], [0.85, 0.30, 0.28], [0.92, 0.62, 0.24], [0.36, 0.14, 0.34]] } = {}) {   // list: [{ line, n, from, to }]. square: cloths instead of triangles, their colours one after the other
    const total = list.reduce((s, o) => s + o.n, 0), base = new THREE.PlaneGeometry(1, 1, 5, 1), g = own.keep(new THREE.InstancedBufferGeometry()), r = rng(5);
    g.setIndex(base.index.clone());
    g.setAttribute('position', base.attributes.position.clone());
    base.dispose();
    const A = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4), C = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4);
    A.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aA', A);
    g.setAttribute('aB', C);
    g.instanceCount = total;
    for (let i = 0; i < total; i++) C.array.set([...tints[square ? i % tints.length : Math.floor(r() * tints.length)], r()], i * 4);
    const uWind = { value: 1 }, mesh = own.add(new THREE.Mesh(g, own.shader({
      side: THREE.DoubleSide, defines: square ? { SQUARE: 1 } : {}, uniforms: { uWind, uBig: { value: size } }, vertexShader: `
      uniform float uWind, uBig; in vec4 aA, aB; out vec3 vP, vN; out vec3 vC;
      void main() {   // a triangle that hangs from the rope and flutters with the wind
        float u = position.x + .5, h = (position.y) * (1. - u), len = (2.1 + aB.a * .8) * uBig;
#ifdef SQUARE
        h = position.y * .82;
#endif
        float w = uTime * (5. + 2. * aB.a) + aB.a * 40., f = clamp(abs(uWind) * .22, .12, 1.);
        vec3 d = normalize(vec3(sign(uWind) * (.25 + f), -(1.05 - f * .9), .12 * sin(w * .31))), up = vec3(-d.y, d.x, 0.); float s = sin(w - u * 5.) * u * .34;
        vP = aA.xyz + d * u * len + up * h * 1.25 * uBig + vec3(0., 0., 1.) * s * len * .5; vN = normalize(cross(d + vec3(0., 0., cos(w - u * 5.) * .8), up)); vC = aB.rgb;
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
      }`, fragmentShader: `
      in vec3 vP, vN, vC;
      void main() { vec3 N = normalize(vN), V = normalize(uCam - vP); if (dot(N, V) < 0.) N = -N; float sh = sunAt(vP, N, 1.), nl = dot(N, uSun);
        o = vec4(haze(vC * (uSunCol * sh * (max(nl, 0.) * .7 + .35 * pow(max(dot(-V, uSun), 0.), 2.) + .10) + uAmbSky * .9 + uBounce * .35), vP), 1.); }`
    }), 1));
    return { mesh, uWind, step(wind) {
      uWind.value = wind;
      let i = 0;
      for (const o of list) for (let k = 0; k < o.n; k++, i++) {
        const s = o.from + (o.to - o.from) * (k + 0.5) / o.n, on = !o.line.loose;
        if (on) o.line.at(s, V1); else { const q = o.rope?.p; if (q) { const x = s * (q.length - 1), j = Math.min(q.length - 2, x | 0); V1.lerpVectors(q[j], q[j + 1], x - j); if (o.rope.gone) V1.y = -900; } }
        A.array[i * 4] = V1.x; A.array[i * 4 + 1] = V1.y; A.array[i * 4 + 2] = V1.z;
      }
      A.needsUpdate = true;
    } };
  }

  return { paint, lines, plunge, fall, falling, topple, toppling, dustAt, pennants, step(w) {
    underStep(w);
    fallStep(w);
    toppleStep(w);
  }, clear() {
    under.length = falling.length = 0;
    for (const o of toppling) for (const q of o.P) q.free = false;
    toppling.length = 0;
  } };
}
