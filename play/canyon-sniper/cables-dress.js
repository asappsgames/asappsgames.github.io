// c11: what makes the lines live. Nothing here can be hit and nothing here changes where a target is.
// banners: swallowtails that stream behind the cars and from the towers. crew: tin people on the platforms; they work, they jump when it bangs, and who loses the ground under
// his feet opens a parasol, sails down, turns it over on the clouds and sits in it. Models: crew, hand, parasol, rod in needles/cars.bin.
import * as THREE from 'three';
import { TAU, clamp, damp, rng, sstep } from './core.js';

const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), S1 = new THREE.Vector3(), YAX = new THREE.Vector3(0, 1, 0), XAX = new THREE.Vector3(1, 0, 0), ZAX = new THREE.Vector3(0, 0, 1);

/** long flags. put(p: where it is made fast, d: which way it streams (length 1), len, wide, look: 0 sun on red, 1 stripes) every frame, then done() */
export function createBanners(own, cap = 28) {
  const base = new THREE.PlaneGeometry(1, 1, 14, 2), g = own.keep(new THREE.InstancedBufferGeometry());
  g.setIndex(base.index.clone()); g.setAttribute('position', base.attributes.position.clone()); base.dispose();
  const A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), C = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2);
  for (const [n, a] of [['aA', A], ['aB', B], ['aC', C]]) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); }
  const mesh = own.add(new THREE.Mesh(g, own.shader({
    side: THREE.DoubleSide, vertexShader: `
    in vec4 aA, aB; in vec2 aC; out vec3 vP, vN; out vec3 vQ;
    void main() {   // aA: where, how long; aB: which way, how wide; aC: which look, seed
      float u = position.x + .5, t = uTime * 5.2 + aC.y * 31., w = u * smoothstep(0., .35, u); vec3 d = normalize(aB.xyz), s = normalize(cross(d, vec3(0., 1., 0.)) + 1e-4), y = cross(s, d);
      float a = sin(t - u * 7.5) * .075 + sin(t * .61 - u * 4.1) * .050, da = cos(t - u * 7.5) * -.56 + cos(t * .61 - u * 4.1) * -.20;
      vP = aA.xyz + d * u * aA.w + y * position.y * aB.w * (1. - .22 * u) + s * a * w * aA.w + vec3(0., -1., 0.) * u * u * aA.w * (.10 + .05 * sin(t * .4 + aC.y * 9.)); vN = normalize(s - d * da * w); vQ = vec3(u, position.y * 2., aC.x);
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }`, fragmentShader: `
    in vec3 vP, vN, vQ;
    void main() {
      float u = vQ.x, h = abs(vQ.y), px = distance(uCam, vP) * uPix; if (u > .80 && h < (u - .80) / .20 * .92) discard;
      vec3 red = vec3(.64, .022, .012), gold = vec3(.95, .55, .11), ivory = vec3(.93, .84, .68), alb = red; float r = length(vec2((u - .27) * 3.4, vQ.y)), an = atan(vQ.y, (u - .27) * 3.4), e = .03 + px * .5;
      if (vQ.z < .5) { alb = mix(alb, ivory, smoothstep(.40 + e, .40 - e, r)); alb = mix(alb, gold, smoothstep(.12, .0, abs(r - .56) - .05) * step(.2, sin(an * 8.)) * .9); } else alb = mix(red, ivory, smoothstep(.02 + e * .3, -.02, abs(abs(u - .45) - .22) - .06));
      alb = mix(alb, gold, max(smoothstep(.78 - e, .78 + e, h), smoothstep(.04, .03, u)));
      vec3 N = normalize(vN), V = normalize(uCam - vP); if (dot(N, V) < 0.) N = -N; float sh = sunAt(vP, N, 1.), nl = dot(N, uSun);
      o = vec4(haze(alb * (uSunCol * sh * (max(nl, 0.) * .7 + .42 * pow(max(dot(-V, uSun), 0.), 2.) + .10) + uAmbSky * (.95 + .4 * N.y) + uBounce * .42 + .14 + bang(vP, N)), vP), 1.);
    }`
  }), 1));
  mesh.frustumCulled = false;
  let n = 0, seed = 0;
  return { mesh, put(p, d, len, wide, look = 0, s = n * 0.37) { if (n >= cap) return; A.array.set([p.x, p.y, p.z, len], n * 4); B.array.set([d.x, d.y, d.z, wide], n * 4); C.array.set([look, s % 1], n++ * 2); }, done() { g.instanceCount = n; mesh.visible = n > 0; A.needsUpdate = B.needsUpdate = C.needsUpdate = true; n = 0; } };
}

