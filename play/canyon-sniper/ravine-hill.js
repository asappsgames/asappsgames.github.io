// The hill in the lake: a stone guardian, asleep for a thousand years, with an overgrown temple on its back. Until it opens its eyes nobody should take it for anything but a hill.
// It is built of eighteen stiff pieces of stone, each around its own joint (list in dev/canyon-sniper/ravine/make_hill.py). set(pose) puts them where they belong; everything that grows on a piece goes with it.
// Space of the hill: -z is where it looks, y up. The rifle sees it from its left side (-x).
import * as THREE from 'three';
import { TAU, YUP, clamp, damp, f1, lerp, sstep } from './core.js';
import { SKY_AZ, SKY_EL } from './metal.js';
import { LEAVES_GLSL } from './ravine-glass.js';

const N = 19, BODY = 1, COLLARS = [2, 3, 4, 5], HEAD = 6, JAW = 7, LID_UP = [8, 9], LID_LOW = [10, 11], EYES = [12, 13], LEGS = [14, 15], FEET = [16, 17], DISC = 18;
/** asleep. rise: metres the front of the body lifts, tilt: radians. head: metres from where it sleeps, turned by hy, hp, hr. mouth, lids, gaze in radians; glow: gold in the carved lines, eye: light in the eyes, moss: how overgrown it is, 1 asleep */
export const ASLEEP = { rise: 0, tilt: 0, hx: 0, hy: 0, hz: 0, yaw: 0, pitch: 0, roll: 0, mouth: 0, up: 0, low: 0, gx: 0, gy: 0, pupil: 0.5, eye: 0, glow: 0, moss: 1 };

