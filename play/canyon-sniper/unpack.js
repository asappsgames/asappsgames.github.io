// Reads the tight model files ('LSP2'), about half the download of the first format. Written by dev/canyon-sniper/tight/tight.py: what the columns mean stands there.
// The walk, the predictions and the normals must stay the same as over there, step by step. No three.js here, so that scripts in dev/ can use it too.
const COLS = ['op', 'co', 'i0', 'i1', 'x0', 'y0', 'z0', 'x1', 'y1', 'z1', 'n0', 'm0', 'n1', 'm1', 's', 'r', 'g', 'b', 'a', 'u0', 'v0', 'u1', 'v1'], O = 254;
const unzig = (z) => (z >>> 1) ^ -(z & 1);

// The lists that are needed only while one mesh is read lie in one piece of memory that is used again and again. New ones for every mesh were 60 MB of garbage for the eight files of a place, five times the models themselves.
let room = new ArrayBuffer(1 << 20), used = 0;
const take = (T, n, fill = 0) => {
  const at = used, b = T.BYTES_PER_ELEMENT;
  used = (used + n * b + 7) & ~7;
  if (used > room.byteLength) room = new ArrayBuffer(Math.ceil(used * 1.25 / 65536) * 65536);      // lists that are out already keep the old piece
  return new T(room, at, n).fill(fill);
};
/** gives that piece back: call it when a load is through */
export const letGo = () => { room = new ArrayBuffer(1 << 20); };

/** buf: the unzipped file, size: how much of it is the file. Returns { js: the header, mesh: { name: { P, N, C, U, I } }, data: { name: { ...header, a } } } */
export function unpack(buf, size = buf.byteLength) {
  const B = new Uint8Array(buf, 0, size), jl = new DataView(buf).getUint32(4, true), js = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jl))), c = {};
  let end = B.length;
  for (let i = COLS.length - 1; i >= 0; i--) c[COLS[i]] = end -= js.cols[i];
  const mesh = {}, data = {};
  for (const [name, h] of Object.entries(js.mesh)) mesh[name] = solid(B, c, h);
  for (const [name, d] of Object.entries(js.data)) data[name] = { ...d, a: block(B, 8 + jl + d.o, d) };
  return { js, mesh, data };
}

const TYPES = { uint8: Uint8Array, int8: Int8Array, int16: Int16Array, uint16: Uint16Array, float32: Float32Array };
function block(B, at, d) {
  const T = TYPES[d.type], a = new T(d.n), [h, w] = d.shape;
  if (d.how === 1) for (let k = 0; k < w; k++, at += h * 2) for (let i = 0; i < h; i++) a[i * w + k] = B[at + i] | (B[at + h + i] << 8);
  else if (d.how === 2) for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) a[i] = B[at + i] + (x ? a[i - 1] : 0) + (y ? a[i - w] : 0) - (x && y ? a[i - w - 1] : 0);
  else new Uint8Array(a.buffer).set(B.subarray(at, at + a.byteLength));
  return a;
}

