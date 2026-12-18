/**
 * The game controller: one table, three games. It drives a game adapter
 * (js/app/adapters/<game>.js, the app's rules and scene bookkeeping), the
 * table (js/ui/table, cards and their motion), the effects (celebration,
 * sounds) and the screen chrome (through the `ui` callbacks main.js gives
 * it). Everything game-specific lives in the adapters; the few places where
 * the three adapters differ are normalised here, each with a comment.
 *
 * Rules kept from the app (and the adapters' hand-back notes):
 * - plans are applied step by step in the app's order; a run going home
 *   (Spider) waits for the move to land;
 * - auto-complete is checked only after a player's tap / drop / draw;
 * - nothing is input while a demo, a cascade or a won board is on screen;
 * - sounds play at the card's touch-down (the table's onFeel events), with
 *   the adapters' foundation ladder; undo / redo play only their own sound;
 * - the clock starts once the deal has landed and runs only while the page
 *   is visible (the app pauses in the background), demos included;
 * - a win is recorded the moment the winning step applies, whatever happens
 *   to the screen afterwards (the celebration then follows if still there).
 * Web decisions: a Show Me How demo never starts auto-complete, and the
 * demo's board is never saved as the player's game (the deal restarted for
 * the demo is saved instead).
 */

import { flavourOf } from './bank.js';
import { loadDailyDeal, dailyFlavour } from './daily.js';
import { animationDurationScale } from './settings.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));

/** Steps that start a new render batch, after the previous one has landed. */
const OWN_BATCH = new Set(['runHome', 'draw', 'recycle', 'deal', 'restart', 'undo', 'redo']);
/** Table sound events an undo / redo render must not voice (the app plays undo() only). */
const MUTED_ON_UNDO = new Set(['land', 'draw', 'recycle', 'flip', 'runHome', 'rowFlip', 'dealTick']);