/** who works on the platforms. homes: { n: { base (Vector3), q } }; list: [{ n (which home), at: [x, z] on its platform, yaw, job: 'crank' | 'look' | 'walk' | 'oil' | 'fish', k: size }] */
export function createCrew(G, own, pack, mat, homes, list) {
  const { S, core } = G, { cam } = core, sea = G.place.sea, R = rng(17), CAP = list.length, set = (name, cap = CAP) => {
    const near = pack.geo[name], far = pack.geo[name + '_far'], m = new THREE.InstancedMesh(near, mat, cap);
    own.keep(m); m.frustumCulled = false; m.count = 0; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.matrixAutoUpdate = false; m.userData = { near, far };
    m.onBeforeRender = () => { const u = mat.uniforms; u.uQ.value.copy(m.geometry.userData.q); u.uUs.value = m.geometry.userData.us; u.uSand.value = 0.03; u.uSeed.value = 0.3; u.uHeat.value = 1; u.uFlash.value = 0; mat.uniformsNeedUpdate = true; };
    own.group.add(m);
    return m;
  }, M = { crew: set('crew'), hand: set('hand'), parasol: set('parasol'), rod: set('rod', 4) }, n = { crew: 0, hand: 0, parasol: 0, rod: 0 };
  const people = list.map((o, i) => ({ k: 1.7, yaw: 0, ...o, i, t: i * 1.7, state: '', p: new THREE.Vector3(), v: new THREE.Vector3(), up: 0, face: 0, wet: 0 }));
  let alarm = 9;
  const add = (kind, m) => { if (n[kind] < M[kind].instanceMatrix.count) m.toArray(M[kind].instanceMatrix.array, 16 * n[kind]++); };
  /** one of them: p feet, q how the ground lies, yaw, lean (forwards), arm: how far it is up, radians */
  function draw(o, p, q, yaw, lean, arm, side = 0) {
    Q1.setFromAxisAngle(YAX, yaw); if (q) Q1.premultiply(q); if (lean || side) Q1.multiply(Q2.setFromAxisAngle(XAX, lean)).multiply(Q2.setFromAxisAngle(ZAX, side));
    M1.compose(p, Q1, S1.setScalar(o.k)); add('crew', M1);
    M2.makeRotationX(-arm); M2.setPosition(0.52, 1.16, 0); M2.premultiply(M1); return M2;
  }
  return {
    people, reset() { for (const o of people) { o.state = ''; o.out = false; } alarm = 9; }, /** something has been hit */ bang() { alarm = 0; },
    /** the ground goes: everybody of this home jumps */
    leave(home) { for (const o of people) if (o.n === home && !o.state) { o.state = 'air'; o.low = 0; o.up = 0; o.t = 0; const a = o.i * 2.4; o.v.set(Math.cos(a) * 9 + 3, 9 + 3 * R(), 9 + 6 * R()); } },
    /** for the last picture: so many of them sit in their parasols on the clouds, there */
    afloat(places) { people.filter((o) => o.n !== 'ark').slice(-places.length).forEach((o, i) => { const [x, z] = places[i]; o.state = 'sit'; o.out = false; o.wet = 9; o.face = i * 1.3; o.p.set(x, sea.at(x, z) + 1, z); o.low = -5; }); },
    step(w) {
      alarm += w;
      n.crew = n.hand = n.parasol = n.rod = 0;
      for (const o of people) {
        o.t += w;
        if (o.out) continue;
        const h = homes[o.n], t = o.t;
        if (o.state === 'air' || o.state === 'sit') {
          if (o.state === 'air') {
            // a leap, then the paper opens and he sails
            const open = sstep(0.55, 1.0, t);
            o.v.y = damp(o.v.y, open ? -8 : -40, open ? 2.6 * open : 0.3, w); o.v.x = damp(o.v.x, S.wind * 1.5 + 2 * Math.sin(t * 0.9 + o.i), 0.8, w); o.v.z = damp(o.v.z, 3, 0.6, w);
            o.p.addScaledVector(o.v, w);
            o.face += w * 0.5;
            const m = draw(o, o.p, null, o.face, 0.12 * Math.sin(t * 1.9 + o.i), 3.0 - 0.9 * (1 - open), 0.16 * Math.sin(t * 1.3 + o.i)); add('hand', m);
            M2.multiply(M1.compose(V1.set(0, -0.6, 0), Q1.setFromAxisAngle(XAX, 3.0), S1.set(0.25 + 1.0 * open, 1.05, 0.25 + 1.0 * open))); add('parasol', M2);
            if (o.p.y < sea.at(o.p.x, o.p.z) + 3) { o.state = 'sit'; o.wet = 0; }
          } else {
            // the clouds carry a parasol that lies on its back
            o.wet += w; const y = sea.at(o.p.x, o.p.z) + 5.5 + (o.low || 0) + 0.8 * Math.sin(t * 1.1 + o.i), r = 0.10 * Math.sin(t * 0.9 + o.i);
            o.p.x += S.wind * 0.3 * w; o.p.y = damp(o.p.y, y, 2.5, w); o.face += 0.12 * w;
            add('hand', draw(o, V2.copy(o.p).setY(o.p.y - 0.5 * o.k), null, o.face, r, 2.4 + 0.4 * Math.sin(t * 3.1), r * 0.7));
            M1.compose(V2.copy(o.p).setY(o.p.y + 1.62 * o.k), Q1.setFromAxisAngle(XAX, Math.PI + r), S1.setScalar(o.k * 1.05)); add('parasol', M1);
          }
          continue;
        }
        if (!h || h.gone) continue;
        const scare = sstep(2.6, 0.4, alarm) * sstep(0, 0.1 + 0.06 * (o.i % 4), alarm), hop = scare * Math.abs(Math.sin(t * 9 + o.i)) * 0.9;
        let [x, z] = o.at, yaw = o.yaw, lean = 0, arm = 0.35, y = 0;
        if (o.job === 'crank') { arm = t * 4.2; lean = 0.16 + 0.14 * Math.sin(t * 4.2); }
        else if (o.job === 'oil') { lean = 0.42 + 0.10 * Math.sin(t * 2.2); arm = 1.5 + 0.3 * Math.sin(t * 2.2 + 1); }
        else if (o.job === 'look') { yaw += 0.7 * Math.sin(t * 0.37 + o.i); arm = 2.5 + 0.25 * Math.sin(t * 1.9); }
        else if (o.job === 'walk') { const u = Math.sin(t * 0.22 + o.i), a = o.yaw + u * 0.85, r = Math.hypot(x, z); x = Math.sin(a) * r; z = Math.cos(a) * r; yaw = a + (Math.cos(t * 0.22 + o.i) > 0 ? 1 : -1) * Math.PI / 2; y = 0.16 * Math.abs(Math.sin(t * 5)) * clamp(Math.abs(Math.cos(t * 0.22 + o.i)) * 4, 0, 1); arm = 0.4 + 0.5 * Math.sin(t * 5); }
        else if (o.job === 'fish') { lean = 0.10 + 0.05 * Math.sin(t * 0.8); arm = 1.35 + 0.06 * Math.sin(t * 1.7) + 0.25 * Math.max(0, Math.sin(t * 0.7) - 0.93) * 14 * Math.sin(t * 20) * 0.2; }
        V1.set(x, (o.y || 0) + y + hop, z).applyQuaternion(h.q).add(h.base);
        o.p.copy(V1);
        const m = draw(o, V1, h.q, yaw, lean * (1 - scare), arm * (1 - scare) + scare * (2.8 + 0.4 * Math.sin(t * 17 + o.i)));
        if (o.job === 'fish') add('rod', M1.copy(m).multiply(M2.compose(V1.set(0, -0.6, 0), Q1.setFromAxisAngle(XAX, 1.35), S1.setScalar(1.0)))); else add('hand', m);
      }
    },
    /** once a picture. glass: half angle of the scope */
    look(glass) { for (const k in M) { const m = M[k]; m.count = n[k]; m.visible = n[k] > 0; m.geometry = glass || S.cam !== 'eye' ? m.userData.near : m.userData.far; m.instanceMatrix.needsUpdate = true; } },
  };
}