function solid(B, c, h) {
  used = 0;
  const { n, t, m, g: edges, k } = h, OUT = m, I = new Uint16Array(t * 3), q = take(Int32Array, m * 3 + 3), L = take(Int32Array, t * 3);        // q: the places, L: the places of the triangles
  // the border: edges u > v, the far corner d, and the corners ku, kv, kd; nx, pv: the chain; live: 1 open, 2 a rim, 0 gone
  const E = take(Int32Array, edges * 6), nx = take(Int32Array, edges, -1), pv = take(Int32Array, edges, -1), live = take(Uint8Array, edges), gates = take(Int32Array, edges);
  // the corners: place, first triangle, what their numbers are measured from; last: the newest corner of a place, older: the one before it
  const at = take(Int32Array, n), first = take(Int32Array, n), ra = take(Int32Array, n), rb = take(Int32Array, n), rd = take(Int32Array, n), rq = take(Int32Array, n), last = take(Int32Array, m, -1), older = take(Int32Array, n);
  let have = 0, nc = 0, tri = 0, ne = 0, ng = 0;
  const two = (a, b) => B[c[a]++] | (B[c[b]++] << 8);
  const spot = (a, b, d) => {
    const i = have++ * 3;
    a *= 3; b *= 3; d *= 3;
    q[i] = (q[a] + q[b] - q[d] + unzig(two('x0', 'x1'))) << 16 >> 16;
    q[i + 1] = (q[a + 1] + q[b + 1] - q[d + 1] + unzig(two('y0', 'y1'))) << 16 >> 16;
    q[i + 2] = (q[a + 2] + q[b + 2] - q[d + 2] + unzig(two('z0', 'z1'))) << 16 >> 16;
    return have - 1;
  };
  const place = (a) => B[c.op++] === 1 ? spot(a, a, a) : have - two('i0', 'i1');
  const corner = (v, guess, a, b, d) => {
    if (last[v] >= 0) {
      let i = B[c.co++];
      if (i === 0) return guess;
      if (i > 1) { let w = last[v]; for (i -= 2; i > 0; i--) w = older[w]; return w; }
    }
    if (a < 0) a = b >= 0 ? b : nc - 1;
    if (b < 0) b = a;
    if (d < 0) d = a;
    const w = nc++;
    at[w] = v; first[w] = tri; ra[w] = a; rb[w] = b; rd[w] = d; rq[w] = guess >= 0 ? guess : last[v]; older[w] = last[v]; last[v] = w;
    return w;
  };
  const edge = (u, v, d, ku, kv, kd) => {
    const o = ne * 6;
    E[o] = u; E[o + 1] = v; E[o + 2] = d; E[o + 3] = ku; E[o + 4] = kv; E[o + 5] = kd;
    live[ne] = 1;
    gates[ng++] = ne;
    return ne++;
  };
  const link = (a, b) => { nx[a] = b; pv[b] = a; };
  const face = (a, b, d, ka, kb, kd) => { const i = tri++ * 3; I[i] = ka; I[i + 1] = kb; I[i + 2] = kd; L[i] = a; L[i + 1] = b; L[i + 2] = d; };
  while (tri < t) {
    const e = have ? have - 1 : m, a = place(e), ka = corner(a, -1, -1, -1, -1), b = place(a), kb = corner(b, -1, ka, ka, ka), d = place(b), kd = corner(d, -1, ka, kb, kb);
    face(a, b, d, ka, kb, kd);
    const x = edge(a, b, d, ka, kb, kd), y = edge(b, d, a, kb, kd, ka), z = edge(d, a, b, kd, ka, kb);
    link(x, y); link(y, z); link(z, x);
    while (ng) {
      const g = gates[--ng];
      if (live[g] !== 1) continue;
      const op = B[c.op++];
      if (op === 6) { live[g] = 2; continue; }
      const o = g * 6, u = E[o], v = E[o + 1], w = E[o + 2], ku = E[o + 3], kv = E[o + 4], kw = E[o + 5];
      let p = pv[g], s = nx[g], C, f = -1, hint = -1;
      live[g] = 0;
      if (op === 1) {
        if (u === OUT) C = spot(v, v, v);
        else if (v === OUT) C = spot(u, u, u);
        else C = w === OUT ? spot(u, v, v) : spot(u, v, w);
      } else if (op === 2 || op === 5) { C = E[s * 6 + 1]; hint = E[s * 6 + 4]; }
      else if (op === 3) { C = E[p * 6]; hint = E[p * 6 + 3]; }
      else if (op === 7) { f = ne - two('i0', 'i1'); C = E[f * 6]; hint = E[f * 6 + 3]; }
      else if (op === 4) C = have - two('i0', 'i1');
      else C = OUT;
      let qv = -1, qu = -1, qc = -1;
      if (u !== OUT && v !== OUT && C !== OUT) {
        qv = corner(v, kv, kv, kv, kv);
        qu = corner(u, ku, qv, ku, kv);
        qc = corner(C, hint, qu, qv, kw);
        face(v, u, C, qv, qu, qc);
      }
      const back = f >= 0 ? pv[f] : -1;
      let first_ = -1, second = -1;
      if (op === 3 || op === 5) { live[p] = 0; p = pv[p]; } else first_ = edge(u, C, v, qu, qc, qv);
      if (op === 2 || op === 5) { live[s] = 0; s = nx[s]; } else second = edge(C, v, u, qc, qv, qu);
      if (f >= 0) { link(p, first_); link(first_, f); link(back, second); link(second, s); }
      else {
        let x = p;
        for (const y of [first_, second, s]) if (y >= 0) { if (x >= 0) link(x, y); x = y; }
      }
    }
  }
  const P = new Int16Array(n * 4), N = new Int8Array(n * 4), A = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const o = at[i] * 3; P[i * 4] = q[o] * k; P[i * 4 + 1] = q[o + 1] * k; P[i * 4 + 2] = q[o + 2] * k; }
  if (h.bare) for (let i = 0; i < n; i++) N[i * 4 + 2] = 127;
  else normals(B, c, h, q, L, at, first, N);

  // numbers that hang on a corner: measured from a neighbour, h.e says from which
  const v = take(Int32Array, n);
  let turn = 0;
  /** hi: the column of the high bytes, if there is one. shift: 24 for -128..127, 16 for -32768..32767, 0 for 0..255 */
  const read = (lo, hi, shift) => {
    const e = h.e[turn++], a = c[lo], b = hi ? c[hi] : 0;
    for (let i = 0; i < n; i++) {
      const r = unzig(hi ? B[a + i] | (B[b + i] << 8) : B[a + i]), x = ra[i] < 0 ? 0 : v[ra[i]], y = rb[i] < 0 ? 0 : v[rb[i]];
      const from = e === 0 ? (i ? v[i - 1] : 0) : e === 1 ? (rq[i] >= 0 ? v[rq[i]] : (x + y) >> 1) : e === 2 ? (x + y) >> 1 : e === 3 ? x + y - (rd[i] < 0 ? 0 : v[rd[i]]) : x;
      v[i] = shift ? (from + r) << shift >> shift : (from + r) & 255;
    }
    c[lo] += n;
    if (hi) c[hi] += n;
    return v;
  };
  if (!h.bare) {
    const s = read('s', null, 24);
    for (let i = 0; i < n; i++) N[i * 4 + 3] = s[i];
    for (let a = 0; a < 4; a++) {
      const top = (1 << (h.b ? h.b[a] : 8)) - 1, w = read('rgba'[a], null, 0);
      for (let i = 0; i < n; i++) A[i * 4 + a] = Math.round(w[i] * 255 / top);
    }
  }
  let U = null;
  if (h.uv) {
    U = new Int16Array(n * 2);
    for (let a = 0; a < 2; a++) {
      const light = h.uv !== 1, w = light ? read('uv'[a] + '0', null, 0) : read('uv'[a] + '0', 'uv'[a] + '1', 16);
      for (let i = 0; i < n; i++) U[i * 2 + a] = light ? Math.round(w[i] * h.uv[a][1] / h.uv[a][0]) : w[i];
    }
  }
  return { P, N, C: A, U, I, n, t };
}

