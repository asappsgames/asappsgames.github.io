/**
 * Sound and vibration, mapped like the app's feedback helpers
 * (SudokuGameProvider._feedback*): light / success → place sound,
 * warning / error → the locked sound, auto-complete steps → tap, win → win.
 * Web Audio buffers (no lag on repeat taps); nothing loads or plays until
 * the first user gesture, as browsers require.
 */

const FILES = { place: 'place.mp3', locked: 'locked.mp3', tap: 'tap.mp3', win: 'win.mp3' };
const FEEDBACK = { light: 'place', success: 'place', warning: 'locked', error: 'locked' };
const VIBRATE = { light: 8, success: 14, warning: [12, 40, 12], error: [20, 40, 20] };

export class Sound {
  constructor({ enabled = true, vibration = true } = {}) {
    this.enabled = enabled;
    this.vibration = vibration;
    this.ctx = null;
    this.buffers = {};
    this._loading = null;
  }

  /** Call from a user gesture: creates the audio context and loads the sounds. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    if (typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this._loading = Promise.all(
      Object.entries(FILES).map(async ([name, file]) => {
        try {
          const res = await fetch(new URL(`../../snd/${file}`, import.meta.url));
          const data = await res.arrayBuffer();
          this.buffers[name] = await new Promise((ok, fail) => this.ctx.decodeAudioData(data, ok, fail));
        } catch {
          /* a missing sound must never break the game */
        }
      }),
    );
  }

  play(name) {
    if (!this.enabled || !this.ctx) return;
    const buf = this.buffers[name];
    if (!buf) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.ctx.destination);
    src.start();
  }

  /** The app's feedback: a sound and (where supported) a short vibration. */
  feedback(kind) {
    if (!kind) return;
    this.play(FEEDBACK[kind]);
    // Vibration needs a real user gesture first (browsers block it before).
    if (this.vibration && navigator.vibrate && VIBRATE[kind] && navigator.userActivation?.hasBeenActive !== false) {
      try { navigator.vibrate(VIBRATE[kind]); } catch { /* ignore */ }
    }
  }
}
