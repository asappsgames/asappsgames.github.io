// The light of the wheel garden: a low sun behind a great wheel. Its spokes cut the light into beams that turn slowly over sky, water and lawns. Everything else is the harbour's shader with other colours (shaders.js).
// uHub: middle and radius of the great wheel.
// uSpoke: x: how far the great wheel has turned, y: how strong the beams are, z: how high the sun has been lifted (0 .. 1, only in the last finish), w: how much of the sun is left (0 at night: then it is the moon).
import { colourShaders } from './colour.js';
const SPOKES = 12;
const patch = (name, s, pairs) => { for (const [a, b] of pairs) { if (!s.includes(a)) throw new Error(`garden-shaders: ${name} has no "${a.slice(0, 60)}"`); s = s.split(a).join(b); } return s; };

export function gardenShaders(look, G) {
  const old = G.COMMON, v3 = (c) => `vec3(${c.map((x) => (+x).toFixed(4)).join(', ')})`, common = patch('common', old, [
    [/const vec3 MOON = [^;]*;/.exec(old)[0], `#define MOON mix(${v3(look.moonlit)}, ${v3(look.moon)}, uSpoke.w)`],              // the same shader for the sun and for the moon that comes after it
    ['uniform vec3 uHaze, uMid, uTop;', 'uniform vec4 uSpoke; uniform vec3 uHaze, uMid, uTop;'],
    ['c += MOON * (pow(m, 14.) * .035 + pow(m, 90.) * .085 + pow(m, 700.) * .20) * exp(-h * 1.5);', 'c += MOON * (pow(m, 5.) * .10 + pow(m, 26.) * .17 + pow(m, 260.) * .42) * exp(-h * 2.2) * (.24 + .76 * uSpoke.w);'],
    ['vec3 haze = HAZE * mix(vec3(1.), vec3(1.55, 1.12, 1.20), uWake * .8);', 'vec3 haze = HAZE * mix(vec3(1.), vec3(1.30, 1.16, 1.0), uWake * .8);'],
  ]), all = (s) => s.split(old).join(common);
  /** How bright the beams of the wheel are in this direction from the sun. */
  const RAYS = /* glsl */`
float spokes(vec2 q) { float a = atan(q.y, q.x), n = a / 6.2831853 * ${SPOKES}. - uSpoke.x / 6.2831853 * ${SPOKES}., gap = abs(fract(n) - .5) * 2., fine = abs(fract(n * 2.37 + .3) - .5) * 2.; return smoothstep(.10, .62, 1. - gap) * (.72 + .28 * smoothstep(.2, .8, fine)); }
`;
  const SKY_FRAG = patch('sky', all(G.SKY_FRAG), [
    ['c += vec3(.85, .95, 1.) * s * uStars', 'c += vec3(.85, .95, 1.) * s * smoothstep(.92, .55, uSpoke.w) * uStars'],                            // no stars as long as the sun is there
    ['float hash(vec2 p)', RAYS + 'float hash(vec2 p)'],
    ['vec3 mc = vec3(.94, .98, .84) * (1.04 - .46 * smoothstep(.42, .74, seas)) * (.82 + .18 * sqrt(max(1. - r * r, 0.)));', 'vec3 mc = mix(vec3(.94, .98, .90) * (1.04 - .46 * smoothstep(.42, .74, seas)) * (.82 + .18 * sqrt(max(1. - r * r, 0.))), mix(vec3(3.1, 1.25, .36), vec3(3.4, 2.1, .95), smoothstep(-.6, .9, q.y)), uSpoke.w);'],
    ['  gl_FragColor = vec4(c, 1.);\n}', '  { float away = r * uMoonSize, beam = spokes(q); c += mix(MOON, vec3(1., .56, .52) * mix(.62, 1., uSpoke.w), smoothstep(.10, .42, d.y)) * uSpoke.y * beam * (.34 * exp(-away * 6.5) + .055 * exp(-away * 1.8)) * smoothstep(1.0, 2.2, r) * smoothstep(-.03, .02, d.y); }\n  gl_FragColor = vec4(c, 1.);\n}'],
  ]);
  const SOLID_FRAG = patch('solid', all(G.SOLID_FRAG), [
    ['mix(vec3(.032, .042, .090), vec3(.080, .185, .240), up * up)', 'mix(mix(vec3(.026, .038, .064), vec3(.066, .134, .160), up * up), mix(vec3(.040, .048, .052), vec3(.150, .205, .165), up * up), uSpoke.w)'],
    ['vec3(.050, .092, .142)', 'mix(vec3(.046, .078, .100), vec3(.135, .120, .078), uSpoke.w)'],
    ['vec3(.55, .82, .62)', 'vec3(.62, .74, .52)'],
    ['void main() {', 'uniform vec4 uHub;\nvoid main() {'],
    // the great wheel stands in the haze before the sun: what looks at the hub, and every edge, has a rim of light
    ['  gl_FragColor = vec4(c, 1.);', `  gl_FragColor = vec4(c, 1.);
  if (abs(vP.z - uHub.z) < 9.) { vec2 o = vP.xy - uHub.xy; float far = length(o) / uHub.w, on = smoothstep(1.5, 1.15, far); o /= max(length(o), .01); gl_FragColor.rgb = gl_FragColor.rgb * (1. - .40 * on) + MOON * 1.5 * smoothstep(.45, .92, -dot(N.xy, o)) * (.30 + .70 * exp(-far * .9)) * on * (.5 + .5 * uSpoke.w); }`],
  ]);
  // the air is clear in the garden: only what is really far melts into the light
  const AIR = 'pow(max(d - 26., 0.) * .0115, 1.25)', CLEAR = 'pow(max(d - 30., 0.) * .0082, 1.3)';
  const HILL_FRAG = patch('hill', all(G.HILL_FRAG), [['vec3(.020, .070, .110)', 'mix(vec3(.018, .050, .062), vec3(.050, .085, .055), uSpoke.w)']]);
  const WATER_FRAG = patch('water', all(G.WATER_FRAG), [
    ['mix(vec3(.006, .050, .062), vec3(.012, .100, .098), smoothstep', 'mix(mix(vec3(.004, .034, .042), vec3(.006, .050, .042), uSpoke.w), mix(vec3(.010, .076, .080), vec3(.018, .108, .074), uSpoke.w), smoothstep'],
    ['vec3(.006, .038, .036)', 'vec3(.014, .040, .022)'],
    ['float road = exp(-pow(abs(dot(normalize(V.xz), normalize(vec2(-uMoonAt.z, uMoonAt.x)))) * 15., 1.6)),', 'float side = dot(normalize(V.xz), normalize(vec2(-uMoonAt.z, uMoonAt.x))), road = exp(-pow(abs(side) * 9., 1.5)) + .35 * uSpoke.y * exp(-abs(side) * 3.2) * (.5 + .5 * sin(side * 58. + uSpoke.x * 6.)),'],
  ]);
  const clear = (s) => (typeof s === 'string' ? s.split(AIR).join(CLEAR) : s), out = { ...G, COMMON: common }; for (const k in G) if (typeof G[k] === 'string' && k !== 'COMMON') out[k] = all(G[k]); Object.assign(out, { SKY_FRAG, SOLID_FRAG, HILL_FRAG, WATER_FRAG, ...colourShaders(common) }); for (const k in out) out[k] = clear(out[k]); return out;
}
