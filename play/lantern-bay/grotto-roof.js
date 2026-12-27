// What closes the Echo grotto: walls and roof with the hole in it, stalactites, glow-worms on their threads, and the moonlight that falls in.
// All of it is worked out here, nothing is loaded; one roof for upright screens and one for wide ones. plan.vault: how high, half width, depth; plan.hole: x, y, z, half width, half height.
import { TAU, clamp, lerp, random } from './tools.js';

/** Smooth noise in space, 0..1. */
const noise = (() => { const h = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) & 65535) / 65535; }, s = (t) => t * t * (3 - 2 * t); return (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = s(x - i), v = s(y - j), w = s(z - k), q = (c) => lerp(lerp(h(i, j, c), h(i + 1, j, c), u), lerp(h(i, j + 1, c), h(i + 1, j + 1, c), u), v); return lerp(q(k), q(k + 1), w); }; })();
const MID = -18, SPAN = 2.0, U_ = 150, V_ = 36;                                      // MID: where the middle of the cave lies, SPAN: how far round the walls go to each side (radians, 0 = straight away from us); over our heads they close

export function makeRoof(api) {
  const { THREE, painter, mesh, mat, keep, many, geometry, live, models, G, materials } = api, { U, quad } = painter, kinds = {};
  const V4 = THREE.Vector4; Object.assign(U, { uWorm: { value: new V4(0, -20, -10, 0) }, uWormK: { value: 0 }, uWormUp: { value: 0 }, uHole: { value: new V4(0, 27, -80, 10) }, uPool: { value: [0, 1, 2].map(() => new V4(0, 0, 1, 0)) }, uDim: { value: 0 }, uSong: { value: new V4(0, 0, 0, 0) }, uSongTint: { value: new THREE.Vector3(1, 1, 1) }, uRiver: { value: 0 }, uFrugal: { value: 0 } });
  const cards = (n, attributes, vert, frag, order) => { const g = keep(new THREE.InstancedBufferGeometry()); g.index = quad.index; g.setAttribute('position', quad.attributes.position); for (const k in attributes) g.setAttribute(k, attributes[k]); g.instanceCount = n; return { g, m: mesh(g, mat(vert, frag, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide }), order) }; };

  function build(plan) {
    const [high, wide, deep] = plan.vault, [hx, hy, hz, ha, hb] = plan.hole, r = random(83);
    /** A place on the inside of the cave. a: round it, v: 0 at the water, 1 over our heads. */
    const at = (a, v) => { const s = Math.cos(v * Math.PI / 2) ** 0.5, x = Math.sin(a) * wide * s, y = high * Math.sin(v * Math.PI / 2) ** 1.05, z = MID - Math.cos(a) * deep * s, n = (noise(x * 0.055 + 9, y * 0.05, z * 0.055) - 0.5) * 9 + (noise(x * 0.17, y * 0.11 + 5, z * 0.17) - 0.5) * 3.4 + (noise(x * 0.5, y * 0.16, z * 0.5) - 0.5) * 1.1; return [x * (1 + n / wide * (1 - v * 0.6)), y + n * 0.55 * v, z - Math.cos(a) * n * (1 - v * 0.5)]; };
    /** How far from the middle of the hole, 1 at its ragged edge. Only the back of the cave has one. */
    const hole = ([x, y, z]) => { if (z > MID - deep * 0.35) return 9; const u = (x - hx) / ha, w = (y - hy) / hb, t = Math.atan2(w, u); return Math.hypot(u, w) / (1 + 0.13 * Math.sin(t * 3 + 1) + 0.09 * Math.sin(t * 5 + 2.2) + 0.06 * Math.sin(t * 9)); };
    /** Where glow-worms like to live: thickets along a broad river that runs over the roof. 0..1 */
    const life = ([x, y, z]) => { const near = Math.exp(-((Math.hypot((x - hx) / ha, (y - hy) / hb) - 1.5) ** 2) * 1.6) * (z < MID - deep * 0.4 ? 0.55 : 0); return clamp(near + Math.exp(-(((noise(x * 0.030 + 3, y * 0.045, z * 0.030) - 0.52) * 4.8) ** 2))) * clamp((noise(x * 0.105, y * 0.105 + 7, z * 0.105) - 0.32) * 2.6); };       // and a ring of them round the hole
    const pos = [], rim = [], gone = [], glow = []; for (let j = 0; j <= V_; j++) for (let i = 0; i <= U_; i++) { const far = lerp(SPAN, Math.PI, clamp((j / V_ - 0.55) / 0.3)), p = at(lerp(-far, far, i / U_), j / V_), k = hole(p); if (k < 1 && k > 0.70) { const f = 1 / k; p[0] = hx + (p[0] - hx) * f; p[1] = hy + (p[1] - hy) * f; } gone.push(k <= 0.70); rim.push(k > 0.70 && k < 1.02 ? 0.6 : 0); glow.push(j / V_ > 0.26 ? life(p) : 0); pos.push(...p); }
    const idx = [], edges = new Map(), add = (a, b, c) => { if (gone[a] || gone[b] || gone[c]) return; idx.push(a, b, c); for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = p < q ? p * 1e5 + q : q * 1e5 + p; edges.set(k, edges.has(k) ? null : [p, q]); } };
    for (let j = 0; j < V_; j++) for (let i = 0; i < U_; i++) { const o = j * (U_ + 1) + i; add(o, o + U_ + 1, o + 1); add(o + 1, o + U_ + 1, o + U_ + 2); }
    const back = new Map(), behind = (a) => { if (!back.has(a)) { const x = pos[a * 3], y = pos[a * 3 + 1], z = pos[a * 3 + 2]; back.set(a, pos.length / 3); pos.push(hx + (x - hx) * 1.16 + 1.5, hy + (y - hy) * 1.12 + 1.5, z - 7.5); rim.push(1); glow.push(0); } return back.get(a); };
    for (const e of edges.values()) if (e && rim[e[0]] && rim[e[1]]) { const [p, q] = e, a = behind(p), b = behind(q); idx.push(p, a, q, q, a, b); }                // the thickness of the rock, bright with moonlight
    // roots and ivy that hang into the hole, dark against the sky
    for (let i = 0; i < 15; i++) { const a = lerp(0.12, 3.05, (i + 0.8 * r()) / 15), x0 = hx + Math.cos(a) * ha * 0.99, y0 = hy + Math.sin(a) * hb * 1.0, long = (2.0 + 5.0 * r() ** 1.4) * (hb / 8.6), M = 22, o = pos.length / 3, bend = (r() - 0.5) * 0.9; for (let j = 0; j <= M; j++) { const u = j / M, x = x0 + bend * u * u * long * 0.5 + 0.12 * Math.sin(u * 9 + i), y = y0 + 0.4 - long * u, w = 0.05 + (j % 2 ? 0.15 * Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.12)) * (0.7 + 0.6 * r()) : 0); pos.push(x - w, y + (j % 2 ? 0.10 : 0), hz + 1.0, x + w, y - (j % 2 ? 0.06 : 0), hz + 1.0); rim.push(0, 0); glow.push(0, 0); if (j < M) { const q = o + j * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } } }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1)); g.setAttribute('aRim', new THREE.Float32BufferAttribute(rim, 1)); g.setIndex(idx); g.computeVertexNormals(); { const n = g.attributes.normal, p = g.attributes.position; let s = 0; for (let i = 0; i < p.count; i += 7) s += n.getX(i) * -p.getX(i) + n.getZ(i) * (MID - p.getZ(i)); if (s < 0) for (let i = 0; i < n.array.length; i++) n.array[i] *= -1; }         // they look into the cave
    const roof = mesh(g, mat(G.ROOF_VERT, G.ROOF_FRAG, { side: THREE.DoubleSide }), 6);

    // stalactites: a few long ones that reach into the picture, many short ones, none in front of the hole
    const top = (x, z) => at(Math.atan2(x / wide, (MID - z) / deep), Math.acos(Math.min(1, (x / wide) ** 2 + ((z - MID) / deep) ** 2)) * 2 / Math.PI)[1];                      // how high the roof is over a place
    const N = 150, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), hangs = [], tites = many(geometry(models.tite, { aInst: live(N, 2) }), materials.wood, N, 5.2);
    for (let tries = 0; hangs.length < N && tries < 6000; tries++) {
      const own = plan.hang?.[hangs.length], a = (r() * 2 - 1) * 1.25, v = 0.64 + 0.30 * r() ** 0.8,                              // only where the roof is a roof: on a wall their broad foot would stand out
        p = own ? [own[0], top(own[0], own[2]), own[2]] : at(a, v), k = hole(p); let long = own ? p[1] - own[1] : 2 + 13 * r() ** 2.4;
      const thick = own ? own[4] : (0.35 + long * 0.075) * (0.75 + 0.5 * r());
      if (!own && (k < 1.02 || p[2] > -16 || (p[2] > -52 && p[1] - long < 24) || (k < 1.7 && p[1] > hy && long > 3.5) || (Math.abs(p[0] - hx) < ha * 1.05 && p[2] > hz + 6 && p[1] - long < hy + hb * 1.15) || hangs.some((h) => Math.hypot(h[0] - p[0], h[2] - p[2]) < (h[4] + thick) * 0.8))) continue; const up = 0.5 + (own ? 0.4 : 5 * thick * (1 - v)); hangs.push([p[0], p[1] + up, p[2], long + up, own ? thick * 1.35 : thick * 1.1]);        // up: they grow out of the rock, also where it is steep
    }
    hangs.forEach(([x, y, z, long, thick], i) => { tites.setMatrixAt(i, M4.compose(P.set(x, y, z), Q.setFromAxisAngle(Y, i * 2.4), S.set(thick / 0.16, long, thick / 0.16))); tites.geometry.attributes.aInst.setXY(i, 0, 0); }); tites.count = hangs.length;

    // glow-worms: gathered in a broad river that runs over the roof, and on the stalactites
    const MOST = 5200, W = new Float32Array(MOST * 4), K = new Float32Array(MOST * 3); let n = 0; for (let tries = 0; n < MOST && tries < 90000; tries++) {
      let p, down = 1, much; if (r() < 0.24) { const [x, y, z, long, thick] = hangs[Math.floor(r() * hangs.length)], u = 0.05 + 0.85 * r(), a = r() * TAU, q = thick * (1 - u) ** 1.4 * 1.05; p = [x + Math.cos(a) * q, y - long * u, z + Math.sin(a) * q]; down = 0.5; much = Math.max(life([x, y, z]), 0.25); } else { const v = 0.27 + 0.66 * r(); p = at((r() * 2 - 1) * 1.45, v); p[1] -= 0.15; if (hole(p) < 1.05) continue; down = v > 0.5 ? 1 : 0.15; much = life(p); }
      if (r() > 0.035 + much * 0.9) continue; const big = r() ** 3; W.set([...p, r()], n * 4); K.set([0.09 + 0.17 * big + 0.30 * big ** 5, (0.6 + 4.2 * r() ** 2) * down, much], n * 3); n++;                                    // size, length of the thread, how thick they sit here
    }
    const worms = cards(n, { iW: new THREE.InstancedBufferAttribute(W, 4), iK: new THREE.InstancedBufferAttribute(K, 3) }, G.WORM_VERT, G.WORM_FRAG, 8.2);

    // moonlight: from the hole to the crystal, and beside it on rock and water
    const list = plan.shafts, A = [], B = [], C = []; for (const [x, y, z, w, u, o] of list) { A.push(hx + ha * u, hy + hb * o, hz - 2, w * 0.55); B.push(x, y, z, w); } list.forEach((s, i) => C.push(s[6], i * 0.377 % 1)); const at_ = (a, k) => new THREE.InstancedBufferAttribute(new Float32Array(a), k), shafts = cards(list.length, { iA: at_(A, 4), iB: at_(B, 4), iC: at_(C, 2) }, G.SHAFT_VERT, G.SHAFT_FRAG, 8.6);
    return { plan, parts: [roof, tites, worms.m, shafts.m], worms, n };
  }
  let now = null;
  return {
    arrange(lay) {
      const key = lay.kind; now = kinds[key] ||= build(lay.plan); for (const k in kinds) for (const o of kinds[k].parts) o.visible = k === key; const [hx, hy, hz, ha] = lay.plan.hole; U.uHole.value.set(hx, hy, hz, ha); lay.plan.pools.forEach((p, i) => U.uPool.value[i].set(...p));
    },
    move() { U.uFrugal.value = painter.tier.RICH ? 0 : painter.tier.FINE ? 0.3 : 1; now.worms.g.instanceCount = Math.round(now.n * Math.min(1, 0.20 + 0.50 * painter.tier.motes)); },
  };
}
