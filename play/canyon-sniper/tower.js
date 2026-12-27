// The eye on its pillar of ice, and its beam. In c3 it sleeps in the background, in c4 it looks for the rifle. Models: ice.bin (pillar, floes; gorge/ice.sh), eye.bin (gorge/make_eye.py).
// The machine stands turned so that its own -z looks at the rifle. Angles of head and rings are turns around y, 0 = towards the rifle.
import * as THREE from 'three';
import { RAD, TAU, clamp, damp, sstep } from './core.js';
import { DEPTH_GLSL } from './post.js';
import { PREMUL } from './fx.js';
import { iceBlocks, snowy } from './ice.js';
import { SIGNAL, vivid } from './village-kit.js';

const HALF = 3.3 * RAD, R0 = 15.5, SPAN = 1900;   // half angle of the beam, its radius at the lens, how far it is drawn
const SPEED = [0.25, -0.29, 0.20];   // how fast the three rings turn, radians a second
const STEPS = { low: 5, medium: 8, high: 16 };

export function createTower(G, own, { ice, eye }) {
  const { core, place, metals } = G, { cam, tier, U } = core, { L } = place, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V1 = V(), V2 = V(), V3 = V(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), QU = new THREE.Quaternion(), E1 = new THREE.Euler(), YUP = V(0, 1, 0), ONE = V(1, 1, 1);
  const blocks = iceBlocks(core, own, place, ice.geo.pillar, ice.js.pieces.pillar, ice.geo.pillar_whole), { pieces } = eye.js, id = {};
  pieces.forEach((p, i) => { if (p) id[p.name] = i; });
  const sk = metals.skeleton(own, eye, ['eye', 'eye_far'], pieces, {}), { root } = sk;
  snowy(sk.mat);
  sk.mat.uniforms.uKit = metals.kitWith(SIGNAL);      // red and ivory rings, like a lighthouse
  vivid(sk.mat, 0.16, 0.7);
  sk.mat.uniforms.uSand.value = 0.30;
  const cast = own.shadowOf(sk.caster(eye.geo.eye_far), 'still'), castMoving = own.shadowOf(sk.caster(eye.geo.eye_far));
  castMoving.visible = false;
  const AT = V(place.tower[0], ice.js.top, place.tower[1]), YAW = Math.atan2(-(G.gun.EP.x - AT.x), -(G.gun.EP.z - AT.z));
  root.compose(AT, new THREE.Quaternion().setFromAxisAngle(YUP, YAW), ONE);
  const c = pieces.map((p) => p ? V(...p.c) : V()), HY = eye.js.headY, PIV = V(0, HY, 0), LENS = V(...eye.js.lens), HEART = V(...eye.js.heart), DISH = V(...eye.js.dish), LOCK = eye.js.locks.map((p) => V(...p)), WIN = eye.js.windows.map(([n, w]) => ({ step: TAU / n, half: w / 2 * RAD }));
  const lids = Array.from({ length: 8 }, (_, k) => { const n = id['iris' + k], d = V(...pieces[n].open).normalize(); return { n, d, hinge: d.clone().multiplyScalar(17.4).add(V(0, HY, -19.6)), axis: V().crossVectors(d, V(0, 0, -1)).normalize() }; });

  const st = {
    head: 0, pitch: -6.6 * RAD, power: 0, flare: 1, iris: 0, dish: 0, dishV: 0.12, rings: LOCK.map((_, k) => ({ a: k * 0.9, v: SPEED[k], jam: 0, alive: true })),
    fallen: false, dir: V(0, 0, 1), lens: V(), reach: SPAN, wild: 0
  };

  // ---------------------------------------------------------------- the beam: powder between the lens and the rock, lit from one side
  const uB = { uLen: { value: SPAN }, uSteps: { value: 8 }, uTurn: { value: 0 }, uPow: { value: 0 }, uTint: { value: V(1, 1, 1) } }, cone = (() => {
    const P = [], I = [], n = 28, far = R0 + SPAN * Math.tan(HALF) * 1.12;
    for (const [z, r] of [[0, R0 * 1.15], [SPAN, far]]) for (let i = 0; i < n; i++) P.push(Math.cos(i / n * TAU) * r, Math.sin(i / n * TAU) * r, z);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(i, j, i + n, j, j + n, i + n); if (i > 1) { I.push(0, i - 1, i); I.push(n, n + i, n + i - 1); } }
    const g = own.keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    const m = new THREE.Mesh(g, own.shader({
      ...PREMUL, depthTest: false, side: THREE.BackSide, uniforms: { ...L, ...uB, ...G.post.DEPTH, uM: { value: new THREE.Matrix4() } }, vertexShader: 'uniform mat4 uM; out vec3 vP; void main() { vec4 w = uM * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: DEPTH_GLSL + /* glsl */`
      uniform vec4 uBeamP, uBeamD; uniform float uLen, uSteps, uTurn, uPow; uniform vec3 uTint; in vec3 vP;
      float n1(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main() {
        // where the look enters the cone and where it leaves it. The cone starts behind the lens, so that it is already wide there
        vec3 d = normalize(vP - uCam), D = uBeamD.xyz, w = uCam - uBeamP.xyz; float c2 = ${(Math.cos(HALF) ** 2).toFixed(7)}, dd = dot(d, D), wd = dot(w, D), a = dd * dd - c2, b = 2. * (dd * wd - dot(d, w) * c2), c = wd * wd - dot(w, w) * c2, q = b * b - 4. * a * c;
        if (q < 0.) discard;
        // f(t) = a t t + b t + c is positive inside the double cone; only its front half counts
        q = sqrt(q); float ra = (-b - q) / (2. * a), rb = (-b + q) / (2. * a), t0 = min(ra, rb), t1 = max(ra, rb);
        if (a < 0.) { if (wd + .5 * (t0 + t1) * dd < 0.) discard; }   // the look crosses it
        else if (dd > 0.) { t0 = t1; t1 = 1e5; }                      // it runs along with the light ...
        else { t1 = t0; t0 = -1e5; }                                  // ... or into the lens
        float back = ${(R0 / Math.tan(HALF)).toFixed(2)}, k0 = (back - wd) / dd, k1 = (back + uLen - wd) / dd;   // between the lens and what it hits
        if (dd > 0.) { t0 = max(t0, k0); t1 = min(t1, k1); } else { t0 = max(t0, k1); t1 = min(t1, k0); }
        float z = eyeDepth(ivec2(gl_FragCoord.xy * uDep.z)), f = -(viewMatrix * vec4(d, 0.)).z; t0 = max(t0, 0.); t1 = min(t1, z / f);
        if (t1 <= t0) discard;
        float sum = 0., dt = (t1 - t0) / uSteps, j = n1(gl_FragCoord.xy); vec3 e = normalize(cross(D, vec3(0., 1., 0.))), u = cross(e, D);
        for (float i = 0.; i < uSteps; i++) {
          vec3 p = uCam + d * (t0 + (i + j) * dt), v = p - uBeamP.xyz; float l = dot(v, D), r = length(v - D * l) / (l * ${Math.tan(HALF).toFixed(6)}), g = l - back; vec2 s = vec2(dot(v, e), dot(v, u)) / l;
          float ray = .55 + .9 * texture(uNoise, vec2(atan(s.y, s.x) * .75 + uTurn, .35)).r * texture(uNoise, vec2(atan(s.y, s.x) * 2.2 - uTurn * .7, .8)).r * 2.6;
          float pow_ = texture(uNoise, p.xz / 210. + vec2(-uTime * .020, p.y / 170.)).r * .6 + texture(uNoise, p.xz / 57. + vec2(-uTime * .06, p.y / 43. + uTime * .012)).r * .4;
          sum += (smoothstep(1., .55, r) * .65 + .35 * exp(-r * r * 5.)) * ray * (.18 + 1.9 * smoothstep(.34, .72, pow_)) * exp(-g / 900.) * (1. - smoothstep(.72, 1., g / uLen)) * (${(R0 * 2.2).toFixed(1)} / (${R0.toFixed(1)} + g * ${Math.tan(HALF).toFixed(6)}));
        }
        float ph = .55 + .10 * pow(max(-dd, 0.), 10.) + .4 * pow(max(dd, 0.), 6.);
        vec3 col = uTint * sum * dt * ph * uPow * .0125;
        float most = mix(2.6, 1.15, smoothstep(.6, .97, -dd)); o = vec4(most * (1. - exp(-col / most)), 0.);   // looked at from the front it must not drown what lies behind it
      }
    `
    }));
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.renderOrder = -1;
    G.fx.air.add(m);
    return m;
  })();
  // the lens itself: ground glass in rings, brightest for whoever it looks at
  const lens = own.add(new THREE.Mesh(core.quad.geometry, own.shader({
    ...PREMUL, side: THREE.DoubleSide, uniforms: { uM: { value: new THREE.Matrix4() }, uK: { value: new THREE.Vector4() }, uTint: uB.uTint, uTurn: uB.uTurn }, vertexShader: 'uniform mat4 uM; out vec2 vQ; out vec3 vP; void main() { vQ = position.xy; vec4 w = uM * vec4(position.xy, 0., 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: /* glsl */`
    uniform vec4 uK; uniform vec3 uTint; uniform float uTurn; in vec2 vQ; in vec3 vP;   // uK: power, how much it faces the eye, iris 0..1
    void main() {
      float r = length(vQ), a = atan(vQ.y, vQ.x); if (r > 1.) discard;
      float open = mix(.26, 1.02, uK.z), ring = .55 + .45 * abs(fract(r * 7.) * 2. - 1.), bar = smoothstep(.03, .07, abs(fract(a / 6.2832 * 6. + uTurn * .2) - .5) * r), k = smoothstep(open, open - .05, r);
      float hot = exp(-r * r * 5.) * 1.5 + .5; vec3 c = uTint * uK.x * (hot * ring * mix(.6, 1., bar)) * (.25 + 2.6 * uK.y);
      float hole = uK.z * smoothstep(.56, .40, r);   // open: the furnace shows in its middle
      o = vec4(c * k * (1. - .95 * hole), k * min(uK.x, 1.) * .6 * (1. - uK.z * .75) * (1. - hole));
    }
  `
  })), 11);

  // ---------------------------------------------------------------- the machine as it stands: head, rings, ear
  const turned = (n, q, piv) => sk.bone(n, V1.copy(c[n]).sub(piv).applyQuaternion(q).add(piv).sub(c[n]), q), QH = new THREE.Quaternion(), HQ = new THREE.Quaternion(), LM = new THREE.Matrix4();
  const headParts = ['head', 'heart'].map((n) => id[n]);
  function pose() {
    QH.setFromEuler(E1.set(st.pitch, st.head, 0, 'YXZ'));
    turned(id.neck, Q1.setFromAxisAngle(YUP, st.head), PIV);
    for (const n of headParts) turned(n, QH, PIV);
    for (const l of lids) {
      Q1.setFromAxisAngle(l.axis, st.iris * 2.05);
      V2.copy(c[l.n]).sub(l.hinge).applyQuaternion(Q1).add(l.hinge).sub(PIV).applyQuaternion(QH).add(PIV).sub(c[l.n]);
      sk.bone(l.n, V2, Q2.copy(QH).multiply(Q1));
    }
    st.rings.forEach((r, k) => {
      const n = id['ring' + k];
      Q1.setFromAxisAngle(YUP, r.a);
      if (r.jam) Q1.premultiply(Q2.setFromAxisAngle(V2.set(1, 0, 0.5).normalize(), 0.13 * r.jam * (r.sag || 1)));
      sk.bone(n, V1.set(0, -3.4 * r.jam * (r.sag || 1), 0), Q1);
    });
    Q1.setFromAxisAngle(YUP, st.dish);
    turned(id.dish, Q1, DISH);
    aim();
  }
  /** where it looks: fills lens, dir, the light on the rock and the cone of powder */
  function aim() {
    HQ.setFromRotationMatrix(root).multiply(QH);
    st.dir.set(0, 0, -1).applyQuaternion(HQ);
    st.lens.copy(LENS).sub(PIV).applyQuaternion(QH).add(PIV).applyMatrix4(root);
    lightUp();
  }
  function lightUp() {
    const { dir, lens: at } = st, p = st.power * st.flare, back = R0 / Math.tan(HALF);
    L.uBeamP.value.set(at.x - dir.x * back, at.y - dir.y * back, at.z - dir.z * back, Math.cos(HALF * 1.06));
    L.uBeamD.value.set(dir.x, dir.y, dir.z, 0.42);
    L.uBeamC.value.copy(uB.uTint.value).multiplyScalar(5.2 * p);
    uB.uPow.value = p * (G.S.cam === 'flight' ? 0.30 : G.S.cam === 'eye' && G.S.sc > 0.5 ? 0.08 + 0.5 * (1 - st.iris) : 1);   // the bullet flies inside it: then only a breath of it
    uB.uSteps.value = STEPS[tier.name] || 8;
    cone.visible = p > 0.01;
    V1.set(0, 1, 0).cross(V2.copy(dir).negate()).normalize();
    V3.copy(dir).cross(V1);
    LM.makeBasis(V1, V3, dir).setPosition(at.x - dir.x * 3, at.y - dir.y * 3, at.z - dir.z * 3);
    cone.material.uniforms.uM.value.copy(LM);
    lens.material.uniforms.uM.value.copy(LM).setPosition(at.x + dir.x * 2.6, at.y + dir.y * 2.6, at.z + dir.z * 2.6);
    lens.material.uniforms.uM.value.scale(V1.set(16.4, 16.4, 1));
    const face = clamp(V1.copy(cam.position).sub(at).normalize().dot(dir), 0, 1);
    lens.material.uniforms.uK.value.set(p, (face ** 60 * 0.8 + face ** 4 * 0.2) * (G.S.cam === 'flight' ? 0.12 : G.S.sc > 0.5 ? 0.30 : 1), st.iris, 0);
    lens.visible = p > 0.01;
    uB.uLen.value = st.reach;
  }
  const measure = () => {
    let s = 60;
    for (; s < SPAN; s += 22) { V1.copy(st.lens).addScaledVector(st.dir, s); if (V1.y < 0 || Math.abs(V1.x) < 980 && V1.z > -1700 && V1.z < 150 && V1.y < place.ground(V1.x, V1.z) - 6) break; }
    return s < SPAN ? s * 1.35 + 60 : SPAN;   // it fades out behind what it hits; the rock itself hides the rest
  };

  uB.uTint.value.set(0.62, 0.80, 1.0);
  const HM = new THREE.Matrix4(), FP = V(), FQ = new THREE.Quaternion(), CG = V(), RQ = new THREE.Quaternion().setFromRotationMatrix(root);
  const tower = {
    st, sk, blocks, root, id, c, AT, YAW, HALF, TOP: ice.js.top, uB, cone, pose, aim, lightUp,
    /** middle of lock k, of the furnace behind the lens */
    lock: (k, out) => out.copy(LOCK[k]).applyMatrix4(root), heart: (out) => out.copy(HEART).sub(PIV).applyQuaternion(QH).add(PIV).applyMatrix4(root),
    /** is the armour in front of lock k, T seconds of the world from now? */
    covered(k, T) {
      const r = st.rings[k], w = WIN[k], a = r.a + r.v * T, x = ((a + w.step / 2) % w.step + w.step) % w.step - w.step / 2;
      return Math.abs(x) > w.half - 4.6 * RAD;
    },
    /** 0 = looks at p, in radians. In front of it only */
    off(p) { return Math.acos(clamp(V1.copy(p).sub(L.uBeamP.value).normalize().dot(st.dir), -1, 1)); },
    step(w) {
      if (st.fallen) return;
      for (const r of st.rings) { r.a += r.v * w; if (!r.alive) { if (r.run > 0) { r.run -= w; r.v += Math.sign(r.v || 1) * 5.5 * w; continue; } r.v = damp(r.v, 0, 2.4, w); r.jam = damp(r.jam, 1, 3, w); } }
      st.dish += st.dishV * w;
      uB.uTurn.value += w * 0.05;
      st.reach = damp(st.reach, measure(), 9, w);
      pose();
    },
    /** the end: every piece where the film has it at t. spin: the head turns by itself while everything falls */
    fallPose(film, t) {
      st.fallen = true;
      const js = film.js, end = Math.min(t, film.end);
      for (let i = 1; i < blocks.n; i++) { film.get(i - 1, end, V1, Q1); blocks.bone(i, V1, Q1); }
      // pose() only sets what turns. What stands still has to go back to its place first, or the film would be laid on top of the last picture again and again
      for (const g of js.machine) for (const name of g.parts) sk.bone(id[name], V1.set(0, 0, 0), Q1.identity());
      pose();
      js.machine.forEach((g, k) => {
        film.get(js.ice + k, end, FP, FQ);
        CG.set(...g.c);
        for (const name of g.parts) {
          const n = id[name], b = sk.at(n), q = sk.turn(n);
          V2.set(b.x, b.y, b.z).add(c[n]).sub(CG).applyQuaternion(FQ).add(CG).add(FP).sub(c[n]);
          sk.bone(n, V2, Q2.copy(FQ).multiply(Q1.set(q.x, q.y, q.z, q.w)));
        }
        if (g.name !== 'head') return;
        // the light goes along
        V2.copy(LENS).sub(PIV).applyQuaternion(QH).add(PIV).sub(CG).applyQuaternion(FQ).add(CG).add(FP);
        st.lens.copy(V2).applyMatrix4(root);
        st.dir.set(0, 0, -1).applyQuaternion(QH).applyQuaternion(FQ).applyQuaternion(RQ);
      });
      lightUp();
    },
    /** one part of it lies somewhere in the world. p: its middle, q: its turn from how it stood */
    lay(name, p, q) { const n = id[name]; sk.bone(n, V1.copy(p).applyMatrix4(LM.copy(root).invert()).sub(c[n]), Q1.copy(RQ).invert().multiply(q).multiply(RQ)); },
    /** the head lies somewhere in the world, its light goes along. P: its middle, Q: its turn from how it stood; st.iris: how far the lids are open */
    lieHead(P, Q) {
      const inv = HM.copy(root).invert(), put = (n, at, q) => sk.bone(n, V1.copy(at).applyQuaternion(RQ).applyQuaternion(Q).add(P).applyMatrix4(inv).sub(c[n]), Q1.copy(RQ).invert().multiply(Q).multiply(RQ).multiply(q));
      st.fallen = true;
      for (const n of headParts) put(n, V2.copy(c[n]).sub(PIV), QU);
      for (const l of lids) { Q2.setFromAxisAngle(l.axis, st.iris * 2.05); put(l.n, V2.copy(c[l.n]).sub(l.hinge).applyQuaternion(Q2).add(l.hinge).sub(PIV), Q2); }
      st.lens.copy(LENS).sub(PIV).applyQuaternion(RQ).applyQuaternion(Q).add(P);
      st.dir.set(0, 0, -1).applyQuaternion(RQ).applyQuaternion(Q);
      lightUp();
    },
    /** true: from now on the small shadow map draws it, because it moves */
    loosen(yes) { cast.visible = !yes; castMoving.visible = yes; blocks.loosen(yes); },
    look(near = 0.55) {
      const see = st.fallen && G.S.cam === 'quiet' || core.seen(V1.set(AT.x, 500, AT.z), 130, G.gun.glass()), close = see && V1.distanceTo(cam.position) * U.uPix.value * core.view.DPR / tier.near < near;
      sk.meshes[0].visible = close;
      sk.meshes[1].visible = see && !close;
      blocks.see(st.fallen || core.seen(V1.set(AT.x, 215, AT.z), 260, G.gun.glass()));
      sk.mat.uniforms.uHeat.value = 0.03 + 0.97 * Math.min(1, st.power * 1.1) * (st.fallen ? 0.6 + 0.4 * st.flare : 1);   // its lamps burn only when it is awake
    },
    reset() {
      Object.assign(st, { head: 0, pitch: -6.6 * RAD, power: 0, flare: 1, iris: 0, dish: 0.4, dishV: 0.12, fallen: false, wild: 0, reach: SPAN });
      st.rings.forEach((r, k) => Object.assign(r, { a: k * 0.9, v: SPEED[k], jam: 0, alive: true, run: 0, sag: 1 }));
      sk.reset();
      blocks.reset();
      place.uHole.value.z = 0;
      L.uInnerC.value.set(0, 0, 0);
      this.loosen(false);
      pose();
    },
    dispose() { G.fx.air.remove(cone); L.uBeamC.value.set(0, 0, 0); L.uInnerC.value.set(0, 0, 0); }
  };
  return tower;
}
