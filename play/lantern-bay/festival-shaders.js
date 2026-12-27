// The light of the festival: the blue hour over a harbour full of lanterns. Everything is the harbour's shader with other colours (shaders.js), and the pieces of all bays bring theirs along.
// uMoonLit: how brightly the moon burns. In the night tide it is 0: there hangs a dark disc in the sky, with a thin cool ring round it, like a lamp that waits.
import { colourShaders } from './colour.js';
import { lensShaders } from './lens.js';
import { shellShaders } from './shells.js';
import { chorusShaders } from './parade.js';
import { runes } from './gates.js';
const patch = (name, s, pairs) => { for (const [a, b] of pairs) { if (!s.includes(a)) throw new Error(`festival-shaders: ${name} has no "${a.slice(0, 60)}"`); s = s.split(a).join(b); } return s; };

export function festivalShaders(look, G) {
  const old = G.COMMON, v3 = (c) => `vec3(${c.map((x) => (+x).toFixed(4)).join(', ')})`, moon = (k) => `#define MOON (${v3(look.moon)} * ${k})`;
  // without a moon the sky, the haze and the water are dark, but not the things one plays with: the whole feast throws its light on them
  const dark = patch('common', old, [[/const vec3 MOON = [^;]*;/.exec(old)[0], moon('uMoonLit')], ['uniform vec3 uHaze, uMid, uTop;', 'uniform float uMoonLit; uniform vec3 uHaze, uMid, uTop;']]), common = `${dark}\n#undef MOON\n${moon('(.58 + .42 * uMoonLit)')}\n`, out = { ...G, COMMON: common }; for (const k in G) if (typeof G[k] === 'string' && k !== 'COMMON') out[k] = G[k].split(old).join(/SKY|WATER|HILL|MIST/.test(k) ? dark : common);
  out.SKY_FRAG = patch('sky', out.SKY_FRAG, [['  gl_FragColor = vec4(c, 1.);\n}', `  if (uMoonLit < .999 && r < 2.2) { // the lamp in the sky that nobody has lit yet
    float dark = 1. - uMoonLit, disc = smoothstep(1.02, .98, r); vec3 stone = vec3(.010, .016, .034) * (.7 + .5 * texture2D(uNoise, q * .11 + .3).r); c = mix(c, stone, disc * dark); c += vec3(.212, .791, .716) * dark * (exp(-pow((r - 1.18) / .035, 2.)) * .34 + exp(-abs(r - 1.18) * 9.) * .05) * (.85 + .15 * sin(uTime * 1.3)); }
  gl_FragColor = vec4(c, 1.);
}`]]);
  return { ...out, ...colourShaders(common), ...lensShaders(common), ...shellShaders(common), ...chorusShaders(common), ...runes(out) };
}
