// Sound for the web games. Web Audio only: short effects, seamless loops, music. The page decides what is on; nothing is saved here.
// Files: <game>/assets/sounds/<name>.mp3 plus sounds.json: { "<name>": { "loop": seconds } or {} }. Names that start with "music" follow the music switch.
// Loop files hold a little of their own end before the start and of their start after the end,
// so looping the stretch [LEAD, LEAD + loop] is seamless whatever padding the MP3 encoder added.
const LEAD = 0.1;
let ac = null, master = null, buses = null; const on = { effects: true, music: true }, early = new Set();

/** Call inside a tap or click: browsers only let sound start from one. */
export function unlockAudio() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch {} // never stops the player's own music
  if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A({ latencyHint: 'interactive' });
    const limit = ac.createDynamicsCompressor(); limit.threshold.value = -9; limit.ratio.value = 8; limit.attack.value = 0.003; limit.release.value = 0.2;
    master = ac.createGain(); master.connect(limit).connect(ac.destination);
    buses = { effects: ac.createGain(), music: ac.createGain() }; for (const k in buses) { buses[k].gain.value = +on[k]; buses[k].connect(master); } }
  for (const s of early) { early.delete(s); s.load(); } // games that were ready before the first tap
  if (ac.state !== 'running') ac.resume().catch(() => {});
}
/** kind: 'effects' or 'music'. how: true, false or a loudness from 0 to 1 (squared, because ears hear that way). */
export function setSound(kind, how) { on[kind] = how === true ? 1 : (+how || 0) ** 2; if (ac) buses[kind].gain.setTargetAtTime(on[kind], ac.currentTime, 0.05); }

/** Open sound is 10 MB a minute. On phones and tablets, where memory is short, music and long loops are opened at 32000 instead of 48000 values a second: a third less.
 *  The files hold next to nothing above 16 kHz, the most that fits in 32000. Computers, and browsers that refuse, open them in full. */
const small = () => matchMedia('(pointer: coarse)').matches;
async function unpack(data, long) {
  const open = (c, d) => new Promise((ok, no) => { const p = c.decodeAudioData(d, ok, no); p?.catch?.(() => {}); });
  await gate(); try {
  if (long && small()) try { const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; return await open(new O(2, 1, 32000), data.slice(0)); } catch {}
  return await open(ac, data);
  } finally { free(); }
}
// at most four files are opened at the same time: twenty at once need 75 MB more for a moment
let busy = 0; const line = [], gate = () => (busy < 4 ? (busy++, null) : new Promise((go) => line.push(go))), free = () => { const go = line.shift(); if (go) go(); else busy--; };

