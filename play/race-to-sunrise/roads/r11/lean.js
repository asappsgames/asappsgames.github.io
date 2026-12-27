// The things of the garden share one long shader with some forty materials. A chip keeps room for the dearest of them at every single point, even for a blade of grass, so each family of things gets a shader of its own that holds only what it is made of. The picture is the same to the last bit; it only costs less.
// The text is cut at its `else if (m == 57)` lines. If those lines are not where they were (shaders.js belongs to all roads), the long shader stays.
import * as THREE from 'three';

/** Families: a thing gets the first one that holds all its materials. Few of them, because every one is a program more to build while the road loads: blades of grass, mushrooms, the other plants; and of what stands still the plain things, the richer ones, the rest. Whatever moves in a way of its own (LIVE_VS) has a program of its own anyway and gets one that holds just its kinds. */
const PLAIN = [0, 1, 8, 9, 13, 16, 19, 50, 51, 52, 58, 59, 63, 66, 69, 71, 78, 79, 80, 85], LIGHT = [...PLAIN, 18, 60, 70, 72, 75, 84, 87, 88, 91, 92, 93, 94], sets = (L) => L.map((f) => new Set(f)), PLANTS = sets([[50], [53, 54, 55]]), STILL = sets([PLAIN, LIGHT]);
/** Bending plants that stand in the kitchen of r11b, too, and need the light of its window; the others do without. */
const HOME = new Set(['geranium']);

