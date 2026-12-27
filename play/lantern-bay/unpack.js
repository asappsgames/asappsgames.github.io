// The tight model format (version 2): what dev/lantern-bay/tight/pack.mjs writes. About half the size of the first format, and split: what everybody needs, and the fine or the light twins.
// One gzip stream: length of the head, the head (JSON), then columns of bytes, one column per kind of number, all models one after the other in each.
//   shape    triangles are walked from neighbour to neighbour; for every step one byte says which corner comes next: 0 none (an edge), 1 a new one, 2 / 3 the next along the open border on this or that side, 4 one named by number
//   corners  whole numbers in steps of a millimetre or two, as the difference to where the neighbouring triangle would put them (a + b - d)
//   normals  worked out from the triangles; only where the maker's normal is really another one it is stored
//   colour   green, and how far red and blue are from green, as the difference to the two known corners; the same for occlusion; then metal, gloss, emit, sway
// No three.js and no browser: the maker reads it too.
export const COLUMNS = ['op', 'id0', 'id1', 'x0', 'y0', 'z0', 'x1', 'y1', 'z1', 'X0', 'Y0', 'Z0', 'X1', 'Y1', 'Z1', 'g', 'r', 'b', 'ao', 'metal', 'gloss', 'emit', 'sway', 'nk', 'n0', 'n1', 'map0', 'map1', 'wall'];
const unzig = (z) => (z >>> 1) ^ -(z & 1);

/** The normal of a corner as two numbers from -127 to 127 (an octahedron unfolded), from any vector. */
export function fold(x, y, z) { const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; if (z < 0) { const t = x; x = (1 - Math.abs(y)) * (t >= 0 ? 1 : -1); y = (1 - Math.abs(t)) * (y >= 0 ? 1 : -1); } return [Math.round(x * 127), Math.round(y * 127)]; }
/** Sum of the triangle normals at every corner, large triangles counting more. q: whole numbers, so everybody gets the same. */
export function sums(q, T, n) {
  const G = new Float64Array(n * 3); for (let i = 0; i < T.length; i += 3) { const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3, ux = q[b] - q[a], uy = q[b + 1] - q[a + 1], uz = q[b + 2] - q[a + 2], vx = q[c] - q[a], vy = q[c + 1] - q[a + 1], vz = q[c + 2] - q[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, c]) { G[k] += x; G[k + 1] += y; G[k + 2] += z; } } return G;
}

