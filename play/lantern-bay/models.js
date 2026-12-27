// Reads model files: the first format, which dev/lantern-bay/make.py writes (pack() in meshlib.py), and the tight one that tight/pack.mjs makes of it (unpack.js). No three.js: the maker reads them too.
import { unpack } from './unpack.js';

/** Bytes of the unzipped file -> { name: { count, position: Float32Array, normal: Int8Array, color: Uint8Array (a: occlusion), mat: Uint8Array (metal, gloss, emit, sway), index } } */
export function readModels(buf) {
  const size = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))), all = new Uint8Array(buf); if (head.v === 2) return unpack(all, head, 4 + size); let at = 4 + size; const out = {};
  const bytes = (n) => { const a = all.subarray(at, at + n); at += n; return a; };
  const words = (n) => { const a = new Uint16Array(buf.slice(at, at + n * 2)); at += n * 2; return a; };           // slice: the streams are not aligned
  for (const { name, vertices: n, indices, lo, step } of head) {
    const position = new Float32Array(n * 3), normal = new Int8Array(n * 4), color = new Uint8Array(n * 4), mat = new Uint8Array(n * 4);
    for (let k = 0; k < 3; k++) { const d = words(n); for (let i = 0, v = 0; i < n; i++) { v = (v + d[i]) & 65535; position[i * 3 + k] = lo[k] + v * step[k]; } }
    const ox = bytes(n), oy = bytes(n);
    for (let i = 0, a = 0, b = 0; i < n; i++) {
      a = (a + ox[i]) << 24 >> 24; b = (b + oy[i]) << 24 >> 24; let x = a / 127, y = b / 127; const z = 1 - Math.abs(x) - Math.abs(y);
      if (z < 0) { const t = x; x = (1 - Math.abs(y)) * (t >= 0 ? 1 : -1); y = (1 - Math.abs(t)) * (y >= 0 ? 1 : -1); }
      const l = 127 / Math.hypot(x, y, z); normal[i * 4] = x * l; normal[i * 4 + 1] = y * l; normal[i * 4 + 2] = z * l;
    }
    for (const to of [color, mat]) for (let k = 0; k < 4; k++) { const d = bytes(n); for (let i = 0, v = 0; i < n; i++) to[i * 4 + k] = v = (v + d[i]) & 255; }
    const low = words(indices), high = bytes(indices), index = n > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
    for (let i = 0, next = 0; i < indices; i++) { const v = next - (low[i] + high[i] * 65536); index[i] = v; if (v === next) next++; }
    out[name] = { count: n, position, normal, color, mat, index };
  }
  return out;
}

/** Fetch and unzip, telling how far it is: progress(bytes so far, bytes in all). */
async function get(url, progress) {
  const res = await fetch(url); if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const total = +res.headers.get('content-length') || 1e6; let got = 0; progress(0, total);
  const counted = res.body.pipeThrough(new TransformStream({ transform(chunk, c) { got += chunk.byteLength; progress(got, Math.max(total, got)); c.enqueue(chunk); } }));
  return readModels(await new Response(counted.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
export const fetchModels = (url, progress = () => {}) => get(url, (got, total) => progress(got / total));

/** The models of a bay. twins: 'low' (light twins, for phones) or 'full' (all the detail); only that half is fetched when the bay is packed tightly (kit.split). */
export async function fetchBay(url, split, twins, progress = () => {}) {
  if (!split) return fetchModels(url, progress); const at = {}, say = (k) => (got, total) => { at[k] = [got, total]; if (at.a && at.b) progress((at.a[0] + at.b[0]) / (at.a[1] + at.b[1])); };
  const [all, more] = await Promise.all([get(url, say('a')), fetchTwins(url, twins, say('b'))]); return all.maps ? addTwins(all, more, twins) : all;         // no maps: somebody has built the bay again and not packed it yet; then everything is in the one file
}
export const fetchTwins = (url, twins, progress = () => {}) => get(url.replace('.bin', `-${twins}.bin`), progress);
/** Puts a half into the models of a bay. What has only a light twin so far goes by its plain name too, so that nobody has to ask which half is here. */
export function addTwins(all, more, twins) { Object.assign(all, more); (all.halves ||= new Set()).add(twins); for (const k in all) if (k.endsWith('_low')) all[k.slice(0, -4)] ||= all[k]; return all; }