export class GameController {
  /**
   * @param {object} o
   * @param {HTMLElement} o.stage
   * @param {object} o.table      createTable() result
   * @param {object} o.adapters   { klondike, spider, freecell } → createAdapter
   * @param {import('./bank.js').Bank} o.bank
   * @param {import('./daily.js').DailyBook} o.daily
   * @param {import('./store.js').Store} o.store
   * @param {import('./settings.js').Settings} o.settings
   * @param {object} o.sound      js/ui/sound.js `sound`
   * @param {object} o.fx         js/ui/fx/index.js module
   * @param {string} o.dataBase   URL of data/ (ends with '/')
   * @param {object} o.ui         screen callbacks (see main.js)
   */
  constructor(o) {
    Object.assign(this, o);
    this.made = {};            // game → adapter (one per game: stats are per game)
    this.game = null;
    this.a = null;
    this.gen = 0;              // bumps on every deal / leave: stale work stops
    this.busy = 0;             // multi-batch plans in progress
    this.replay = null;        // { stop, paused, restart, resume } while a demo runs
    this.auto = null;          // { stop, skip } while a cascade runs
    this.clockOn = false;
    this.onTable = false;      // the adapter's board is the one on the table (only then is it saved)
    this.win = null;           // the recorded win of the deal on the table, if any
    this.celebrating = false;
    this.celebration = null;
    this.landQ = [];           // what each foundation landing sounds like, in order
    this.runQ = [];            // the same for Spider runs going home
    this.muted = 0;            // undo / redo renders in flight (their landings are silent)
    this.hintShowing = false;
    this.lastActivity = 0;
    this.idleShown = false;
    this.idleTick = 0;
    this._saveTimer = null;
    this._pending = new Set(); // multi-step plans with steps not applied yet
    this._attemptSeen = false;
    this._clock = setInterval(() => this._second(), 1000);
    const away = () => { this._flushPending({ render: true }); this.saveNow(); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
    addEventListener('pagehide', away);
  }

  // ── adapters ────────────────────────────────────────────────────────────

  _adapter(game) {
    if (!this.made[game]) {
      const key = `stats.${game}`;
      this.made[game] = this.adapters[game]({
        now: () => new Date(),
        stats: { load: () => this.store.get(key, null), save: (j) => this.store.set(key, j) },
        // Spider and FreeCell report daily attempts where the app's scene
        // records them (deal, restart); Klondike's are counted in _deal.
        events: (name) => {
          if (name === 'dailyAttemptStarted' && this.game === game) {
            this._attemptSeen = true;
            this.daily.attempt(game);
          }
        },
      });
    }
    return this.made[game];
  }

  get scale() { return animationDurationScale(this.settings.get('animationSpeed')); }

  /** The options a new deal of `game` takes from the settings. */
  dealOptions(game) {
    const s = this.settings;
    if (game === 'klondike') return { drawMode: s.get('drawMode'), scoringMode: s.get('klondikeScoringMode'), vegasBank: s.get('vegasBank') };
    if (game === 'spider') return { suits: [1, 2, 4][s.get('spiderDifficulty')] || 1 };
    return {};
  }

  _saveKey(game, mode) { return `save.${game}.${mode}`; }

  /** Moves made in the saved deal of game+mode (0 when none): the abandon confirm. */
  savedMoves(game, mode = 'normal') {
    if (this.onTable && this.game === game && this.a && this.a.mode === mode && !this.replay) {
      return this.a.isWon ? 0 : this._moves();
    }
    const s = this.store.get(this._saveKey(game, mode), null);
    if (typeof s !== 'string') return 0;
    // the adapters wrap the app's save differently (Klondike: { state: … }): find its move count
    const movesIn = (j, d = 0) => {
      if (!j || typeof j !== 'object' || d > 3) return null;
      if (typeof j.moves === 'number') return j.moves;
      for (const v of Object.values(j)) { const m = movesIn(v, d + 1); if (m != null) return m; }
      return null;
    };
    try { return movesIn(JSON.parse(s)) || 0; } catch { return 0; }
  }

  _moves() { return Number(this.a?.hud?.().items?.find((i) => i.key === 'moves')?.value) || 0; }

  _hasBoard(a = this.a) {
    try { return !!a && a.vm().piles.some((p) => p.cards.length); } catch { return false; }
  }

  // ── opening, dealing, leaving ─────────────────────────────────────────────

  /**
   * Opens `game` on the table: its saved game of that mode when there is one
   * (and it still loads), else a fresh deal. mode 'daily' = today's
   * challenge. Never abandons anything: the deal it replaces on the table
   * was saved by leave() and stays resumable.
   */
  async open(game, mode = 'normal') {
    this.leave();
    this.game = game;
    const a = this.a = this._adapter(game);
    const gen = ++this.gen;
    this._resetTransient();
    const loaded = this._load(game, mode);
    this.ui.screenChanged?.(game, mode);
    if (loaded) {
      this.win = null;
      this.onTable = true;
      await this.table.render(a.vm(), { cause: 'load' });
      if (gen !== this.gen) return;
      this.clockOn = true;
      this._touch();
      this._refresh();
      if (a.isWon) this.ui.wonBoard?.();
      return;
    }
    await this._deal(game, mode, gen, { abandon: false });
  }

  /** Loads the saved deal of game+mode into the adapter (no render). */
  _load(game, mode) {
    const a = this._adapter(game);
    const key = this._saveKey(game, mode);
    const saved = this.store.get(key, null);
    if (typeof saved !== 'string') return false;
    let ok = false;
    try { ok = a.load(saved, this._loadOpts(game, mode)); } catch { ok = false; }
    if (!ok) this.store.remove(key);
    return ok;
  }

  _loadOpts(game, mode) {
    const o = { mode };
    if (mode === 'daily') o.dateSeed = Number(this.daily.today());
    if (game === 'klondike') { o.vegasBank = this.settings.get('vegasBank'); o.scoringMode = this.settings.get('klondikeScoringMode'); }
    // Spider: the save keeps its own suit count (a difficulty change mid-day
    // must not throw today's daily away)
    return o;
  }

  /**
   * New Game: replaces the saved deal of game+mode (from the sheet, the Play
   * menu or the win panel). The replaced deal is loaded first, without
   * drawing it, so its abandon is recorded as in the app. Callers confirm
   * an invested deal first (savedMoves).
   */
  async newGame(game = this.game, mode = 'normal') {
    this.leave();
    this.game = game;
    this.a = this._adapter(game);
    const gen = ++this.gen;
    this._resetTransient();
    const had = this._load(game, mode);
    await this._deal(game, mode, gen, { abandon: had });
  }

  async _deal(game, mode, gen, { abandon }) {
    const a = this.a;
    let deal;
    try {
      if (mode === 'daily') {
        deal = await loadDailyDeal(this.dataBase, this.daily.today(), dailyFlavour(game, this.settings.get('spiderDifficulty')));
        if (!deal) throw new Error('no daily');
      } else {
        deal = await this.bank.take(flavourOf(game, this.settings.v));
      }
    } catch (e) {
      if (gen !== this.gen) return;
      // Fall back to this game's saved normal deal (never whatever the adapter still holds:
      // a won board, a demo's board); with none, offer a retry.
      if (this._load(game, 'normal') && !a.isWon && this._hasBoard(a)) {
        this.onTable = true;
        this.ui.screenChanged?.(game, a.mode);
        await this.table.render(a.vm(), { cause: 'load' });
        if (gen !== this.gen) return;
        this.clockOn = true;
        this._refresh();
        this.ui.toast?.('webLoadFailed', [], 'warn');
      } else {
        this.ui.failedToLoad?.(() => this.open(game, mode));
      }
      return;
    }
    if (gen !== this.gen) return;
    if (abandon) {
      // The unfinished deal counts as abandoned once the next one is in hand
      // (the app's order). Idempotent; a daily is never abandoned.
      a.abandon();
      this._settleVegas();
    }
    this._attemptSeen = false;
    if (mode === 'daily') {
      const o = { dateSeed: Number(this.daily.today()) };
      if (game === 'spider') o.suits = this.settings.get('spiderDifficulty') === 0 ? 1 : 2;
      a.dealDaily(deal, o);
      if (!this._attemptSeen) this.daily.attempt(game);
    } else {
      a.dealNormal(deal, this.dealOptions(game));
    }
    this.win = null;
    this.clockOn = false;
    this.onTable = true;
    this.ui.screenChanged?.(game, mode);
    this._refresh();
    this.sound.play('shuffleForDeal');
    this.saveNow();
    await this.table.render(a.vm(), { cause: 'deal' });
    if (gen !== this.gen) return;
    this.clockOn = true;
    this._touch();
    a.resetIdle?.();
    this._refresh();
  }

  /** Leaving the table (Home, switching game, a new deal): save, stop everything. */
  /**
   * A player's move still in the air (a Spider run going home after the move
   * lands is part of the move, and may be the win) completes in the model now:
   * the screen is going away, or the page is being hidden. With `render`, the
   * table is put in step at once (no animation).
   */
  _flushPending({ render = false } = {}) {
    if (this.replay || !this.onTable || !this._pending.size) { if (!this.replay) this._pending.clear(); return; }
    for (const pend of this._pending) {
      for (let i = pend.next; i < pend.batches.length; i++) for (const st of pend.batches[i]) { try { this._apply(st); } catch { /* stale step */ } }
      pend.next = pend.batches.length;
    }
    this._pending.clear();
    if (render) { this.table.render(this.a.vm(), { cause: 'none' }); this._refresh(); }
  }

  leave() {
    const wasDemo = !!this.replay;
    this._flushPending();
    this._pending.clear();
    this.gen++;
    clearTimeout(this._saveTimer);
    if (this.replay) {
      this.replay.stop = true;
      this.replay.resume?.();
      // the adapters' own replay flags (each ends a demo differently)
      try { this.a?.endReplay?.(false, { restart: false }); } catch { /* already ended */ }
    }
    if (this.auto) { this.auto.stop = true; this.a?.stopAutoComplete?.(); }
    this.replay = null;
    this.auto = null;
    this._endCelebration();
    this.ui.closeVictory?.();
    // A demo's board is not the player's game: its last save (the deal
    // restarted for the demo) stays.
    if (!wasDemo) this.saveNow();
    this.onTable = false; // whatever the adapter still holds (a demo's board) is not the player's game
    this.clockOn = false;
    this.table.clearHint();
    this.ui.chips?.(null);
    this.ui.autoControl?.(null);
  }

  _resetTransient() {
    this.landQ.length = 0;
    this.runQ.length = 0;
    this.muted = 0;
    this.hintShowing = false;
    this.busy = 0;
    this.celebrating = false;
    this.table.setOptions({ locked: false });
    this.table.hidePiles?.([]);
  }

  // ── saving ──────────────────────────────────────────────────────────────

  _scheduleSave() {
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => this.saveNow(), 400);
  }

