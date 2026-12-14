/**
 * The board: 81 cells (digit + 3×3 notes), the glass lens on the selected
 * cell, the washes (row / column / block, same digit, colours), and — while
 * a Smart Hint is open — the hint's washes, outline, struck notes and its
 * chain / forcing-chain drawing (port of hint_overlay_painter.dart: the same
 * trace timings, ring sizes and link routing).
 */
import { h } from './dom.js';
import { rowOf, colOf, blockOf } from '../engine/board.js';
import { inkOnColour, wrongOutline, noteInk, THEMES } from './theme.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}) => {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

// Trace timings (hint_overlay_painter.dart).
const CHAIN_NOTE_DIM = 0.35;
const TRACE_DELAY = 200;
const TRACE_LINK = 170;
const TRACE_GHOST = 140;
const ghostInterval = (n) => (n === 0 ? TRACE_GHOST : Math.min(TRACE_GHOST, 1800 / n));
const ringStart = (i) => TRACE_DELAY + i * TRACE_LINK - (i > 0 ? 30 : 0);
export function traceDuration(step) {
  if (step.chain && step.chain.trace) return TRACE_DELAY + step.chain.strong.length * TRACE_LINK + 200;
  if (step.ghosts.length) return Math.round(TRACE_DELAY + step.ghosts.length * ghostInterval(step.ghosts.length) + 400);
  return 0;
}
const NOTE_SPREAD = 0.94;
const notePos = (d) => {
  const i = d - 1;
  return [(((i % 3) * 2 + 1) / 6 - 0.5) * NOTE_SPREAD + 0.5, (((((i / 3) | 0) * 2 + 1) / 6) - 0.5) * NOTE_SPREAD + 0.5];
};
const easeOut = (u) => 1 - (1 - u) ** 3;
const clamp01 = (u) => (u < 0 ? 0 : u > 1 ? 1 : u);

