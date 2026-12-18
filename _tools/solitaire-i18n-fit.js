// Web Solitaire: text fit in one language, run inside the page by _tools/solitaire-check.mjs.
// Opens every screen, sheet, dialog, toast and chip and fails on any text that is cut off,
// spills out of its button / tile / row / panel, or leaves the window; on a raw string key
// on screen; and when the language's faces (css/tokens.css) did not load.
//   node _tools/solitaire-check.mjs 'http://127.0.0.1:8001/play/solitaire/?lang=de' klondike _tools/solitaire-i18n-fit.js 320 568
// Returns { log } like the other page scripts; throws nothing.
async function selftest() {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // a loaded machine (several browsers at once) can take longer than the driver's 2.5 s to boot
  for (let i = 0; i < 400 && !window.__sol; i++) await wait(50);
  if (!window.__sol) return { log: [['FAIL', 'page booted', document.getElementById('stage')?.dataset.error || 'no window.__sol after 20 s']] };
  const S = window.__sol; const g = S.game; const log = [];
  const until = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (fn()) return true; await wait(40); } return false; };
  const ok = (name, cond, extra) => log.push([cond ? 'PASS' : 'FAIL', name, extra ?? '']);
  const stage = S.stage;

  /** The nearest box a text has to stay inside. */
  const BOX = 'button, a, [role="button"], [role="radio"], [role="tab"], .kv-row, .kv-stat, .kv-medal, .kv-bchip, .kv-card, .kv-dlg-wrap, .kv-install-texts, .kv-hud-side, .kv-modeline, .icard, .pg, .kv-toastslot';
  // sideways only: a tight line-height (titles at 1.08) lets glyphs rise above their line box by
  // design; text cut off at the bottom is caught by the scrollHeight test instead
  const outside = (a, b) => a.left < b.left - 1 || a.right > b.right + 1;
  // a box may not hold its text: sideways, or more than a few px above / below it
  const outsideBox = (a, b) => outside(a, b) || a.top < b.top - 4 || a.bottom > b.bottom + 4;
  const KEYISH = /^(web[A-Z]\w*|[a-z]+[A-Z][A-Za-z0-9]*[A-Z][A-Za-z0-9]*)$/;
  let failures = 0;

  function scan(name, roots) {
    let n = 0; const bad = [];
    for (const root of roots.filter(Boolean)) {
      for (const el of root.querySelectorAll('*')) {
        if (el.closest('svg, .kv-sr, .vh, [aria-hidden="true"], .sol-cards, canvas')) continue;
        if (![...el.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())) continue;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (cs.visibility === 'hidden' || +cs.opacity === 0 || r.width < 1 || r.height < 1) continue;
        const range = document.createRange();
        range.selectNodeContents(el);
        const tr = range.getBoundingClientRect();
        if (tr.width < 1) continue;
        n++;
        const text = el.textContent.trim();
        const where = `"${text.slice(0, 34)}" (${String(el.className || el.tagName).slice(0, 28)})`;
        if (KEYISH.test(text)) { bad.push(`${where} is a raw key`); continue; }
        const scrolls = /auto|scroll/.test(cs.overflowY);
        if (el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'visible') bad.push(`${where} cut off (${el.scrollWidth} > ${el.clientWidth})`);
        else if (!scrolls && el.scrollHeight > el.clientHeight + 2 && cs.overflowY !== 'visible') bad.push(`${where} cut off at the bottom (${el.scrollHeight} > ${el.clientHeight})`);
        else if (cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth) bad.push(`${where} ends in …`);
        else if (!scrolls && outside(tr, r) && cs.overflowX === 'visible' && cs.display !== 'inline') bad.push(`${where} spills out of itself (${Math.round(tr.width)}×${Math.round(tr.height)} in ${Math.round(r.width)}×${Math.round(r.height)})`);
        else {
          const box = el.parentElement?.closest(BOX);
          const b = box?.getBoundingClientRect();
          if (b && b.width > 0 && box.contains(el) && outsideBox(tr, b)) bad.push(`${where} spills out of its ${String(box.className || box.tagName).slice(0, 24)} (${Math.round(tr.width)} in ${Math.round(b.width)})`);
          else if (tr.left < -1 || tr.right > innerWidth + 1) bad.push(`${where} leaves the window`);
        }
      }
    }
    failures += bad.length;
    ok(`${name}: ${n} texts`, bad.length === 0, bad.slice(0, 6).join(' ; ') + (bad.length > 6 ? ` …+${bad.length - 6}` : ''));
  }

  const layers = () => document.querySelectorAll('.kv-layer');
  const closeLayers = async () => {
    for (let i = 0; i < 6 && layers().length; i++) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await wait(260);
    }
    if (layers().length) { S.ui.closeVictory(); await wait(300); }
  };
  const frame = () => [stage, document.querySelector('.sbar'), document.querySelector('.hgame'), document.querySelector('.rail'), document.querySelector('.below')];
  const settle = async () => { await wait(60); await S.table.settled?.(); await until(() => !g.busy, 3000); await wait(120); };

  try {
    S.settings.set({ animationSpeed: 2 });
    const want = new URLSearchParams(location.search).get('lang') || 'en';
    const lang = document.documentElement.lang;
    ok('page language', lang.replace('-', '_').toLowerCase().startsWith(want.toLowerCase().slice(0, 2)), `${want} → html lang=${lang} dir=${document.documentElement.dir}`);
    // the faces of the language (tokens.css), loaded
    const probe = stage.querySelector('*') || stage;
    const cs = getComputedStyle(probe);
    const body = cs.getPropertyValue('--font').trim().split(',')[0].replace(/"/g, '');
    const title = cs.getPropertyValue('--title').trim().split(',')[0].replace(/"/g, '');
    const tw = cs.getPropertyValue('--title-w').trim();
    await document.fonts.ready;
    const loaded = (f) => /^(system-ui)$/.test(f) || [...document.fonts].some((ff) => ff.family.replace(/"/g, '') === f && ff.status === 'loaded');
    ok('faces loaded', loaded(body) && loaded(title), `${title} ${tw} / ${body}`);

    // ── Home ──────────────────────────────────────────────────────────────
    S.goHome(); await wait(500);
    scan('home', frame());

    // ── each game: table chrome, normal and daily ─────────────────────────
    for (const game of ['klondike', 'spider', 'freecell']) {
      await S.openGame(game, 'normal'); await until(() => g.clockOn); await settle();
      scan(`${game} table`, frame());
      if (game === 'klondike') {
        for (const mode of ['vegas', 'vegasCumulative']) {
          S.settings.set({ klondikeScoringMode: mode });
          await g.newGame('klondike', 'normal'); await until(() => g.clockOn); await settle();
          scan(`klondike ${mode} hud`, [stage]);
        }
        S.settings.set({ klondikeScoringMode: 'standard' });
      }
      if (S.daily.isAvailable()) {
        await S.openGame(game, 'daily'); await until(() => g.clockOn); await settle();
        scan(`${game} daily`, [stage, document.querySelector('.sbar'), document.querySelector('.hgame')]);
      }
      // the Play menu, its How to Play and Show Me How confirmation
      await S.openGame(game, 'normal'); await until(() => g.clockOn); await settle();
      S.openMenu(stage.querySelector('.kv-disc')); await wait(450);
      scan(`${game} play menu`, [stage]);
      await closeLayers();
      S.kit.openHowToPlay(); await wait(600);
      scan(`${game} how to play`, [stage]);
      // every page of the rules
      for (let i = 0; i < 8; i++) {
        const next = [...stage.querySelectorAll('.kv-layer:last-child button')].find((b) => /next|›|→/i.test(b.getAttribute('aria-label') || '') || b.classList.contains('kv-next'));
        if (!next || next.disabled) break;
        next.click(); await wait(420);
        scan(`${game} how to play p${i + 2}`, [stage]);
      }
      await closeLayers();
    }

    // ── the switch sheet: every game tab ──────────────────────────────────
    S.openSheet(document.querySelector('.kv-bchip') || stage); await wait(500);
    for (const tab of [...stage.querySelectorAll('.kv-layer .kv-tab, .kv-layer [role="tab"]')]) {
      tab.click(); await wait(350);
      scan(`sheet ${tab.textContent.trim().slice(0, 14)}`, [stage]);
    }
    if (!stage.querySelector('.kv-layer .kv-tab, .kv-layer [role="tab"]')) scan('sheet', [stage]);
    await closeLayers();

    // ── Settings, Statistics (every tab) ──────────────────────────────────
    S.openSettingsScreen(); await wait(600);
    scan('settings', [stage]);
    await closeLayers();
    S.openStats(); await wait(600);
    for (const tab of [...stage.querySelectorAll('.kv-layer .kv-tab, .kv-layer [role="tab"]')]) {
      tab.click(); await wait(300);
      scan(`statistics ${tab.textContent.trim().slice(0, 14)}`, [stage]);
    }
    await closeLayers();

    // ── dialogs ───────────────────────────────────────────────────────────
    const T = S.t;
    S.kit.confirmDialog(stage, { crest: 'refresh', title: T('abandonConfirmTitle'), message: T('abandonConfirmBody'), confirmLabel: T('restartChallenge'), cancelLabel: T('cancel') });
    await wait(450); scan('dialog: start over', [stage]); await closeLayers();
    S.kit.openDialog(stage, { crest: 'school', title: T('showMeHowToWin'), body: T('solutionReplayBody'),
      actions: [{ label: T('showMeHowSolveButton'), value: true }, { label: T('cancel'), kind: 'text', value: false }] });
    await wait(450); scan('dialog: show me how', [stage]); await closeLayers();
    S.ui.failedToLoad(() => {}); await wait(450); scan('dialog: no connection', [stage]);
    await closeLayers();
    await S.openGame('klondike', 'normal'); await until(() => g.clockOn); await settle();

    // ── toasts: every message the game can show ───────────────────────────
    const en = await (await fetch(new URL('i18n/en.json', location.href))).json();
    const keys = Object.keys(en).filter((k) => /^moveFailure.*Msg$|^noMovesAvailable$|NoHint|noHint|^autoCompleteAvailable$|^webLoadFailed$/.test(k));
    let worst = null;
    for (const k of keys) {
      S.ui.toast(k, [{ count: 4, max: 4, n: 4, cards: 4 }], 'warn'); await wait(260);
      const before = failures;
      scan(`toast ${k}`, [stage.querySelector('.kv-floaters') || stage]);
      if (failures > before) worst = k;
      S.chrome.floaters.hideToast?.(); await wait(60);
    }
    ok('toasts checked', keys.length > 10, `${keys.length} keys${worst ? `, last bad ${worst}` : ''}`);

    // ── Show Me How chips and the auto-complete pill ──────────────────────
    for (const mode of ['playing', 'paused', 'done']) {
      S.chrome.floaters.setReplay({ mode }); await wait(350);
      scan(`replay chips ${mode}`, [stage.querySelector('.kv-floaters') || stage]);
    }
    S.chrome.floaters.setReplay(null);
    for (const st of ['available', 'running']) {
      S.chrome.floaters.setAutoComplete(st); await wait(350);
      scan(`auto-complete ${st}`, [stage.querySelector('.kv-floaters') || stage]);
    }
    S.chrome.floaters.setAutoComplete(null); await wait(200);

    // ── the Victory panel: normal (new bests) and daily (streak, new day) ──
    S.ui.victory({ game: 'klondike', mode: 'normal', stars: 3, newBestTime: true, newBestScore: true, moves: 1234, timeSeconds: 5432, score: 12345 });
    await until(() => stage.querySelector('.kv-vgroup')); await wait(2600);
    scan('victory', frame());
    await closeLayers(); await wait(300);
    S.ui.victory({ game: 'spider', mode: 'daily', stars: 3, moves: 345, timeSeconds: 754, score: 1234, streak: 27, dateSeed: 19990101 });
    await until(() => stage.querySelector('.kv-vgroup')); await wait(2600);
    scan('victory daily', frame());
    await closeLayers();
  } catch (e) {
    ok('script ran', false, String(e && e.stack || e).slice(0, 300));
  }
  return { log };
}