  /** Saves the deal on the table (never a demo's board, unless `force`). */
  saveNow({ force = false } = {}) {
    clearTimeout(this._saveTimer);
    const a = this.a;
    if (!a || !this.game || !this.onTable || (this.replay && !force)) return;
    let s = null;
    try { s = a.save(); } catch { s = null; }
    const key = this._saveKey(this.game, a.mode || 'normal');
    if (s == null) this.store.remove(key);
    else this.store.set(key, s);
  }

  /** Klondike's Vegas Cumulative bank lives in the settings (the app's GameSettings). */
  _settleVegas() {
    const a = this.a;
    if (a && typeof a.vegasBank === 'number' && a.vegasBank !== this.settings.get('vegasBank')) {
      this.settings.set({ vegasBank: a.vegasBank });
    }
  }

  // ── the clock and the idle hint ─────────────────────────────────────────

  _second() {
    const a = this.a;
    if (!a || !this.game || document.hidden) return;
    const playable = this.clockOn && !a.isWon;
    if (playable) {
      a.tick(); // the app's clock also runs during a demo (its hand-back restart zeroes it)
      this.ui.hud?.(a.hud());
    }
    if (playable && !this.replay && !this.auto && !this.busy) this._idle();
  }

  _touch() {
    this.lastActivity = Date.now();
    this.idleShown = false;
    this.idleTick = 0;
  }

