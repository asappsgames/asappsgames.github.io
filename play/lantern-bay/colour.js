// Coloured light: the three dyes, their mixtures, their signs, and the panes of ice glass that give them. Any bay can use this:
//   things: (api, hear) => makePanes(api, hear)     in its kit, and the models pane_base, pane_frame, pane_glass in its model file
//   shaders: (look) => colourShaders(COMMON)        for lamps that show their sign
// Every dye has a sign as well as a colour, for eyes that do not tell the colours apart: rose is a ring, green is stripes, blue is dots.
// A mixture wears the signs of all its dyes, so a violet lamp (ring and dots) says by itself what it needs. rules.js knows the dyes as bits: 1 rose, 2 green, 4 blue.
import { FLARE, SOFT } from './fx.js';
import { damp, lin } from './tools.js';

const CHIME = { 1: 1, 2: 9 / 8, 4: 3 / 2 };                                           // playback rate of the chime: every dye has its note
/** Colour of light by the sum of its dyes (0: plain). */
export const DYE = [lin('#ffe6bd'), lin('#ff3a66'), lin('#25e884'), lin('#ffb02e'), lin('#2f7dff'), lin('#a94dff'), lin('#25d3ea'), lin('#ffffff')];
/** What such light throws on the world around it. The eye takes green for much brighter than rose or blue, so all are brought to the same brightness. */
export const CAST = DYE.map((c) => { const luma = 0.25 * c[0] + 0.6 * c[1] + 0.15 * c[2]; return c.map((x) => x * Math.min(1, 0.27 / luma)); });
const tints = `vec3 dyeTint(float m) { ${DYE.map((c, i) => `${i < 7 ? `if (m < ${i}.5) ` : ''}return vec3(${c.map((x) => x.toFixed(4)).join(', ')});`).join(' ')} }`;

/** GLSL: the signs. dyes: the sum of the bits. */
export const SIGNS = /* glsl */`
${tints}
float bit(float m, float b) { return mod(floor(m / b + .01), 2.); }
// q: from the middle, -1..1. w: how soft the edges are. 1 on the sign, 0 beside it
float signOf(vec2 q, float dyes, float w) {
  float rose = bit(dyes, 1.), green = bit(dyes, 2.), blue = bit(dyes, 4.), r = length(q), many = rose + green + blue, s = 0.;
  if (rose > .5) { s = smoothstep(.105 + w, .105 - w, abs(r - (many > 1.5 ? .74 : .50))); if (many > 1.5) q /= .62; }
  if (green > .5) { vec2 p = abs(q); float bar = min(abs(p.y - .42), p.y); if (blue > .5) bar = p.y; s = max(s, smoothstep(.115 + w, .115 - w, bar) * smoothstep(.62 + w, .62 - w, p.x + p.y * .35)); }
  if (blue > .5) { float d = 9.; if (green > .5) { d = abs(length(vec2(q.x, abs(q.y) - .50))); } else { d = min(length(q - vec2(0., .40)), min(length(q - vec2(-.38, -.26)), length(q - vec2(.38, -.26)))); } s = max(s, smoothstep(.20 + w, .20 - w, d)); }
  return s;
}
// the same signs, small, drifting along a beam. p: metres along it and across. dye: 1 rose, 2 green, 3 blue
float signInBeam(vec2 p, float dye) {
  float k = floor(p.x / 2.6); vec2 q = vec2(p.x - (k + .5) * 2.6, p.y) / .30;
  if (dye < 1.5) return smoothstep(.26, .10, abs(length(q) - .72));
  if (dye < 2.5) return smoothstep(.22, .08, abs(abs(q.x) - .45)) * smoothstep(1.05, .85, abs(q.y));
  return smoothstep(.44, .26, length(vec2(abs(q.x) - .62, q.y)));
}
// what a lamp shows, packed into one number by signCode
void unpackSign(float v, out float wish, out float got, out float shiver) { wish = mod(floor(v), 8.); got = floor(v / 8.); shiver = clamp(fract(v) * 1.02, 0., 1.); }`;
/** wish and got: sums of dyes. shiver 0..1: how clearly the lamp says no. */
export const signCode = (wish = 0, got = 0, shiver = 0) => wish + 8 * got + Math.min(0.98, shiver);

