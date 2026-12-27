// What both missions of the storm fjord need: ships that ride on the swell, wrecks that flood and go down, columns of water, chains, burning oil, and lights that shine a moment on the sea.
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, sstep } from './core.js';
import { SEA } from './fjord-sea.js';

/** torn water: in this dim light only something brighter than white reads as white */
export const SPRAY = [1.15, 1.28, 1.34];
/** oily smoke: in this light the usual one would glow like a lantern */
export const SOOT = [0.050, 0.050, 0.056];
/** the short ride to something as big as a ship: the camera stays well clear of what flies about */
export const WIDE = {
  vary: true,
  keys: (D) => [[0, 40], [0.22, 56], [0.9, D * 0.76], [1.25, D * 0.93], [1.7, D]], slow: 0.14, arc: 1.6, side: 0, after: 1.5, rate: 1.1,
  cams: [[0, 1.5, 0.5, -3.6, 54], [0.8, -0.9, 0.7, -4.6, 70], [1.25, -3.5, 2.4, -17, 58], [1.7, -12, 9, -56, 46]]
};

const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), E1 = new THREE.Euler();

export function createFjordKit(G, own) {
  const { fx, place, core } = G, { swell, sea } = place, R = fx.R, many = () => Math.max(1, core.tier.many);

  // ================================================================ afloat
  /** o: { x, z, yaw, len, beam, lift } -> keeps o.pos and o.q: rides on the waves with its own weight */
  function float(o, w) {
    const c = Math.cos(o.yaw), s = Math.sin(o.yaw), a = o.len * 0.36, b = o.beam * 0.42, h = (dx, dz) => swell.at(o.x + dx, o.z + dz);
    // forwards is -z turned by yaw
    const bow = h(-s * a, -c * a), stern = h(s * a, c * a), right = h(c * b, -s * b), left = h(-c * b, s * b), y = (bow + stern) * 0.35 + (left + right) * 0.15,
      p = Math.atan2(bow - stern, 2 * a) * (o.stiff ?? 0.9), r = Math.atan2(right - left, 2 * b) * (o.stiff ?? 0.9);
    if (!o.pos) Object.assign(o, { pos: new THREE.Vector3(), q: new THREE.Quaternion(), vel: new THREE.Vector3(), y, vy: 0, p, vp: 0, r, vr: 0 });
    if (w > 0) {
      const k = o.spring ?? 5, d = o.damp ?? 2.6, n = Math.ceil(w * 60), e = w / n, y0 = o.pos.y;
      for (let i = 0; i < n; i++) {
        o.vy += ((y - o.y) * k - o.vy * d) * e;
        o.y += o.vy * e;
        o.vp += ((p - o.p) * k - o.vp * d) * e;
        o.p += o.vp * e;
        o.vr += ((r - o.r) * k * 0.7 - o.vr * d * 0.6) * e;
        o.r += o.vr * e;
      }
      V1.copy(o.pos);
      o.pos.set(o.x, SEA + o.y + (o.lift || 0), o.z);
      o.vel.subVectors(o.pos, V1).multiplyScalar(1 / w);
      if (y0 === 0) o.vel.set(0, 0, 0);
    } else o.pos.set(o.x, SEA + o.y + (o.lift || 0), o.z);
    o.q.setFromEuler(E1.set(o.p + (o.trim || 0), o.yaw, -o.r + (o.list || 0), 'YXZ'));
    return o;
  }
  /** puts it where the waves have it now, without memory */
  const settle = (o) => {
    o.pos = null;
    float(o, 0);
    return o;
  };

  // ================================================================ going down
  /** a wreck: { p, v, q, w } afloat as long as rho < 1; it floods until it sinks. half: half its size; heavy: where the water runs to (in its own space) */
  const wreck = (p, q, v, w, half, { rho = 0.72, end = 1.35, flood = 9, heavy = V3.set(0, 0, 0), inertia = 1 } = {}) => ({ p: p.clone(), q: q.clone(), v: v.clone(), w: w.clone(), half, rho, rho0: rho, end, flood, heavy: heavy.clone(), inertia, t: 0, under: 0, dive: 0 });
  function sink(b, dt) {
    if (dt <= 0) return b;
    const n = Math.max(1, Math.ceil(dt * 60)), h = dt / n, { half } = b, I = (half.x * half.x + half.y * half.y + half.z * half.z) * 0.33 * b.inertia;
    for (let k = 0; k < n; k++) {
      b.t += h;
      b.rho = lerp(b.rho0, b.end, sstep(0, b.flood, b.t));
      let fy = -9.81, wet = 0;
      V3.set(0, 0, 0);
      for (let i = 0; i < 12; i++) {
        V1.set(i & 1 ? half.x : -half.x, i & 2 ? half.y : -half.y, half.z * (Math.floor(i / 4) - 1)).applyQuaternion(b.q);
        const x = b.p.x + V1.x, z = b.p.z + V1.z, deep = SEA + swell.at(x, z) - (b.p.y + V1.y), f = clamp(deep / (half.y * 1.2) + 0.5, 0, 1) / 12;
        if (!f) continue;
        wet += f;
        const up = 9.81 / b.rho * f;
        fy += up;
        // torque of the push of the water: r x (0, up, 0)
        V3.x += -V1.z * up;
        V3.z += V1.x * up;
      }
      // the water inside pulls down where it has run to
      V1.copy(b.heavy).applyQuaternion(b.q);
      const pull = 9.81 * sstep(0, b.flood * 0.8, b.t) * 0.55;
      V3.x += V1.z * pull;
      V3.z += -V1.x * pull;
      b.v.y += fy * h;
      b.w.addScaledVector(V3, h / I);
      const dv = Math.exp(-(0.05 + 0.75 * wet) * h), dw = Math.exp(-(0.10 + 0.95 * wet) * h);
      b.v.multiplyScalar(dv);
      b.v.y *= Math.exp(-0.55 * wet * h);
      b.w.multiplyScalar(dw);
      b.p.addScaledVector(b.v, h);
      const l = b.w.length();
      if (l > 1e-5) b.q.premultiply(Q1.setFromAxisAngle(V1.copy(b.w).multiplyScalar(1 / l), l * h)).normalize();
      b.under = wet;
    }
    return b;
  }

  // ================================================================ water thrown up, fire on the water, light on the water
  const stirs = [], lights = [], oil = [];
  /** white water that lasts a while */
  const stir = (x, z, r, k = 1, life = 6, grow = 4) => {
    stirs.push({ x, z, r, k, life, grow, t: 0 });
    if (stirs.length > 9) stirs.shift();
  };
  /** a short light over (or under) the sea */
  const light = (p, size, c, power, life) => {
    lights.push({ p: p.clone(), size, c, power, life, t: 0 });
    if (lights.length > 5) lights.shift();
  };
  /** a column of water: k = 1 a mine, 5 the end of the dock */
  function column(x, z, k = 1, { fire = 0, warm = 1, high = 1 } = {}) {
    const s = Math.sqrt(k), y = SEA + swell.at(x, z), n = Math.round(15 * s * many());
    for (let i = 0; i < n; i++) {
      // slim and tall: the fastest water in the middle
      const a = R() * TAU, u = i / n, d = (1 - u) * 3.4 * s, up = (0.30 + 0.70 * u + 0.12 * R()) * 38 * Math.sqrt(s) * high;
      fx.blow(x + Math.cos(a) * d, y + R() * 4 * s, z + Math.sin(a) * d, Math.cos(a) * (1.2 + R() * 3) * s, up, Math.sin(a) * (1.2 + R() * 3) * s, (2.6 + R() * 2.2 - 1.2 * u) * s, (4.6 - 1.8 * u) * s, 1.5 + R() * 0.8 + s * 0.45 + 0.5 * high * u, SPRAY, { fall: 12, drag: 0.42, alpha: 0.86, heat: -0.42 });
    }
    // the skirt that runs out flat over the sea
    for (let i = 0; i < Math.round(9 * s * many()); i++) {
      const a = R() * TAU, v = (9 + R() * 9) * s;
      fx.blow(x + Math.cos(a) * 4 * s, y + 1.5, z + Math.sin(a) * 4 * s, Math.cos(a) * v, 3 + R() * 4, Math.sin(a) * v, 2.4 * s, 5.2 * s, 1.9 + R() * 0.8, SPRAY, { fall: 5, drag: 1.1, alpha: 0.7, heat: -0.7 });
    }
    for (let i = 0; i < 46 * s * many(); i++) {
      const a = R() * TAU, v = (4 + R() * 17) * s;
      fx.spark(x, y + 2, z, Math.cos(a) * v, (18 + R() * 30) * Math.sqrt(s), Math.sin(a) * v, 1.7 + R() * 1.9, 0.12 + 0.16 * R() * s, 2);
    }
    if (fire) {
      V1.set(x, y + 3 * s, z);
      fx.burst(V1, V2.set(0, 12, 0), { n: 70 * fire, speed: 40 * s, size: 0.13 * s, fire: Math.round(10 * fire), scale: 1.7 * s, dark: Math.round(5 * fire) });
      fx.flash(x, y + 6 * s, z, 85 + 70 * s, [10 * warm, 4.8 * warm, 1.6 * warm], 0.05 * s);
      light(V2.set(x, y + 9 * s, z), 9 * s, [9, 3.9, 1.1], 2.2, 0.75);
    }
    stir(x, z, 9 * s, 1, 7 + 2 * s, 5 * s);
  }
  /** burning oil: a patch that drifts and dies */
  const burn = (x, z, r, life) => oil.push({ x, z, r, life, t: 0, next: 0 });
  function step(w) {
    for (let i = stirs.length - 1; i >= 0; i--) if ((stirs[i].t += w) > stirs[i].life) stirs.splice(i, 1);
    for (let i = lights.length - 1; i >= 0; i--) if ((lights[i].t += Math.max(w, 0.004)) > lights[i].life) lights.splice(i, 1);
    for (let i = oil.length - 1; i >= 0; i--) {
      const o = oil[i];
      if ((o.t += w) > o.life) {
        oil.splice(i, 1);
        continue;
      }
      if (w <= 0 || (o.next -= w) > 0) continue;
      o.next = 0.14;
      const k = 1 - o.t / o.life, a = R() * TAU, d = Math.sqrt(R()) * o.r, x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d;
      fx.blow(x, SEA + swell.at(x, z) + 0.6, z, 1.5, 3 + R() * 3, 0, (1.5 + R() * 1.6) * (0.5 + k), 3.4, 1.3 + R() * 0.7, SOOT, { heat: 1.9 * k + 0.3, rise: 8, drag: 0.8, alpha: 0.85 * sstep(0.04, 0.45, k) });
    }
  }
  /** hands foam and light to the sea; once a picture */
  function show() {
    for (const s of stirs) sea.wake(s.x, s.z, s.r + s.grow * s.t * (1 - 0.35 * s.t / s.life), s.k * sstep(1, 0.35, s.t / s.life));
    for (const l of lights) {
      const k = 1 - l.t / l.life;
      sea.lamp(l.p, l.size, l.c[0] * k, l.c[1] * k, l.c[2] * k, l.power);
    }
    for (const o of oil) {
      const k = (1 - o.t / o.life) * (0.75 + 0.25 * Math.sin(place.swell.t * 9 + o.x));
      sea.lamp(V1.set(o.x, SEA + swell.at(o.x, o.z) + 3, o.z), 2.4 + o.r * 0.25, 3.4 * k, 1.15 * k, 0.24 * k, 1);
    }
  }

  // ================================================================ chains: a ribbon of links between two points, hanging into the sea
  /** list: [{ from: Vector3 (live), to: Vector3 (live), sag }] */
  function chains(list, thick = 0.30) {
    const N = 16, n = list.length, P = new Float32Array(n * N * 2 * 3), T = new Float32Array(n * N * 2 * 3), S = new Float32Array(n * N * 2 * 2), I = [];
    for (let r = 0; r < n; r++) for (let i = 0; i < N; i++) {
      const k = (r * N + i) * 2;
      S.set([-1, i / (N - 1), 1, i / (N - 1)], k * 2);
      if (i < N - 1) I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    const g = own.keep(new THREE.BufferGeometry()), aP = new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage), aT = new THREE.BufferAttribute(T, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', aP);
    g.setAttribute('aT', aT);
    g.setAttribute('aS', new THREE.BufferAttribute(S, 2));
    g.setIndex(I);
    const mesh = own.add(new THREE.Mesh(g, own.shader({
      side: THREE.DoubleSide, uniforms: { uThick: { value: thick } }, vertexShader: `
    uniform float uThick; in vec3 aT; in vec2 aS; out vec3 vP, vT; out vec2 vS;
    void main() {
      vec3 v = position - uCam; float D = length(v), w = max(uThick, 1.2 * D * uPix); vT = normalize(aT + 1e-5); vec3 s = normalize(cross(vT, v));
      vP = position + s * aS.x * w; vS = vec2(aS.x, dot(position, vT)); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: /* glsl */`
    in vec3 vP, vT; in vec2 vS;
    void main() {   // links seen from the side and from the edge in turn
      vec3 V = normalize(uCam - vP), s = normalize(cross(vT, V)); float px = length(uCam - vP) * uPix, l = fract(vS.y / 1.7) * 2., k = step(1., l), u = abs(fract(l) - .5) * 2.;
      float hole = (1. - k) * smoothstep(.62, .50, max(abs(vS.x) * 1.25, u * .95)), slim = k * step(.42, abs(vS.x)); if (max(hole, slim) > .5 && px < .22) discard;
      vec3 N = normalize(V * sqrt(max(1. - vS.x * vS.x, 0.)) + s * vS.x); float nl = max(dot(N, uSun), 0.);
      o = vec4(haze(vec3(.050, .040, .034) * (uSunCol * nl + uAmbSky * (1.3 + .6 * N.y)) + uSunCol * pow(max(dot(N, normalize(V + uSun)), 0.), 24.) * .30 + uGlow * pow(1. - abs(dot(N, V)), 3.) * .25 + bang(vP, N) * .06, vP), 1.);
    }
  `
    })), 1);
    return { list, mesh, step() {
      list.forEach((c, r) => {
        for (let i = 0; i < N; i++) {
          const t = i / (N - 1), k = (r * N + i) * 6, sag = (c.sag ?? 5) * 4 * t * (1 - t);
          V1.lerpVectors(c.from, c.to, t);
          const y = c.gone ? -9000 : V1.y - sag;
          P[k] = P[k + 3] = V1.x;
          P[k + 1] = P[k + 4] = y;
          P[k + 2] = P[k + 5] = V1.z;
          V2.subVectors(c.to, c.from);
          V2.y -= (c.sag ?? 5) * 4 * (1 - 2 * t);
          for (let e = 0; e < 2; e++) {
            T[k + e * 3] = V2.x;
            T[k + e * 3 + 1] = V2.y;
            T[k + e * 3 + 2] = V2.z;
          }
        }
      });
      aP.needsUpdate = aT.needsUpdate = true;
    } };
  }

  /** a lamp that also lies on the water. pull: how far it is drawn in front of what carries it */
  const lamp = (p, size, r, g, b, { power = 1, pull = 2, wet = 1 } = {}) => {
    if (p.y > SEA + swell.at(p.x, p.z) - 0.4) fx.lamp(p, size, r, g, b, pull);
    if (wet) sea.lamp(p, size * 0.5, r, g, b, power * wet);
  };
  return { float, settle, wreck, sink, column, burn, stir, light, step, show, chains, lamp, clear() {
    stirs.length = lights.length = oil.length = 0;
  } };
}