  /** The app's idle nudge. The three adapters keep it differently (see their notes). */
  _idle() {
    const a = this.a;
    const on = this.settings.get('autoHintEnabled');
    let h = null;
    if (this.game === 'klondike') {
      // KlondikeSession counts 2-second ticks itself
      if (++this.idleTick % 2) return;
      h = a.idleHint({ hintShowing: this.hintShowing, cardMoving: this.table.busy, autoHintEnabled: on });
      if (h) this._showHint(h, { silent: true }); // the app's Klondike nudge is silent
    } else if (this.game === 'spider') {
      if (!on || this.idleShown || Date.now() - this.lastActivity < a.idleHintDelayMs) return;
      this.idleShown = true;
      h = a.idleHint();
      if (h) this._showHint(h);
    } else {
      h = a.idleHint({ autoHintEnabled: on, hintShowing: this.hintShowing });
      if (h) this._showHint(h);
    }
  }

  // ── input from the table ─────────────────────────────────────────────────

  get inputBlocked() {
    const a = this.a;
    return !a || !this.onTable || !!this.replay || !!this.auto || this.busy > 0 || a.isWon || a.isAnimatingLocked;
  }

  tap(ref, index) {
    if (this.inputBlocked) return;
    this._touch();
    const plan = ref === 'stock' ? this.a.stock() : this.a.tap(ref, index);
    this._player(plan, 'tap', { ref, index, stock: ref === 'stock' });
  }

  stock() {
    if (this.inputBlocked) return;
    this._touch();
    this._player(this.a.stock(), 'move', { stock: true });
  }

  canDrag(ref, index) {
    if (this.inputBlocked) return false;
    return this.a.canDrag(ref, index);
  }

  /**
   * The game's drop rule. The table passes { magnet: true } when it asks for
   * a near miss (FreeCell's magnet must not spend a free cell); the glow and
   * the pile under the finger use the plain rule.
   */
  canDrop(fromRef, index, toRef, opts) {
    if (!this.a) return false;
    return this.a.canDrop(fromRef, index, toRef, opts);
  }

  drop(fromRef, index, toRef) {
    if (this.inputBlocked) return false;
    this._touch();
    const plan = this.a.drop(fromRef, index, toRef);
    if (!plan.ok || !plan.steps.length) {
      if (plan.sound === 'invalid') this._decline(plan, null);
      return false;
    }
    this._player(plan, 'drop', { from: { ref: fromRef, index } });
    return true;
  }

  // ── plans ───────────────────────────────────────────────────────────────

  /** A player's plan: decline, or apply then check auto-complete and the win. */
  _player(plan, cause, ctx = {}) {
    if (plan.sound === 'invalid') { this._decline(plan, ctx); return; }
    if (!plan.steps || !plan.steps.length) return;
    // the first move after a demo's hand-back dismisses its chips (the app's _dismissRewatchChoice)
    this.ui.chips?.(null);
    this.table.clearHint();
    this.hintShowing = false;
    this.a.clearHint?.();
    const gen = this.gen;
    const recycle = plan.steps.some((s) => s.kind === 'recycle');
    this._run(plan, cause, ctx.from).then(() => {
      if (gen === this.gen) this._afterPlayer({ recycle });
    });
  }

  _decline(plan, ctx) {
    this.sound.play('invalid');
    if (ctx && ctx.ref && ctx.index >= 0 && !ctx.stock && (plan.shake !== false)) this.table.shake(ctx.ref, ctx.index);
    const f = plan.failure;
    if (f && f.messageKey) this.ui.toast?.(f.messageKey, f.args ?? f.messageArgs ?? [], f.informational || f.isInformational ? 'info' : 'warn');
  }

  /**
   * Applies a plan: consecutive ordinary steps share one render (the table
   * draws the move and the card it uncovers from one difference); runs going
   * home, draws, deals, restarts, undo and redo get their own render after
   * the previous one has landed. The first render starts synchronously (the
   * table needs the 'drop' render inside onDrop). Resolves when all landed.
   */
  _run(plan, cause, from) {
    const steps = plan.steps || [];
    if (!steps.length) return Promise.resolve();
    const batches = [];
    let cur = null;
    for (const s of steps) {
      if (!cur || OWN_BATCH.has(s.kind) || OWN_BATCH.has(cur[0].kind)) { cur = []; batches.push(cur); }
      cur.push(s);
    }
    const multi = batches.length > 1;
    const gen = this.gen;
    if (multi) this.busy++;
    // what this plan still has to apply (leave() finishes it: a Spider run going
    // home after the move lands is part of the move, and may be the win)
    const pending = { gen, batches, next: 0 };
    if (multi) this._pending.add(pending);
    const doBatch = (batch, i) => {
      pending.next = i + 1;
      if (pending.next >= batches.length) this._pending.delete(pending);
      for (const s of batch) this._apply(s);
      const k = batch[0].kind;
      const c = k === 'restart' ? 'restart' : k === 'undo' ? 'undo' : k === 'redo' ? 'redo'
        : (i === 0 ? cause : (cause === 'drop' || cause === 'tap' ? 'move' : cause));
      if (k === 'restart') { this.clockOn = false; this.sound.play('shuffleForDeal'); }
      const silent = c === 'undo' || c === 'redo';
      if (silent) this.muted++;
      const p = this.table.render(this.a.vm(), c === 'drop' ? { cause: c, from } : { cause: c });
      this._refresh();
      return silent ? p.finally(() => { this.muted = Math.max(0, this.muted - 1); }) : p;
    };
    let p;
    try {
      p = doBatch(batches[0], 0);
    } catch (e) {
      if (multi) this.busy = Math.max(0, this.busy - 1);
      throw e;
    }
    for (let i = 1; i < batches.length; i++) {
      const b = batches[i];
      p = p.then(() => (gen === this.gen && pending.next === i ? doBatch(b, i) : null));
    }
    return p.then(() => {
      if (steps.some((s) => s.kind === 'restart') && gen === this.gen) this.clockOn = true;
    }).finally(() => {
      this._pending.delete(pending);
      if (multi && gen === this.gen) this.busy = Math.max(0, this.busy - 1);
      if (gen === this.gen) this._scheduleSave();
    });
  }

