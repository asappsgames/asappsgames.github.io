// Everything around the 3D picture: start screen, levels, in-game display, pause, end screen, saving, sound, keys, back button.
// A game brings: menus.js (its screens as HTML and what they show), words.js, levels.js and game.js (the 3D game, contract in dev/BRIEF.md).
import { Stage } from './stage.js';
import { unlockAudio, setSound } from './sound.js';
import { Save, soundPrefs, saveSound, today } from './save.js';
import { walk, turnPage, watchPads } from './pad.js';
import { feel } from './feel.js';
import { common } from './words.js';
import { share } from './share.js';
import { ic } from './icons.js';
import { bookScreen, wonNow, streak } from './book.js';
import { photoScreen, mountPhoto, snap } from './photo.js';
import { settingsScreen, slide, choose, loud } from './settings.js';
import { tongue, fill, fit, foreign, sep } from './i18n.js';

const FADE = 260;
export class Shell {
  /** root: the element that holds the game. base: folder of the game. */
  constructor(root, { id, base, menus, words, LEVELS, PLACES, lower }) {
    Object.assign(this, { root, id, base, menus, words: { ...common, ...words }, LEVELS, PLACES }); this.save = new Save(id, { lower });
    this.allIn = /[?&]open\b/.test(location.search) && /^(localhost|127\.|192\.168\.|10\.|.*\.local$)/.test(location.hostname); // for testing on our own network: ?open opens every level, car and part; it does nothing on the website
    this.#speak(); menus.prepare?.(PLACES, LEVELS); this.box = root.querySelector('.stagebox'); this.layers = root.querySelector('.layers'); this.say = root.querySelector('.say'); this.state = ''; this.level = null; this.progress = 0; this.wish = 0; this.day = null;
    this.touch = matchMedia('(pointer: coarse)').matches; this.byKey = false;
    setSound('effects', loud('effects')); setSound('music', loud('music')); this.#marks(); root.addEventListener('input', (e) => { if (e.target.dataset?.set) { slide(this, e.target); this.#marks(); } });
    root.addEventListener('click', (e) => this.#click(e)); addEventListener('keydown', (e) => { unlockAudio(); this.#key(e); }); addEventListener('pointerdown', () => { this.byKey = false; unlockAudio(); }, true);
    for (const k of ['touchend', 'click']) addEventListener(k, unlockAudio, true); // on an iPhone putting a finger down does not count as a tap, lifting it does
   
    addEventListener('resize', () => this.#fit());
    root.addEventListener('wheel', (e) => { const b = e.target.closest?.('.scroll'); if (!b || b.scrollWidth <= b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1 || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return; b.scrollLeft += e.deltaY * (e.deltaMode ? 30 : 1); e.preventDefault(); }, { passive: false }); // a plain mouse wheel moves a row sideways
    addEventListener('popstate', () => this.#back()); addEventListener('pointerdown', () => { this.byPad = false; this.root.classList.remove('bypad'); }, true); watchPads(this);
    new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; this.#runOrHalt(); }, { threshold: 0.12 }).observe(root); this.seen = true;
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.pause(); this.#remember(); } else if (/^(start|levels|day)$/.test(this.state) && this.shownDay !== today()) this.go(this.state, this.arg, true); this.#runOrHalt(); });
    this.go('start');
  }
  /** The day of the running daily puzzle, otherwise the day the player's calendar shows now: a page can stay open for weeks. */
  get today() { return this.day || today(); }
  /** An older day is being caught up: nothing may call it today's. */
  get old() { return !!this.day && this.day !== today(); }
  get todayOpen() { return !this.save.day(today())?.[0]; }
  /* ── words, levels, stars ── */
  t = (key, v) => { let s = this.words[key]; if (s === undefined) { console.warn('no words for', key); s = ''; } return v ? fill(s, v) : s; };
  /** The game gets the visitor's language; the page around it stays English. The few words of the page itself that belong to the game ("turn your phone", "could not start") are changed here. */
  #speak() { if (!foreign()) return; this.root.lang = tongue.lang; this.root.classList.add('foreign'); if (tongue.rtl) this.root.classList.add('rtl'); this.root.querySelectorAll('[data-w]').forEach((e) => { e.textContent = this.t(e.dataset.w); }); document.fonts?.addEventListener?.('loadingdone', () => { if (this.el) fit(this.el); }); }
  stars(id) { return this.save.stars(id); }
  done(list = this.LEVELS.map((l) => l.id)) { return list.filter((id) => this.stars(id) > 0).length; }
  placeOpen(p) { if (this.allIn) return true; return p.after ? this.done(p.after) === p.after.length : this.done() >= (p.opensAt || 0); }
  isOpen(id) { if (this.allIn) return true; if (this.menus.inRow) { const i = this.LEVELS.findIndex((x) => x.id === id); return i === 0 || this.stars(id) > 0 || this.stars(this.LEVELS[i - 1].id) > 0; } const l = this.LEVELS.find((x) => x.id === id), p = this.PLACES.find((x) => x.id === l.place), i = p.levels.indexOf(id); return this.menus.allOpen || this.stars(id) > 0 || (this.placeOpen(p) && (i === 0 || this.stars(p.levels[i - 1]) > 0)); }
  /** The level a player wants next: the following one in the same chapter, then the first open one without a star, extra hard chapters last. */
  next(after, replay) {
    { const L = this.LEVELS, n = replay ? L[L.findIndex((l) => l.id === after) + 1] : null; if (n && this.isOpen(n.id)) return n.id; } // after playing an old one again: the one behind it
    const L = this.LEVELS, fresh = L.filter((l) => this.isOpen(l.id) && !this.stars(l.id)), i = after ? L.findIndex((l) => l.id === after) : -1, extra = (l) => !!this.PLACES.find((p) => p.id === l.place)?.after;
    return ((i >= 0 && fresh.find((l) => l.place === L[i].place && L.indexOf(l) > i)) || fresh.find((l) => !extra(l)) || fresh[0] || L[(i + 1) % L.length]).id;
  }

  /* ── screens ── */
  get wide() { return this.root.clientWidth >= this.root.clientHeight; }
  /** The screens are drawn for 390 x 844 and 1440 x 900 and scaled from there, so they keep their proportions on every screen. */
  #fit() {
    const w = this.root.clientWidth, h = this.root.clientHeight, wide = w >= h, k = wide ? Math.max(0.7, Math.min(1.7, Math.min(w / 1440, h / 860))) : Math.max(0.82, Math.min(1.6, Math.min(w / 390, h / 640)));
    const s = this.root.style; s.setProperty('--k', k); s.setProperty('--sw', w / k + 'px'); s.setProperty('--sh', h / k + 'px');
    if (this.wasWide !== undefined && wide !== this.wasWide && this.state) this.go(this.state, this.arg, true); this.wasWide = wide; this.#safe(); if (foreign() && this.el) fit(this.el);
    if (this.touch && w > h && h <= 480) this.pause(); // the card 'Turn your phone upright' covers the game: it waits
   
  }
  go(name, arg, redraw = false) {
    if (this.wasWide === undefined) this.#fit(); if (!/play|pause|end|settings|photo/.test(name)) this.day = null; this.shownDay = today(); const was = redraw && name === 'play' && this.layers.querySelector('.play:not(.leave)');
    const old = [...this.layers.children], F = document.activeElement?.dataset, hold = redraw && F?.do ? `[data-do="${F.do}"]${F.v ? `[data-v="${F.v}"]` : ''}` : '', el = document.createElement('section'); el.className = `scr ${this.menus.look} ${name}`; el.tabIndex = -1; el.innerHTML = name === 'settings' ? settingsScreen(this) : name === 'photo' ? photoScreen(this) : name === 'book' ? bookScreen(this) : this.menus[name](this, arg); if (name === 'pause' || name === 'end') { el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', this.t(name === 'end' ? 'aria.end' : 'pause')); }
    if (name === 'end' && this.menus.card?.(this, arg)) { const b = document.createElement('button'); b.className = 'sharebtn'; b.dataset.do = 'share'; b.setAttribute('aria-label', this.t('share')); b.innerHTML = ic.share; el.append(b); }
    this.state = name; this.arg = arg; this.el = el; this.hud = null; this.root.dataset.state = name; if (!redraw) el.classList.add('come');
    if (name !== 'photo' && this.shooting) { this.shooting = false; this.stage.game.photo(false); this.#safe(); } const keepPlay = /pause|settings|photo/.test(name); old.forEach((o) => { if (keepPlay && o.classList.contains('play')) { o.inert = true; return; } o.inert = true; o.classList.add('leave'); setTimeout(() => o.remove(), redraw ? 0 : FADE); });
    if (was) { for (const k of ['flight', 'still', 'film']) el.classList.toggle(k, was.classList.contains(k)); el.append(...was.querySelectorAll('.tip:not(.leave), .ttl9, .ttlc, .ln1, .skp, .snote')); const c = was.querySelector('.count'); if (c) el.querySelector('.count')?.replaceWith(c); } // the tablet was turned: lesson, title, film and count go on
    this.layers.append(el); fit(el); this.menus.mount?.[name]?.(el, this, arg); if (name === 'photo') { this.shooting = true; mountPhoto(el, this); } this.#marks();
    const inGame = name !== 'start'; document.documentElement.classList.toggle('ingame', inGame); if (inGame && !history.state?.game) history.pushState({ game: 1 }, ''); history.scrollRestoration = inGame ? 'manual' : 'auto'; if (inGame) scrollTo(0, 0);
    requestAnimationFrame(() => { if (this.el !== el) return; el.classList.remove('come'); (hold && el.querySelector(hold) || (this.byKey ? el.querySelector('[data-main]') || el : el)).focus({ preventScroll: true }); this.#fit(); });
  }
  /** Tell the 3D picture what the screen covers, in CSS pixels. */
  #safe() { const G = this.stage?.game; if (!G) return; const w = this.root.clientWidth, h = this.root.clientHeight, s = this.menus.safe(this.state, this.wide, w, h, parseFloat(this.root.style.getPropertyValue('--k'))); G.setSafe({ top: 0, right: 0, bottom: 0, left: 0, ...s }); }
  #marks() { this.root.dataset.sound = soundPrefs.effects || soundPrefs.music ? 'on' : 'off'; this.root.querySelectorAll('[data-do="effects"],[data-do="music"],[data-do="mute"]').forEach((b) => { const k = b.dataset.do, v = k === 'mute' ? soundPrefs.effects || soundPrefs.music : soundPrefs[k]; b.setAttribute('aria-pressed', v); b.classList.toggle('isoff', !v); }); }

  /* ── the 3D game ── */
  /** Loads the 3D part. The start screen already stands, with a picture behind it. */
  async boot() {
    if (this.booting) return this.booting;
    return (this.booting = (async () => {
      try {
        this.stage = new Stage(this.box, { playing: () => this.state === 'play', picture: soundPrefs.picture, emit: (type, data) => this.#event(type, data), frame: () => { const S = this.stage.game.state; if (this.state === 'play' || this.state === 'pause') this.menus.hud?.(this, S); } });
        this.progress = 0.05; this.#bar(); await this.stage.open(this.base); const G = this.stage.game; const l = this.menus.first(this), o = this.menus.options?.(this, l) || {}; await G.load(l, { ...o, ...(this.menus.extraLoad?.(this) || {}) }); this.loadedKey = this.#keyOf(l, o);
        this.#safe(); if (this.want) return; G.attract(); this.#runOrHalt(); requestAnimationFrame(() => this.root.classList.add('live'));
      } catch (e) { console.error(e); this.fail(e); throw e; }
    })());
  }
  #keyOf(level, o) { return level + JSON.stringify(o); }
  #runOrHalt() { if (!this.stage?.game || this.busy) return; document.hidden || !this.seen ? this.stage.halt() : this.stage.run(); }
  #bar() { this.root.style.setProperty('--load', Math.min(1, this.progress)); }
  fail() { this.root.classList.add('failed'); this.root.classList.remove('waiting'); }
  /** level: an id or 'daily'. */
  /** The last wish wins: whoever taps something else, or goes back, while a level is still loading gets that. */
  async play(level, opt, day) {
    if (this.busy === level && !opt) return; this.#remember(); this.inLevel = false; const w = ++this.wish, old = () => w !== this.wish; unlockAudio(); this.kept = null; this.day = level === 'daily' ? day || today() : null; this.level = level; this.honoured ??= this.menus.honours && wonNow(this); this.opt = opt; this.want = true; this.busy = level; this.root.classList.remove('failed'); this.root.classList.add('waiting'); this.#bar();
    try {
      await this.boot(); if (old()) return; const G = this.stage.game, o = { ...(this.menus.options?.(this, level) || {}), ...opt }, key = this.#keyOf(level, o);
      const memory = this.#memory(); if (this.loadedKey !== key || memory) {
        const before = this.loading; this.stage.halt(); this.progress = 0.05; this.#bar();
        await (this.loading = (async () => { await before?.catch(() => {}); if (old()) return; this.loadedKey = null; await G.load(level, { ...o, ...(this.menus.extraLoad?.(this) || {}), ...(memory ? { memory } : {}) }); this.loadedKey = key; })()); // one after the other: no game has to load two levels at once
        if (old()) { if (!this.busy && /^(start|levels)$/.test(this.state)) { G.attract(); this.#runOrHalt(); } return; }
      }
      this.go('play', level); this.#safe(); this.busy = false; G.setPaused(false); G.input?.(this.byKey ? 'keys' : this.touch ? 'touch' : 'mouse'); G.start(this.menus.startWith?.(this, level)); this.inLevel = true; this.root.classList.add('live'); this.#runOrHalt(); if (memory && G.state.memory) this.note(this.t('resumed'), 3);
    } catch (e) { console.error(e); if (!old()) this.#sorry(); } finally { if (!old()) this.#idle(); }
  }
  /** Quietly brings the chosen level behind the start screen, so that its picture is the one that will be played, and pressing Start begins at once. */
  async preview(level, day) {
    const w = this.wish, el = this.el, at = this.state, off = () => w !== this.wish || this.state !== at || this.el !== el && at !== 'start'; await this.booting?.catch(() => {}); await new Promise((r) => setTimeout(r, 700)); if (off() || !this.stage?.game) return; const G = this.stage.game; this.day = day || null; const o = this.menus.options?.(this, level) || {}, key = this.#keyOf(level, o); this.day = null; if (this.loadedKey === key || (!day && this.loadedKey?.startsWith(level + '{'))) return;
    try { const before = this.loading; await (this.loading = (async () => { await before?.catch(() => {}); if (off()) return; this.loadedKey = null; this.root.classList.add('swap'); await new Promise((r) => setTimeout(r, 260)); await G.load(level, { ...o, ...(this.menus.extraLoad?.(this) || {}) }); this.loadedKey = key; if (!this.busy && this.state === at) { G.attract(); this.#runOrHalt(); } })()); } catch (e) { console.warn('preview', e); } finally { setTimeout(() => this.root.classList.remove('swap'), 120); }
  }
  /** A game may keep an unfinished level: game.state.memory, a few numbers, or null when there is nothing to keep. It is stored when somebody leaves, pauses or puts the phone away, and given back with load(id, { memory }). */
  #memKey(level = this.level, day = this.day) { return 'mem-' + (level === 'daily' ? day : level); }
  #remember() { const m = this.stage?.game?.state?.memory; if (m === undefined || !this.level || !this.inLevel || this.menus.side) return; if (m) this.save.setBlob(this.#memKey(), JSON.stringify(m)); else this.save.dropBlob(this.#memKey()); }
  #memory() { if (this.stage?.game?.state?.memory === undefined) return null; try { return JSON.parse(this.save.blob(this.#memKey())); } catch { return null; } }
  #idle() { this.busy = false; this.want = false; this.root.classList.remove('waiting'); this.root.querySelectorAll('.busy').forEach((b) => b.classList.remove('busy')); }
  /** Something could not be loaded. Is a game there already? Then only a line, and everything else goes on. */
  #sorry() { const G = this.stage?.game; if (!G || !this.root.classList.contains('live')) return this.fail(); this.loadedKey = null; try { G.attract(); this.#runOrHalt(); } catch { return this.fail(); } if (!/^(start|levels)$/.test(this.state) && !this.menus.extra?.includes(this.state)) this.go('levels'); this.note(this.t('offline')); }
  /** One line for some seconds, in the look of the game. */
  note(text, seconds = 5, inTurn = false, look = '') {
    const now = performance.now(), left = (this.noteEnd || 0) - now, el = this.el; if (inTurn && left > 0 && el.querySelector('.snote')) { setTimeout(() => { if (this.el === el) this.note(text, seconds, true, look); }, left + 150); return; } this.noteEnd = now + seconds * 1000; // inTurn: waits until the line that stands there has been read
    this.el.querySelector('.snote')?.remove(); const p = document.createElement('p'); p.className = 'snote ' + look; p.textContent = text; p.style.animationDuration = seconds + 's'; this.el.append(p); this.say.textContent = text; setTimeout(() => p.remove(), seconds * 1000); }
  /** Once more. What has changed since (a new ghost, no beginner any more) is taken along; a checkpoint goes on in the same run. */
  again(o) {
    this.kept = null; if (!o?.checkpoint) this.save.dropBlob(this.#memKey()); if (!o?.checkpoint && this.loadedKey !== this.#keyOf(this.level, { ...(this.menus.options?.(this, this.level) || {}), ...this.opt })) return this.play(this.level, this.opt, this.day);
    this.go('play', this.level); this.stage.game.setPaused(false); this.stage.game.restart(o); this.#runOrHalt(); }
  pause() { if (this.state !== 'play' || this.busy) return; this.#remember(); if (this.kept) { const r = this.kept; this.stage.game.skip?.(); if (this.state === 'play') this.#event('end', r); return; } /* it is won already: no pause over the finish, straight to the card */ this.stage.game.setPaused(true); if (document.pointerLockElement) document.exitPointerLock(); this.go('pause'); }
  resume() { if (this.state !== 'pause') return; const p = this.layers.querySelector('.play'); this.el.classList.add('leave'); const old = this.el; setTimeout(() => old.remove(), FADE); if (!p) return this.go('play', this.level); p.inert = false; this.el = p; this.state = 'play'; this.arg = this.level; this.root.dataset.state = 'play'; p.focus({ preventScroll: true }); this.#goOn(); }
  /** Quick games count to three before they go on. */
  #goOn() {
    const n = this.menus.countIn, G = this.stage.game, c = this.el.querySelector('.count'); if (!n || !c || this.kept || G.state.countdown > 0 || G.state.phase === 'title') return G.setPaused(false); const w = ++this.wish; let i = n;
    const tick = () => { if (w !== this.wish || this.state !== 'play') { c.textContent = ''; return; } c.classList.remove('pop'); if (!i) { c.textContent = ''; G.setPaused(false); return; } c.textContent = i--; void c.offsetWidth; c.classList.add('pop'); setTimeout(tick, 460); }; tick();
  }
  leave(to = 'levels') { this.#remember(); this.inLevel = false; this.wish++; this.#idle(); this.kept = null; const G = this.stage?.game; if (G && !/^(start|levels)$/.test(this.state)) { G.setPaused(false); G.quit(); } this.go(to); if (to === 'start' && history.state?.game) history.back(); }
  #event(type, data) {
    if (type === 'progress') { this.progress = Math.max(this.progress, 0.05 + data * 0.95); this.#bar(); }
    else if (type === 'unlocked') this.pause();
    else if (type === 'lost') this.#lost();
    else if (type === 'won' && !this.kept && /play|pause/.test(this.state)) { this.kept = this.#keep(data); if (this.state === 'play') { const el = this.el, kept = this.kept; el.classList.add('still'); setTimeout(() => { if (this.kept !== kept || this.state !== 'play') return; const p = document.createElement('p'); p.className = 'skp'; p.textContent = this.t(this.byPad ? 'goOnPad' : this.byKey ? 'goOnKey' : this.touch ? 'goOnTap' : 'goOnClick'); this.el.append(p); }, 4000); } } // saved at once, the card comes when the finish is over; until then a film without instruments
    else if (type === 'end' && (this.state === 'play' || this.state === 'pause')) {
      const r = this.kept ? { ...data, ...this.kept } : this.#keep(data); this.kept = null; this.go('end', r); this.say.textContent = this.menus.spoken?.(this, r) || ''; this.#honours();
    } else if (type === 'hint') this.#hint(data); else if (type === 'hintDone') this.#hint(null, data?.key);
    this.menus.on?.[type]?.(this, data); const f = this.menus.feel?.[type]; if (f) feel(typeof f === 'function' ? f(data || {}) : f, this.byPad);
  }
  async #share(b) { if (b.classList.contains('busy')) return; b.classList.add('busy'); const how = await share(this, this.menus.card(this, this.arg), this.t('shareText')); b.classList.remove('busy'); if (how !== 'saved' || !b.isConnected) return; b.dataset.said = this.t('saved'); this.say.textContent = this.t('saved'); setTimeout(() => delete b.dataset.said, 2600); }
  /** Escape on the keyboard, B on a gamepad: one step back. */
  escape() { if (this.state === 'play') this.pause(); else if (this.state === 'pause') this.resume(); else if (this.state === 'photo') this.go('pause'); else if (this.state === 'book') { if (this.arg?.from === 'levels') this.go('levels'); else { this.go('start'); if (history.state?.game) history.back(); } } else if (this.state === 'settings') this.go(this.arg?.from === 'pause' ? 'pause' : 'start'); else if (this.state === 'levels') this.leave('start'); else if (this.menus.extra?.includes(this.state)) { const b = this.el.querySelector('[data-do$="Back"], .top [data-do="start"], .bar2 [data-do="start"]'); b ? b.click() : this.leave('levels'); } /* the same way as the arrow on the screen */ else if (this.state === 'end') this.leave('levels'); else return false; return true; }
  /** What has just been won in the book is said on the card, after the card itself has been read; the longest finish does not swallow it. */
  #honours() {
    const W = this.won || [], el = this.el; this.won = []; if (!W.length) return; const names = W.slice(0, 3).map((id) => this.t('h.' + id)).join(sep());
    setTimeout(() => { if (this.el === el) this.note(this.t(W.length > 1 ? 'honoursWon' : 'honour', { name: names }) + (W.length > 3 ? this.t('andMore', { n: W.length - 3 }) : ''), 5.5, true); }, el.classList.contains('late') ? 7600 : 1500);
  }
  #keep(data) {
    const r = { ...data, id: this.level, fresh: !this.stars(this.menus.slot?.(this, this.level) ?? this.level) };
    if (this.level === 'daily') { const was = this.save.day(this.today); r.first = !was?.[0]; r.wasStars = was?.[0] || 0; this.save.recordDay(this.today, r.won ? r.stars : 0, this.menus.value(r), this.menus.dayLower?.(this)); }
    else if (this.menus.counts?.(this, r) !== false && (r.won || (typeof this.menus.everyRun === 'function' ? this.menus.everyRun(r) : this.menus.everyRun))) Object.assign(r, this.save.record(this.menus.slot?.(this, this.level) ?? this.level, r.stars, this.menus.value(r)));
    this.menus.keep?.(this, r); if (this.level === 'daily' && r.won) this.save.setTop('stat', 'streak', streak(this));
    if (this.menus.honours) { const now = wonNow(this), fresh = now.filter((id) => !this.honoured?.includes(id)); this.honoured = now; this.won = [...(this.won || []), ...fresh]; }
    return r;
  }
  /** iPhones take the picture away from a page in the background. A fresh start, but only when somebody is looking, and not again and again. */
  #lost() {
    this.stage?.halt(); if (document.hidden) { document.addEventListener('visibilitychange', () => this.#lost(), { once: true }); return; }
    let was = 0; try { was = +sessionStorage.getItem('asapps-lost'); sessionStorage.setItem('asapps-lost', Date.now()); } catch {}
    if (Date.now() - was < 60000) this.fail(); else location.reload();
  }
  #hint(h, done) {
    const old = this.layers.querySelector('.tip'); if (h === null && old && done && old.dataset.key !== done) return; if (old) { old.classList.add('leave'); setTimeout(() => old.remove(), FADE); } if (!h || this.state !== 'play') return;
    const text = (this.byPad && this.words[`tip.${h.key}.pad`]) || (this.words[`tip.${h.key}.${h.kind || (this.touch ? 'touch' : 'mouse')}`] ?? this.words[`tip.${h.key}`]); if (!text) { console.warn('no tip for ' + h.key + ' ' + (h.kind || '')); return; } const p = document.createElement('p'); p.className = 'tip come'; p.dataset.key = h.key; p.textContent = text; this.el.append(p); this.say.textContent = text; requestAnimationFrame(() => p.classList.remove('come'));
  }
  /* ── input ── */
  #click(e) {
    const now = performance.now(), l = this.lastTap || {}, two = now - l.t < 420 && Math.hypot(e.clientX - l.x, e.clientY - l.y) < 34 && l.el && !l.el.isConnected | l.scr !== this.el; this.lastTap = { t: now, x: e.clientX, y: e.clientY, el: e.target, scr: this.el };
    if (two && e.clientX + e.clientY > 0) { e.preventDefault(); return; } // the second tap of a double tap belongs to the button that is gone, not to the one that has just come under the finger
    const b = e.target.closest('[data-do]'); if (!b || b.closest('[inert]') || b.disabled) return; const a = b.dataset.do, v = b.dataset.v; feel(9);
    if (a === 'play' || a === 'daily') { const id = a === 'daily' ? 'daily' : v || this.menus.first(this); if (this.busy === id) return; this.root.querySelectorAll('.busy').forEach((x) => x.classList.remove('busy')); b.classList.add('busy'); this.play(id); } else if (a === 'levels') this.leave('levels'); else if (a === 'start') this.leave('start'); else if (a === 'pause') this.pause(); else if (a === 'resume') this.resume(); else if (a === 'again') this.again(); else if (a === 'retry') this.again({ checkpoint: true });
    else if (a === 'mute' || a === 'effects' || a === 'music') { if (a === 'mute') { const now = soundPrefs.effects || soundPrefs.music; if (now) { soundPrefs.was = [soundPrefs.effects, soundPrefs.music]; soundPrefs.effects = soundPrefs.music = false; } else [soundPrefs.effects, soundPrefs.music] = soundPrefs.was || [true, true]; /* back as it was: music stays off for somebody who had only sound */ } else soundPrefs[a] = !soundPrefs[a]; saveSound(); setSound('effects', loud('effects')); setSound('music', loud('music')); this.#marks(); }
    else if (a === 'settings') this.go('settings', { from: this.state }); else if (a === 'set') choose(this, v); else if (a === 'setDone') this.escape(); else if (a === 'share') this.#share(b); else if (a === 'book') { if (this.state === 'end') this.leave('book'); else this.go('book', { from: this.state }); } else if (a === 'bookEnd') this.escape(); else if (a === 'oldDay') { if (this.busy) return; if (this.menus.openDay) { this.menus.openDay(this, v); return; } b.classList.add('busy'); this.play('daily', undefined, v); } else if (a === 'photo') this.go('photo'); else if (a === 'photoEnd') this.escape(); else if (a === 'snap') snap(this, b);
    else this.menus.act?.[a]?.(this, v, b);
  }
  #key(e) {
    this.byKey = this.byKey || /^(Tab|Enter| |Arrow)/.test(e.key); if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape' || (e.key.toLowerCase() === 'p' && /play|pause/.test(this.state))) { if (this.escape()) e.preventDefault(); return; }
    if (/^Page(Up|Down)$/.test(e.key) && this.state !== 'play' && turnPage(this.el, e.key === 'PageDown' ? 0.85 : -0.85)) { e.preventDefault(); return; }
    if (/^Arrow/.test(e.key) && this.state !== 'play' && !(/INPUT|SELECT|TEXTAREA/.test(e.target?.tagName || '') && !(e.target.type === 'range' && /Up|Down/.test(e.key))) && (this.state !== 'start' || this.el.contains(document.activeElement) && document.activeElement !== this.el)) { this.root.classList.add('bypad'); walk(this.el, e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0); e.preventDefault(); return; } // the arrows walk through the menus
    if (e.key === 'Enter' && e.target?.tagName !== 'BUTTON' && e.target?.tagName !== 'A' && this.state !== 'play' && (this.state !== 'start' || scrollY < 80)) { this.el.querySelector('[data-main]')?.click(); e.preventDefault(); }
  }
  /** Back while playing (the button of a phone, a swipe from the edge) is a pause; back once more leaves. */
  #back() {
    if (this.state === 'start') return; if (this.state === 'play') { history.pushState({ game: 1 }, ''); this.pause(); return; }
    if (/^(settings|photo|book)$/.test(this.state)) { this.escape(); return; } // one step back, as with Escape: from the settings into the pause, not out of the race
    this.leave('start'); // also ends what is still loading
  }
}