export function createHill(G, own, { pack, layout, jungle, waters, ground }) {
  const { core, fx } = G, { U, cam, tier, shadow } = core, { shader, keep } = own, J = pack.js.joints, vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V3 = vec(), V4 = vec(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E3 = new THREE.Euler(), M4 = new THREE.Matrix4(), ONE = vec(1, 1, 1);
  own.pack(pack);
  const joint = {};
  for (const k in J) joint[k] = vec(...J[k]);
  const EYE_AT = vec(...pack.js.eye), EYE_YAW = pack.js.eyeYaw * Math.PI / 180, EYE_PITCH = pack.js.eyePitch * Math.PI / 180;
  const root = new THREE.Matrix4(), rootQ = new THREE.Quaternion().setFromAxisAngle(YUP, Math.atan2(-layout.headDir[0], -layout.headDir[1])), rootP = vec(layout.body[0], 0, layout.body[1]);
  root.compose(rootP, rootQ, ONE);
  const back = root.clone().invert();

  // ================================================================ material
  const uBone = { value: Array.from({ length: N * 2 }, (_, i) => new THREE.Vector4(0, 0, 0, i & 1)) }, uEyeLight = { value: 0 }, uGold = { value: 0 }, uGoldAt = { value: new THREE.Vector4(0, 0, 0, 1e4) }, uPupil = { value: 0.5 }, uMoss = { value: 1 }, uHum = { value: 0 }, uHot = { value: new THREE.Vector4(0, 0, 0, 0) };
  const uRays = { value: new THREE.Vector2(8, 4) }, look_ = {
    side: THREE.DoubleSide, uniforms: { uQ: { value: new THREE.Vector4() }, uBone, uLeaf: { value: jungle.leafTex }, uEyeLight, uGold, uGoldAt, uPupil, uMoss, uHum, uHot, uRays }, vertexShader: /* glsl */`
    uniform vec4 uQ, uBone[${N * 2}]; in vec4 aN, aC; out vec3 vP, vN, vL, vO; out float vAo, vCl; flat out vec3 vI;
    vec3 turn(vec4 q, vec3 p) { return p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p); }
    void main() {
      vL = position * uQ.w + uQ.xyz; int b = int(aC.a * 255. + .5); vec4 q = uBone[b * 2 + 1];
      vec3 p = turn(q, vL) + uBone[b * 2].xyz; vP = (modelMatrix * vec4(p, 1.)).xyz; vN = mat3(modelMatrix) * turn(q, aN.xyz); vO = aN.xyz; vAo = aC.r; vI = vec3(floor(aC.g * 8.), aC.b, float(b));
      vCl = cloudShade(vP); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
    }
  `, fragmentShader: /* glsl */`
    uniform sampler2D uLeaf, uSky; uniform float uEyeLight, uGold, uPupil, uHum, uMoss; uniform vec4 uGoldAt, uHot; uniform vec2 uRays;
    in vec3 vP, vN, vL, vO; in float vAo, vCl; flat in vec3 vI;
    ${LEAVES_GLSL}
    float h1(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
    void main() {
      vec3 G = normalize(vN), V = uCam - vP; float D = length(V), px = D * uPix; V /= D; if (dot(G, V) < 0. && !gl_FrontFacing) G = -G;
      int id = int(vI.x), piece = int(vI.z + .5); float ao = vAo, tint = vI.y;
      vec3 A = abs(vO); A *= A; A *= A; A /= A.x + A.y + A.z; vec2 q = A.y > .5 ? vL.xz : A.x > A.z ? vL.zy : vL.xy;
      vec4 big = texture(uNoise, vL.xz / 61. + vL.y / 130.), t1 = texture(uNoise, q / 19.), t2 = texture(uNoise, q / 5.3 + .3); float w2 = 1. - smoothstep(.10, .5, px), w3 = 1. - smoothstep(.03, .14, px);
      if (id == 6) {   // the eye: gold and amber, carved in rings, a dark sun for a pupil
        vec3 d = normalize(vL); float r = acos(clamp(-d.z, -1., 1.)), a = atan(d.y, d.x), iris = .74, open = smoothstep(.02, .5, uEyeLight);
        float pupil = mix(.10, .36, uPupil) * (1. + .10 * cos(a * 12.)), ring = smoothstep(.30, .46, abs(fract(r * 11.) - .5)), ray = .5 + .5 * cos(a * 36. + sin(r * 24.) * .8), fib = texture(uNoise, vec2(a * 1.9, r * .8)).r;
        vec3 gold = mix(vec3(2.6, .80, .05), vec3(5.2, 2.9, .55), smoothstep(iris, pupil, r) * .8 + fib * .3) * (.55 + .5 * ray * (1. - ring) + .5 * fib);
        vec3 col = mix(gold, vec3(.02, .012, .008), smoothstep(pupil + .035, pupil - .02, r)); col = mix(col, vec3(.10, .055, .02) + gold * .06, smoothstep(iris - .02, iris + .05, r)); col *= mix(.06, 1., open) * (.55 + .75 * uEyeLight) * mix(.35, 1., ao);
        vec3 R = reflect(-V, G); col += skyGrad(vec3(R.x, abs(R.y), R.z)) * (.03 + .5 * pow(1. - max(dot(G, V), 0.), 4.)) * (.06 + .64 * open) * ao + uSunCol * pow(max(dot(R, uSun), 0.), 240.) * 3.;
        o = vec4(haze(col, vP), 1.); return;
      }
      vec3 alb, n = G; float metal = 0., rough = .8, wetness = 0., lines = 0., lush = 0.;
      // through the glass: what a step along the surface is in the picture that lies on it, so that one can look into leaves and joints
      vec3 px_ = LENS ? dFdx(vP) : vec3(0.), py_ = LENS ? dFdy(vP) : vec3(0.), Fn = cross(px_, py_), c1_ = cross(py_, normalize(Fn)), c2_ = cross(normalize(Fn), px_); float det_ = dot(px_, c1_); vec2 qx_ = dFdx(q), qy_ = dFdy(q); if (dot(Fn, V) < 0.) Fn = -Fn; Fn = normalize(Fn);
      #define ALONG(v) ((dot(v, c1_) * qx_ + dot(v, c2_) * qy_) / (abs(det_) < 1e-9 ? 1e-9 : det_))
      float sunIn = 1., deep_ = 1.;
      if (id == 5) { alb = vec3(.030, .022, .020); }
      else if (id == 4) {   // gold that has seen a thousand rains
        alb = mix(vec3(.95, .56, .13), vec3(.30, .34, .16), smoothstep(.50, .66, t1.r * .6 + t2.r * .4 + (1. - ao) * .25) * .75); metal = 1.; rough = .24 + .25 * t2.r; n = normalize(G + (vec3(t2.b - .5, t2.a - .5, t1.b - .5)) * .22 * w2);
        if (piece == ${DISC}) { alb = mix(alb, vec3(1.15, .70, .17), .82); }
      } else if (id == 0) {   // what everybody takes for a hill: rock and jungle
        float steep = 1. - smoothstep(.40, .70, G.y + (t1.r - .5) * .3); vec3 rock = mix(vec3(.12, .115, .115), vec3(.27, .245, .205), smoothstep(.36, .62, t1.r * .6 + big.r * .4)); float run = texture(uNoise, vec2((vL.x + vL.z) / 15., vL.y / 160.)).r;
        rock *= (.60 + .7 * t2.r) * mix(1., .5, smoothstep(.52, .64, run)); wetness = smoothstep(.5, .64, run); n = normalize(G + (vec3(t1.b - .5, t1.a - .5, t2.b - .5) * 1.2 + vec3(t2.a - .5, 0., t2.b - .5) * w2) * steep);
        float lf = 1. - smoothstep(.12, .7, px); vec4 L; 
        if (LENS && px < .4) {
          const float K = 7.3; float l1 = log2(max(px * 512. / K, 1.)), room = 1.05 * smoothstep(.4, .2, px); vec2 w = ALONG(-V) * room / max(dot(V, Fn), .30), q0 = q - w * .3, k = leafIn(q0 / K, w / K, l1, uRays.x), g = q0 + w * k.x; L = textureGrad(uLeaf, g / K, qx_ / K, qy_ / K); vec4 S = textureGrad(uLeaf, g.yx / 2.6 + .3, qx_.yx / 2.6, qy_.yx / 2.6); float below = smoothstep(.42, .20, k.y) * w3; L = mix(L, vec4(S.gr, S.b * .6, S.a), below);
          deep_ = mix(.35, 1., smoothstep(.12, .55, L.b)); if (dot(uSun, Fn) > .02) sunIn = leafSun(g / K, ALONG(uSun) * room * (1. - k.y) / max(dot(uSun, Fn), .25) / K, k.y, l1, uRays.y);
        } else L = mix(texture(uLeaf, q / 15.), texture(uLeaf, q.yx / 5.7), .4 * w3); vec3 leaf = mix(vec3(.016, .055, .018), vec3(.110, .215, .036), clamp(mix(.42, L.a * .55 + L.b * .5, lf) * (.65 + .6 * big.g), 0., 1.)); leaf = mix(leaf, vec3(.18, .24, .03), smoothstep(.56, .70, big.r) * .5);
        lush = max(1. - steep, smoothstep(.48, .60, t1.r * .4 + big.g * .2 + t2.r * .2 + run * .2 + G.y * .3)) ; alb = mix(rock, leaf * mix(1., .42 + .85 * L.b, lf) * deep_, lush); sunIn = mix(1., sunIn, lush); n = normalize(mix(n, normalize(G + vec3(0., .4, 0.) + vec3(L.r - .5, 0., L.g - .5) * -1.6 * lf), lush));
      } else {
        // carved stone: courses of blocks with dark joints; the temple has smaller, paler ones
        bool fine = id >= 2; vec2 sz = fine ? vec2(3.1, 1.55) : vec2(9.5, 5.6); vec2 g = q / sz; float row = floor(g.y), sh = h1(vec2(row, 3.)); g.x += sh; float c = floor(g.x), k = h1(vec2(row, c)); vec2 j = fract(g); j = min(j, 1. - j) * sz; float e = min(j.x, j.y), jw = max(px * .8, fine ? .05 : .16), joint = 1. - smoothstep(jw * .5, jw * 1.8, e + (t2.r - .5) * (fine ? .05 : .25)); joint *= min(1., (fine ? .10 : .32) / jw);
        alb = fine ? mix(vec3(.38, .345, .275), vec3(.60, .54, .42), tint * .8 + (t1.r - .4) * .6) : mix(vec3(.235, .225, .195), vec3(.40, .375, .305), t1.r * .8 + (k - .5) * .35); alb *= mix(1., .82 + .34 * k, smoothstep(1.4, .3, px)) * (.70 + .55 * t2.r);
        n = normalize(G + (vec3(t1.b - .5, t1.a - .5, t2.b - .5) * .55 + vec3(t2.a - .5, t2.b - .5, 0.) * .6 * w2));
        if (id == 3) { float peel = smoothstep(.44, .52, t1.r * .55 + t2.r * .45); alb = mix(alb * .9, mix(vec3(.46, .105, .060), vec3(.62, .215, .125), t2.r), peel * .92); joint *= 1. - peel * .8; }
        alb *= 1. - joint * .68;
        if (LENS && px < .12) {   // the edges of the blocks are round, their faces are hewn
          vec4 t3 = texture(uNoise, q / 1.7), t4 = texture(uNoise, q / .47 + .4); float soft_ = fine ? .16 : .42, hgt = soft_ * .8 * sqrt(clamp(e / soft_, 0., 1.)) + (t3.r - .5) * .16 + (t4.r - .5) * .05 * w3;
          vec3 bump = (dFdx(hgt) * c1_ + dFdy(hgt) * c2_) / (abs(det_) < 1e-9 ? 1e-9 : det_); float bl = length(bump); bump *= min(bl, 1.3) / max(bl, 1e-4); n = normalize(n - bump * smoothstep(.12, .05, px)); alb *= .74 + .30 * t3.r + .24 * t4.g;
        }
        // the carved signs: rings and rays around the eyes, waves around the neck. They fill with gold when the hill wakes
        if (id == 1) {
          vec2 u; float s = 99.; float lw = max(px * .8, .30);
          if (piece == ${HEAD} || piece == ${JAW}) { vec3 p = vec3(abs(vL.x), vL.y, vL.z); if (piece == ${JAW}) p += vec3(0., -22., -18.); vec3 d = p - vec3(${EYE_AT.toArray().map(f1).join(', ')}); float r = length(d), a = atan(d.y, d.z); s = min(abs(r - 19.), abs(r - 23.)); if (r > 25. && r < 40.) s = min(s, abs(fract(a * 14. / 6.2832) - .5) * r * 6.2832 / 14.); s = min(s, abs(r - 42. - 2.2 * sin(a * 9.))); s = min(s, abs(r - 56.)); if (p.x < 26. && p.y > 38.) s = min(s, abs(fract(p.z / 8.) - .5) * 8. + max(0., p.x - 22.)); }
          else if (piece < ${HEAD}) { float a = atan(vL.y, vL.x) * 46.; s = min(abs(vL.z + 14. - 3.4 * sin(a * .30)), min(abs(vL.z + 6.5), abs(vL.z + 21.5))); }
          else { s = min(abs(vL.y - 44. - 2.6 * sin(atan(vL.x, -vL.z) * 9.)), min(abs(vL.y - 38.), abs(vL.y - 50.))); }
          lines = smoothstep(lw * 1.7, lw * .5, s) * min(1., .55 / lw); alb *= 1. - lines * .55; ao *= 1. - lines * .3;
        }
        float moss = smoothstep(.50, .66, t1.r * .34 + big.r * .26 + t2.r * .14 + G.y * .34 + joint * .10 + (1. - ao) * .10 + (id == 1 ? uMoss * .20 - .06 : 0.)); vec4 L = texture(uLeaf, q / 7.3); if (LENS) { vec4 m1 = texture(uNoise, q / 1.55), m2 = texture(uNoise, q.yx / .62); moss = smoothstep(.30, .62, moss + (m1.r - .5) * .7 * moss); L = mix(L, vec4(m1.b, m2.a, m1.r * .7 + m2.r * .5, m2.r * .6 + m1.r * .4), .75 * smoothstep(.2, .08, px)); } alb = mix(alb, mix(vec3(.030, .070, .016), vec3(.125, .195, .035), L.a * .5 + t2.r * .5) * (.5 + .7 * L.b), moss * (fine ? .80 : .92)); lush = moss * .8; n = normalize(mix(n, normalize(G + vec3(L.r - .5, .2, L.g - .5) * -1.0 * w2), moss * .7));
        float stain = smoothstep(.50, .66, texture(uNoise, vec2((vL.x + vL.z) / 6.7, vL.y / 60.)).r) * (1. - A.y); alb *= 1. - .42 * stain; wetness = stain * .7;
        lines *= 1. - moss * .35;
      }
      float shore = smoothstep(6., 1.4, vP.y); alb *= 1. - .55 * shore; wetness = max(wetness, shore);
      float gn = dot(n, uSun), sun = sunAt(vP, G, 1.) * vCl * sunIn, nl = mix(max(gn, 0.), smoothstep(-.25, 1., gn), lush); vec3 amb = uAmbSky * ao * (.30 + .70 * ao) * (.66 + .50 * n.y) * 1.15 + uBounce * (.34 - .22 * n.y) * ao + uAmbLow * (.4 + .6 * ao), col;
      vec3 H = normalize(V + uSun); float nv = max(dot(n, V), .03), nh = max(dot(n, H), 0.);
      if (metal > .5) {
        vec3 R = reflect(-V, n); vec3 sky = skyGrad(vec3(R.x, abs(R.y), R.z)), low = uAmbSky * vec3(.12, .18, .12) + uBounce * .10; vec3 env = mix(low, sky, smoothstep(-.18, .22, R.y)); float a = rough * rough, d2 = nh * nh * (a * a - 1.) + 1.;
        col = alb * (env * (.35 + .65 * ao) + uSunCol * sun * max(gn, 0.) * (min(a * a / (3.14 * d2 * d2), 14.) * .32 + .20) + amb * .25);
        if (piece == ${DISC}) col += alb * (uHorizon * .42 + uSunCol * .07 * sun);   // it catches the light of the whole valley
        if (piece == ${DISC}) { float r = length(vL.xy + vec2(0., 19.5)); col += alb * vec3(1.5, .95, .34) * uHum * (.15 + .85 * smoothstep(.30, .5, abs(fract(r * .22 - uTime * 1.6) - .5))); }
      } else {
        col = alb * (uSunCol * nl * sun + amb) + alb * vec3(1.6, 1.5, .4) * lush * uSunCol * sun * pow(max(dot(-V, uSun), 0.), 3.) * .5; float F = .03 + .5 * pow(1. - nv, 5.); vec3 R = reflect(-V, n);
        col += (skyGrad(vec3(R.x, abs(R.y), R.z)) * F * ao * .5 + uSunCol * pow(nh, 50.) * .7 * sun) * (wetness * .8 + .12) * (1. - lush);
      }
      if (lines > .01 && uGold > .001) { float l = length(vP - uGoldAt.xyz), k = smoothstep(uGoldAt.w, uGoldAt.w - 26., l), edge = exp(-pow((l - uGoldAt.w + 12.) / 11., 2.)); col += vec3(3.4, 1.75, .36) * lines * uGold * (k * (.62 + .30 * sin(uTime * 2.1 - l * .06) + .25 * t2.r) + edge * 1.7); }
      if (uHot.w > 0.) { float l = length(vP - uHot.xyz) / uHot.w; float k = max(1. - l, 0.); col += mix(vec3(3.2, .35, .02), vec3(7., 3.2, .7), k * k) * k * k * (.5 + .8 * t2.r) + alb * vec3(3., .9, .2) * exp(-l * 1.1) * .9; }   // where the digger bites into it
      col += alb * bang(vP, n);
      o = vec4(haze(col, vP), 1.);
    }
  `
  };
  // Two programs: what only the glass needs (the way of the eye into the leaves) made the plain picture a whole millisecond dearer, although it was never reached there
  const mat = shader({ ...look_, defines: { LENS: 'false' } }), lens = shader({ ...look_, defines: { LENS: 'true' } });
  const depth = keep(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { uQ: { value: new THREE.Vector4() }, uBone }, vertexShader: `
    uniform vec4 uQ, uBone[${N * 2}]; in vec4 aC;
    void main() { vec3 p = position * uQ.w + uQ.xyz; int b = int(aC.a * 255. + .5); vec4 q = uBone[b * 2 + 1]; p += 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p + uBone[b * 2].xyz, 1.); }
  `, fragmentShader: 'precision highp float; out vec4 o; void main() { o = vec4(1.); }' }));
  const mesh = (name, m, geo = pack.geo[name]) => {
    const o = new THREE.Mesh(geo, m);
    o.frustumCulled = false;
    o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false;
    o.matrix = o.matrixWorld = root;
    o.onBeforeRender = (renderer, scene, eye) => {
      m.uniforms.uQ.value.copy(o.geometry.userData.q);
      o.material.uniformsNeedUpdate = true;
      o.geometry.setDrawRange(0, m === depth ? Infinity : eye === cam ? (o.userData.main ? Infinity : 0) : name.endsWith('_far') ? Infinity : 0);   // the mirror of the lake shows the plain one
    };
    return o;
  };
  // the near shape in pieces: through the glass one sees a small part of 47,000 triangles
  const near = ['body', 'guard'].flatMap((k) => core.inPieces(pack.geo[k], 2500, true).map((g) => own.add(mesh(k, mat, keep(g)), 0.9))), far = ['body_far', 'guard_far'].map((k) => own.add(mesh(k, mat), 0.9));
  const still = ['body_far', 'guard_far'].map((k) => own.shadowOf(mesh(k, depth), 'still')), moving = ['body_far', 'guard_far'].map((k) => own.shadowOf(mesh(k, depth)));
  for (const m of moving) m.visible = false;
  const first = own.add(mesh('guard_far', lens), 0.9);      // never in the picture: it is there for the warm-up, so that nothing has to be compiled when the glass comes up
  first.visible = false;
  first.userData.main = true;

  // ================================================================ joints
  const P = Array.from({ length: N }, () => vec()), Q = Array.from({ length: N }, () => new THREE.Quaternion()), HINGE = vec(0, 16, 118), KNOT = vec(...J[2]), bodyQ = new THREE.Quaternion();
  const pose = { ...ASLEEP }, disc = { a: 0, v: 0 }, onBody = (p, out) => out.copy(p).sub(HINGE).applyQuaternion(bodyQ).add(HINGE).add(V4.set(0, pose.rise * 0.45, 0));
  const RX = vec(1, 0, 0), RY = YUP, RZ = vec(0, 0, 1), A1 = vec(), B1 = vec(), C1 = vec(), T1 = vec();
  function place() {
    const o = pose;
    bodyQ.setFromAxisAngle(RX, o.tilt);
    Q[BODY].copy(bodyQ);
    onBody(P[BODY].set(0, 0, 0), P[BODY]);
    // the head, then the collars of the neck along a curve between it and the shell
    P[HEAD].copy(joint[HEAD]).add(V3.set(o.hx, o.hy, o.hz));
    Q[HEAD].setFromEuler(E3.set(o.pitch, o.yaw, o.roll, 'YXZ'));
    onBody(KNOT, A1);
    const out = P[HEAD].distanceTo(joint[HEAD]), far_ = sstep(4, 60, out);
    T1.set(0, 0.42, -0.9).applyQuaternion(bodyQ).normalize();
    B1.copy(A1).addScaledVector(T1, out * 0.55 + 20);
    C1.set(0, 0, 1).applyQuaternion(Q[HEAD]).multiplyScalar(18 * far_).add(P[HEAD]);
    COLLARS.forEach((b, i) => {
      const t = lerp(0, 1, (i + 0.35) / 4.1), u = 1 - t;
      V3.copy(A1).multiplyScalar(u * u).addScaledVector(B1, 2 * u * t).addScaledVector(C1, t * t);
      P[b].copy(joint[b]).lerp(V3, far_);
      V4.copy(B1).sub(A1).multiplyScalar(2 * u).addScaledVector(V3.copy(C1).sub(B1), 2 * t).normalize();
      Q1.setFromUnitVectors(V3.set(0, 0, -1), V4);
      Q[b].identity().slerp(Q1, far_);
    });
    Q[JAW].copy(Q[HEAD]).multiply(Q1.setFromAxisAngle(RX, -o.mouth));
    P[JAW].copy(joint[JAW]).sub(joint[HEAD]).applyQuaternion(Q[HEAD]).add(P[HEAD]);
    for (const s of [0, 1]) {
      const side = s ? 1 : -1;
      Q2.setFromEuler(E3.set(EYE_PITCH, -side * EYE_YAW, 0, 'YXZ'));
      V3.set(EYE_AT.x * side, EYE_AT.y, EYE_AT.z).applyQuaternion(Q[HEAD]).add(P[HEAD]);
      for (const b of [LID_UP[s], LID_LOW[s], EYES[s]]) P[b].copy(V3);
      Q[LID_UP[s]].copy(Q[HEAD]).multiply(Q2).multiply(Q1.setFromAxisAngle(RX, (typeof o.up === 'number' ? o.up : o.up[s])));
      Q[LID_LOW[s]].copy(Q[HEAD]).multiply(Q2).multiply(Q1.setFromAxisAngle(RX, -o.low));
      Q[EYES[s]].copy(Q[HEAD]).multiply(Q2).multiply(Q1.setFromEuler(E3.set(o.gy, o.gx, 0, 'YXZ')));
      onBody(joint[LEGS[s]], P[LEGS[s]]);
      P[FEET[s]].copy(joint[FEET[s]]);
      P[FEET[s]].y += o.rise * 0.12;
      Q[LEGS[s]].copy(bodyQ).multiply(Q1.setFromAxisAngle(RZ, side * o.rise * 0.004));
    }
    onBody(joint[DISC], P[DISC]);
    const turn = Math.atan2(-pack.js.front[0], -pack.js.front[2]);
    Q[DISC].copy(bodyQ).multiply(Q1.setFromAxisAngle(RY, turn)).multiply(Q2.setFromAxisAngle(RX, disc.a));
    for (let i = 1; i < N; i++) {
      uBone.value[i * 2].set(P[i].x, P[i].y, P[i].z, 0);
      uBone.value[i * 2 + 1].set(Q[i].x, Q[i].y, Q[i].z, Q[i].w);
    }
    uEyeLight.value = o.eye;
    uGold.value = o.glow;
    uPupil.value = o.pupil;
    uMoss.value = o.moss;
  }

  // ================================================================ what grows on it
  const raw = pack.data.plants.a, riders = [];
  for (let i = 0; i < raw.length; i += 6) riders.push({ p: vec(raw[i] / 50, raw[i + 1] / 50, raw[i + 2] / 50), s: raw[i + 3] / 500, kind: raw[i + 4], b: raw[i + 5], i: -1, q: new THREE.Quaternion(), off: false });
  /** a point of a piece in the world */
  const at = (b, p, out) => out.copy(p).applyQuaternion(Q[b]).add(P[b]).applyMatrix4(root);
  function plant() {
    for (const o of riders) {
      const hang = o.kind > 5;
      Q1.setFromEuler(E3.set(0, fxR() * TAU, hang ? 0 : (fxR() - 0.5) * 0.12, 'YXZ'));
      o.own = Q1.clone();
      at(o.b, o.p, V3);
      o.i = jungle.add(V3.x, V3.y, V3.z, o.s, o.kind, { q: Q2.copy(rootQ).multiply(Q1), rides: 1, sky: hang ? 0.75 : 0.95, tint: fxR() });
    }
  }
  let seed = 7;
  function fxR() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  /** everything that rides on a piece goes where the piece is */
  function carry() {
    for (const o of riders) {
      at(o.b, o.p, V3);
      Q2.copy(rootQ).multiply(o.kind > 5 ? Q1.identity() : Q[o.b]).multiply(o.own);
      jungle.set(o.i, V3.x, V3.y, V3.z, Q2, o.off ? 0 : o.s);
    }
  }

  let awake = false;
  place();
  plant();
  const hill = {
    stair: pack.js.stair || [[165, 48], [66, 206]], front: vec(...pack.js.front), temple: vec(...pack.js.temple),
    pose, P, Q, root, back, riders, at, uGoldAt, uHum, uHot, disc, HEAD, BODY, DISC, JAW, joint, mat, get awake() { return awake; },
    /** point of the hill (its own space) in the world, and the other way round */
    world: (p, out) => out.copy(p).applyMatrix4(root), local: (p, out) => out.copy(p).applyMatrix4(back),
    /** where the middle of the golden disc hangs */
    discAt: (out) => at(DISC, V4.set(0, -19.5, -0.8), out),
    eyeAt: (s, out) => at(EYES[s], V4.set(0, 0, -11), out),
    /** it begins to move: from now on the small shadow map draws it and its plants */
    wake() { if (awake) return; awake = true; for (const m of still) m.visible = false; for (const m of moving) m.visible = true; jungle.loosen(true); },
    /** it lies still again, where it is */
    settle() { if (!awake) return; awake = false; for (const m of still) m.visible = true; for (const m of moving) m.visible = false; place(); carry(); jungle.loosen(false); },
    /** pose: any of the numbers of ASLEEP */
    set(o) { Object.assign(pose, o); place(); if (awake) carry(); },
    /** sleep: the pose it has when nobody has touched it; o: another one to rest in */
    reset(o = {}) {
      Object.assign(pose, ASLEEP, o);
      disc.a = disc.v = 0;
      uHum.value = 0;
      uHot.value.w = 0;
      uGoldAt.value.w = 1e4;
      for (const p of riders) p.off = false;
      place();
      carry();
      awake = true;
      hill.settle();
    },
    /** takes away what grows within r metres of a point of piece b, until the next reset */
    bare(b, x, y, z, r) { for (const o of riders) if (o.b === b && Math.hypot(o.p.x - x, o.p.y - y, o.p.z - z) < r) o.off = true; awake = true; carry(); hill.settle(); },
    /** the disc is struck. k: how hard */
    strike(k = 1) { disc.v += 1.1 * k; uHum.value = Math.max(uHum.value, 1.2 * k); },
    step(w) {
      if (w <= 0) return;
      disc.v += (-disc.a * 5.2 - disc.v * 0.35) * w;
      disc.a += disc.v * w;
      uHum.value = damp(uHum.value, 0, 0.32, w);
      if (!awake && (Math.abs(disc.v) > 1e-3 || Math.abs(disc.a) > 1e-3)) place();
    },
    look(glass) {
      uRays.value.fromArray(tier.rays);
      const d = V3.set(rootP.x - 60, 150, rootP.z).distanceTo(cam.position), see = core.seen(V3.set(rootP.x - 30, 130, rootP.z), 290, glass), fine = d * U.uPix.value * core.view.DPR / tier.near < 0.42;
      for (const m of [...near, ...far]) m.material = glass ? lens : mat;
      near.forEach((m) => {
        const g = m.geometry, b = g.userData.part * 2;
        m.visible = m.userData.main = see && fine;
        if (!m.visible || !(b >= 0)) return;      // the whole shape in one (high quality)
        const move = uBone.value[b], q = uBone.value[b + 1];
        V3.copy(g.boundingSphere.center).applyQuaternion(Q1.set(q.x, q.y, q.z, q.w)).add(V4.set(move.x, move.y, move.z)).applyMatrix4(root);
        m.visible = m.userData.main = core.seen(V3, g.boundingSphere.radius, glass);
      });
      far.forEach((m) => { m.userData.main = see && !fine; m.visible = m.userData.main || fine && tier.mirror > 0; });
    },
  };
  return hill;
}