/** Keeps of a chain of `if (m == 1) … else if (m == 2) …` only the links whose number is in the set. */
function chain(text, from, to, set, always = null) {
  const i = text.indexOf(from), j = text.indexOf(to, i); if (i < 0 || j < 0) return null; const links = text.slice(i, j).split(/(?=\n  else if \(m [=>]= \d+)|(?=\n#ifdef [A-Z]+\n  else if)/), kept = links.filter((l) => (always && l.includes(always)) || (!l.startsWith('\n#ifdef') && [...l.split('{')[0].split(';')[0].matchAll(/m == (\d+)/g)].some((x) => set.has(+x[1])))); if (!kept.length) return null;
  kept[0] = kept[0].replace(/^\n  else if/, '\n  if'); return text.slice(0, i) + kept.join('') + text.slice(j);
}
/** The shader of the things (propFS of shaders.js with a PROP of ours) for a few materials only, or null. */
export function lean(text, set, home = true) {
  let t = chain(text, '\n  if (m == 0) ', '\n#ifdef ROOMS\n  else if (m >= 31)', set, 'propMore(m,'); t = t && chain(t, '\n  if (m == 50) ', '\n  //@ for all', set.has(50) || [...set].some((m) => m > 49) ? set : new Set([50])); if (!t) return null;
  if (!home) { const i = t.indexOf('\n  //@ kitchen'), j = t.indexOf('\n  //@ end'); if (i > 0 && j > i) t = t.slice(0, i) + t.slice(j); } return t;
}
/** Gives every kit of the place its lean shader. */
export function slim(place, keep) {
  const all = place.kits.all.filter((K) => K.near.m.material.fragmentShader?.includes('void propMore(int m')), of = (K) => { const s = new Set(); for (const g of [K.near.g, K.far?.g]) if (g) for (const x of g.attributes.aMat.array) s.add(Math.round(x)); return s; }, users = new Map(), made = new Map();
  for (const K of all) { const m = K.near.m.material; if (!users.has(m)) users.set(m, []); users.get(m).push([K, of(K)]); }
  for (const [m, L] of users) {
    const plants = 'PLANT' in m.defines && !('TULIP' in m.defines), still = !/PLANT|TULIP|HANG|WING|FISH/.test(Object.keys(m.defines).join()) && L.length > 4; const rest = (G) => new Set(L.filter(([K, s]) => !HOME.has(K.name) && !G.some((F) => [...s].every((x) => F.has(x)))).flatMap(([, s]) => [...s]));
    for (const [K, s] of L) {
      if ([...s].some((x) => x === 5 || (x > 30 && x < 50))) continue; const own = HOME.has(K.name), G = plants ? PLANTS : still ? STILL : [], f = own ? -1 : G.findIndex((F) => [...s].every((x) => F.has(x))), F = own ? s : f >= 0 ? G[f] : rest(G), key = m.uuid + (own ? K.name : f); let n = made.get(key);
      if (n === undefined) { const text = lean(m.fragmentShader, F, own || !plants); n = text && keep(new THREE.ShaderMaterial({ glslVersion: m.glslVersion, vertexShader: m.vertexShader, fragmentShader: text, uniforms: m.uniforms, defines: Object.fromEntries(Object.entries(m.defines).filter(([k]) => k !== 'ROOMS')), side: m.side, transparent: m.transparent, depthWrite: m.depthWrite, blending: m.blending })); if (!text) console.warn('r11: a shader could not be cut, the long one stays: ' + K.name); made.set(key, n); }
      if (n) for (const o of [K.near, K.far, K.mir]) if (o) o.m.material = n;
    }
  }
}

/** What lies along the road (sideFS with a SIDE of ours): without the materials of the town, which none of our walls uses. */
export function slimSides(place, keep) {
  const o = place.walls, m = o.material, set = new Set([...o.geometry.attributes.aM.array].map(Math.round)); if (place.boards || [...set].some((x) => x > 0 && x < 20)) return; const i = m.fragmentShader.indexOf('\n  if (m == 1) {'), j = m.fragmentShader.indexOf('\n  else if (m >= 20) sideMore('); if (i < 0 || j < i) { console.warn('r11: the walls could not be cut, their long shader stays'); return; }
  o.material = keep(new THREE.ShaderMaterial({ glslVersion: m.glslVersion, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader.slice(0, i) + m.fragmentShader.slice(j).replace('\n  else if', '\n  if'), uniforms: m.uniforms, defines: m.defines, side: m.side }));
}

/* ------------------------------------------------------------------ the road: tiles, slates, moss, bricks, ruler, blocks, wool, sticks, cloth are links of one chain, `if (s < 554.) … else if (s < 1510.) …` */
/** Draws the road as a few meshes, each with a shader that knows only its own stretch. groups: [[first link, last link], ...]; neighbours share a link, and one mesh ends where the next begins in the middle of it (cuts, in the metres of the chain). name: the function the chain is in. old: turns a metre as it is driven into one of the chain. Of the lakes on the road only the four next ones are reckoned.
 *  Returns see(at), to be called after place.window(). */
export function stretches(place, { put, keep }, { groups, cuts, name, old = (s) => s }) {
  const A = place.asphalt, m = A.material, { g, rows } = place.long[0][0], src = m.fragmentShader, i = src.indexOf(`void ${name}(`), j = src.indexOf('\n  // the moon shines through the blades', i), links = i < 0 || j < 0 ? [] : src.slice(i, j).split(/\n(?=  (?:else )?if \(s < -?[\d.]+\) \{|  else \{)/), head = links.shift(), LAKE = /\n  \{ vec2 e = vec2\(\(s - [^\n]*/g, pools = place.road.pools || [];
  if (!links.length || links.length !== groups.at(-1)[1] + 1 || g.index.count < 6) { console.warn('r11: the road could not be cut, it stays in one piece'); return () => {}; }
  const lakes = Array.from({ length: 4 }, () => new THREE.Vector4(1e6, 0, 1, 1)), uniforms = { ...m.uniforms, uLakes: { value: lakes } }; let n = 0; const less = (t) => t.replace(LAKE, () => (n++ ? '' : '\n  for (int i = 0; i < 4; i++) { vec2 e = (vec2(s, l) - uLakes[i].xy) * uLakes[i].zw; if (abs(e.x) < 2.) pud = max(pud, smoothstep(1.12, .82, length(e) + (n2.r - .5) * .5)); }')).replace('void main() {', 'uniform vec4 uLakes[4];\nvoid main() {');
  const make = ([a, b]) => { const L = links.slice(a, b + 1); L[0] = L[0].replace(/^  else /, '  '); if (b < links.length - 1) L[L.length - 1] = L.at(-1).replace(/^(  (?:else )?)if \(s < -?[\d.]+\) \{/, L.length > 1 ? '$1{' : '  {'); n = 0; return less(src.slice(0, i) + [head, ...L].join('\n') + src.slice(j)); };
  const at = (s) => { let lo = 0, hi = rows.length; while (lo < hi) { const k = (lo + hi) >> 1; if (rows[k][0] < s) lo = k + 1; else hi = k; } return lo >= rows.length ? g.index.count : rows[lo][1]; }, down = old(1) < old(0), ends = cuts.map((c) => at(down ? old(c) : c)), all = g.index.count, M = groups.map((G, k) => {
    const material = keep(new THREE.ShaderMaterial({ glslVersion: m.glslVersion, vertexShader: m.vertexShader, fragmentShader: make(G), uniforms, defines: m.defines, side: m.side })), from = k ? ends[k - 1] : down ? all : 0, to = k < ends.length ? ends[k] : down ? 0 : all; let o = A; if (k) { const h = keep(new THREE.BufferGeometry()); h.index = g.index; for (const x in g.attributes) h.setAttribute(x, g.attributes[x]); h.boundingSphere = g.boundingSphere || new THREE.Sphere(new THREE.Vector3(), 1e5); o = put(h, material, 4, false); } else A.material = material; return { o, a: Math.min(from, to), b: Math.max(from, to) };
  });
  return (s) => {
    const { start, count } = g.drawRange, end = Math.min(all, start + count); for (const { o, a, b } of [...M].reverse()) { const p = Math.max(a, start), q = Math.min(b, end); o.visible = q > p; o.geometry.setDrawRange(p, Math.max(0, q - p)); }                       // the first mesh is the road's own: its range is read before it is changed
    let k = 0; for (const [ps, pl, len, w] of pools) if (ps > s - 40 && k < 4) lakes[k++].set(ps, pl, 2 / len, 2 / w); while (k < 4) lakes[k++].set(1e6, 0, 1, 1);
  };
}