  /**
   * One step: apply it, queue what its landing should sound like, and record
   * the win the moment it happens.
   */
  _apply(step) {
    const a = this.a;
    const wasWon = a.isWon;
    step.apply();
    if (step.kind === 'undo' || step.kind === 'redo') this.sound.play('undo'); // the app plays undo() for both
    const wonNow = !wasWon && a.isWon;
    // a redo that wins: its landing is silent like every undo / redo, so the fanfare plays here
    if (step.kind === 'redo' && (step.fanfare || wonNow) && !this.replay) setTimeout(() => this.sound.play('win'), 280 * this.scale);
    const fanfare = (step.fanfare || wonNow) && !this.replay; // a demo's fanfare plays once, at its end
    if (step.kind !== 'undo' && step.kind !== 'redo') {
      if (step.kind === 'runHome') {
        this.runQ.push({ pitch: step.sound === 'foundation' ? step.pitchStep : null, win: fanfare, quiet: !step.sound && !fanfare });
      } else if (step.sound === 'foundation' || fanfare) {
        this.landQ.push({ pitch: step.sound === 'foundation' ? step.pitchStep : null, win: fanfare, skip: !step.sound });
      }
    }
    if (this.landQ.length > 80) this.landQ.splice(0, this.landQ.length - 80);
    if (this.runQ.length > 16) this.runQ.splice(0, this.runQ.length - 16);
    if (wonNow) this._recordWin();
  }

  /** The app's _recordGameWin: once, synchronously, wherever the board is shown. */
  _recordWin() {
    const a = this.a;
    if (this.replay || this.win) return;
    const res = a.recordWin();
    this._settleVegas();
    if (!res) return;
    let streak = 0;
    if (a.mode === 'daily') streak = this.daily.complete(this.game, res).streak;
    this.win = { game: this.game, mode: a.mode, dateSeed: a.dealInfo?.dateSeed ?? null, streak, ...res };
    this.saveNow(); // a won board saves nothing: the save is removed
    this.ui.autoControl?.(null);
  }

  /**
   * Phones play with the small card set; Card Shower draws the 300 px faces
   * and gives up when they take over 2.5 s at the win. Warm them once the
   * deal is well on its way (32 of 52 cards home, or 5 of Spider's 8 runs), so a first
   * win on a slow connection still celebrates.
   */
  _warmCelebration(force = false) {
    if (this._warmed) return;
    if (force) { this._warmed = true; this.fx.preload?.(this.table.cardImage); return; }
    let home = 0;
    try {
      const vm = this.a.vm();
      home = this.game === 'spider' ? (vm.doneCount || 0) * 13 * (52 / 104)
        : vm.piles.filter((p) => p.kind === 'foundation').reduce((n, p) => n + p.cards.length, 0);
    } catch { return; }
    if (home >= 32) {
      this._warmed = true;
      this.fx.preload?.(this.table.cardImage);
    }
  }

  async _afterPlayer({ recycle }) {
    const a = this.a;
    if (!a) return;
    this._warmCelebration();
    if (a.isWon) { this._celebrate(); return; }
    if (recycle || this.replay || this.auto) return;
    if (a.shouldStartAutoComplete()) {
      this._warmCelebration(true); // the finish is in sight, often with fewer cards home
      if (this.settings.get('autoCompleteEnabled')) this.autoComplete();
      else this.ui.autoControl?.('pill', () => this.autoComplete());
    } else {
      this.ui.autoControl?.(null);
    }
  }

  // ── sounds at touch-down (table onFeel) ─────────────────────────────────

