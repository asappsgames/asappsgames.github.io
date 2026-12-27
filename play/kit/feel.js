// What the hand feels: short vibrations on phones that can (Android), and in a gamepad. Meaningful moments only, never a hum.
// A game lists its moments in menus.feel = { hit: 30, land: [18, 30, 24], end: (data) => ... } (milliseconds: on, off, on). Buttons of the menus give a tiny tick.
import { soundPrefs } from './save.js';
import { shakePad } from './pad.js';
export const canFeel = () => typeof navigator.vibrate === 'function' && matchMedia('(pointer: coarse)').matches;
let last = 0;
export function feel(pattern, pad = false) {
  if (!pattern || soundPrefs.buzz === false) return; const now = performance.now(); if (now - last < 60) return; last = now;
  if (pad) { const ms = Array.isArray(pattern) ? pattern.reduce((a, b) => a + b, 0) : pattern; shakePad(Math.min(1, 0.2 + ms / 90), Math.min(320, ms * 3)); } else if (canFeel()) try { navigator.vibrate(pattern); } catch {}
}