/** Bytes of the unzipped file, its head, where the columns start -> { name: { count, position, normal, color, mat, index }, maps? } like readModels() */
export function unpack(B, head, at) {
  const out = {}, start = new Int32Array(COLUMNS.length), P = new Int32Array(COLUMNS.length); head.cols.forEach((n, i) => { start[i] = P[i] = at; at += n; });      // P: where every column is read next
  const [OP, I0, I1, X0, , , X1, , , XX0, , , XX1, , , GR, RE, BL, AO, ME, GL, EM, SW, NK, N0, N1, M0, M1, WALL] = COLUMNS.map((_, i) => i);
  for (const [name, n, tris, lo, S] of head.parts) {
    const q = new Int32Array(n * 3 + 3), col = new Int16Array(n * 4 + 4).fill(32), mat = new Uint8Array(n * 4 + 4), T = new Uint32Array(tris * 3), next = new Int32Array(n + 1).fill(-1), prev = new Int32Array(n + 1).fill(-1), kind = new Uint8Array(n), own = new Int16Array(n * 2); let have = 0, t = 0, gates = new Int32Array(3072), g = 0, n0 = 0, n1 = 0;
    /** A new corner. kind of guess: a + b - d, or (alone) just a. */
    const corner = (a, b, d, alone) => {
      const i = have++, lo_ = alone ? XX0 : X0, hi_ = alone ? XX1 : X1, i3 = i * 3, a3 = a * 3, b3 = b * 3, d3 = d * 3, i4 = i * 4, a4 = a * 4, b4 = b * 4; for (let k = 0; k < 3; k++) q[i3 + k] = (alone ? q[a3 + k] : q[a3 + k] + q[b3 + k] - q[d3 + k]) + unzig(B[P[lo_ + k]++] | B[P[hi_ + k]++] << 8);
      const gd = unzig(B[P[GR]++]); col[i4 + 1] = (col[a4 + 1] + col[b4 + 1] >> 1) + gd; col[i4] = (col[a4] + col[b4] >> 1) + gd + unzig(B[P[RE]++]); col[i4 + 2] = (col[a4 + 2] + col[b4 + 2] >> 1) + gd + unzig(B[P[BL]++]); col[i4 + 3] = (col[a4 + 3] + col[b4 + 3] >> 1) + unzig(B[P[AO]++]);
      mat[i4] = mat[a4] + B[P[ME]++]; mat[i4 + 1] = mat[a4 + 1] + B[P[GL]++]; mat[i4 + 2] = mat[a4 + 2] + B[P[EM]++]; mat[i4 + 3] = mat[a4 + 3] + B[P[SW]++];
      if ((kind[i] = B[P[NK]++]) === 2) { n0 = (n0 + B[P[N0]++]) << 24 >> 24; n1 = (n1 + B[P[N1]++]) << 24 >> 24; } own[i * 2] = n0; own[i * 2 + 1] = n1; return i;
    };
    const named = () => have - (B[P[I0]++] | B[P[I1]++] << 8), gate = (u, v, d) => { if (next[v] === u) { next[v] = -1; if (prev[u] === v) prev[u] = -1; } else { next[u] = v; prev[v] = u; if (g + 3 > gates.length) { const w = new Int32Array(gates.length * 2); w.set(gates); gates = w; } gates[g++] = u; gates[g++] = v; gates[g++] = d; } }, tri = (a, b, c) => { T[t++] = a; T[t++] = b; T[t++] = c; gate(a, b, c); gate(b, c, a); gate(c, a, b); };
    while (t < tris * 3) {
      const z = have ? have - 1 : n, a = B[P[OP]++] === 1 ? corner(z, z, z, true) : named(), b = B[P[OP]++] === 1 ? corner(a, a, a, true) : named(), c = B[P[OP]++] === 1 ? corner(b, a, a, true) : named(); tri(a, b, c);
      while (g) { const d = gates[--g], v = gates[--g], u = gates[--g]; if (next[u] !== v) continue; const op = B[P[OP]++]; if (op === 0) { next[u] = -1; if (prev[v] === u) prev[v] = -1; } else tri(v, u, op === 1 ? corner(u, v, d) : op === 2 ? next[v] : op === 3 ? prev[u] : named()); }
    }
    // the numbers as the graphics chip wants them
    const G = sums(q, T, n), position = new Float32Array(n * 3), normal = new Int8Array(n * 4), color = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) position[i * 3 + k] = lo[k] + q[i * 3 + k] * S; for (let k = 0; k < 4; k++) color[i * 4 + k] = col[i * 4 + k] << 2;
      let x = G[i * 3], y = G[i * 3 + 1], z = G[i * 3 + 2]; if (kind[i]) { x = own[i * 2] / 127; y = own[i * 2 + 1] / 127; z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const s = x; x = (1 - Math.abs(y)) * (s >= 0 ? 1 : -1); y = (1 - Math.abs(s)) * (y >= 0 ? 1 : -1); } }
      const l = 127 / (Math.hypot(x, y, z) || 1); normal[i * 4] = Math.round(x * l); normal[i * 4 + 1] = Math.round(y * l); normal[i * 4 + 2] = Math.round(z * l);
    }
    out[name] = { count: n, position, normal, color, mat: mat.slice(0, n * 4), index: n > 65535 ? T : Uint16Array.from(T) };
  }
  for (const [name, m] of Object.entries(head.exact || {})) out[name] = { count: m.position.length / 3, position: Float32Array.from(m.position), normal: Int8Array.from(m.normal), color: Uint8Array.from(m.color), mat: Uint8Array.from(m.mat), index: Uint16Array.from(m.index) };      // small things whose corners must keep their order
  if (head.maps) { // the still land seen from above (land.js), one map per composition; worked out when somebody asks for it
    out.maps = {}; head.maps.forEach(([shape, w, h, S, sign], nr) => { let map = null; Object.defineProperty(out.maps, shape, { enumerable: true, get() {
      if (map) return map; const n = w * h, from = nr * n, I = new Int32Array(n), top = new Float32Array(n), wall = new Uint8Array(n);
      for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) { const left = i ? I[k - 1] : 0, up = j ? I[k - w] : 0, z = B[start[M0] + from + k] | B[start[M1] + from + k] << 8; I[k] = (i && j ? (left + up) >> 1 : left || up) + unzig(z); top[k] = I[k] * S - 1; wall[k] = B[start[WALL] + from + k] ^ (i ? wall[k - 1] : 0); } return map = { top, wall, sign }; } }); });
  }
  return out;
}
