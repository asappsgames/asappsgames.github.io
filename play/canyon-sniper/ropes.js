// Steel cables: mooring lines, tow, crane. Each is a chain of points with weight; while both ends hold it hangs between them, when one end is cut it whips away.
import * as THREE from 'three';
import { clamp } from './core.js';

/** list: [{ from: Vector3 (live), to: Vector3 (live), slack: 1.02, thick: 0.3 }]. Returns { ropes, step(w), cut(i, end), reset() } */
export function createRopes(own, list, { links = 26 } = {}) {
  const n = list.length, L = links + 1, V = new THREE.Vector3();
  const P = new Float32Array(n * L * 2 * 3), T = new Float32Array(n * L * 2 * 3), S = new Float32Array(n * L * 2 * 2), I = [];
  const geo = own.keep(new THREE.BufferGeometry());
  for (let r = 0; r < n; r++) for (let i = 0; i < L; i++) {
    const k = (r * L + i) * 2;
    S.set([-1, list[r].thick, 1, list[r].thick], k * 2);
    if (i < links) I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  const aP = new THREE.BufferAttribute(P, 3), aT = new THREE.BufferAttribute(T, 3);
  aP.setUsage(THREE.DynamicDrawUsage);
  aT.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aP);
  geo.setAttribute('aT', aT);
  geo.setAttribute('aS', new THREE.BufferAttribute(S, 2));
  geo.setIndex(I);
  const mesh = own.add(new THREE.Mesh(geo, own.shader({
    side: THREE.DoubleSide, vertexShader: `
    in vec3 aT; in vec2 aS; out vec3 vP, vT;
    out float vS;
    void main() {
      vec3 v = position - uCam; float D = length(v), w = max(aS.y, 1.1 * D * uPix);
      vT = normalize(aT + 1e-5); vec3 s = normalize(cross(vT, v));
      vP = position + s * aS.x * w; vS = aS.x;
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: /* glsl */`
    in vec3 vP, vT; in float vS;
    void main() {   // round and twisted: the light runs along it
      vec3 V = normalize(uCam - vP), s = normalize(cross(vT, V)), N = normalize(V * sqrt(max(1. - vS * vS, 0.)) + s * vS);
      float px = length(uCam - vP) * uPix, twist = mix(1., .72 + .5 * abs(fract(dot(vP, vT) * .8 + vS * .4) - .5), smoothstep(.35, .08, px));
      float nl = max(dot(N, uSun), 0.), sun = nl > 0. ? sunAt(vP, N, 1.) * cloudShade(vP) : 0.;
      vec3 H = normalize(V + uSun);
      o = vec4(haze(vec3(.14, .125, .12) * twist * (uSunCol * nl * sun + uAmbSky * (.7 + .4 * N.y) + uBounce * .12) + uSunCol * pow(max(dot(N, H), 0.), 28.) * .25 * sun, vP), 1.);
    }
  `,
  })), 1);
  const ropes = list.map((d, r) => ({
    ...d, r, cutA: false, cutB: false, len: 0, gone: false, p: Array.from({ length: L }, () => new THREE.Vector3()), q: Array.from({ length: L }, () => new THREE.Vector3())
  }));
  function hang(o) {
    o.len = o.from.distanceTo(o.to) * (o.slack || 1.01) / links;
    o.p.forEach((p, i) => {
      const t = i / links;
      p.lerpVectors(o.from, o.to, t);
      p.y -= 4 * t * (1 - t) * o.from.distanceTo(o.to) * 0.05 * ((o.slack || 1.01) - 1) * 60;
      o.q[i].copy(p);
    });
  }
  function stepOne(o, w) {
    // points with memory of where they were, then the links pulled back to their length
    const h = clamp(w, 0, 1 / 30), k = Math.exp(-0.35 * h);
    for (let i = 0; i < L; i++) {
      const p = o.p[i], q = o.q[i];
      V.copy(p);
      p.x += (p.x - q.x) * k;
      p.y += (p.y - q.y) * k - 9.81 * h * h;
      p.z += (p.z - q.z) * k;
      q.copy(V);
    }
    for (let it = 0; it < 10; it++) {
      if (!o.cutA) o.p[0].copy(o.from);
      if (!o.cutB) o.p[links].copy(o.to);
      for (let i = 0; i < links; i++) {
        const a = o.p[i], b = o.p[i + 1];
        V.subVectors(b, a);
        const d = V.length() || 1e-6, e = (d - o.len) / d;
        if (e < 0) continue;
        const wa = i === 0 && !o.cutA ? 0 : 0.5, wb = i === links - 1 && !o.cutB ? 0 : 0.5, s = 1 / (wa + wb || 1);
        a.addScaledVector(V, e * wa * s);
        b.addScaledVector(V, -e * wb * s);
      }
    }
  }
  function write() {
    for (const o of ropes) for (let i = 0; i < L; i++) {
      const k = (o.r * L + i) * 6, a = o.p[Math.max(0, i - 1)], b = o.p[Math.min(links, i + 1)], p = o.p[i], y = o.gone ? -9000 : p.y;
      P[k] = P[k + 3] = p.x;
      P[k + 1] = P[k + 4] = y;
      P[k + 2] = P[k + 5] = p.z;
      for (let c = 0; c < 2; c++) {
        T[k + c * 3] = b.x - a.x;
        T[k + c * 3 + 1] = b.y - a.y;
        T[k + c * 3 + 2] = b.z - a.z;
      }
    }
    aP.needsUpdate = aT.needsUpdate = true;
  }
  return { ropes, mesh, stepOne, step(w) {
    if (w > 0) for (const o of ropes) if (!o.gone) stepOne(o, w);
    write();
  },
  /** cuts rope i at 'from' or 'to'; kick: how hard the free end jumps away */
  cut(i, end, kick = 1) {
    const o = ropes[i];
    if (end === 'from') o.cutA = true;
    else o.cutB = true;
    const at = end === 'from' ? 0 : links, dir = end === 'from' ? 1 : -1;
    for (let k = 0; k < 9; k++) {
      const j = at + dir * k, p = o.p[j], q = o.q[j], f = (1 - k / 9) * 0.55 * kick;
      V.subVectors(o.p[at + dir * 9], o.p[at]).normalize();
      q.x = p.x - V.x * f + 0.12 * f;
      q.y = p.y - V.y * f - 0.35 * f;
      q.z = p.z - V.z * f;
    }
  },
  reset() {
    for (const o of ropes) {
      o.cutA = o.cutB = o.gone = false;
      hang(o);
    }
    write();
  }, };
}