/** The normals, made out of the finished shape: all faces at a place that meet the corner's own face within an angle (h.c is its cosine), each as heavy as it is large. The file only holds what is missing to the true one */
function normals(B, c, h, q, L, at, first, N) {
  const { n, t, m, nq = 1 } = h, F = take(Float64Array, t * 3), W = take(Float64Array, t * 3), from = take(Int32Array, m + 1), list = take(Int32Array, t * 3), s = [0, 0, 0];
  for (let i = 0; i < t; i++) {
    const a = L[i * 3] * 3, b = L[i * 3 + 1] * 3, d = L[i * 3 + 2] * 3, ux = q[b] - q[a], uy = q[b + 1] - q[a + 1], uz = q[b + 2] - q[a + 2], vx = q[d] - q[a], vy = q[d + 1] - q[a + 1], vz = q[d + 2] - q[a + 2];
    const x = F[i * 3] = uy * vz - uz * vy, y = F[i * 3 + 1] = uz * vx - ux * vz, z = F[i * 3 + 2] = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z) || 1;
    W[i * 3] = x / l; W[i * 3 + 1] = y / l; W[i * 3 + 2] = z / l;
    from[L[i * 3] + 1]++; from[L[i * 3 + 1] + 1]++; from[L[i * 3 + 2] + 1]++;
  }
  for (let i = 0; i < m; i++) from[i + 1] += from[i];
  const fill = take(Int32Array, m + 1);
  fill.set(from);
  for (let i = 0; i < t * 3; i++) list[fill[L[i]]++] = (i / 3) | 0;
  for (let i = 0; i < n; i++) {
    const o = first[i] * 3, v = at[i];
    s[0] = s[1] = s[2] = 0;
    for (let j = from[v]; j < from[v + 1]; j++) {
      const f = list[j] * 3;
      if (W[o] * W[f] + W[o + 1] * W[f + 1] + W[o + 2] * W[f + 2] > h.c) { s[0] += F[f]; s[1] += F[f + 1]; s[2] += F[f + 2]; }
    }
    if (Math.abs(s[0]) + Math.abs(s[1]) + Math.abs(s[2]) === 0) { s[0] = F[o]; s[1] = F[o + 1]; s[2] = F[o + 2]; }
    // seen from the axis it is closest to, two numbers are enough
    const a = Math.abs(s[0]), b = Math.abs(s[1]), d = Math.abs(s[2]), k = a >= b && a >= d ? 0 : b >= d ? 1 : 2, k1 = (k + 1) % 3, k2 = (k + 2) % 3, sg = s[k] < 0 ? -1 : 1, l = Math.abs(s[k1]) + Math.abs(s[k2]) + Math.abs(s[k]) || 1;
    const X = Math.floor(s[k1] / l * O + 0.5) + unzig(B[c.n0 + i] | (B[c.n1 + i] << 8)) * nq, Y = Math.floor(s[k2] / l * O + 0.5) + unzig(B[c.m0 + i] | (B[c.m1 + i] << 8)) * nq;
    let x = Math.max(-1, Math.min(1, X / O)), y = Math.max(-1, Math.min(1, Y / O));
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) { const w = (1 - Math.abs(y)) * (x < 0 ? -1 : 1); y = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = w; }
    const r = 127 / Math.sqrt(x * x + y * y + z * z);
    N[i * 4 + k1] = Math.round(x * r); N[i * 4 + k2] = Math.round(y * r); N[i * 4 + k] = Math.round(z * sg * r);
  }
  c.n0 += n; c.n1 += n; c.m0 += n; c.m1 += n;
}
