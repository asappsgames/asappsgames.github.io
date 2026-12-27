// How Ember isle looks: the shared shaders with other words in a few places, and a ground and a sky of its own.
// The ground is black sand at low tide: ripples, puddles that mirror everything, and slow rivers of lava between the islets.
import { shaders } from './shaders.js';
import { runes } from './gates.js';

/** Replaces pieces of a shared shader and shouts when a piece is no longer there. */
function patch(name, text, list) { for (const [a, b] of list) { if (!text.includes(a)) throw new Error(`${name}: the shared shader has changed: ${a.slice(0, 60)}`); text = text.replace(a, b); } return text; }

// Rivers run where a slow noise crosses its middle. bed: 0 in the middle of a river, growing outwards; heat: how much it warms the air above.
const RIVERS = /* glsl */`
uniform float uHeat;             // 1: as always; more in the finish
uniform vec4 uBrook;             // one thin stream more, right in front on a phone: z, how far it winds, where it starts, 1 / half its width (ember-things.js)
float brook(vec2 p) { return abs(p.y - uBrook.x - uBrook.y * (sin(p.x * .52 + uBrook.z) + .42 * sin(p.x * 1.27 + uBrook.z * 1.7))) * uBrook.w; }
uniform float uFlood;            // night tide: how high the lava stands (ember-night.js)
uniform sampler2D uPanes;
uniform vec4 uGlass;             // and where it has turned into glass: middle, how far from there, 0 or 1
float bed(vec2 p) { float n = texture2D(uNoise, p * .0112 + vec2(.31, .17)).r * .74 + texture2D(uNoise, p * .034 + .5).g * .26, on = smoothstep(.40, .56, texture2D(uNoise, p * .0061 + vec2(.77, .21)).b); return min(abs(n - .5) / max(.30 + .70 * on, .05) + (1. - on) * .05, .0235 * brook(p)) / (1. + uFlood * .8); }
float glassAt(vec2 p) { return uGlass.w < .5 ? 0. : smoothstep(0., 2.6, uGlass.z - distance(p, uGlass.xy) + (texture2D(uNoise, p * .11).r - .5) * 5.); }
vec3 warmth(vec2 p) { return mix(vec3(1., .235, .060), vec3(.16, .34, .42), uGlass.w * smoothstep(-1., 4., uGlass.z - distance(p, uGlass.xy))); }          // what colour the rivers give to everything near them
float heatAt(vec2 p) { return max(exp(-bed(p) * 30.), .42 * exp(-brook(p) * .22)) * uHeat; }
/** Coloured glass in lead, lit from below: a tile that ember-night.js works out once. bright: how strongly. */
vec3 panes(vec2 q, float bright) { vec4 g = texture2D(uPanes, q * .0625); return g.rgb * g.rgb * 1.6 * (.72 + .28 * sin(uTime * (.35 + .3 * g.a) + g.a * 60.)) * bright + vec3(.010, .008, .014); }
`;

