// Whirls: glass balls with a small eddy inside that takes a beam round by one step (45 degrees) and lets it go on; never back. Any bay can use them:
//   things: (api, hear) => makeLenses(api, hear)    in its kit, and the models whirl_base, whirl_ball, whirl_ring, whirl_left in its model file
//   shaders: (look) => lensShaders(COMMON)          glass and ground marks
// In a puzzle: lenses: [[i, j, 1 | -1]]. 1 turns the light to the right (clockwise, seen from above), -1 to the left; colour goes through unchanged (rules.js).
// Which way a whirl turns is told four times, so that nobody has to guess: arrows run round its foot, its brass fins lean that way, the eddy turns that way, and right is honey, left is sea-green.
import { FLARE, SOFT } from './fx.js';
import { TAU, damp, lin } from './tools.js';

const TINT = { 1: lin('#ffc46a'), '-1': lin('#5fe6d0') }, NOTE = { 1: 1, '-1': 4 / 5 }, MOST = 6;

export function lensShaders(common) {
  const tint = /* glsl */`vec3 whirlTint(float w) { return w > 0. ? vec3(${TINT[1].map((x) => x.toFixed(4))}) : vec3(${TINT[-1].map((x) => x.toFixed(4))}); }\n`;
  return {
    WHIRL_FRAG: common + tint + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying vec2 vInst;                                 // vInst: light in it, way
void main() {
  if (vP.y < uClip) discard;
  vec3 N = unit(vN), V = normalize(cameraPosition - vP), side = normalize(vec3(V.z, 0., -V.x)), up = cross(V, side), tint = whirlTint(vInst.y); float nv = clamp(dot(N, V), 0., 1.), f = graze(N, V, 2.6), k = vInst.x, way = vInst.y; vec2 u = vec2(dot(N, side), dot(N, up));
  // the world behind it, upside down as in every ball of glass
  float bent = 1. / (1.25 - .75 * dot(u, u)); vec3 dir = normalize(-V - side * u.x * bent * .9 - up * u.y * bent * .9); vec3 c = skyBase(dir) * (.80 + .3 * nv);
  c = mix(c, c * .35 + vec3(.05, .05, .035), smoothstep(.02, -.30, dir.y) * .7); vec4 l = lightAt(vP.xz + vec2(-u.x, .6) * 2.); vec3 near = l.rgb + vec3(1., .58, .26) * l.a * .5; near /= 1. + 1.4 * luma(near); c += near * .25;
  // the eddy: a disc through the middle of the ball, tilted towards us
  vec3 pn = normalize(vec3(0., .80, .60)), e1 = vec3(1., 0., 0.), e2 = cross(e1, pn), o = vObj / .80, rd = normalize(mix(-V, -N, .30)); float hit = -dot(o, pn) / dot(rd, pn); vec3 q = o + rd * hit; vec2 d = vec2(dot(q, e1), -dot(q, e2)); float r = length(d), th = atan(d.y, d.x) * way;            // th grows the way it turns
  float t = uTime * (1.1 + 1.7 * min(k, 1.)), inside = smoothstep(.93, .80, r) * step(-.02, hit), arm = cos(3. * (th - t) + 5.2 * log(r + .10)), fine = cos(5. * (th - t * 1.4) + 8. * log(r + .16) + 1.); float line = smoothstep(.55, .99, arm) * smoothstep(.0, .22, r) + .35 * smoothstep(.72, 1., fine) * smoothstep(.1, .35, r), eye = exp(-r * r * 30.);
  c += tint * inside * (line * (.42 + 1.5 * k) + eye * (.5 + 1.6 * k)) + tint * inside * .07;
  // light that goes through: warm glow in the middle, bright rim
  c += k * (tint * .5 + vec3(.5, .40, .25)) * (.22 + 1.5 * exp(-dot(u, u) * 7.)); vec3 rf = reflect(-V, N); c += skyBase(vec3(rf.x, abs(rf.y), rf.z)) * f * 1.5 + tint * f * (.30 + .9 * k);
  c += (MOON * .5 + .75) * (exp(-dot(u - vec2(-.38, .52), u - vec2(-.38, .52)) * 70.) * 1.6 + smoothstep(.10, .0, abs(length(u - vec2(-.05, .02)) - .80)) * smoothstep(.2, .9, dot(normalize(u + 1e-4), vec2(-.55, .83))) * .28);
  gl_FragColor = vec4(air(c, vP, 0.), 1.);
}`,
    SWIRL_VERT: common + /* glsl */`
attribute vec4 iS; attribute vec2 iT; varying vec2 vQ; varying vec3 vP; varying vec2 vK;                         // iS: middle, size. iT: way, how bright
void main() { vQ = position.xy; vK = iT; vP = iS.xyz + vec3(position.x, 0., position.y) * iS.w; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    SWIRL_FRAG: common + tint + /* glsl */`
varying vec2 vQ; varying vec3 vP; varying vec2 vK;
void main() {
  if (vP.y < uClip) discard; float r = length(vQ); if (r > 1.) discard; float way = vK.x, a = atan(vQ.y, vQ.x) / TAU_ * 8. * way - uTime * .55, x = (r - .80) / .115;     // arrows that run round; a grows the way the light is turned
  float f = fract(a + abs(x) * .16) - .5, arrow = smoothstep(.17, .11, abs(f)) * smoothstep(1.06, .92, abs(x)), line = exp(-pow((r - .965) / .012, 2.)) * .8 + exp(-pow((r - .635) / .012, 2.)) * .6, glow = exp(-x * x * .7) * .12; float run = .72 + .28 * sin(a * TAU_ / 8. * 2.);
  gl_FragColor = vec4(whirlTint(way) * (arrow * run + line + glow) * vK.y, 1.);
}`,
  };
}

/** The whirls of a bay. api: from place.js. */
export function makeLenses(api, hear) {
  const { THREE, bay, fx, prop, mat, mesh, live, keep, painter, G, sink, models } = api; if (!models.whirl_ball) return { arrange() {}, move() {} };
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), base = prop('whirl_base', api.materials.wood, MOST), rings = { 1: prop('whirl_ring', api.brassMat, MOST), '-1': prop('whirl_left', api.brassMat, MOST) }, ball = prop('whirl_ball', mat(G.SOLID_VERT, G.WHIRL_FRAG, {}, { INST: 1 }), MOST), all = [base, rings[1], rings[-1], ball];
  const g = keep(new THREE.InstancedBufferGeometry()), iS = live(MOST, 4), iT = live(MOST, 2); g.index = painter.quad.index; g.setAttribute('position', painter.quad.attributes.position); g.setAttribute('iS', iS); g.setAttribute('iT', iT); g.instanceCount = 0;
  mesh(g, mat(G.SWIRL_VERT, G.SWIRL_FRAG, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide }), 9); let list = [];
  return {
    arrange() { list = bay.things.filter((t) => t.kind === 'lens'); list.forEach((w, i) => { w.n = i; w.turn = i * 1.3; w.rang = -9; w.was = false; w.rings = ['deep-lens', NOTE[w.value]]; }); base.count = ball.count = g.instanceCount = list.length; for (const k of [1, -1]) rings[k].count = list.filter((w) => w.value === k).length; },
    move(t, dt) {
      if (!list.length) return; const seen = { 1: 0, '-1': 0 };
      for (const w of list) {
        const y = w.y - sink(w), s = w.size, tint = TINT[w.value]; if (w.on && !w.was && t - w.rang > 1) { w.rang = t; hear.play('deep-lens', { volume: 0.34, rate: NOTE[w.value], pan: hear.pan(w.x, w.y, w.z) }); } w.was = w.on; w.lit = damp(w.lit || 0, w.on || (w.shown ?? null) !== null ? 1 : 0, 7, dt); w.turn += dt * (0.35 + 1.5 * w.lit); const e = 0.03 * Math.sin(t * 1.1 + w.n * 2) * s;
        base.setMatrixAt(w.n, M4.compose(P.set(w.x, y, w.z), Q.identity(), S.setScalar(s))); base.geometry.attributes.aInst.setXY(w.n, 0, 0); ball.setMatrixAt(w.n, M4); ball.geometry.attributes.aInst.setXY(w.n, w.lit, w.value);
        const o = rings[w.value], i = seen[w.value]++; o.setMatrixAt(i, M4.compose(P.set(w.x, y + e, w.z), Q.setFromAxisAngle(Y, -w.value * w.turn), S)); o.geometry.attributes.aInst.setXY(i, 0.20 * w.lit, 0);
        iS.setXYZW(w.n, w.x, y - 1.42 * s, w.z, 1.72 * s); iT.setXY(w.n, w.value, (0.34 + 0.55 * w.lit) * bay.up); fx.glow(w.x, w.z, 3.4 * s, tint, 0.10 + 0.32 * w.lit);
        if (w.lit > 0.01) { fx.sprite(w.x, y, w.z, 1.9 * s, tint, 0.34 * w.lit, FLARE, 0.03); fx.sprite(w.x, y, w.z, 2.6 * s, tint, 0.15 * w.lit, SOFT); for (let k = 0; k < 6; k++) { const a = w.value * (t * 2.2 + k * TAU / 6), r = (0.95 + 0.12 * Math.sin(t * 3 + k * 2)) * s; fx.sprite(w.x + Math.cos(a) * r, y + 0.16 * Math.sin(t * 2 + k) * s, w.z + Math.sin(a) * r, 0.13, tint, 1.3 * w.lit, 1); } }
      }
      for (const o of all) { o.instanceMatrix.needsUpdate = true; o.geometry.attributes.aInst.needsUpdate = true; } iS.needsUpdate = iT.needsUpdate = true;
    },
  };
}