/** Glass of lamps with their sign, and of panes. common: the COMMON of the bay's shaders. */
export function colourShaders(common) {
  const head = common + SIGNS + /* glsl */`
varying vec3 vP, vN, vObj; varying vec4 vCol, vMat, vVis; varying vec2 vInst;
`;
  return {
    GLOBE_FRAG: head + /* glsl */`
void main() {
  if (vP.y < uClip) discard;
  vec3 N = unit(vN), V = normalize(cameraPosition - vP); float nv = clamp(dot(N, V), 0., 1.), f = graze(N, V, 2.5), k = vInst.x, wish, got, no; unpackSign(vInst.y, wish, got, no);
  vec3 r = reflect(-V, N), sky = skyBase(vec3(r.x, abs(r.y) * .4, r.z)), side = normalize(vec3(V.z, 0., -V.x)), up = cross(V, side); vec2 q = vec2(dot(N, side), dot(N, up)) * 1.18;
  float shine = pow(max(dot(N, normalize(vec3(-.45, .75, .3))), 0.), 60.); vec3 c;
  if (wish < .5) {
    vec3 rest = sky * (.30 + 1.1 * f) + vec3(.05, .10, .12) * (.55 + .45 * nv) + vec3(.22, .32, .34) * f;
    c = mix(rest, dyeTint(0.) * (.9 + 1.0 * nv) + vec3(1., .92, .74) * pow(nv, 5.) * 3.2, clamp(k, 0., 1.));
  } else {
    vec3 tint = dyeTint(wish); float w = fwidth(q.x) * .9 + .02, s = signOf(q, wish, w) * smoothstep(.30, .55, nv);
    vec3 rest = sky * (.18 + .9 * f) + tint * (.055 + .10 * nv + .30 * f) + (tint * .75 + .14) * s * (1. + .2 * sin(uTime * 1.3 + vP.x));                          // asleep: dark glass, its sign glows a little
    float spit = smoothstep(.30, .92, sin(uTime * 17. + q.y * 5.) * sin(uTime * 7.3)); rest *= 1. - .35 * no;                                                      // the wrong light: the glass stays dull, and the flame only sputters
    vec3 wrong = dyeTint(got) * (got > .5 ? 1. : .6) * (.35 + .65 * nv) * (.07 + .93 * spit) * .55; rest += wrong * no * (1. - s) * step(.02, no);
    vec3 burn = tint * (1.0 + .9 * nv) + (tint * .4 + .6) * pow(nv, 4.) * 1.1; burn = mix(burn, tint * .16, s * .88);                                   // awake: the sign stands dark in the light
    c = mix(rest, burn, clamp(k, 0., 1.));
  }
  gl_FragColor = vec4(air((c + MOON * shine * .8) * (1. + .04 * sin(uTime * 7. + vP.x) * k) * (1. + max(k - 1., 0.)), vP, 0.), 1.);
}`,
    PANE_FRAG: head + /* glsl */`
void main() {                                                                                    // vInst: light in it, dye
  if (vP.y < uClip) discard;
  vec3 N = unit(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.) N = -N; float f = graze(N, V, 3.), k = vInst.x; vec2 q = vObj.xy / .80;
  vec3 tint = dyeTint(vInst.y), r = reflect(-V, N), sky = skyBase(vec3(r.x, abs(r.y) * .5, r.z)); float w = fwidth(q.x) + fwidth(q.y) + .012, s = signOf(q * 1.12, vInst.y, w);
  vec2 h = abs(q); float rim = max(h.y * .866 + h.x * .5, h.x), hex = smoothstep(.86, 1.12, max(h.x * .866 + h.y * .5, h.y));
  float frost = texture2D(uNoise, vObj.xy * .55 + .2).r * .6 + texture2D(uNoise, vObj.xy * 1.9).g * .4, vein = smoothstep(.030, .0, abs(texture2D(uNoise, vObj.xy * .8 + .5).b - .5)) * .5;
  vec3 deep = mix(texture2D(uNoise, vec2(vObj.xy - V.xy * .25) * .7).rrr, vec3(.5), .3);
  vec3 c = tint * (.10 + .16 * frost + .10 * deep.x) + sky * (.25 + 1.2 * f) + tint * vein * .35 + tint * hex * .5 * (.5 + frost);                      // ice with colour in it
  c += tint * s * .95 + s * .16;
  c += k * (tint * (.85 + 1.1 * exp(-dot(q, q) * 3.)) + (tint * .3 + .7) * 1.3 * exp(-dot(q, q) * 26.)); c = mix(c, (tint * .55 + .55) * 1.7, s * k * .8);
  gl_FragColor = vec4(air(c, vP, .2), 1.);
}`,
  };
}