export function emberShaders(look) {
  const G = shaders(look), common = G.SKY_FRAG.slice(0, G.SKY_FRAG.indexOf('varying vec3 vP;')), head = (s) => s.replace('vec2 mapUv(', RIVERS + 'vec2 mapUv(');
  const air = [['pow(max(d - 26., 0.) * .0115, 1.25)', 'pow(max(d - 30., 0.) * .0052, 1.35)']];                                  // clear air: the mountain is far away
  const SOLID_FRAG = head(patch('solid', G.SOLID_FRAG, [...air,
    ['vec3(.55, .82, .62)', 'vec3(.62, .54, .60)'],
    ['mix(vec3(.032, .042, .090), vec3(.080, .185, .240), up * up)', 'mix(vec3(.052, .028, .058), vec3(.090, .070, .128), up * up)'],
    ['vec3(.050, .092, .142)', 'vec3(.110, .076, .118)'],
    ['  // lamps: soft shadows are baked', '  // the rivers light everything from below, the mountain from behind\n  float heat = heatAt(vP.xz); L += warmth(vP.xz) * (heat * (.30 + 1.1 * (1. - up)) * exp(-max(vP.y, 0.) * .42) * 2.1 + .16 * uHeat * smoothstep(-.1, .9, dot(N, normalize(vec3(-.35, .12, -.93))))) * (.35 + .65 * ao);\n  // lamps: soft shadows are baked'],
    ['c += alb * (.10 + min(k, 1.6)); }', 'c += alb * (.10 + min(k + uWake * .9, 1.6)); }'],                                 // fire lilies open when the bay wakes
    ['  if (emit > .97) {', '  if (emit > .62 && emit < .9) { // molten: it glows by itself, crawls and breathes. On the mountain emit tells how near the stream is, so its banks are smooth\n    float crawl = texture2D(uNoise, vP.xy * .09 + vP.zx * .05 + vec2(0., uTime * .010)).r * .6 + texture2D(uNoise, vP.xy * .31 + vP.zx * .2 + vec2(uTime * .006, uTime * .02)).g * .5;\n    vec3 melt = pow(alb, vec3(1.15)) * vec3(2.9, 1.75, 1.2) * (.35 + 1.35 * smoothstep(.30, .78, crawl)) * (.92 + .12 * sin(uTime * 1.3 + vP.x)) * mix(1., uHeat, .85); float bank = emit + (crawl - .5) * .02; float cool = glassAt(vP.xz), all = step(vP.z, -90.), core = smoothstep(.12, .40, alb.r);\n    if (cool > 0.) melt = mix(melt, panes(vec2(vP.x, vP.y - vP.z * .4) * mix(2.2, .20, all), mix(1.15, 2.4, core) * mix(1., .62 + .55 * max(dot(N, uMoonDir), 0.), all)), cool);                 // the mountain turns into glass as a whole, brightest where its streams were\n    c = mix(c + mix(vec3(.42, .050, .010) * uHeat, vec3(.02, .06, .08), cool) * smoothstep(.685, .728, bank), melt, max(smoothstep(.715, .735, bank), cool * all));\n  } else if (emit > .97) {'],
  ]));
  const GROUND = head(common) + /* glsl */`
varying vec3 vP; uniform sampler2D uReflect, uRipple, uShore; uniform vec2 uScreen; uniform float uMoonOpen;
void main() {
  vec3 v = vP - cameraPosition; float d = length(v); vec3 V = v / d; vec2 p = vP.xz; float t = uTime, near = smoothstep(120., 20., d);
  vec2 uvm = mapUv(p); float inside = step(0., uvm.x) * step(uvm.x, 1.) * step(0., uvm.y) * step(uvm.y, 1.); vec2 ring = texture2D(uRipple, uvm).rg * inside; float shore = texture2D(uShore, uvm).r * inside;
  // the lie of the sand: puddles in the hollows, ripples of the last tide on the backs
  float low = texture2D(uNoise, p * .019 + .13).r * .65 + texture2D(uNoise, p * .061 + .4).g * .35, pud = smoothstep(.540, .495, low - shore * .10), damp = smoothstep(.60, .48, low);
  float warp = texture2D(uNoise, p * .035).b * 7., rip = sin(p.y * 3.1 + p.x * .9 + warp) * .5 + .5; vec2 grain = texture2D(uNoise, mat2(.88, .47, -.47, .88) * p * .83).rg + texture2D(uNoise, mat2(.54, -.84, .84, .54) * p * 2.7).gb - 1.;
  vec2 slope = mix(vec2(.10, .34) * cos(p.y * 3.1 + p.x * .9 + warp) * .55 * near + grain * .5, (texture2D(uNoise, p * .21 + vec2(t * .010, t * .014)).rg - .5) * .10, pud) + ring * mix(.35, 1., pud);
  float cool = glassAt(p); vec3 warm = warmth(p); float r0 = bed(p), wide = .0235 * mix(1., .30, smoothstep(55., 170., d)), lava = 1. - smoothstep(wide * .72, wide, r0 + (texture2D(uNoise, p * .33).r - .5) * .012 + shore * .02);
  // what it mirrors: puddles clearly, damp sand as long soft shine
  vec2 suv = gl_FragCoord.xy / uScreen; suv.y = 1. - suv.y; float st = 1. / (1. + d * .030); vec2 off = vec2(slope.x * .030, slope.y * .060) * st; float len = mix(.060, .010, pud) * st; vec3 r = vec3(0.);
  r += texture2D(uReflect, suv + off + vec2(0., -len)).rgb * .18 + texture2D(uReflect, suv + off * .8 + vec2(0., -len * .5)).rgb * .22 + texture2D(uReflect, suv + off * .6).rgb * .24 + texture2D(uReflect, suv + off * .8 + vec2(0., len * .5)).rgb * .20 + texture2D(uReflect, suv + off + vec2(0., len)).rgb * .16;
  float c1 = 1. - max(dot(normalize(vec3(-slope.x, 1., -slope.y)), -V), 0.), fr = mix(.07 + .17 * damp, .44, pud) + mix(.46, .58, pud) * pow(c1, 2.4);
  vec4 lm = lightAt(p); vec3 lit = lm.rgb + vec3(1., .50, .17) * lm.a * .42; lit /= 1. + 1.1 * luma(lit); float heat = heatAt(p);
  vec3 sand = vec3(.0125, .0105, .0155) * (.55 + .75 * rip * near + .9 * grain.x * near) * mix(1., .45, pud);
  vec3 c = sand * (1. + 22. * lit + warm * vec3(26., 22., 20.) * heat * (.6 + .5 * rip)) + r * fr * vec3(1., .93, .96);
  c += warm * vec3(1., .86, .75) * heat * heat * .035 + lit * pow(clamp(grain.y * 1.2 + .1, 0., 1.), 3.) * .7 * (1. - pud) * near + (lit * .35 + MOON * .08) * clamp(length(ring) * 2.2, 0., 1.) * pud;
  float spark = texture2D(uNoise, p * 5.3).r * texture2D(uNoise, p * 7.9 + .3).g; c += (MOON * (.5 + uMoonOpen * 1.5) + warm * vec3(1., 1.7, 3.) * heat * 2.) * smoothstep(.50, .60, spark) * near * near * (1. - pud) * .5;         // grains of glass in the sand
  if (lava > 0.) { // crust that cracks and drifts on the glowing stream
    float e = .9; vec2 g = vec2(bed(p + vec2(e, 0.)) - bed(p - vec2(e, 0.)), bed(p + vec2(0., e)) - bed(p - vec2(0., e))); vec2 along = normalize(vec2(-g.y, g.x) + 1e-4), q = p * .19 - along * t * .020;
    float n1 = texture2D(uNoise, q).r, n2 = texture2D(uNoise, q * 2.6 + .3).g, crack = max(smoothstep(.050, .0, abs(n1 - .5)), smoothstep(.036, .0, abs(n2 - .52)) * .45), core = smoothstep(wide * .8, 0., r0);
    vec3 hot = mix(vec3(.50, .042, .008), vec3(2.0, .47, .070), crack * (.35 + .75 * core)) * (.55 + .45 * core) * (.9 + .1 * sin(t * .8 + n1 * 20.)); vec3 crust = vec3(.020, .009, .010) + vec3(.22, .020, .004) * core * (.3 + n2);
    vec3 l = mix(crust, hot, clamp(crack * 1.05 + smoothstep(.62, .86, n2) * core * .6, 0., 1.)) * mix(1., uHeat, .8) + r * .05; if (cool > 0.) l = mix(l, panes(p * .82, .85 + .75 * uMoonOpen) + r * .42 + MOON * uMoonOpen * .16 * smoothstep(.55, .8, n1), cool); c = mix(c, l, lava);
  }
  float levee = smoothstep(wide * 1.5, wide * 1.05, r0) * (1. - lava); c = mix(c, vec3(.010, .007, .009) + mix(vec3(.42, .045, .010), vec3(.05, .13, .16), cool) * smoothstep(wide * 1.25, wide, r0) * .45, levee * .85);
  if (cool > .01 && cool < .99) c += vec3(.45, .85, 1.) * (1. - abs(cool * 2. - 1.)) * (.10 + 1.1 * max(lava, levee));                                              // the line where glass is being made
  gl_FragColor = vec4(air(c, vP, .55), 1.);
}`;
  const SKY = common + /* glsl */`
varying vec3 vP; uniform float uStars, uMoonSize, uHeat, uFlood, uMoonOpen; uniform vec3 uPeak; uniform vec4 uSpark;    // uPeak: where the crater stands in the sky. uMoonOpen: how far the shadow has left the moon. uSpark: lightning in the smoke
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 d = normalize(vP - cameraPosition); vec3 c = skyBase(d); float az = atan(d.x, -d.z), pa = atan(uPeak.x, -uPeak.z), h = d.y - uPeak.y;
  // fire on the underside of the haze, strongest over the mountain
  c += vec3(1., .16, .035) * (exp(-pow(abs(az - pa) * 2.6, 1.5)) * exp(-max(d.y, 0.) * 9.) * .15 + exp(-length(vec2((az - pa) * 1.6, h)) * 19.) * .50) * uHeat;
  // smoke: leaves the crater, leans to the right, spreads, is lit from below
  float lean = max(h, 0.) * .75 + .9 * h * h, w = .020 + max(h, 0.) * .34, x = (az - pa - lean) / w; vec2 sp = vec2(x * .42 + .5, h * 3.2 - uTime * .010);
  float n = texture2D(uNoise, sp * vec2(.9, 1.)).r * .6 + texture2D(uNoise, sp * vec2(2.1, 2.4) + .37 - vec2(0., uTime * .008)).g * .4, body = smoothstep(1.25, .15, abs(x) + (n - .5) * 1.5) * smoothstep(-.002, .014, h) * (1. - smoothstep(.22, .62, h));
  float side = texture2D(uNoise, sp * vec2(2.1, 2.4) + vec2(.33, .42) - vec2(0., uTime * .008)).g; vec3 smoke = mix(c * .55 + vec3(.012, .008, .016), vec3(.95, .17, .045), exp(-max(h, 0.) * 10.) * (.35 + .9 * smoothstep(.35, .75, side)) * uHeat * .8) + MOON * .035 * smoothstep(.45, .7, n);
  if (uSpark.z > .004) { // a stroke climbs through the smoke and lights it from inside
    float up = clamp(h / uSpark.y, 0., 1.), jag = (texture2D(uNoise, vec2(h * 1.9 + uSpark.x * 7., uSpark.x * 3.1)).r - .5) * .16 + (texture2D(uNoise, vec2(h * 9. + uSpark.x * 11., .37)).g - .5) * .035, line = abs(az - pa - lean * .8 - jag * smoothstep(0., .03, h)), on = uSpark.z * smoothstep(-.002, .004, h) * smoothstep(1., .75, up);
    float side2 = abs(az - pa - lean * .8 - jag - (h - uSpark.y * .45) * (uSpark.x > .5 ? .9 : -.8)), twig = step(uSpark.y * .45, h) * smoothstep(uSpark.y * .8, uSpark.y * .5, h);
    smoke += vec3(.40, .30, .80) * uSpark.z * (.25 + .9 * n) * exp(-line * 9.); body = max(body, on * exp(-line * 500.)); smoke += vec3(1.5, 1.3, 2.4) * (on * (exp(-line * 620.) * 2.2 + exp(-line * 90.) * .35) + uSpark.z * twig * exp(-side2 * 800.) * 1.2); }
  body *= 1. - .75 * uMoonOpen;
  // thin veils of ash
  vec2 cp = vec2(d.x / max(-d.z, .15), d.y * 5.2); float veil = smoothstep(.50, .82, texture2D(uNoise, cp * vec2(.42, 1.0) + vec2(uTime * .0014, 0.)).r * .65 + texture2D(uNoise, cp * vec2(1.1, 2.5) - vec2(uTime * .002, .2)).g * .35) * smoothstep(.0, .06, d.y) * (1. - smoothstep(.25, .6, d.y)); veil = clamp(veil * (1. + 1.4 * uFlood) * (1. - .8 * uMoonOpen), 0., 1.);
  // stars, and a moon that the shadow of the earth has covered: only its ring burns
  vec2 sq = vec2(az, d.y) * 62.; float s = 0.; for (int i = 0; i < 2; i++) { vec2 o = floor(sq) + float(i) * 57.; float k = hash(o); vec2 q = (vec2(hash(o + 3.1), hash(o + 7.7)) - .5) * .7; s += (pow(k, 9.) * 2.2 + step(.6, k) * .10 * step(.9, uStars)) * smoothstep(.10 + .05 * k, 0., length(fract(sq) - .5 - q)) * (.7 + .3 * sin(uTime * (1. + k * 2.) + k * 40.)); }
  float r = acos(clamp(dot(d, uMoonAt), -1., 1.)) / uMoonSize; vec3 mx = normalize(cross(vec3(0., 1., 0.), uMoonAt)), my = cross(uMoonAt, mx); float ma = atan(dot(d, my), dot(d, mx));
  c += vec3(1., .86, .92) * s * uStars * smoothstep(.03, .12, d.y) * (1. - veil) * smoothstep(1.3, 3., r);
  float rays = texture2D(uNoise, vec2(ma * .60, .12)).r * .6 + texture2D(uNoise, vec2(ma * 1.9, .43 + uTime * .002)).g * .5; vec3 ringc = vec3(1., .78, .66);
  c += (1. - .8 * uMoonOpen) * ringc * (exp(-abs(r - 1.03) * 15.) * 1.5 + exp(-max(r - 1., 0.) * 1.55) * .42 * rays * step(1., r) + exp(-length(vec2(ma - .7, (r - 1.02) * 1.4)) * 16.) * 3.2); c = mix(c, vec3(.012, .006, .016), smoothstep(1.02, .97, r));
  if (uMoonOpen > .001 && r < 4.) { // the shadow slides away; first a single bright bead, at last the whole moon
    vec2 mq = vec2(dot(d, mx), dot(d, my)) / uMoonSize; float bare = smoothstep(.97, 1.03, length(mq - vec2(-.86, -.51) * uMoonOpen * 2.15)), sea = texture2D(uNoise, mq * .11 + .3).r * .6 + texture2D(uNoise, mq * .29).g * .4; vec3 face = vec3(1.16, 1.12, 1.02) * (.62 + .55 * smoothstep(.38, .60, sea));
    c = mix(c, face, bare * smoothstep(1.02, .97, r)); float first = uMoonOpen * exp(-uMoonOpen * 9.) * 24.; c += vec3(1., .96, .90) * (exp(-length(mq - vec2(.86, .51)) * 5.) * first + exp(-max(r - 1., 0.) * 1.3) * .24 * uMoonOpen * step(1., r)); }
  c = mix(c, c * .7 + vec3(.16, .040, .030) * exp(-d.y * 7.) * uHeat, veil * .55); c = mix(c, smoke, clamp(body * 1.15, 0., 1.) * .94);
  gl_FragColor = vec4(c, 1.);
}`;
  const { SPRITE_FRAG, SPRITE_VERT } = runes(G);
  const HILL_FRAG = patch('hills', G.HILL_FRAG, [['vec3(.020, .070, .110)', 'vec3(.040, .018, .046)']]), far = (s) => patch('air', s, air);
  return { SOLID_FRAG, WATER_FRAG: far(GROUND), SKY_FRAG: SKY, HILL_FRAG, SPRITE_FRAG, SPRITE_VERT, GLASS_FRAG: far(G.GLASS_FRAG), GLOBE_FRAG: far(G.GLOBE_FRAG) };
}
