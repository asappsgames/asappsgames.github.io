// Twin shells: light that goes into the mouth of one comes out of its twin, the way the twin looks. Any bay can use them:
//   things: (api, hear) => makeShells(api, hear)    in its kit, and the models shell_0, shell_1, shell_2, shell_foot, shell_fork in its model file (dev/lantern-bay/grotto/shapes.py)
//   shaders: (look) => shellShaders(COMMON)          mother-of-pearl, the fan of rings in front of the mouth, the signs
// In a puzzle: shells: [[i, j, look, pair]] stand still; a row [i, j, look, pair] at the end of `mirrors` can be turned (rules.js). What turns stands on the brass gear of the mirrors, what stands still on stone.
// Which two belong together is told three times, so that nobody has to see colours: by their shape (snail, spire, fan), by the sign that floats over them (moon, star, drop) and by their colour.
// Where a shell looks is told three times too: by its mouth, by a breath of light that comes out of it all the time (twins breathe in the same rhythm), and by the arrow on the ground in front of it.
// When light goes into one, sparks run through the water to the other. A tap makes a shell sing, and its twin answers.
import { FLARE, MOTE, SOFT } from './fx.js';
import { TAU, damp, lin } from './tools.js';
import { lookAngle } from './view.js';

export const PAIRS = [lin('#ffdf9a'), lin('#c9a2ff'), lin('#6fe9dc')], NOTE = [1, 5 / 4, 3 / 2];                      // moon: honey, star: lilac, drop: sea-green. Every pair has its note; the twin answers an octave higher
const MOST = 9, tint3 = `vec3 pairTint(float k) { return k < .5 ? vec3(${PAIRS[0].map((x) => x.toFixed(4))}) : k < 1.5 ? vec3(${PAIRS[1].map((x) => x.toFixed(4))}) : vec3(${PAIRS[2].map((x) => x.toFixed(4))}); }\n`;

/** GLSL: the three signs as distances. q: -1..1, y up. Below 0 is inside. */
const SIGN = /* glsl */`
float signShape(vec2 q, float k) {
  if (k < .5) return max(length(q) - .74, .60 - length(q - vec2(.36, .16)));                                                   // a young moon
  if (k < 1.5) { float a = atan(q.x, q.y), m = TAU_ / 5.; a = abs(mod(a + m * .5, m) - m * .5); vec2 p = length(q) * vec2(sin(a), cos(a)); return dot(p - vec2(0., .84), normalize(vec2(.62, .34))) * .9; }        // a star with five points
  float r = .50; vec2 p = vec2(abs(q.x), q.y + .22); float ball = length(p) - r, tip = dot(p - vec2(0., 1.02), normalize(vec2(1.02 * .87, .5))); return p.y > r * .5 ? max(tip, -p.y) : ball;                       // a drop
}
`;

