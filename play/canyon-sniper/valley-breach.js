// c15 is lost: the great dam gives way. A piece of the wall is gone (its triangles are left out of the list), blocks fly into the gorge, and behind them comes the lake.
// start() breaks it, step(w) goes on with it, stop() puts everything back. The camera stands in the gorge behind the dam: mission-dam.js (lostShot).
import * as THREE from 'three';
import { TAU, clamp, sstep } from './core.js';
import { PREMUL } from './fx.js';

const S0 = -88, Y0 = 440, RX = 27, RY = 31, N = 46, RIMS = 18;      // where the crack is (metres along the wall from its middle, height), half width and height of the hole; blocks, and how many of them stay in the edge
export function createBreach(G, own, { built, lake }) {
  const { fx, core, play, place } = G, R = fx.R, K = built.dam, V = new THREE.Vector3(), E = new THREE.Euler(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), S = new THREE.Vector3(), th = S0 / K.rad, at = (arc, y, d, out = new THREE.Vector3()) => { const a = arc / K.rad; return out.set(Math.sin(a) * (K.rad + d), y, K.cz + Math.cos(a) * (K.rad + d)); };
  /** the edge is ragged: how far it reaches in this direction */
  const rim = (a) => 1 + 0.15 * Math.sin(3 * a + 1) + 0.10 * Math.sin(7 * a + 2.4), into = new THREE.Vector3(-Math.sin(th), 0, -Math.cos(th)), mouth = at(S0, Y0, -38), st = { on: false, t: 0 };

  // ================================================================ the hole
  const whole = new Map();
  function hole(yes) {
    for (const n of ['dam0', 'dam1']) {
      const m = built.parts[n];
      if (!yes) { const g = whole.get(m); if (g) { const b = m.geometry; m.geometry = g; whole.delete(m); b.attributes = {}; b.dispose(); } continue; }      // the attributes belong to the whole wall: only the list goes
      if (whole.has(m)) continue;
      const g = m.geometry, p = g.attributes.position, q = g.userData.q, I = g.index.array, keep = new I.constructor(I.length), arc = new Float32Array(p.count), high = new Float32Array(p.count); let k = 0;
      for (let i = 0; i < p.count; i++) { arc[i] = Math.atan2(p.getX(i) * q.w + q.x, p.getZ(i) * q.w + q.z - K.cz) * K.rad - S0; high[i] = p.getY(i) * q.w + q.y - Y0; }
      for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2], x = (arc[a] + arc[b] + arc[c]) / 3 / RX, y = (high[a] + high[b] + high[c]) / 3 / RY; if (Math.hypot(x, y) < rim(Math.atan2(y, x))) continue; keep[k++] = a; keep[k++] = b; keep[k++] = c; }
      const b = new THREE.BufferGeometry(); Object.assign(b, { boundingSphere: g.boundingSphere, boundingBox: g.boundingBox, userData: { ...g.userData, sector: null }, name: g.name }); for (const a in g.attributes) b.setAttribute(a, g.attributes[a]); b.setIndex(new THREE.BufferAttribute(keep.slice(0, k), 1)); whole.set(m, g); m.geometry = b;
    }
  }

  // ================================================================ blocks
  const stone = own.shader({ vertexShader: 'out vec3 vP, vL; void main() { vL = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)) + instanceMatrix[0].xyz; vec4 w = instanceMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `
    in vec3 vP, vL;
    void main() { vec3 N = normalize(cross(dFdx(vP), dFdy(vP))), V = normalize(uCam - vP); if (dot(N, V) < 0.) N = -N; float a = texture(uNoise, vL.xy / 7. + vL.z / 11.).r, b = texture(uNoise, vL.yz / 2.3 + vL.x / 5.).r; vec3 alb = vec3(.36, .35, .33) * (.45 + .6 * a + .5 * b); float w = pow(1. - max(dot(N, V), 0.), 4.);
      o = vec4(haze(alb * (uSunCol * max(dot(N, uSun), 0.) * cloudShade(vP) + uAmbSky * (.75 + .55 * N.y) + uBounce * .3 + bang(vP, N)) + skyGrad(reflect(-V, N)) * w * .35, vP), 1.); }` });
  const chunk = own.keep(new THREE.BoxGeometry(1, 1, 1, 3, 3, 3)); { const p = chunk.attributes.position, h = (x, k) => { const v = Math.sin(x * 127.1 + k * 311.7) * 43758.5; return v - Math.floor(v) - 0.5; }; for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const k = Math.round(V.x * 6) * 7 + Math.round(V.y * 6) * 49 + Math.round(V.z * 6), corner = Math.abs(V.x) + Math.abs(V.y) + Math.abs(V.z) > 1.2 ? 0.80 : 1; p.setXYZ(i, V.x * corner + 0.17 * h(k, 1), V.y * corner + 0.17 * h(k, 2), V.z * corner + 0.17 * h(k, 3)); } }
  const mesh = own.keep(new THREE.InstancedMesh(chunk, stone, N)); mesh.frustumCulled = false; mesh.visible = false; own.add(mesh);
  const blocks = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), s: new THREE.Vector3(), a: new THREE.Vector3(), w: new THREE.Vector3(), free: false }));
  function scatter() {
    blocks.forEach((b, i) => {
      const edge = i < RIMS, a = edge ? (i + R() * 0.6) / RIMS * TAU : R() * TAU, r = edge ? rim(a) * 1.02 : Math.sqrt(R()) * 0.86, x = Math.cos(a) * r * RX, y = Math.sin(a) * r * RY; b.free = !edge;
      at(S0 + x, Y0 + y, edge ? -10 - R() * 26 : -30 - R() * 10, b.p); b.s.set(5 + R() * 7, 4 + R() * 5, edge ? 12 + R() * 16 : 4 + R() * 6); b.a.set(R() * 0.5, th + (R() - 0.5) * 0.4, R() * 0.6);
      const v = 34 + R() * 52; b.v.copy(into).multiplyScalar(v).add(V.set((R() - 0.5) * 30, 8 + R() * 26 + y * 0.25, (R() - 0.5) * 12)); b.w.set((R() - 0.5) * 3, (R() - 0.5) * 2, (R() - 0.5) * 3);
    });
  }

  // ================================================================ the lake, let loose: a tongue of water that grows with the seconds
  const NU = 56, NS = 60, P = [], I = []; for (let i = 0; i <= NS; i++) for (let j = 0; j <= NU; j++) { P.push(j / NU, i / NS, 0); if (i < NS && j < NU) { const a = i * (NU + 1) + j; I.push(a, a + NU + 1, a + 1, a + 1, a + NU + 1, a + NU + 2); } }
  const g = own.keep(new THREE.BufferGeometry()), uT = { value: 0 }, uRun = { value: new THREE.Vector2(135, 3) }, uFrom = { value: at(S0, Y0 - 4, -20) }, uInto = { value: into }; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const tongue = own.add(new THREE.Mesh(g, own.shader({ ...PREMUL, side: THREE.DoubleSide, uniforms: { uT, uRun, uFrom, uInto }, vertexShader: /* glsl */`
    uniform float uT; uniform vec2 uRun; uniform vec3 uFrom, uInto; out vec3 vP, vN; out vec2 vU; out vec3 vQ;
    void main() {
      float t = position.y * min(uT, uRun.y), a = position.x * 6.2832, young = max(uT - t, 0.); vec3 side = vec3(-uInto.z, 0., uInto.x), up = vec3(0., 1., 0.), c = uFrom + uInto * (uRun.x * t - .0625 * uRun.x * t * t) - vec3(0., 4.9 * t * t, 0.);
      float n = textureLod(uNoise, vec2(position.x * 1., t * .5 - uT * .42), 3.).r, m = textureLod(uNoise, vec2(position.x * 3. + .3, t * 1.3 - uT * 1.1), 2.).r, r = (.82 + .30 * smoothstep(0., .3, uT)) * (1. + (n - .5) * .85 * min(t * 2., 1.) + (m - .5) * .45 * min(t * 2., 1.)); vec2 e = vec2(cos(a), sin(a));
      if (uRun.y < 4.) {      // the wave: a body with a blunt nose
        float cap = clamp((t - min(uT, uRun.y) + .34) / .34, 0., 1.); r *= sqrt(max(1. - cap * cap, 0.));
        vP = c + (side * e.x * ${RX.toFixed(1)} * (1. + .62 * min(t, 2.)) + up * e.y * (e.y < 0. ? ${RY.toFixed(1)} * (1. + .9 * min(t, 1.)) : ${RY.toFixed(1)} * (1. - .16 * t))) * r; vN = normalize(side * e.x + up * e.y + uInto * (n - .5 + 1.4 * cap));
      } else {                // later: it pours over the broken edge and falls like a curtain
        vec3 d = normalize(uInto * uRun.x * (1. - .125 * t) - up * 9.8 * t), o_ = normalize(cross(side, d)); if (o_.y < 0.) o_ = -o_; float thick = mix(${RY.toFixed(1)} * .62, 6. + 2.4 * t, smoothstep(0., 1.3, t));
        vP = c - up * ${RY.toFixed(1)} * .30 * (1. - smoothstep(0., 1.3, t)) + side * e.x * ${RX.toFixed(1)} * (.93 + .10 * t + (n - .5) * .22 * min(t, 1.5)) + o_ * e.y * thick * (1. + (m - .5) * .7 * min(t, 1.)); vN = normalize(side * e.x * .6 + o_ * e.y + d * (m - .5) * .5);
      }
      vU = vec2(position.x, t); vQ = vec3(dot(vP - c, side) / 60., (vP.y - c.y) / 60., uRun.y < 4. ? smoothstep(.42, .16, min(uT, uRun.y) - t) : 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }`, fragmentShader: /* glsl */`
    uniform float uT; uniform vec2 uRun; in vec3 vP, vN; in vec2 vU; in vec3 vQ;
    void main() {
      vec3 V = normalize(uCam - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N; float run = uT * 1.5, slow = uRun.y > 4. ? .22 : 1., a = texture(uNoise, vec2(vU.x * 2., (vU.y * .45 - run * .42) * slow)).r, b = texture(uNoise, vec2(vU.x * 6., (vU.y * 1.1 - run * .95) * slow)).r, c = texture(uNoise, vec2(vU.x * 15., (vU.y * 2.3 - run * 1.9) * slow)).r; if (vQ.z > .01) { vec2 q = vQ.xy * (1. - .25 * uT); a = mix(a, texture(uNoise, q * .9 + uT * .11).r, vQ.z); b = mix(b, texture(uNoise, q * 2.3 - uT * vec2(.23, .31) + a * .25).r, vQ.z); c = mix(c, texture(uNoise, q * 6.1 + uT * vec2(.4, -.5) + b * .3).r, vQ.z); } float f = a * .42 + b * .34 + c * .24;
      float end = min(uT, uRun.y), front = uRun.y < 4. ? smoothstep(end + .06, end - .06, vU.y + (a - .5) * .16) : smoothstep(end, end - 1.2, vU.y + (a - .5) * 1.2), graze = smoothstep(.02, .30, abs(dot(normalize(vN), V))), k = front * smoothstep(.10, .34, f + .30 * front - (uRun.y < 4. ? 0. : .07 * vU.y) - .24 * (1. - graze)); if (k < .01) discard;
      float foam = smoothstep(.40, .66, f + .13 * min(vU.y, 1.) + .2 * (1. - front)); vec3 deep = vec3(.030, .115, .120) * (uAmbSky * 2.4 + uBounce) + vec3(.02, .10, .09) * pow(1. - max(dot(N, V), 0.), 2.), white = vec3(.80, .87, .88) * (uAmbSky * (.85 + .65 * N.y) + uBounce * .35 + uSunCol * .16 * (.4 + .6 * max(dot(N, uSun), 0.))) * (.30 + 1.05 * c + .35 * a);
      o = vec4(haze(mix(deep, white, foam), vP) * k, k);
    }` })), 6);
  tongue.frustumCulled = false; tongue.visible = false;

  const WHITE = [1.0, 1.08, 1.10], GREY = [0.34, 0.335, 0.32];
  return {
    st, mouth, into, at,
    /** it breaks */
    start() {
      if (st.on) return; st.on = true; st.t = 0; hole(true); scatter(); mesh.visible = tongue.visible = true; lake.to(392, 9); lake.flow(built.on(-11, 440).x, built.on(-11, 440).z + 6, 1.6, 0);
      for (let i = 0; i < 14 * core.tier.many + 5; i++) { const a = R() * TAU, r = rim(a) * (0.7 + 0.4 * R()); at(S0 + Math.cos(a) * r * RX, Y0 + Math.sin(a) * r * RY, -40, V); fx.blow(V.x, V.y, V.z, into.x * (30 + R() * 30) + (R() - 0.5) * 24, Math.sin(a) * 16 + R() * 8, into.z * (30 + R() * 30), 4, 11, 0.7 + R() * 0.4, GREY, { alpha: 0.5, drag: 0.6, fall: 3 }); }
      fx.debris([3, 3, 2], 30, V.copy(mouth), S.copy(into).multiplyScalar(40).setY(10), 34, 3.2, 8);
    },
    step(w) {
      if (!st.on) return; const t = st.t += w; uT.value = t;
      blocks.forEach((b, i) => { if (b.free) { b.v.y -= 9.81 * w; b.p.addScaledVector(b.v, w); b.a.addScaledVector(b.w, w); } M.compose(b.p, Q.setFromEuler(E.set(b.a.x, b.a.y, b.a.z)), b.s); mesh.setMatrixAt(i, M); }); mesh.instanceMatrix.needsUpdate = true;
      // spray: at its front, and along its back
      const T = Math.min(t, 2.4), front = 135 * T - 8.4 * T * T, many = w * (st.far ? 60 : 70) * core.tier.many * (t < 3 ? 1 : 0.55); for (let i = R() < many % 1 ? Math.ceil(many) : Math.floor(many); i > 0; i--) { const u = R() < 0.55 && t < 2.6 ? 0.8 + R() * 0.25 : R(), s = u * T, d = 135 * s - 8.4 * s * s, x = (R() - 0.5) * 2 * RX * (1 + 0.62 * s), y = (R() * 0.9 + 0.1) * RY * (1 - 0.16 * s); V.copy(uFrom.value).addScaledVector(into, d); if (st.far) { const q = 3.4 + R() * 1.6, e = uRun.value.x * (q - 0.0625 * q * q); V.copy(uFrom.value).addScaledVector(into, e); fx.blow(V.x - into.z * x, V.y - 4.9 * q * q + (R() - 0.3) * 40, V.z + into.x * x, into.x * 34 + (R() - 0.5) * 12, -20 + R() * 24, into.z * 34, 9, 34, 2.4 + R() * 1.4, WHITE, { alpha: 0.28, drag: 0.4, fall: 1 }); continue; } fx.blow(V.x - into.z * x, V.y - 4.9 * s * s + y, V.z + into.x * x, into.x * 74 + (R() - 0.5) * 22, 4 + R() * 20, into.z * 74, 1.6 + 1.4 * s, 5.5 + 5 * s, 0.7 + R() * 0.6, WHITE, { alpha: 0.42, drag: 0.35, fall: 9 }); if (R() < 0.5) fx.spark(V.x - into.z * x, V.y - 4.9 * s * s + y, V.z + into.x * x, into.x * 88 + (R() - 0.5) * 40, 6 + R() * 26, into.z * 88, 0.7 + R() * 0.6, 0.35, 2); }
      return front;
    },
    /** a moment later: it has found its way and pours */
    pours() { if (st.far) return; st.far = true; st.t = 9; uRun.value.set(36, 5.4); blocks.forEach((b) => { if (b.free) b.p.y = -500; }); fx.clear(); },
    stop() { if (!st.on) return; st.on = st.far = false; uRun.value.set(135, 3); hole(false); mesh.visible = tongue.visible = false; lake.flow(0, -850, 0); },
  };
}