/** The panes of a bay: each hangs in a fork and swings round to the light that comes. api: from place.js. */
export function makePanes(api, hear) {
  const { THREE, bay, fx, prop, mat, G, sink } = api, MOST = 6, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const base = prop('pane_base', api.materials.wood, MOST), frame = prop('pane_frame', api.materials.wood, MOST), glass = prop('pane_glass', mat(G.SOLID_VERT, G.PANE_FRAG, {}, { INST: 1 }), MOST), all = [base, frame, glass];
  return {
    arrange() { bay.panes.forEach((p, i) => { p.yaw = p.goal = p.rest = 0.35 - (i % 3) * 0.35; p.dark = 9; p.rings = ['pane', CHIME[p.value]]; }); for (const o of all) o.count = bay.panes.length; },
    move(t, dt) {
      for (const p of bay.panes) {
        const i = p.n, y = p.y - sink(p), s = p.size, tint = DYE[p.value]; if (p.on && !p.was && t - (p.rang ?? -9) > 1) { p.rang = t; hear.play('pane', { volume: 0.34, rate: CHIME[p.value], pan: hear.pan(p.x, p.y, p.z) }); } p.was = p.on; const comes = p.incoming ?? p.shown ?? null; p.lit = damp(p.lit, p.on || comes !== null ? 1 : 0, 8, dt);          // shown: a tap has asked what it does (guide.js)
        // it faces the light, with whichever side is nearer; one second after the light has gone it swings back, so that one can see its colour and sign again; at rest it moves a little in the night air
        p.dark = comes !== null ? 0 : p.dark + dt; if (comes !== null || p.dark > 1) { const d = (comes !== null ? Math.PI / 2 - comes : p.rest) - p.yaw; p.goal = p.yaw + Math.atan2(Math.sin(d * 2), Math.cos(d * 2)) / 2; }
        p.yaw = damp(p.yaw, p.goal, p.dark > 1 ? 2.6 : 7, dt); const swing = p.yaw + Math.sin(t * 0.7 + i * 2.1) * 0.05 * (1 - p.lit);
        base.setMatrixAt(i, M4.compose(P.set(p.x, y, p.z), Q.identity(), S.setScalar(s))); M4.compose(P, Q.setFromAxisAngle(Y, swing), S); frame.setMatrixAt(i, M4); glass.setMatrixAt(i, M4);
        glass.geometry.attributes.aInst.setXY(i, p.lit, p.value); frame.geometry.attributes.aInst.setXY(i, 0, 0);
        fx.glow(p.x, p.z, 3.2 * s, tint, 0.10 + 0.55 * p.lit); if (p.lit > 0.01) { fx.sprite(p.x, y, p.z, 1.7 * s, tint, 0.30 * p.lit, FLARE, 0.05); fx.sprite(p.x, y, p.z, 2.4 * s, tint, 0.16 * p.lit, SOFT); } else if (y > 0.5) fx.sprite(p.x, y, p.z, 1.5 * s, tint, 0.05, SOFT);
      }
      for (const o of all) { o.instanceMatrix.needsUpdate = true; o.geometry.attributes.aInst.needsUpdate = true; }
      // a lamp that has had the wrong light for a while says so, once
      for (const l of bay.lamps) { l.no = l.got && !l.on ? (l.no || 0) + dt : 0; if (l.no >= 0.7 && l.no - dt < 0.7) hear.play('refuse', { volume: 0.30, pan: hear.pan(l.x, l.y, l.z) }); }
    },
  };
}