export function shellShaders(common) {
  return {
    PEARL_FRAG: common + tint3 + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying vec2 vInst; uniform vec3 uMoonDir, uLampPos[4], uLampCol[4]; uniform int uLamps;         // vInst: light in it, pair. vMat.z: how deep inside the mouth
void main() {
  if (vP.y < uClip) discard;
  vec3 N = unit(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.) N = -N; float f = graze(N, V, 2.2), k = vInst.x, inside = vMat.z; vec3 alb = pow(clamp(vCol.rgb, 0., 1.), vec3(2.2)), tint = pairTint(vInst.y);
  float n = texture2D(uNoise, vObj.xy * .35 + vObj.z * .21).r, up = N.y * .5 + .5; vec3 r = reflect(-V, N);
  vec3 L = mix(vec3(.060, .070, .125), vec3(.170, .255, .330), up * up) + MOON * .95 * max(dot(N, uMoonDir) * .8 + .2, 0.) + vec3(.13, .17, .24) * max(dot(N, vec3(.28, .38, .88)), 0.); vec3 spec = vec3(0.);
  for (int i = 0; i < 4; i++) { if (i >= uLamps) break; vec3 d = uLampPos[i] - vP; float r2 = dot(d, d); vec3 l = d * inversesqrt(r2); L += uLampCol[i] * max((dot(N, l) + .3) / 1.3, 0.) / (1. + r2 * .085); spec += uLampCol[i] * pow(max(dot(N, normalize(l + V)), 0.), 34.) / (1. + r2 * .05); }
  vec4 lm = lightAt(vP.xz); lm /= 1. + .9 * max(luma(lm.rgb), lm.a * .5); L += (lm.rgb + vec3(1., .56, .24) * lm.a * .4) * .8; L /= 1. + .2 * luma(L);
  // mother-of-pearl: the colour slides with the eye
  float slide = dot(N, V) * 1.7 + vObj.y * .35 + n * .8; vec3 pearl = .5 + .5 * cos(TAU_ * (slide + vec3(.0, .33, .62)));
  vec3 c = alb * L * (.55 + .45 * vCol.a) * mix(1., .55, inside); c += pearl * (.05 + .22 * f) * (.35 + luma(L)) * mix(.55, 1.25, inside) + skyBase(vec3(r.x, abs(r.y), r.z)) * f * .8 + spec * .5 + tint * f * .10;
  c += tint * inside * (.10 + .04 * sin(uTime * 1.4 + vInst.y * 2.));                                   // a breath of its colour, always
  c += k * (tint * (.30 + .5 * f) * (1. - inside) * .55 + (tint * .8 + vec3(.5, .42, .28)) * inside * inside * (1.9 + .25 * sin(uTime * 9.)));       // light in it: the mouth burns, the wall glows through
  gl_FragColor = vec4(air(c, vP, .2), 1.);
}`,
    ECHO_VERT: common + /* glsl */`
attribute vec4 iS, iT; varying vec2 vQ; varying vec3 vP; varying vec4 vK;                      // iS: middle, size. iT: where it looks, pair, light (above 0 it comes out, below 0 it goes in), how bright
void main() { vQ = position.xy; vK = iT; float c = cos(iT.x), s = sin(iT.x); vec2 q = vec2(position.x + .55, position.y * .9) * iS.w; vP = iS.xyz + vec3(q.x * c - q.y * s, 0., q.x * s + q.y * c); vQ = q / iS.w; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    ECHO_FRAG: common + tint3 + /* glsl */`
varying vec2 vQ; varying vec3 vP; varying vec4 vK;
void main() { // rings that run out of the mouth like a sound, and an arrow where they go
  if (vP.y < uClip) discard; float r = length(vQ), a = atan(vQ.y, vQ.x), side = smoothstep(.62, .50, abs(a)), way = vK.z < 0. ? -1. : 1., k = abs(vK.z);
  float w = fwidth(r) * 1.5, t = fract(r * 3.4 - way * uTime * (.30 + .75 * k)), ring = smoothstep(.0, .16, t) * smoothstep(.52, .30, t) * side * smoothstep(.40, .62, r) * smoothstep(1.16, .96, r);
  vec2 q = vQ - vec2(1.36, 0.); float tip = q.x + abs(q.y) * .80, arrow = smoothstep(w, -w, tip) * smoothstep(-.19 - w, -.19 + w, tip) * smoothstep(.31 + w, .31 - w, abs(q.y));
  gl_FragColor = vec4(pairTint(vK.y) * (ring * (.34 + .8 * k) + arrow * (1.0 + .7 * k) + exp(-r * r * 2.6) * side * .12) * vK.w, 1.);
}`,
    BREATH_VERT: common + /* glsl */`
attribute vec4 iS, iT; varying vec2 vQ; varying vec3 vP; varying vec4 vK;                      // iS: mouth, size. iT: where it looks, pair, light, how bright
void main() { float h = position.y * .5 + .5; vec3 dir = vec3(cos(iT.x), 0., sin(iT.x)), p = iS.xyz + dir * (h * 3.1 + .15) * iS.w, side = normalize(cross(dir, cameraPosition - p)); p += side * position.x * mix(.30, 1.05, h) * iS.w; vQ = vec2(position.x, h); vK = iT; vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    BREATH_FRAG: common + tint3 + /* glsl */`
varying vec2 vQ; varying vec3 vP; varying vec4 vK;
void main() { // three soft arcs, one after the other, like a held note
  if (vP.y < uClip) discard; float x = vQ.x, h = vQ.y + .13 * x * x, u = fract(uTime * .30 + vK.y * .37), side = pow(max(1. - x * x, 0.), 1.5), a = 0.; for (int i = 0; i < 3; i++) { float c = u * 1.5 - float(i) * .17, d = (h - c) * 15.; a += exp(-d * d) * (1. - float(i) * .25); }
  a = a * (1. - smoothstep(.35, 1., vQ.y)) * smoothstep(.0, .06, vQ.y) + .16 * (1. - vQ.y) * (1. - vQ.y); gl_FragColor = vec4(pairTint(vK.y) * a * side * vK.w * (1. - .6 * min(vK.z, 1.)), 1.);
}`,
    SIGN_VERT: common + /* glsl */`
attribute vec4 iS; attribute vec2 iT; varying vec2 vQ; varying vec3 vP; varying vec2 vK;                         // iS: middle, size. iT: pair, how bright
void main() { vQ = position.xy; vK = iT; vP = iS.xyz; vec4 v = viewMatrix * vec4(iS.xyz, 1.); v.xy += position.xy * iS.w; gl_Position = projectionMatrix * v; vec4 near = projectionMatrix * (v + vec4(0., 0., 1.0, 0.)); gl_Position.z = near.z / near.w * gl_Position.w; }`,
    SIGN_FRAG: common + tint3 + SIGN + /* glsl */`
varying vec2 vQ; varying vec3 vP; varying vec2 vK;
void main() {
  if (vP.y < uClip) discard; float r = length(vQ); if (r > 1.) discard; vec2 q = vQ * 1.75; float d = signShape(q, vK.x), w = fwidth(d) + .02, on = smoothstep(w, -w, d), glow = exp(-max(d, 0.) * 6.) * smoothstep(1., .55, r);
  vec3 t = pairTint(vK.x); float a = max(on, .55 * smoothstep(.98, .45, r)); gl_FragColor = vec4((t * (1.15 * on + .22 * glow) + vec3(.35) * on * on) * vK.y, a * clamp(vK.y, 0., 1.) * .8);
}`,
  };
}

/** The shells of a bay. api: from place.js. */
export function makeShells(api, hear) {
  const { THREE, bay, fx, prop, mat, mesh, live, keep, painter, G, sink, models, wish, look } = api; if (!models.shell_0) return { arrange() {}, move() {} };
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const pearl = mat(G.SOLID_VERT, G.PEARL_FRAG, { side: THREE.DoubleSide }, { INST: 1 }), bodies = [0, 1, 2].map((k) => prop('shell_' + k, pearl, 2)), foot = prop('shell_foot', api.materials.wood, MOST), fork = prop('shell_fork', api.brassMat, MOST);
  const light = { ...ADD(THREE), blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide }, ghostMat = mat(G.SOLID_VERT, G.GHOST_FRAG, light, { INST: 1 }), ghosts = bodies.map((b) => { const o = api.many(b.geometry, ghostMat, 1, 9); o.count = 1; o.visible = false; return o; });
  const cards = (attributes, vert, frag, order, o) => { const g = keep(new THREE.InstancedBufferGeometry()); g.index = painter.quad.index; g.setAttribute('position', painter.quad.attributes.position); for (const k in attributes) g.setAttribute(k, attributes[k]); g.instanceCount = 0; g.card = mesh(g, mat(vert, frag, o), order); return g; };
  const eS = live(MOST, 4), eT = live(MOST, 4), sS = live(MOST, 4), sT = live(MOST, 2), bS = live(MOST, 4), breath = cards({ iS: bS, iT: eT }, G.BREATH_VERT, G.BREATH_FRAG, 10.6, { ...ADD(THREE), side: THREE.DoubleSide }), echo = cards({ iS: eS, iT: eT }, G.ECHO_VERT, G.ECHO_FRAG, 9, { ...ADD(THREE), side: THREE.DoubleSide }), signs = cards({ iS: sS, iT: sT }, G.SIGN_VERT, G.SIGN_FRAG, 11.9, light); let list = [], turned = [], still = [];
  /** A shell sings: it swells, its sign lights up, rings run over the water. wait: seconds until then. */
  const sing = (w, wait = 0, loud = 0.6, high = 1) => w.sung.push([wait, loud, high]);
  return {
    get list() { return list; }, sing,
    arrange() {
      list = bay.things.filter((t) => t.kind === 'shell'); turned = list.filter((t) => t.i < bay.mirrors.length); still = list.filter((t) => t.i >= bay.mirrors.length); foot.count = still.length; fork.count = turned.length; echo.instanceCount = signs.instanceCount = breath.instanceCount = list.length;
      const seen = [0, 0, 0]; list.forEach((w, n) => { w.k = w.pair % 3; w.at = seen[w.k]++; w.m_ = n; w.shine = 0; w.was = false; w.rang = -9; w.breath = n * 1.7; w.asked = 0; w.shown = null; w.song = 0; w.sung = []; w.goal_ = w.goal; w.rings = ['shell-pass', NOTE[w.k] * 0.75]; }); bodies.forEach((b, k) => { b.count = seen[k]; }); for (const o of [...bodies, foot, fork]) o.visible = o.count > 0; for (const g of [echo, signs, breath]) g.card.visible = list.length > 0;                    // an empty drawing still costs time, twice with the reflection
    },
    move(t, dt) {
      for (const g of ghosts) g.visible = false; echo.instanceCount = list.length; if (!list.length) return; const wished = wish.mirror?.kind === 'shell' && wish.glow > 0.02 ? wish.mirror : null;
      list.forEach((w, n) => {
        const s = w.size, low = w.y - sink(w), y = low + Math.max(w.lift || 0, -0.03) * 0.8 * s, a = lookAngle(bay.lay, w), tint = PAIRS[w.k], out = w.sent.length > 0, busy = w.on || out || w.shown !== null, c = Math.cos(a), i = Math.sin(a);
        w.shine = damp(w.shine, busy ? 1 : 0, busy ? 9 : 5, dt); w.song = damp(w.song, 0, 2.2, dt);
        if (w.goal !== w.goal_ && !w.held) { if (w.touch > 0.9) sing(w.twin, 0.22, 0.22, 2); w.goal_ = w.goal; } if (w.shown !== null && !w.told) sing(w, 0, 0.45); w.told = w.shown !== null;                             // the twin answers when somebody turns this one
        for (let j = w.sung.length - 1; j >= 0; j--) { const q = w.sung[j]; if ((q[0] -= dt) > 0) continue; w.sung.splice(j, 1); w.song = Math.max(w.song, 0.5 + q[1]); hear.play('shell-song', { volume: 0.30 * q[1] + 0.06, rate: NOTE[w.k] * q[2] * 1.5, pan: hear.pan(w.x, w.y, w.z) }); fx.ripple(w.x + c * 1.2 * s, w.z + i * 1.2 * s, 0.5 * q[1] + 0.15, 0.6, 2.6, 2.8); fx.ripple(w.x + c * 1.2 * s, w.z + i * 1.2 * s, 0.35 * q[1] + 0.1, 0.4, 2.2, 2.8, 0.22); }
        if (w.on && !w.was && t - w.rang > 0.8) { w.rang = t; hear.play('shell-pass', { volume: 0.30, rate: NOTE[w.k] * 0.75, pan: hear.pan(w.x, w.y, w.z) }); } w.was = w.on;
        const hum = 1 + 0.018 * Math.sin(t * 31 + n) * w.shine + 0.06 * w.song; Q.setFromAxisAngle(Y, -a); Q2.setFromAxisAngle(Z, 0.03 * Math.sin(t * 0.8 + w.breath)); M4.compose(P.set(w.x, y, w.z), Q.multiply(Q2), S.setScalar(s * hum * (1 + 0.05 * (w.touch || 0)))); bodies[w.k].setMatrixAt(w.at, M4); bodies[w.k].geometry.attributes.aInst.setXY(w.at, w.shine + 0.8 * w.song + 0.25 * ((w.touch || 0) + (w.glow || 0)), w.k);
        eS.setXYZW(n, w.x, low - 0.96 * s, w.z, 1.62 * s); eT.setXYZW(n, a, w.k, w.on && !out ? -Math.max(0.05, w.shine) : w.shine, (0.42 + 0.5 * w.shine) * bay.up * (w === wished ? 1 - 0.75 * wish.glow : 1)); sS.setXYZW(n, w.x, low + (1.62 + 0.05 * Math.sin(t * 1.3 + w.breath)) * s, w.z, 0.50 * s); sT.setXY(n, w.k, (0.62 + 0.38 * w.shine + 0.5 * w.song) * bay.up); bS.setXYZW(n, w.x + c * 0.45 * s, y, w.z + i * 0.45 * s, s);
        if (y > 0) { fx.glow(w.x + c * 1.4 * s, w.z + i * 1.4 * s, 3.0 * s, tint, 0.10 + 0.30 * w.shine + 0.16 * w.song); if (w.shine > 0.01) { fx.sprite(w.x + c * 0.55 * s, y, w.z + i * 0.55 * s, 1.5 * s, look.gold, 0.42 * w.shine, FLARE, 0.03); fx.sprite(w.x, y, w.z, 2.4 * s, tint, 0.16 * w.shine, SOFT); } }
        if (w.wall) { fx.sprite(w.wall[0], y, w.wall[1], 0.9 * s, look.gold, 0.5 + 0.1 * Math.sin(t * 9), SOFT); w.stop = (w.stop || 0) + dt; if (w.stop > 0.35 && w.stop - dt <= 0.35) hear.play('ratchet', { volume: 0.10, rate: 0.6, pan: hear.pan(w.x, w.y, w.z) }); } else w.stop = 0;          // light on its outside: it ends there
        // the way from shell to shell: a spark with a tail, low over the water, and rings where it goes
        const go = Math.max(w.on ? w.carry : 0, w.asked); if (go > 0.01) {
          const q = w.twin, dx = q.x - w.x, dz = q.z - w.z, far = Math.hypot(dx, dz), N = Math.min(46, Math.ceil(far * 2.2)), sag = Math.min(1.6, far * 0.09), px = -dz / far, pz = dx / far, at = (u) => { const b = Math.sin(Math.PI * u) * sag * (w.i < q.i ? 1 : -1); return [w.x + dx * u + px * b, w.z + dz * u + pz * b]; };
          for (let j = 1; j < N; j++) { const u = j / N; if (u > go) break; const [x, z] = at(u), run = Math.max(0, Math.sin(u * far * 0.42 - t * 5.6)) ** 7, edge = Math.min(1, u * 6, (1 - u) * 6); fx.sprite(x, 0.18 + 0.05 * Math.sin(u * 9 + t * 2), z, 0.13 + 0.38 * run, tint, (0.45 + 2.6 * run) * edge, MOTE); if (run > 0.35) { fx.sprite(x, 0.25, z, 1.25, tint, 0.42 * run * edge, SOFT); if (j % 2) fx.glow(x, z, 2.2, tint, 0.5 * run * edge); if (run > 0.93) fx.sprite(x, 0.25, z, 0.8, tint, 0.7 * edge, FLARE, 0.1); } }
          if (go < 1) { const [x, z] = at(go); fx.sprite(x, 0.3, z, 1.7, tint, 1.1, FLARE, 0.1); fx.glow(x, z, 4, tint, 0.8); } w.beat = (w.beat || 0) + dt; if (w.beat > 0.6) { w.beat = 0; const [x, z] = at((t * 0.31) % 1); fx.ripple(x, z, 0.20, 0.05, 1.1, 2.2); }
        }
      });
      still.forEach((w, n) => { foot.setMatrixAt(n, M4.compose(P.set(w.x, w.y - sink(w), w.z), Q.setFromAxisAngle(Y, -lookAngle(bay.lay, w)), S.setScalar(w.size))); foot.geometry.attributes.aInst.setXY(n, 0, 0); });
      turned.forEach((w, n) => { fork.setMatrixAt(n, M4.compose(P.set(w.x, w.y - sink(w) + Math.max(w.lift, -0.03) * 0.8 * w.size, w.z), Q.setFromAxisAngle(Y, -lookAngle(bay.lay, w)), S.setScalar(w.size))); fork.geometry.attributes.aInst.setXY(n, w.touch * 0.35 + w.glow * 0.20 + w.chosen * 0.16, 0); });
      // the image of light of a hint: a shell that looks the way the real one should
      if (wished) { const w = wished, g = ghosts[w.k], a = 2 * wish.angle - bay.lay.turn, n = list.length, beat = 0.80 + 0.30 * Math.sin(t * 3.4); echo.instanceCount = n + 1; eS.setXYZW(n, w.x, w.y - 0.90 * w.size, w.z, 2.15 * w.size); eT.setXYZW(n, a, w.k, 1, 1.7 * wish.glow * beat); g.visible = true; g.setMatrixAt(0, M4.compose(P.set(w.x, w.y, w.z), Q.setFromAxisAngle(Y, -a), S.setScalar(w.size * 1.10))); g.instanceMatrix.needsUpdate = true; painter.U.uGhost.value = wish.glow * (0.70 + 0.26 * Math.sin(t * 3.4)); fx.sprite(w.x, w.y - 1.42 * w.size, w.z, 1.8 * w.size, look.gold, 0.7 * wish.glow, 4); { const x = w.x + Math.cos(a) * 0.7 * w.size, z = w.z + Math.sin(a) * 0.7 * w.size, l = 2.7 * w.size; fx.beam(x, w.y, z, x + Math.cos(a) * l, w.y, z + Math.sin(a) * l, look.warm, 0.62 * wish.glow * beat, 0, l, 1, 0); fx.sprite(x + Math.cos(a) * l, w.y, z + Math.sin(a) * l, 0.9 * w.size, look.gold, 0.8 * wish.glow * beat, FLARE, 0.05); } }
      for (const o of [...bodies, foot, fork]) { o.instanceMatrix.needsUpdate = true; o.geometry.attributes.aInst.needsUpdate = true; } for (const q of [eS, eT, sS, sT, bS]) q.needsUpdate = true;
    },
  };
}
const ADD = (THREE) => ({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
