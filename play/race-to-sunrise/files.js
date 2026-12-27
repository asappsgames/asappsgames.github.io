// Fetching the game's own files: pictures and models. A model has one material number per corner (aMat), occlusion (aAO) and two free numbers (aKey).
import * as THREE from 'three';
import { unpack } from './unpack.js';

async function bytes(url) { const b = stock.get(url); if (b) { stock.delete(url); return new Response(await b); } const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} for ${url}`); return r; }
/** Files fetched ahead, still packed as they came: url -> promise of a blob. Whoever wants one (image, model) takes it from here. */
const stock = new Map();
/** Fetches files without unpacking them, so that the road on the screen can stay until the next one is at hand and yet there are never two roads in the memory. tell: called with 0..1. What an earlier call had fetched and nobody took is dropped. */
export async function ahead(urls, tell = () => {}) { for (const k of stock.keys()) if (!urls.includes(k)) stock.delete(k); let n = 0; await Promise.all(urls.map((u) => { if (!stock.has(u)) { const p = fetch(u).then((r) => { if (!r.ok) throw new Error(`${r.status} for ${u}`); return r.blob(); }); p.catch(() => stock.delete(u)); stock.set(u, p); } return stock.get(u).then(() => tell(++n / urls.length)); })); }
export const image = (url) => bytes(url).then((r) => r.blob()).then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }));

/** Numbers of unpack.js as a body for three.js, laid out like those of model(). */
function body({ pos, nor, mat, key, ix }) { const g = new THREE.BufferGeometry(), nb = new THREE.InterleavedBuffer(nor, 4); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(nb, 3, 0, true)); g.setAttribute('aAO', new THREE.InterleavedBufferAttribute(nb, 1, 3, true)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 1)); g.setAttribute('aKey', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(key, 4), 2, 0, true)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g; }

/** A model as the game keeps it. Here and not inside model(), so that nothing holds on to the unpacked file. */
const kept = (geo, extras) => ({ geo, extras, dispose() { for (const k in geo) geo[k].dispose(); } });
/** A model of dev/race-to-sunrise/pack.py: gzip, differences, byte planes. Returns { geo: { name: BufferGeometry }, extras, dispose() }. */
export async function model(url) {
  const r = await bytes(url), buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), B = new Uint8Array(buf), jl = new DataView(buf).getUint32(0, true), js = JSON.parse(new TextDecoder().decode(B.subarray(4, 4 + jl))), geo = {}; if (js.v === 2) { const P = unpack(B, 4 + jl, js); for (const k in P) geo[k] = P[k].body ||= body(P[k]); return kept(geo, js.extras); } let at = 4 + jl;
  const read = (n, step, out, offset, wide, wrap) => { let v = 0; for (let i = 0; i < n; i++) { const z = wide ? B[at + i] | (B[at + n + i] << 8) : B[at + i]; v = v + ((z >>> 1) ^ -(z & 1)); if (wrap) v = (v << 24) >> 24; out[offset + i * step] = v; } at += wide ? n * 2 : n; };          // one column: undo the differences
  for (const [name, n, tris, c, s] of js.parts) {
    const q = new Int16Array(n), pos = new Float32Array(n * 3), mat = new Uint8Array(n), nor = new Int8Array(n * 4), key = new Int8Array(n * 4), ix = new Uint16Array(tris * 3), g = geo[name] = new THREE.BufferGeometry();
    for (let k = 0; k < 3; k++) { read(n, 1, q, 0, true); for (let i = 0; i < n; i++) pos[i * 3 + k] = q[i] * s / 32767 + c[k]; } read(n, 1, mat, 0, true); for (let k = 0; k < 4; k++) read(n, 4, nor, k, false, true); for (let k = 0; k < 2; k++) read(n, 4, key, k, false, true); read(tris * 3, 1, ix, 0, true);
    const nb = new THREE.InterleavedBuffer(nor, 4); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(nb, 3, 0, true)); g.setAttribute('aAO', new THREE.InterleavedBufferAttribute(nb, 1, 3, true)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 1)); g.setAttribute('aKey', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(key, 4), 2, 0, true)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  }
  return kept(geo, js.extras);
}
/** Lets go of a body's numbers as soon as the graphics chip has them (only how many there were is kept). For bodies that never change and that nobody reads while the game runs; after dispose() they cannot come back. */
export function sent(g) { const go = function () { const { length, byteLength } = this.array; this.array = { length, byteLength }; }, tell = (a) => { const b = a?.isInterleavedBufferAttribute ? a.data : a; if (b && !b.isInstancedBufferAttribute && !b.isInstancedInterleavedBuffer) b.onUpload(go); }; if (g.attributes.position && !g.boundingSphere) g.computeBoundingSphere(); for (const k in g.attributes) tell(g.attributes[k]); tell(g.index); return g; }
/** Several bodies in one, so they are one draw. list: [geometry, number of the part (aPart), true: turned to the other side of the car]. */
export function joined(list) {
  let nv = 0, ni = 0; for (const [g] of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), kind = new Uint8Array(nv * 4), key = new Int8Array(nv * 4), ix = new Uint32Array(ni), o = new THREE.BufferGeometry(); let v = 0, at = 0;
  for (const [g, part, flip] of list) {
    const A = g.attributes, n = A.position.count, src = g.index.array, s0 = A.normal.data.array, k0 = A.aKey.data.array, m0 = A.aMat.array; pos.set(A.position.array, v * 3); nor.set(s0, v * 4); key.set(k0, v * 4); for (let i = 0; i < n; i++) { kind[(v + i) * 4] = m0[i]; kind[(v + i) * 4 + 1] = part; }
    if (flip) for (let i = v; i < v + n; i++) { pos[i * 3] *= -1; nor[i * 4] = -Math.max(nor[i * 4], -127); } for (let i = 0; i < src.length; i += 3) { ix[at + i] = v + src[i + (flip ? 1 : 0)]; ix[at + i + 1] = v + src[i + (flip ? 0 : 1)]; ix[at + i + 2] = v + src[i + 2]; } v += n; at += src.length;
  }
  const nb = new THREE.InterleavedBuffer(nor, 4), mb = new THREE.InterleavedBuffer(kind, 4); o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.InterleavedBufferAttribute(nb, 3, 0, true)); o.setAttribute('aAO', new THREE.InterleavedBufferAttribute(nb, 1, 3, true)); o.setAttribute('aMat', new THREE.InterleavedBufferAttribute(mb, 1, 0)); o.setAttribute('aPart', new THREE.InterleavedBufferAttribute(mb, 1, 1)); o.setAttribute('aKey', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(key, 4), 2, 0, true)); o.setIndex(new THREE.BufferAttribute(ix, 1)); return o;
}
/** Lets go of a picture's own memory as soon as the graphics chip has it. It can never be sent again: after dispose() load the file anew. */
export const once = (t) => { const done = () => { const img = t.image; t.onUpdate = null; t.image = null; img?.close?.(); }; t.onUpdate = done; t.addEventListener('dispose', done); return t; };
/** A picture as it comes from its file: first row on top, no smaller copies. wrap: it goes round. grey: only its red is kept (a quarter of the memory). */
export function picture(img, wrap = false, grey = false) { const t = once(new THREE.Texture(img)); if (grey) t.format = THREE.RedFormat; t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; if (wrap) t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return t; }
