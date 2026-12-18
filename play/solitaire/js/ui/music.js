/**
 * Background music — the app's MusicService (lib/game/services/
 * music_service.dart) and its native players (AppDelegate.swift,
 * MainActivity.kt): the app's six tracks through a shuffled playlist, each
 * once, then a fresh shuffle that never repeats the track that just ended;
 * volume = the music setting × 0.5 (the app's loudness ceiling); paused while
 * the page is hidden and resumed when it is back, if music is on.
 *
 * Off by default, as in the app, and lazy: nothing downloads until the player
 * turns music on AND the page has had a user activation (music saved as on
 * waits for the first tap, without creating the element or fetching a byte).
 * Tracks stream through one <audio> element routed into the shared Web Audio
 * context (iOS ignores an element's own volume).
 *
 * Usage: music.setEnabled(true); music.setVolume(0.5);
 */

import { ACTIVATION_EVENTS, audioContext, onUnlock } from './sound.js';

const BASE = new URL('../../music/', import.meta.url);
const TRACKS = [1, 2, 3, 4, 5, 6].map((n) => `track_${n}.mp3`);
/** The app's musicVolumeScale: the 0–1 setting is played at half. */
const SCALE = 0.5;

let enabled = false;
let volume = 0.5; // the app's default music volume
/** @type {HTMLAudioElement|null} */
let el = null;
/** @type {GainNode|null} */
let gain = null;
let routed = false;
/** @type {string[]} */
let order = [];
let index = 0;
let errors = 0;
let stopTimer = 0;
let waitingForGesture = false;

const level = () => volume * SCALE;

/** @param {string[]} a */
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function ensure() {
  if (el) return;
  el = new Audio();
  el.preload = 'auto';
  el.addEventListener('ended', next);
  el.addEventListener('error', onError);
  el.addEventListener('playing', () => { errors = 0; });
  order = shuffle(TRACKS.slice());
  index = 0;
  el.src = new URL(order[index], BASE).href;
  route();
}

/** Through the shared context when it exists: its gain is the volume. */
function route() {
  if (!el || routed) return;
  const ac = audioContext();
  if (!ac) {
    el.volume = level();
    return;
  }
  try {
    const node = ac.createMediaElementSource(el);
    gain = ac.createGain();
    gain.gain.value = level();
    node.connect(gain);
    gain.connect(ac.destination);
    el.volume = 1;
    routed = true;
  } catch {
    el.volume = level();
  }
}
onUnlock(() => route());

/** The next track of the shuffled playlist; a new shuffle when it wraps. */
function next() {
  if (!el) return;
  const justPlayed = order[index];
  index++;
  if (index >= order.length) {
    order = shuffle(TRACKS.slice());
    if (order.length > 1 && order[0] === justPlayed) [order[0], order[order.length - 1]] = [order[order.length - 1], order[0]];
    index = 0;
  }
  el.src = new URL(order[index], BASE).href;
  if (enabled) start();
}

/** A track that won't load: try the next one, once round the playlist. */
function onError() {
  errors++;
  if (errors < TRACKS.length) next();
}

/** Whether the page has had a user activation (playback may start). */
function activated() {
  const ua = /** @type {any} */ (navigator).userActivation;
  return !!audioContext() || !!(ua && ua.hasBeenActive);
}

/** @param {boolean} [inGesture] called from an activation event's handler */
function start(inGesture = false) {
  if (!enabled || document.visibilityState === 'hidden') return;
  clearTimeout(stopTimer);
  if (!inGesture && !activated()) {
    // music saved as on, a fresh visit: no element, no download until the first tap
    waitGesture();
    return;
  }
  ensure();
  const ac = audioContext();
  if (ac && ac.state !== 'running') ac.resume().catch(() => {});
  route();
  if (gain && ac) {
    // a short ramp in, so a start never clicks
    const now = ac.currentTime;
    gain.gain.cancelScheduledValues(now);
    if (el && el.paused) gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level(), now + 0.25);
  }
  const p = /** @type {HTMLAudioElement} */ (el).play();
  if (p && p.catch) {
    p.catch(() => {
      // the browser wants a gesture first (music saved as on, a fresh visit)
      waitGesture();
    });
  }
}

function pauseNow() {
  clearTimeout(stopTimer);
  if (el && !el.paused) el.pause();
}

/** Music off: a short fade (no click), then stop at the start of the track, as the app's stopMusic. */
function stop() {
  waitingForGesture = false;
  if (!el) return;
  const ac = audioContext();
  if (gain && ac && !el.paused) {
    const now = ac.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + 0.12);
    clearTimeout(stopTimer);
    stopTimer = setTimeout(() => {
      if (enabled || !el) return;
      el.pause();
      el.currentTime = 0;
    }, 150);
  } else {
    el.pause();
    el.currentTime = 0;
  }
}

function waitGesture() {
  if (waitingForGesture) return;
  waitingForGesture = true;
  const go = () => {
    for (const t of ACTIVATION_EVENTS) window.removeEventListener(t, go, true);
    if (!waitingForGesture) return;
    waitingForGesture = false;
    // inside the activation (iOS needs that); sound.js's listener, added
    // first, has already made or resumed the context where the browser needs
    // it made here
    start(true);
  };
  for (const t of ACTIVATION_EVENTS) window.addEventListener(t, go, true);
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') pauseNow();
    else if (enabled) start();
  });
  window.addEventListener('pagehide', pauseNow);
}

export const music = {
  /** The music setting. On: starts (downloading the first track only now). Off: stops. */
  setEnabled(on) {
    enabled = !!on;
    if (enabled) {
      errors = 0;
      start();
    } else {
      stop();
    }
  },

  /** The music volume setting, 0..1 (the app's default 0.5; played at half). */
  setVolume(v) {
    volume = Math.max(0, Math.min(1, Number(v) || 0));
    const ac = audioContext();
    if (gain && ac) gain.gain.setTargetAtTime(level(), ac.currentTime, 0.05);
    else if (el) el.volume = level();
  },

  get enabled() {
    return enabled;
  },

  /** True while a track is actually playing (false while waiting for a gesture or hidden). */
  get playing() {
    return !!el && !el.paused;
  },
};