  feel(event, info = {}) {
    const S = this.sound;
    if (this.muted > 0 && MUTED_ON_UNDO.has(event)) return;
    switch (event) {
      case 'pickup': S.play('pickUp'); break;
      case 'flip': case 'rowFlip': S.play('flip'); break;
      case 'draw': S.play('draw'); break;
      case 'recycle': S.play('recycle'); break;
      case 'dealTick': S.play('dealTick'); break;
      case 'dealDone': S.stopDeal(); break;
      case 'return': S.play('invalid'); break;
      case 'runHome': {
        const n = this.runQ.shift();
        if (n && n.quiet) break;
        if (n && n.win) S.play('win');
        else if (n && typeof n.pitch === 'number') S.play('foundation', { step: n.pitch });
        else S.play('suitComplete');
        break;
      }
      case 'land': {
        const c = info.cause;
        if (c === 'deal' || c === 'restart' || c === 'load' || c === 'none') break;
        if (info.from === 'stock' || info.to === 'stock') break; // draws, recycles, Spider rows: own events
        if (info.toKind === 'foundation') {
          const n = this.landQ.shift();
          if (n && n.skip) break; // the instant finish: one fanfare, played when it applied
          if (n && typeof n.pitch === 'number') S.play('foundation', { step: n.pitch });
          else if (!n) S.foundationRun();
          if (n && n.win) S.play('win'); // the app: the card's note, then the fanfare
        } else if (info.toKind !== 'done') {
          S.play((info.count || 1) > 1 ? 'placeStack' : 'place');
          if (c !== 'auto' && c !== 'replay') S.resetFoundationRun?.();
        }
        break;
      }
      default: break;
    }
  }

  // ── toolbar actions ─────────────────────────────────────────────────────

  undo() {
    const a = this.a;
    if (!a || this.replay || a.isWon || this.busy) return;
    if (this.auto) this._stopAuto();
    const plan = a.undo();
    if (plan.sound === 'invalid') { this._decline(plan, null); return; }
    if (!plan.steps?.length) return;
    this.table.clearHint();
    this.ui.autoControl?.(null);
    this._run(plan, 'undo');
  }

  redo() {
    const a = this.a;
    if (!a || this.replay || a.isWon || this.busy) return;
    if (this.auto) this._stopAuto();
    const plan = a.redo();
    if (plan.sound === 'invalid') { this._decline(plan, null); return; }
    if (!plan.steps?.length) return;
    this.table.clearHint();
    this.ui.autoControl?.(null);
    const gen = this.gen;
    this._run(plan, 'redo').then(() => { if (gen === this.gen && this.a.isWon) this._celebrate(); });
  }

  hint() {
    const a = this.a;
    if (!a || this.inputBlocked) return;
    this._touch();
    const h = a.hint();
    if (!h || a.hintStatus === 'none') {
      this.ui.toast?.(a.noHintMessageKey || 'noMovesAvailable', [], 'info');
      return;
    }
    if (a.hintStatus === 'limit') return;
    this._showHint(h);
  }

  _showHint(h, { silent = false } = {}) {
    if (!silent) this.sound.play('hint');
    // FreeCell's generic hint ("store a card in a free cell") has words but no cards
    if (h.messageKey) this.ui.toast?.(h.messageKey, h.args ?? h.messageArgs ?? [], 'hint');
    const card = h.cards && h.cards[0];
    let from = card ? { ref: card.ref, index: card.index } : (h.from && h.from.ref ? h.from : null);
    if (!from && (h.kind === 'draw' || h.kind === 'recycle' || h.isStockFlip)) from = { ref: 'stock', index: -1 };
    if (!from) return;
    const to = typeof h.to === 'string' ? { ref: h.to } : (h.to && h.to.ref ? { ref: h.to.ref } : undefined);
    this.hintShowing = true;
    this.table.pulseHint(to ? { from, to } : { from }).then(() => { this.hintShowing = false; });
  }

  get canRestart() { return !!this.a && !!this.a.canRestart && !this.replay && !this.busy; }

  async restart() {
    const a = this.a;
    if (!this.canRestart) return;
    if (this.auto) this._stopAuto();
    this._endCelebration();
    this.ui.closeVictory?.();
    this.ui.chips?.(null);
    this.ui.autoControl?.(null);
    const plan = a.restart();
    if (!plan.steps?.length) return;
    const gen = this.gen;
    this._resetTransient();
    this.win = null;
    const landed = this._run(plan, 'restart');
    // the restart step applied synchronously: settle the bank and save now, before the
    // re-deal animation (leaving during it must not lose either)
    this._settleVegas();
    this.saveNow();
    if (this.game === 'klondike' && a.mode === 'daily') this.daily.attempt('klondike'); // the app's _restartGame counts a daily attempt (Spider / FreeCell report it as an event)
    await landed;
    if (gen !== this.gen) return;
    a.resetIdle?.();
    this._touch();
    this.saveNow();
  }

  // ── auto-complete ───────────────────────────────────────────────────────