export class BoardView {
  /**
   * @param {{onCell: (i:number) => void, label: (i:number, info:object) => string}} opts
   */
  constructor({ onCell, label }) {
    this.onCell = onCell;
    this.label = label;
    this.el = h('div.board-wrap');
    this.grid = h('div.board', { role: 'grid', tabindex: '0', 'aria-label': 'Sudoku' });
    this.cells = [];
    this.cache = [];
    // 9 rows of 9 cells for screen readers; the rows take no space (display: contents).
    let row = null;
    for (let i = 0; i < 81; i++) {
      if (i % 9 === 0) {
        row = h('div.brow', { role: 'row' });
        this.grid.append(row);
      }
      const d = h('span.d');
      const n = h('div.n');
      const c = h('div.cell', { role: 'gridcell', id: `sdk-c${i}`, 'aria-selected': 'false', dataset: { i: String(i) } }, d, n);
      this.cells.push({ el: c, d, n, notes: new Map() });
      this.cache.push({});
      row.append(c);
    }
    this.lines = svg('svg', { class: 'grid-lines', 'aria-hidden': 'true' });
    this.lens = h('div.lens.off');
    this.outline = h('div.hint-outline', { hidden: true });
    this.overlay = svg('svg', { class: 'hint-ov', 'aria-hidden': 'true' });
    this.grid.append(this.lens, this.lines);
    this.el.append(this.grid, this.outline, this.overlay);
    // Select on press (instant), except when a press would ENTER a locked number:
    // then wait for the release, so a scroll swipe that starts on the board enters nothing.
    let pending = null;
    this.grid.addEventListener('pointerdown', (e) => {
      const c = e.target.closest('.cell');
      if (!c || e.button !== 0) return;
      const i = Number(c.dataset.i);
      if (this.deferTap && this.deferTap()) {
        pending = { i, x: e.clientX, y: e.clientY, id: e.pointerId };
        return;
      }
      e.preventDefault();
      this.grid.focus({ preventScroll: true });
      this.onCell(i);
    });
    this.grid.addEventListener('pointerup', (e) => {
      if (!pending || e.pointerId !== pending.id) return;
      const p = pending;
      pending = null;
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) return;
      this.grid.focus({ preventScroll: true });
      this.onCell(p.i);
    });
    this.grid.addEventListener('pointercancel', () => { pending = null; });
    this.side = 0;
    this.trace = null;
  }

  /** Redraws the grid lines for a board side (BoardLook standard: 1.0 / 1.3 px × lineScale). */
  resize(side) {
    if (side === this.side) return;
    this.side = side;
    const k = Math.min(1.8, Math.max(1, side / 372));
    const cs = side / 9;
    this.lines.setAttribute('viewBox', `0 0 ${side} ${side}`);
    this.lines.replaceChildren();
    for (let i = 1; i < 9; i++) {
      const thick = i % 3 === 0;
      const w = (thick ? 1.3 : 1) * k;
      const p = i * cs;
      const stroke = thick ? 'var(--thick)' : 'var(--thin)';
      this.lines.append(svg('line', { x1: p, y1: 0, x2: p, y2: side, stroke, 'stroke-width': w }));
      this.lines.append(svg('line', { x1: 0, y1: p, x2: side, y2: p, stroke, 'stroke-width': w }));
    }
    this.overlay.setAttribute('viewBox', `0 0 ${side} ${side}`);
    if (this.lastSel != null) this._moveLens(this.lastSel, false);
  }

  _moveLens(i, animate) {
    const cs = this.side / 9;
    this.lens.style.transition = animate ? '' : 'none';
    this.lens.style.transform = `translate(${colOf(i) * cs}px, ${rowOf(i) * cs}px)`;
    if (!animate) {
      void this.lens.offsetWidth;
      this.lens.style.transition = '';
    }
  }

  /**
   * Renders the whole board from a plain view model.
   * @param {object} vm
   *   cells: [{value, kind: 'given'|'user'|'wrong'|null, notes: Set, fast: bool, colour}]
   *   selected: index | null, showSel: false hides the lens (a locked number), emphasis: digit | null, wash: Set of indices,
   *   same: Set of indices, theme: name, hint: {step, overlay, eliminations} | null,
   *   popCell: index | null, shakeCell: index | null
   */
  render(vm) {
    const hint = vm.hint;
    const step = hint ? hint.step : null;
    const theme = THEMES[vm.theme] || THEMES.light;
    for (let i = 0; i < 81; i++) {
      const cell = vm.cells[i];
      const v = this.cells[i];
      const prev = this.cache[i];
      // highlight class
      let hl = '';
      if (step) {
        if (step.affectedCells.has(i)) hl = 'h-affected';
        else if (step.targetCells.has(i)) hl = 'h-target';
        else if (step.causeCells.has(i)) hl = 'h-cause';
        else if (step.unitHighlightCells.has(i)) hl = 'h-unit';
      } else if (cell.colour) {
        hl = `c${cell.colour}`;
      } else if (vm.same.has(i)) {
        hl = 'same';
      } else if (vm.wash.has(i)) {
        hl = 'rel';
      }
      if (prev.hl !== hl) {
        if (prev.hl) v.el.classList.remove(prev.hl);
        if (hl) v.el.classList.add(hl);
        prev.hl = hl;
      }
      const sel = vm.selected === i && !step && vm.showSel !== false;
      if (prev.sel !== sel) {
        v.el.classList.toggle('sel', sel);
        prev.sel = sel;
      }
      // Screen readers follow the selection even where the lens is hidden.
      const ariaSel = vm.selected === i;
      if (prev.ariaSel !== ariaSel) {
        v.el.setAttribute('aria-selected', String(ariaSel));
        prev.ariaSel = ariaSel;
      }
      const ring = !!(step && step.targetCells.has(i));
      if (prev.ring !== ring) {
        v.el.classList.toggle('h-ring', ring);
        prev.ring = ring;
      }

      // digit
      const ghost = step ? step.ghosts.find((g) => g.cell === i) : null;
      const value = cell.value || 0;
      const kind = cell.kind || '';
      if (prev.value !== value || prev.kind !== kind) {
        v.d.textContent = value ? String(value) : '';
        v.d.className = `d${kind === 'user' ? ' u' : kind === 'wrong' ? ' w' : ''}`;
        if (vm.popCell === i && value) {
          v.d.classList.add('pop');
        } else if (vm.shakeCell === i && value) {
          v.d.classList.add('shake');
        }
        prev.value = value;
        prev.kind = kind;
      }
      // Inks on a coloured cell (CellColourInks): every ink switches to near-black or
      // white when it can't keep its contrast — except a wrong digit, which stays red
      // and gets an outline instead.
      const inkKey = cell.colour && !step ? `${cell.colour}|${kind}|${vm.theme}` : '';
      if (prev.inkKey !== inkKey) {
        const vars = ['--note', '--note-hi', '--muted', '--lens-note'];
        if (inkKey) {
          if (kind === 'wrong') {
            v.d.style.color = '';
            const o = wrongOutline(theme, cell.colour);
            v.d.style.textShadow = o ? `0 0 1px ${o}, 0 0 1px ${o}, 0 0 2px ${o}, 0 0 2px ${o}` : '';
          } else {
            v.d.style.color = inkOnColour(theme, cell.colour, kind === 'user' ? theme.user : theme.ink, 3);
            v.d.style.textShadow = '';
          }
          v.n.style.setProperty('--note', inkOnColour(theme, cell.colour, noteInk(theme), 4.5));
          v.n.style.setProperty('--note-hi', inkOnColour(theme, cell.colour, theme.noteHi, 4.5));
          v.n.style.setProperty('--muted', inkOnColour(theme, cell.colour, theme.muted, 4.5));
          v.n.style.setProperty('--lens-note', inkOnColour(theme, cell.colour, theme.dark ? '#FFFFFF' : theme.ink, 4.5));
        } else {
          v.d.style.color = '';
          v.d.style.textShadow = '';
          for (const k of vars) v.n.style.removeProperty(k);
        }
        prev.inkKey = inkKey;
      }

      // notes: the hint's overlay while it shows one, else the cell's notes
      let notes = cell.notes;
      let fast = cell.fast;
      if (hint && hint.overlay && !value) {
        notes = hint.overlay.get(i) || new Set();
        fast = false;
      }
      if (value || ghost) notes = EMPTY;
      const struck = step && step.showEliminatedNotesRemoved ? hint.eliminations.get(i) : null;
      const dim = step && step.chain ? true : false;
      const sig = `${[...notes].sort().join('')}|${fast ? 1 : 0}|${vm.emphasis || 0}|${struck ? [...struck].join('') : ''}|${dim ? 1 : 0}`;
      if (prev.notes !== sig) {
        this._renderNotes(v, notes, fast, vm.emphasis, struck, dim, step);
        prev.notes = sig;
      }
      const aria = this.label(i, cell);
      if (prev.aria !== aria) {
        v.el.setAttribute('aria-label', aria);
        prev.aria = aria;
      }
    }

    // lens: over a coloured cell it drops its tint (the colour stays true) and its rim
    // switches to an ink that keeps 3:1 on the colour
    const showLens = vm.selected != null && !step && vm.showSel !== false;
    this.grid.classList.toggle('sel-hidden', vm.showSel === false && !step);
    const selColour = showLens ? vm.cells[vm.selected].colour : 0;
    if (this.lensColour !== selColour || this.lensTheme !== vm.theme) {
      this.lensColour = selColour;
      this.lensTheme = vm.theme;
      this.lens.classList.toggle('on-colour', !!selColour);
      this.lens.style.borderColor = selColour ? inkOnColour(theme, selColour, theme.dark ? '#A3D5FF' : theme.deep, 3) : '';
    }
    if (showLens) {
      const fresh = this.lens.classList.contains('off');
      this.lens.classList.remove('off');
      if (this.lastSel !== vm.selected || fresh) this._moveLens(vm.selected, !fresh);
      if (fresh) {
        this.lens.classList.remove('in');
        void this.lens.offsetWidth;
        this.lens.classList.add('in');
      }
      this.lastSel = vm.selected;
      this.grid.setAttribute('aria-activedescendant', `sdk-c${vm.selected}`);
    } else {
      this.lens.classList.add('off');
      // Hidden under a number lock, the selection still moves (Erase acts on it).
      if (vm.selected != null && !step) this.grid.setAttribute('aria-activedescendant', `sdk-c${vm.selected}`);
    }

    // hint outline + drawing
    this._renderOutline(step);
    if (step !== this.traceStep) {
      this.traceStep = step;
      this._startTrace(hint);
    }
  }

  _renderNotes(v, notes, fast, emphasis, struck, dim, step) {
    const want = new Set(notes);
    if (struck) for (const d of struck) want.add(d);
    for (const [d, el] of v.notes) {
      if (!want.has(d)) {
        el.remove();
        v.notes.delete(d);
      }
    }
    for (const d of want) {
      let el = v.notes.get(d);
      if (!el) {
        el = h('i', { dataset: { n: String(d) } }, String(d));
        v.notes.set(d, el);
        v.n.append(el);
      }
      const isStruck = !!(struck && struck.has(d));
      const onChain = step && step.chain ? step.chain.nodes.some((n) => n.cell === Number(v.el.dataset.i) && n.digit === d) : false;
      el.className = [
        emphasis === d && !isStruck ? 'hi' : '',
        fast ? 'fast' : '',
        isStruck ? 'struck' : '',
        dim && !isStruck && !onChain ? 'dim' : '',
      ]
        .filter(Boolean)
        .join(' ');
    }
  }

  _renderOutline(step) {
    const u = step && step.outlinedUnit;
    if (!u) {
      this.outline.hidden = true;
      return;
    }
    const cs = this.side / 9;
    let x = 0;
    let y = 0;
    let w = cs;
    let hh = cs;
    if (u.type === 'row') {
      y = u.index * cs;
      w = 9 * cs;
    } else if (u.type === 'column') {
      x = u.index * cs;
      hh = 9 * cs;
    } else {
      x = (u.index % 3) * 3 * cs;
      y = ((u.index / 3) | 0) * 3 * cs;
      w = hh = 3 * cs;
    }
    Object.assign(this.outline.style, { left: `${x - 1}px`, top: `${y - 1}px`, width: `${w + 2}px`, height: `${hh + 2}px` });
    this.outline.hidden = false;
  }

  // ─── chain / ghost / dead-end drawing ────────────────────────────

  _startTrace(hint) {
    if (this.trace) cancelAnimationFrame(this.trace.raf);
    this.trace = null;
    this.overlay.replaceChildren();
    const step = hint && hint.step;
    if (!step || (!step.chain && !step.ghosts.length && !step.deadEnd)) return;
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const total = reduce ? 0 : traceDuration(step) + 500;
    const routes = step.chain ? this._routes(step.chain, hint) : [];
    const t0 = performance.now();
    const frame = (now) => {
      const ms = reduce ? 1e9 : now - t0;
      this._drawTrace(step, routes, ms);
      if (ms < total) this.trace.raf = requestAnimationFrame(frame);
    };
    this.trace = { raf: requestAnimationFrame(frame) };
  }

  _noteCenter(i, d) {
    const cs = this.side / 9;
    const [px, py] = notePos(d);
    return [colOf(i) * cs + px * cs, rowOf(i) * cs + py * cs];
  }

  _drawTrace(step, routes, ms) {
    const cs = this.side / 9;
    const k = Math.min(1.8, Math.max(1, this.side / 372));
    const out = [];
    const chain = step.chain;
    if (chain) {
      const traced = chain.trace;
      const width = Math.max(1.4, 1.7 * k);
      for (let i = 0; i < routes.length; i++) {
        const r = routes[i];
        if (!r) continue;
        const u = traced ? clamp01((ms - TRACE_DELAY - i * TRACE_LINK) / TRACE_LINK) : 1;
        if (u <= 0) continue;
        // Strong links are solid, weak ones dashed; a traced link grows along its length.
        const dash = chain.strong[i] ? '' : ` stroke-dasharray="${(3.4 * k).toFixed(2)} ${(3.0 * k).toFixed(2)}"`;
        out.push(`<path d="${u < 1 ? r.partial(u) : r.d}" fill="none" stroke="var(--mark)" stroke-opacity=".92" stroke-width="${width}" stroke-linecap="round"${dash}/>`);
      }
      const last = new Map();
      chain.nodes.forEach((n, i) => last.set(`${n.cell}|${n.digit}`, i));
      const ringR = cs * 0.135;
      chain.nodes.forEach((n, i) => {
        if (last.get(`${n.cell}|${n.digit}`) !== i) return;
        const u = traced ? clamp01((ms - ringStart(i)) / 200) : 1;
        if (u <= 0) return;
        const e = easeOut(u);
        const bump = u < 0.7 ? u / 0.7 : 1 - (u - 0.7) / 0.3;
        const s = traced ? 0.55 + 0.45 * e + 0.12 * bump : 1;
        const [x, y] = this._noteCenter(n.cell, n.digit);
        const r = ringR * s;
        out.push(
          `<g opacity="${e.toFixed(3)}"><circle cx="${x}" cy="${y}" r="${r}" fill="${n.on ? 'var(--mark)' : 'var(--sheet)'}" stroke="var(--mark)" stroke-width="${Math.max(1.1, 1.4 * k)}"/>` +
            `<text x="${x}" y="${y}" dy=".36em" text-anchor="middle" font-size="${cs * 0.29 * s}" font-weight="600" fill="${n.on ? 'var(--mark-ink)' : 'var(--mark)'}">${n.digit}</text></g>`,
        );
      });
    }
    if (step.ghosts.length) {
      const every = ghostInterval(step.ghosts.length);
      step.ghosts.forEach((g, i) => {
        const u = clamp01((ms - (TRACE_DELAY + i * every)) / 180);
        if (u <= 0) return;
        const e = easeOut(u);
        const x = (colOf(g.cell) + 0.5) * cs;
        const y = (rowOf(g.cell) + 0.54) * cs;
        out.push(`<text x="${x}" y="${y}" dy=".36em" text-anchor="middle" font-size="${cs * 0.52 * (0.7 + 0.3 * e)}" font-weight="500" fill="var(--mark)" opacity="${e.toFixed(3)}">${g.digit}</text>`);
      });
    }
    if (step.deadEnd) {
      const dead = step.deadEnd;
      const at = TRACE_DELAY + step.ghosts.length * ghostInterval(step.ghosts.length) + 100;
      const u = clamp01((ms - at) / 250);
      if (u > 0) {
        const e = easeOut(u);
        let box = null;
        if (dead.cell != null) box = [colOf(dead.cell) * cs, rowOf(dead.cell) * cs, cs, cs];
        else if (dead.unit) {
          const un = dead.unit;
          box =
            un.type === 'row'
              ? [0, un.index * cs, 9 * cs, cs]
              : un.type === 'column'
                ? [un.index * cs, 0, cs, 9 * cs]
                : [(un.index % 3) * 3 * cs, ((un.index / 3) | 0) * 3 * cs, 3 * cs, 3 * cs];
        }
        if (box) {
          const inset = 1.5 * k;
          out.push(
            `<rect x="${box[0] + inset}" y="${box[1] + inset}" width="${box[2] - 2 * inset}" height="${box[3] - 2 * inset}" rx="${6 * k}" fill="none" stroke="var(--danger)" stroke-opacity="${e.toFixed(3)}" stroke-width="${Math.max(1.5, 2 * k)}" stroke-dasharray="${5 * k} ${3.5 * k}"/>`,
          );
          const q = cs * 0.15;
          for (const [cell, digits] of dead.struck) {
            for (const d of digits) {
              const [x, y] = this._noteCenter(cell, d);
              out.push(`<line x1="${x - q}" y1="${y + q * 0.6}" x2="${x + q}" y2="${y - q * 0.6}" stroke="var(--danger)" stroke-opacity="${e.toFixed(3)}" stroke-width="${Math.max(1.4, 1.8 * k)}" stroke-linecap="round"/>`);
            }
          }
        }
      }
    }
    this.overlay.innerHTML = out.join('');
  }

  /**
   * Link routes between consecutive chain nodes (hint_overlay_painter.dart
   * _routes): a straight line inside one cell, else the cubic Bézier (from
   * the 8 compass directions × 2 tension values) that best avoids digits,
   * notes, other rings and earlier links, trimmed to the rings' edges.
   */
  _routes(chain, hint) {
    const cs = this.side / 9;
    const side = this.side;
    const r = cs * 0.135;
    const placed = hint.placed;
    const nodeKeys = new Set(chain.nodes.map((n) => `${n.cell}|${n.digit}`));
    const pts = chain.nodes.map((n) => this._noteCenter(n.cell, n.digit));
    const base = [];
    for (let i = 0; i < 81; i++) {
      if (placed.has(i)) {
        base.push([(colOf(i) + 0.5) * cs, (rowOf(i) + 0.5) * cs, cs * 0.26, 0.6]);
        continue;
      }
      for (const d of hint.notesAt(i)) {
        if (nodeKeys.has(`${i}|${d}`)) continue;
        const [x, y] = this._noteCenter(i, d);
        base.push([x, y, cs * 0.08, 0.25]);
      }
    }
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]];
    const previous = [];
    const out = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = chain.nodes[i];
      const b = chain.nodes[i + 1];
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy);
      if (len < 1) {
        out.push(null);
        continue;
      }
      let samples;
      if (a.cell === b.cell) {
        samples = [[x0, y0], [x1, y1]];
      } else {
        const ux = dx / len;
        const uy = dy / len;
        const lo = [Math.min(x0, x1) - 2.5 * cs, Math.min(y0, y1) - 2.5 * cs];
        const hi = [Math.max(x0, x1) + 2.5 * cs, Math.max(y0, y1) + 2.5 * cs];
        const obst = [
          ...base.filter((o) => o[0] > lo[0] && o[0] < hi[0] && o[1] > lo[1] && o[1] < hi[1]),
          ...pts.filter((_, j) => j !== i && j !== i + 1).map(([x, y]) => [x, y, r + 2.5, 1.5]),
          ...previous.map(([x, y]) => [x, y, cs * 0.14, 0.8]),
        ];
        let best = null;
        let bestScore = -Infinity;
        for (const d0 of dirs) {
          if (d0[0] * ux + d0[1] * uy < 0.69) continue;
          for (const d1 of dirs) {
            if (-(d1[0] * ux + d1[1] * uy) < 0.69) continue;
            for (const kk of [0.2, 0.35]) {
              const t = Math.min(1.6 * cs, Math.max(0.5 * cs, len * kk));
              const c0 = [x0 + d0[0] * t, y0 + d0[1] * t];
              const c1 = [x1 + d1[0] * t, y1 + d1[1] * t];
              const q = [];
              for (let s = 0; s <= 36; s++) {
                const tt = s / 36;
                const uu = 1 - tt;
                const A = uu * uu * uu;
                const B = 3 * uu * uu * tt;
                const C = 3 * uu * tt * tt;
                const E = tt * tt * tt;
                q.push([A * x0 + B * c0[0] + C * c1[0] + E * x1, A * y0 + B * c0[1] + C * c1[1] + E * y1]);
              }
              let score = 99;
              let curve = 0;
              for (let s = 0; s < q.length; s++) {
                const [px, py] = q[s];
                if (s > 0) curve += Math.hypot(px - q[s - 1][0], py - q[s - 1][1]);
                if (px < 2 || py < 2 || px > side - 2 || py > side - 2) score = Math.min(score, -20);
                if (Math.hypot(px - x0, py - y0) < r + 1.5 || Math.hypot(px - x1, py - y1) < r + 1.5) continue;
                for (const o of obst) {
                  const val = (Math.hypot(px - o[0], py - o[1]) - o[2]) * o[3];
                  if (val < score) score = val;
                }
              }
              score -= (curve / len - 1) * 30;
              if (score > bestScore) {
                bestScore = score;
                best = q;
              }
            }
          }
        }
        samples = best || [[x0, y0], [x1, y1]];
      }
      let keep;
      if (samples.length === 2) {
        const f = (r + 1.2) / len;
        keep = len > 2 * (r + 1.2) ? [[x0 + dx * f, y0 + dy * f], [x1 - dx * f, y1 - dy * f]] : [];
      } else {
        keep = samples.filter(([px, py]) => Math.hypot(px - x0, py - y0) >= r + 1.2 && Math.hypot(px - x1, py - y1) >= r + 1.2);
      }
      if (keep.length < 2) {
        out.push(null);
        continue;
      }
      for (let s = 0; s < keep.length; s += 2) previous.push(keep[s]);
      const d = `M${keep.map(([px, py]) => `${px.toFixed(2)} ${py.toFixed(2)}`).join('L')}`;
      out.push({
        d,
        partial: (u) => {
          // the first u of the polyline's length
          let total = 0;
          for (let s = 1; s < keep.length; s++) total += Math.hypot(keep[s][0] - keep[s - 1][0], keep[s][1] - keep[s - 1][1]);
          let left = total * u;
          const pts2 = [keep[0]];
          for (let s = 1; s < keep.length && left > 0; s++) {
            const seg = Math.hypot(keep[s][0] - keep[s - 1][0], keep[s][1] - keep[s - 1][1]);
            if (seg <= left) {
              pts2.push(keep[s]);
              left -= seg;
            } else {
              const f = left / seg;
              pts2.push([keep[s - 1][0] + (keep[s][0] - keep[s - 1][0]) * f, keep[s - 1][1] + (keep[s][1] - keep[s - 1][1]) * f]);
              left = 0;
            }
          }
          return `M${pts2.map(([px, py]) => `${px.toFixed(2)} ${py.toFixed(2)}`).join('L')}`;
        },
      });
    }
    return out;
  }

  /** Brief light sweep across completed rows / columns / blocks. */
  sweep(rows, cols, blocks) {
    const cs = this.side / 9;
    const add = (x, y, w, hh, vertical) => {
      const s = h('div.sweep', { style: { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${hh}px` } });
      if (vertical) s.style.background = 'linear-gradient(180deg, transparent, color-mix(in srgb, var(--acc) 26%, transparent), transparent)';
      this.el.append(s);
      requestAnimationFrame(() => s.classList.add('go'));
      setTimeout(() => s.remove(), 800);
    };
    for (const r of rows) add(0, r * cs, 9 * cs, cs, false);
    for (const c of cols) add(c * cs, 0, cs, 9 * cs, true);
    for (const b of blocks) add((b % 3) * 3 * cs, ((b / 3) | 0) * 3 * cs, 3 * cs, 3 * cs, false);
  }

  /** The win sweep across the whole board. */
  winSweep() {
    const s = h('div.win-sweep');
    this.el.append(s);
    setTimeout(() => s.remove(), 900);
  }

  /** Centre of a cell in page coordinates (for points pop-ups). */
  cellRect(i) {
    return this.cells[i].el.getBoundingClientRect();
  }
}

const EMPTY = new Set();
export { blockOf };
