// Reads the tight model format of dev/race-to-sunrise/pack2.py (what the columns mean stands there): a third of the download of the first format, and one half of a body is enough for both.
// B: the unpacked bytes, at: where the columns start, js: the header. Returns { name: { n, pos, nor, mat, key, ix } }: place x3, normal x3 + occlusion, material, two free numbers x2, corners of the triangles.
export function unpack(B, at, js) {
  const C = js.cols.map((n) => { const o = at; at += n; return o; }), [OP, I0, I1, X0, Y0, Z0, X1, Y1, Z1, N0, M0, N1, M1, O, MAT, K, L] = C.map((_, i) => i), out = {}, S = js.step, unzig = (z) => (z >>> 1) ^ -(z & 1);
  for (const [name, nv, nt, ...how] of js.parts) {
    if (nv === 'same') { out[name] = out[nt]; continue; }
    const half = how.includes('half'), q = new Int32Array(nv * 3 + 3), e = new Int16Array(nv * 2 + 2), ao = new Uint8Array(nv + 1), mat = new Uint8Array(nv), key = new Int8Array(nv * 2), T = new Uint16Array(nt * 3), next = new Int32Array(nv).fill(-1), prev = new Int32Array(nv).fill(-1);
    let have = 0, t = 0, m = 0, k = 0, l = 0, gates = new Int32Array(3072), g = 0; e[nv * 2] = e[nv * 2 + 1] = 255; ao[nv] = 40;                  // the corner after the last one: what the very first corner is measured from
    const corner = (a, b, d) => {                                      // a new corner: where a + b - d would be, plus what is stored
      const i = have++; q[i * 3] = q[a * 3] + q[b * 3] - q[d * 3] + unzig(B[C[X0]++] | (B[C[X1]++] << 8)); q[i * 3 + 1] = q[a * 3 + 1] + q[b * 3 + 1] - q[d * 3 + 1] + unzig(B[C[Y0]++] | (B[C[Y1]++] << 8)); q[i * 3 + 2] = q[a * 3 + 2] + q[b * 3 + 2] - q[d * 3 + 2] + unzig(B[C[Z0]++] | (B[C[Z1]++] << 8));
      e[i * 2] = (((e[a * 2] + e[b * 2]) >> 1) + unzig(B[C[N0]++] | (B[C[N1]++] << 8))) & 511; e[i * 2 + 1] = (((e[a * 2 + 1] + e[b * 2 + 1]) >> 1) + unzig(B[C[M0]++] | (B[C[M1]++] << 8))) & 511; ao[i] = ((ao[a] + ao[b]) >> 1) + unzig(B[C[O]++]);
      mat[i] = m = (m + B[C[MAT]++]) & 255; k = (k + B[C[K]++]) << 24 >> 24; l = (l + B[C[L]++]) << 24 >> 24; key[i * 2] = k; key[i * 2 + 1] = l; return i;
    }, named = () => have - (B[C[I0]++] | (B[C[I1]++] << 8)), gate = (u, v, d) => { if (next[v] === u) { next[v] = -1; if (prev[u] === v) prev[u] = -1; } else { next[u] = v; prev[v] = u; if (g + 3 > gates.length) { const w = new Int32Array(gates.length * 2); w.set(gates); gates = w; } gates[g++] = u; gates[g++] = v; gates[g++] = d; } }, tri = (a, b, c) => { T[t++] = a; T[t++] = b; T[t++] = c; gate(a, b, c); gate(b, c, a); gate(c, a, b); };
    while (t < nt * 3) {
      const z = have ? have - 1 : nv, a = B[C[OP]++] === 1 ? corner(z, z, z) : named(), b = B[C[OP]++] === 1 ? corner(a, a, a) : named(), c = B[C[OP]++] === 1 ? corner(b, b, b) : named(); tri(a, b, c);
      while (g) {
        const d = gates[--g], v = gates[--g], u = gates[--g]; if (next[u] !== v) continue; const op = B[C[OP]++];
        if (op === 0) { next[u] = -1; if (prev[v] === u) prev[v] = -1; } else tri(v, u, op === 1 ? corner(u, v, d) : op === 2 ? next[v] : op === 3 ? prev[u] : named());
      }
    }
    // the numbers as the graphics chip wants them; the other half with x turned round. Corners on the middle line serve both
    const twin = new Int32Array(half ? nv : 0); let n = nv; if (half) for (let i = 0; i < nv; i++) twin[i] = q[i * 3] === 0 && Math.abs(e[i * 2] - 255.5) < 2 ? i : n++; const old = name.endsWith('+') ? out[name.slice(0, -1)] : null, o = old ? old.n : 0, all = o + n, tri3 = nt * 3 * (half ? 2 : 1), P = { n: all, pos: new Float32Array(all * 3), nor: new Int8Array(all * 4), mat: new Uint8Array(all), key: new Int8Array(all * 4), ix: new (all > 65535 ? Uint32Array : Uint16Array)((old ? old.ix.length : 0) + tri3) };
    if (old) { P.pos.set(old.pos); P.nor.set(old.nor); P.mat.set(old.mat); P.key.set(old.key); P.ix.set(old.ix); }
    for (let i = 0; i < nv; i++) {
      let x = e[i * 2] / 511 * 2 - 1, y = e[i * 2 + 1] / 511 * 2 - 1; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const a = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = a; } const r = 127 / Math.hypot(x, y, z);
      for (let side = 0; side < (half ? 2 : 1); side++) {
        const j = o + (side ? twin[i] : i), sg = side ? -1 : 1; if (side && twin[i] === i) continue; P.pos[j * 3] = sg * q[i * 3] * S; P.pos[j * 3 + 1] = q[i * 3 + 1] * S; P.pos[j * 3 + 2] = q[i * 3 + 2] * S; P.nor[j * 4] = Math.round(x * r) * sg; P.nor[j * 4 + 1] = Math.round(y * r); P.nor[j * 4 + 2] = Math.round(z * r); P.nor[j * 4 + 3] = ao[i] * 127 / 63;
        P.mat[j] = mat[i]; P.key[j * 4] = key[i * 2]; P.key[j * 4 + 1] = key[i * 2 + 1];
      }
    }
    let w = old ? old.ix.length : 0; for (let i = 0; i < nt * 3; i++) P.ix[w++] = o + T[i]; if (half) for (let i = 0; i < nt * 3; i += 3) { P.ix[w++] = o + twin[T[i]]; P.ix[w++] = o + twin[T[i + 2]]; P.ix[w++] = o + twin[T[i + 1]]; }
    out[old ? name.slice(0, -1) : name] = P;
  }
  return out;
}
