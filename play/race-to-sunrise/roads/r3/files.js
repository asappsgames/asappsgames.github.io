// Reads the carved mountain (assets/r3/land.bin, written by dev/race-to-sunrise/r3/land_mesh.py): gzip, a JSON header, then columns of whole numbers stored as differences.
const LEVELS = [31, 15, 15, 7, 15];                             // steps of open sky, moonlight, snow, rock, nearness of the road

export async function readLand(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} for ${url}`); const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), B = new Uint8Array(buf), size = new DataView(buf).getUint32(0, true), js = JSON.parse(new TextDecoder().decode(B.subarray(4, 4 + size))); let at = 4 + size;
  const wide = (n, out = new Uint16Array(n)) => { let v = 0; for (let i = 0; i < n; i++) { const z = B[at + i] | (B[at + n + i] << 8); v = (v + ((z >>> 1) ^ -(z & 1))) & 65535; out[i] = v; } at += n * 2; return out; }, byte = (n) => { const out = new Uint8Array(n); let v = 0; for (let i = 0; i < n; i++) { const z = B[at + i]; v = (v + ((z >>> 1) ^ -(z & 1))) & 255; out[i] = v; } at += n; return out; };
  /** Triangles: each hangs on one of the last fifteen edges and brings one corner, a new one or one that lies so far back (written by chain() in land_mesh.py). */
  const chain = (tris, back) => {
    const out = new Uint16Array(tris * 3), how = at, lo = at + tris, hi = lo + back, E = new Uint16Array(32); let top = 0, j = 0, head = 0, o = 0; const old = () => { const v = top - (B[lo + j] | (B[hi + j] << 8)); j++; if (v === top) top++; return v; }, edge = (a, b) => { head = (head + 15) & 15; E[head * 2] = a; E[head * 2 + 1] = b; };
    for (let i = 0; i < tris; i++) { const h = B[how + i]; let p, q, r; if (h === 255) { p = old(); q = old(); r = old(); edge(p, q); } else { const e = (head + (h & 15)) & 15; q = E[e * 2]; p = E[e * 2 + 1]; r = h & 16 ? old() : top++; } edge(q, r); edge(r, p); out[o++] = p; out[o++] = q; out[o++] = r; } at = hi + back; return out;
  };
  const parts = {}, things = {};
  for (const { name, n, tris, back, bits, lo, size: sz } of js.parts) { // positions, metre of the road, normal (folded onto a square), light and stuff, triangles sorted along the road
    const pos = new Float32Array(n * 3); for (let k = 0; k < 3; k++) { const c = wide(n); for (let i = 0; i < n; i++) pos[i * 3 + k] = lo[k] + c[i] / bits[k] * sz[k]; } const s = new Float32Array(n), sq = wide(n); for (let i = 0; i < n; i++) s[i] = sq[i] * 2 - 400;
    const a = byte(n), b = byte(n), nor = new Int8Array(n * 4); for (let i = 0; i < n; i++) { let x = ((a[i] << 24) >> 24) / 63, z = ((b[i] << 24) >> 24) / 63, y = 1 - Math.abs(x) - Math.abs(z); if (y < 0) { const q = x; x = (1 - Math.abs(z)) * (q < 0 ? -1 : 1); z = (1 - Math.abs(q)) * (z < 0 ? -1 : 1); } const l = 127 / Math.hypot(x, y, z); nor[i * 4] = x * l; nor[i * 4 + 1] = y * l; nor[i * 4 + 2] = z * l; }
    const kind = new Uint8Array(n * 4); for (let k = 0; k < 4; k++) { const c = byte(n), g = 255 / LEVELS[k]; for (let i = 0; i < n; i++) kind[i * 4 + k] = c[i] * g; } const e = byte(n); for (let i = 0; i < n; i++) nor[i * 4 + 3] = e[i] * 127 / LEVELS[4]; parts[name] = { n, pos, s, nor, kind, index: chain(tris, back) };
  }
  for (const k in js.things) { const { n, from, unit } = js.things[k], c = from.map((f) => { const q = wide(n), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = q[i] + f; return o; }); things[k] = Array.from({ length: n }, (_, i) => ({ x: c[0][i] / 10, y: c[1][i] / 10, z: c[2][i] / 10, s: c[3][i] * 2 - 400, a: c[4][i] / unit, b: c[5][i] })); }
  const [w, h] = js.road, pale = () => byte(w * h).map((v) => v * 255 / 31); return { parts, things, road: { w, h, lit: pale(), open: pale() } };
}