export class Sound {
  /** log: an array that receives every call instead of playing it (tests). */
  constructor(base, log) { this.base = base; this.log = log; this.bufs = {}; this.info = {}; this.live = new Set(); this.waiting = {}; }
  /** Loads the sounds every level needs. Sounds with a "set" (a place, a road) wait until need(set) is called. */
  async load() {
    if (this.log) return; if (!ac) { early.add(this); return; } // browsers allow sound only after a tap: unlockAudio() comes back here
    try { this.info = await (await fetch(this.base + 'sounds.json')).json(); } catch { this.info = {}; return; }
    this.#one(); for (const s of [undefined, ...(this.sets || [])]) this.#fetch(s);
  }
  /** Call it when a level is loaded: need('gorge'). Costs nothing the second time. */
  need(set) {
    const now = performance.now(), S = (this.sets ||= new Set()); if (!(now - this.asking < 4000)) this.old = [...S]; this.asking = now; // all sets of one level are asked for in one go
    S.add(set); this.old = this.old.filter((s) => s !== set); for (const s of this.old) this.#drop(s); if (Object.keys(this.info).length) this.#fetch(set);
  }
  /** A place with music of its own is 30 to 50 MB of open sound. Once another place is played it leaves the memory; next time it comes from the browser's store. */
  /** Of several pieces of music only one is played here: names, the best first. The first one that exists is loaded and kept, the others leave the memory (17 to 20 MB each). Never called: everything is loaded. */
  only(...names) { this.tunes = names; if (!Object.keys(this.info).length) return; this.#one(); for (const s of [undefined, ...(this.sets || [])]) this.#fetch(s); }
  /** The place is being left: its sounds and all music leave the memory now, not when the next place stands. keep: sets the next place uses, too. only() and need() bring what comes next. */
  leave(...keep) { this.asking = -1e9; this.tunes = []; this.#one(); for (const s of [...(this.sets || [])]) if (!keep.includes(s)) this.#drop(s); }
  #one() { if (!this.tunes) return; const t = this.tune = this.tunes.find((n) => this.info[n]); for (const n in this.bufs) if (n.startsWith('music') && n !== t) { delete this.bufs[n]; this.asked?.delete(n); } }
  #drop(set) { const L = Object.keys(this.info).filter((n) => this.info[n].set === set); if (!L.some((n) => n.startsWith('music'))) return; this.sets.delete(set); for (const n of L) { delete this.bufs[n]; this.asked?.delete(n); } }
  /** The files somebody is waiting for (models, a place) go first: after(promise) holds the sounds back until it is settled, at most a few seconds. */
  after(p) { this.hold = Promise.race([Promise.resolve(p).catch(() => {}), new Promise((ok) => setTimeout(ok, 6000))]); }
  #fetch(set) {
    const list = Object.keys(this.info).filter((n) => this.info[n].set === set && !this.bufs[n] && !this.asked?.has(n) && !(this.tune && n.startsWith('music') && n !== this.tune)), big = (n) => n.startsWith('music'), small = []; // music is the largest file and comes last
    for (const n of list.sort((a, b) => big(a) - big(b))) { (this.asked ||= new Set()).add(n); const one = (async () => {
      if (big(n)) await Promise.all(small); await this.hold;
      try { const b = await (await fetch(`${this.base}${n}.mp3`)).arrayBuffer(); this.bufs[n] = await unpack(b, this.light || big(n) || this.info[n].loop > 6); } catch { return; } // light: this game opens everything small on phones
      if (!this.asked.has(n)) { delete this.bufs[n]; return; } // the place was left while this was being opened
      if (this.tune && big(n) && n !== this.tune) { delete this.bufs[n]; this.asked.delete(n); return; } if (this.dead) return; (this.waiting[n] || []).forEach((f) => f()); delete this.waiting[n]; })(); if (!big(n)) small.push(one); } // loops asked for before they had loaded
  }
  /** play('shot', { volume: 1, rate: 1, pan: 0 (-1..1), loop: false, delay: 0, fadeIn: 0 }) -> { set({ volume, rate, pan }, glideSeconds), stop(fadeSeconds) } */
  play(name, o = {}) {
    if (this.log) { this.log.push({ t: this.log.now?.() ?? 0, name, ...o }); return { set() {}, stop() {} }; }
    const want = { volume: o.volume ?? 1, rate: o.rate ?? 1, pan: o.pan ?? 0 }; let node = null, gone = false;
    const begin = () => {
      if (gone || this.dead || !ac) return; const buf = this.bufs[name]; if (!buf) return;
      if (!o.loop && this.live.size > 40) return;
      const src = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null, t = ac.currentTime + (o.delay || 0);
      src.buffer = buf; src.playbackRate.value = want.rate; if (p) p.pan.value = want.pan;
      if (o.fadeIn) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(want.volume, t + o.fadeIn); } else g.gain.value = want.volume;
      const L = this.info[name]?.loop; if (o.loop) { src.loop = true; if (L) { src.loopStart = LEAD; src.loopEnd = LEAD + L; } }
      src.connect(g); (p ? g.connect(p) : g).connect(this.bus(name)); src.start(t, o.loop && L ? LEAD : 0);
      node = { src, g, p }; this.live.add(node); src.onended = () => { this.live.delete(node); g.disconnect(); p?.disconnect(); };
    };
    if (this.bufs[name]) begin(); else if (o.loop) (this.waiting[name] ||= []).push(begin);
    return {
      set: (v, glide = 0.05) => { Object.assign(want, v); if (!node) return; const t = ac.currentTime, k = Math.max(0.005, glide / 3);
        if (v.volume != null) node.g.gain.setTargetAtTime(v.volume, t, k); if (v.rate != null) node.src.playbackRate.setTargetAtTime(v.rate, t, k); if (v.pan != null && node.p) node.p.pan.setTargetAtTime(v.pan, t, k); },
      stop: (fade = 0.05) => { gone = true; if (!node) return; const t = ac.currentTime; node.g.gain.cancelScheduledValues(t); node.g.gain.setTargetAtTime(0, t, Math.max(0.005, fade / 3)); try { node.src.stop(t + fade + 0.05); } catch {} },
    };
  }
  bus(name) { this.out ||= {}; const k = name.startsWith('music') ? 'music' : 'effects'; if (!this.out[k]) { this.out[k] = ac.createGain(); this.out[k].connect(buses[k]); } return this.out[k]; }
  pause() { if (!this.log) ac?.suspend?.().catch(() => {}); }
  resume() { if (!this.log) ac?.resume?.().catch(() => {}); }
  dispose() { this.dead = true; early.delete(this); for (const n of this.live) try { n.g.gain.value = 0; n.src.stop(); } catch {} this.live.clear(); setTimeout(() => { for (const k in this.out || {}) this.out[k].disconnect(); }, 200); }
}