  async autoComplete() {
    const a = this.a;
    if (!a || this.auto || this.replay || a.isWon) return;
    if (a.startAutoComplete && !a.startAutoComplete()) { this.ui.autoControl?.(null); return; } // FreeCell's explicit start
    const run = this.auto = { stop: false, skip: false };
    const gen = this.gen;
    this._warmCelebration(true);
    this.ui.autoControl?.(null);
    this.table.setOptions({ locked: true });
    const t = a.autoTiming || {};
    const gap = (i) => (typeof t.gapMs === 'function' ? t.gapMs(i)
      : Math.max(t.minGapMs ?? 42, (t.firstGapMs ?? 110) * (t.accel ?? 0.88) ** i));
    setTimeout(() => {
      if (this.auto === run && !run.stop) this.ui.autoControl?.('skip', () => this.skipAuto());
    }, (t.skipArmMs ?? 1000) * this.scale);
    await sleep((t.startDelayMs ?? 250) * this.scale);
    let i = 0;
    while (!run.stop && gen === this.gen) {
      if (run.skip) {
        // the skip waits for the step in flight (a Spider run going home), then finishes at once
        const p = a.autoSkip();
        if (p.steps?.length) {
          // the instant finish: the fanfare once, no note per card (the app)
          if (p.steps.some((s) => s.fanfare || s.wins)) this.sound.play('win');
          this.muted++;
          this._run(p, 'auto').finally(() => {
            this.muted = Math.max(0, this.muted - 1);
            this.landQ.length = 0;
            this.runQ.length = 0;
          });
        }
        break;
      }
      const p = a.autoStep();
      if (!p.steps || !p.steps.length) break;
      const landed = this._run(p, 'auto');
      // Spider sends finished runs home through the run-home path: wait for it
      if (p.steps.some((s) => s.kind === 'runHome')) await landed;
      if (a.isWon || p.done) break;
      await sleep(gap(i++) * this.scale);
    }
    if (this.auto === run) {
      this.auto = null;
      this.ui.autoControl?.(null);
      this.table.setOptions({ locked: false });
    }
    if (gen === this.gen && a.isWon) {
      await this.table.settled();
      if (gen === this.gen) this._celebrate();
    }
  }

  skipAuto() {
    if (!this.auto) return;
    this.auto.skip = true;
    this.ui.autoControl?.(null);
  }

  _stopAuto() {
    if (!this.auto) return;
    this.auto.stop = true;
    this.auto = null;
    this.a?.stopAutoComplete?.();
    this.ui.autoControl?.(null);
    this.table.setOptions({ locked: false });
  }

  // ── Show Me How ─────────────────────────────────────────────────────────

  get showMeHowOffered() { return !!this.a && !this.replay && !this.busy && this.a.showMeHowOffered(); }

  async showMeHow() {
    const a = this.a;
    if (!this.showMeHowOffered) return;
    if (this.auto) this._stopAuto();
    const line = a.replayLine();
    if (!Array.isArray(line) || !line.length) return;
    const gen = this.gen;
    const run = this.replay = { stop: false, paused: false, restart: false, resume: null };
    this.table.clearHint();
    this.table.setOptions({ locked: true });
    this.ui.autoControl?.(null);
    this.ui.chips?.('running', this._chipHandlers());
    // The adapters start a demo differently: Klondike and FreeCell return
    // the restart plan; Spider leaves the restart to us.
    const needsRestart = a.replayNeedsRestart();
    const begin = a.beginReplay();
    let landed = null;
    if (begin && Array.isArray(begin.steps)) {
      if (begin.steps.length) landed = this._run(begin, 'restart');
    } else if (needsRestart) {
      const r = a.restart();
      if (r.steps?.length) landed = this._run(r, 'restart');
    }
    // The restart applied synchronously. The restarted deal is the player's game from
    // here: settle and save it now (the demo's moves never are), so leaving or reloading
    // mid-demo — even during the re-deal animation — returns to it.
    this._settleVegas();
    this.saveNow({ force: true });
    if (landed) await landed;
    if (gen !== this.gen) return;
    const t = a.replayTiming || {};
    let ok = true;
    for (const entry of line) {
      if (run.stop || gen !== this.gen || a.isWon) break;
      while (run.paused && !run.stop) await new Promise((r) => { run.resume = r; });
      if (run.stop || gen !== this.gen) break;
      const plan = a.replayPlan(entry);
      if (plan.steps && plan.steps.length) {
        // each step of a solver move on its own (draws surface one by one)
        for (const s of plan.steps) {
          if (gen !== this.gen) break;
          await this._run({ ok: true, steps: [s] }, 'replay');
        }
      }
      if (!plan.ok) { ok = false; break; }
      const endgame = a.isReplayEndgame?.();
      const pause = plan.gapAfterMs ?? (endgame ? (t.fastCadenceMs ?? 110) : (t.normalCadenceMs ?? t.cadenceMs ?? 450));
      await sleep(pause * this.scale);
    }
    if (gen !== this.gen) return;
    const won = a.isWon && ok;
    if (run.restart && !won) {
      // Restart from the paused demo (no second loss). The adapters name it differently.
      const plan = a.stopReplayAndRestart ? a.stopReplayAndRestart()
        : this.game === 'klondike' ? a.endReplay('restart') : a.endReplay(false, { restart: true });
      this.replay = null;
      if (plan?.steps?.length) await this._run(plan, 'restart');
      if (gen !== this.gen) return;
      this.table.setOptions({ locked: false });
      this.ui.chips?.(null);
    } else if (won) {
      this.sound.play('win'); // once, as the app's demo does
      await sleep((t.wonHoldMs ?? t.winHoldMs ?? t.handBackMs ?? 1200) * this.scale);
      if (gen !== this.gen) return;
      const back = a.endReplay(true);
      this.replay = null;
      if (back?.steps?.length) await this._run(back, 'restart');
      if (gen !== this.gen) return;
      this.win = null;
      this.table.setOptions({ locked: false });
      this.ui.chips?.('handback', this._chipHandlers());
    } else {
      // the line no longer fits: the board stays where the demo left it
      a.endReplay(false, { restart: false });
      this.replay = null;
      this.table.setOptions({ locked: false });
      this.ui.chips?.(null);
    }
    this._touch();
    this._refresh();
    this.saveNow();
  }

