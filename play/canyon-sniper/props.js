// Small things that every place can use: the golden bells a player can find, and the flags that show the wind. Models: props.bin (dev/canyon-sniper/make_props.py).
import * as THREE from 'three';
import { TAU, clamp, damp } from './core.js';

export function createProps(G) {
  const { metals, fx, S, R } = G, V = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(),
    ZAX = new THREE.Vector3(0, 0, 1), YAX = new THREE.Vector3(0, 1, 0);

  /** a golden bell at p (where it hangs), facing the rifle. Returns { target, mesh, step, reset } */
  function bell(own, p, i) {
    const mat = own.bellMat ||= metals.metal(own, {}), m = metals.machine(own, G.props, 'bell', mat),
      frame = metals.machine(own, G.props, 'bellframe', mat), at = new THREE.Vector3(...p),
      yaw = Math.atan2(at.x - G.gun.EP.x, at.z - G.gun.EP.z);
    m.userData.pos = at;
    m.userData.sand = 0;
    frame.userData.sand = 0.6;
    const b = { mesh: m, frame, found: false, had: false, swing: 0, t: i * 1.7 };
    const pose = () => {
      Q.setFromAxisAngle(YAX, yaw);
      metals.put(frame, at, Q);
      metals.put(m, at, Q.multiply(Q2.setFromAxisAngle(ZAX, b.swing * Math.sin(b.t * 5.2))));
    };
    b.target = { kind: 'bell', hidden: true, on: true, pos: V.clone().copy(at).add(new THREE.Vector3(0, -1.1, 0)), vel: new THREE.Vector3(), aim: new THREE.Vector3(), r: 1.35, view: 12, sound: 'bell', rate: 1 + i * 0.12, bell: { get found() { return b.found; }, ring() {
      b.swing = 0.75;
      b.t = 0;
      if (b.found) return;
      b.found = true;
      S.bellIds.push(i);
      if (!b.had) S.bells++;
      G.points('bells', 150);
      G.emit('bell', { n: S.bells, of: 3, id: i, again: b.had });
      const c = b.target.pos;
      for (let k = 0; k < 46; k++) {
        const a = R() * TAU, s = 4 + R() * 9;
        fx.spark(c.x, c.y, c.z, Math.cos(a) * s, 3 + R() * 10, Math.sin(a) * s, 0.8 + R() * 1.1, 0.05);
      }
      fx.flash(c.x, c.y, c.z, 26, [9, 6.5, 2]);
    } } };
    // a breath of gold, and now and then a glint
    b.step = (w) => {
      b.t += w;
      b.swing = damp(b.swing, 0.05, 0.5, w);
      b.target.on = S.play;
      // whoever looks near one that is still hidden hears it, very softly, the nearer the oftener
      if (!b.found && !b.had && S.play && S.cam === 'eye' && w > 0) {
        const glass = S.sc > 0.9, T = b.target, dy = (glass ? S.ay : S.yaw) - T.ay, dp = (glass ? S.ap : S.pitch) - T.ap, near = 1 - Math.hypot(dy, dp) / (glass ? Math.min(0.10, S.zoom * 2.4) : 0.13);
        b.hum = Math.max(-1, (b.hum ?? 0.6) - G.dt);
        if (T.dist && near > 0 && b.hum <= 0) { b.hum = 3.8 - 2.1 * near; G.play('bell', { volume: 0.018 + 0.060 * near * near, rate: 1.75 + 0.12 * i, pan: clamp(-dy * 6, -0.7, 0.7) }); }
      }
      pose();
      // whoever has rung it once finds it golden for ever; the others are dull with dust, and only glint now and then
      const shines = b.found || b.had, k = shines ? 0.75 + 0.2 * Math.sin(b.t * 1.3) : b.t % 5.3 < 0.35 ? 1 : 0.24;
      m.userData.sand = shines ? 0 : 1.4;
      m.userData.heat = shines ? 1 : 0.1;
      if (shines || k > 0.5) fx.lamp(V.copy(b.target.pos), shines ? 2.6 : 1.5, 2.3 * k, 1.6 * k, 0.45 * k, 2);
      if (shines && w > 0 && R() < w * 1.1) { const a = R() * TAU; fx.spark(b.target.pos.x + Math.cos(a) * 1.4, b.target.pos.y + 0.6, b.target.pos.z + Math.sin(a) * 1.4, Math.cos(a) * 0.6, 1.6, Math.sin(a) * 0.6, 1.2, 0.035); }      // a slow sparkle around what was found
    };
    b.reset = (keep) => {
      b.had = !!G.bellsHad?.has(i);
      b.found = !!keep && S.bellIds.includes(i);
      b.swing = 0.05;
    };
    pose();
    return b;
  }

  /** flags on poles: list of [x, y, z, scale]. They fly with the wind the bullet will meet */
  function flags(own, list) {
    const uWind = { value: 0 }, uWave = { value: 0 }, dummy = new THREE.Matrix4(), mat = metals.metal(own, {}), geo = G.props.geo,
      make = (g, material) => {
        const m = new THREE.InstancedMesh(g, material, list.length);
        own.keep(m);
        m.frustumCulled = false;
        list.forEach(([x, y, z, s = 1], i) => m.setMatrixAt(i, dummy.compose(V.set(x, y, z), Q.identity(), new THREE.Vector3(s, s, s))));
        own.group.add(m);
        return m;
      };
    make(geo.flagpole, mat).onBeforeRender = () => {
      mat.uniforms.uQ.value.copy(geo.flagpole.userData.q);
      mat.uniformsNeedUpdate = true;
    };
    make(geo.cloth, own.shader({
      side: THREE.DoubleSide, uniforms: { uWind, uWave }, vertexShader: /* glsl */`
    uniform float uWind, uWave; in vec2 aU; out vec3 vP, vN;
    out vec2 vU;
    void main() {
      float l = aU.x, g = clamp(abs(uWind) / 7., 0., 1.), sd = uWind < 0. ? -1. : 1., ph = l * 7.5 - uWave * (4. + 7. * g) + instanceMatrix[3].x * .37, amp = l * (.10 + .20 * g);
      float sag = (1. - g) * (1. - g) * 1.25;
      vec3 d = normalize(vec3(sd * (.18 + g), -sag, .30)), s = normalize(cross(d, vec3(0., 1., 0.))), up = normalize(cross(s, d));
      vec3 p = vec3(0., 7.25, 0.) + d * l * 3.4 + s * sin(ph) * amp + up * (aU.y - 1.) * 2.0 * (1. - .12 * l) + up * cos(ph * .7) * amp * .25;
      vec3 T = normalize(d + s * cos(ph) * amp * 2.6);
      vec4 w = instanceMatrix * vec4(p, 1.); vP = w.xyz;
      vN = normalize(cross(T, up)); vU = aU; gl_Position = projectionMatrix * viewMatrix * w;
    }
  `, fragmentShader: /* glsl */`
    in vec3 vP, vN; in vec2 vU;
    void main() {
      vec3 N = normalize(vN), V = normalize(uCam - vP);
      if (dot(N, V) < 0.) N = -N; float nl = dot(N, uSun), tear = vU.x + texture(uNoise, vec2(vU.y * .8, .3)).r * .16;
      if (tear > 1.06) discard;
      vec3 alb = mix(vec3(.70, .050, .030), vec3(.80, .72, .56), smoothstep(.03, .0, abs(vU.y - .5) - .13)) * (.75 + .4 * texture(uNoise, vU * .9).r);
      o = vec4(haze(alb * (uSunCol * (max(nl, 0.) + max(-nl, 0.) * .5) * sunAt(vP, N, 1.) * cloudShade(vP) + uAmbSky * .8), vP), 1.);
    }
  `,
    }));
    return { step(w, wind) { uWind.value = wind; uWave.value += w; } };
  }
  return { bell, flags };
}