  _chipHandlers() {
    return {
      // the app's Stop chip pauses the demo (Resume / Restart follow)
      pause: () => {
        if (!this.replay) return;
        this.replay.paused = !this.replay.paused;
        if (!this.replay.paused) this.replay.resume?.();
        this.ui.chips?.(this.replay.paused ? 'paused' : 'running', this._chipHandlers());
      },
      restart: () => { if (this.replay) { this.ui.chips?.(null); this.replay.restart = true; this.replay.stop = true; this.replay.resume?.(); } },
      watchAgain: () => { this.ui.chips?.(null); this.showMeHow(); },
      play: () => { this.ui.chips?.(null); },
    };
  }

  // ── winning ─────────────────────────────────────────────────────────────

  /** The celebration and the Victory panel, for the win already recorded. */
  async _celebrate() {
    const a = this.a;
    const w = this.win;
    if (!a || !w || this.celebrating || this.replay || w.game !== this.game) return;
    this.celebrating = true;
    const gen = this.gen;
    this.table.setOptions({ locked: true });
    this.fx.preload?.(this.table.cardImage);
    this._refresh();
    await this.table.settled();
    if (gen !== this.gen) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isSpider = this.game === 'spider';
    const vm = a.vm();
    const pilesOf = () => ['f0', 'f1', 'f2', 'f3'].map((ref) => ({
      rect: this.table.rectOf(ref),
      ids: (vm.piles.find((p) => p.ref === ref)?.cards || []).map((c) => c.id),
    }));
    const o = {
      kind: 'cardShower',
      ...(isSpider ? { area: () => this.table.rectOf('done') } : { piles: pilesOf }),
      cardImage: this.table.cardImage,
      reduceMotion: reduce,
    };
    // the shower's set-up (faces, canvases) runs during the held breath, not as a hitch after it
    this.fx.prepare?.(this.stage, o);
    await this.fx.heldBreath(this.stage, { scale: this.scale, reduceMotion: reduce });
    if (gen !== this.gen) return;
    this.celebration = this.fx.celebrate(this.stage, {
      ...o,
      onBoardPiles: (own) => this.table.hidePiles(own ? (isSpider ? ['done'] : ['f0', 'f1', 'f2', 'f3']) : []),
    });
    await this.celebration.panelAt;
    if (gen !== this.gen) return;
    this.ui.victory?.(w);
  }

  _endCelebration() {
    if (this.celebration) { this.celebration.destroy?.(); this.celebration = null; }
    this.celebrating = false;
    this.table.hidePiles?.([]);
  }

  /** The Victory panel closed (New Game / Home): drop the celebration. */
  victoryClosed() { this._endCelebration(); }

  // ── chrome ──────────────────────────────────────────────────────────────

  _refresh() {
    const a = this.a;
    if (!a) return;
    this.ui.hud?.(a.hud());
    this.ui.toolbar?.({
      canUndo: !!a.canUndo && !a.isWon && !this.replay,
      canRedo: !!a.canRedo && !a.isWon && !this.replay,
      canHint: !a.isWon && !this.replay,
      canRestart: this.canRestart,
      showMeHow: this.showMeHowOffered,
      won: a.isWon,
    });
  }

  /** Settings that change the board's look or rules live. */
  applySettings(changed) {
    const s = this.settings;
    if (changed.some((k) => k === 'leftHandedMode' || k === 'animationSpeed')) {
      this.table.setOptions({ leftHanded: s.get('leftHandedMode'), speed: this.scale });
    }
    if (this.game === 'klondike' && this.a && changed.includes('klondikeScoringMode') && this.a.setScoring) {
      this.a.setScoring({ scoringMode: s.get('klondikeScoringMode'), vegasBank: s.get('vegasBank') });
      this._refresh();
    }
  }

  stats(game) { return this._adapter(game).stats(); }
  resetStats(game) { this._adapter(game).resetStats(); }
}
