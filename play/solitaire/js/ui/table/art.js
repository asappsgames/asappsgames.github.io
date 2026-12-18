/**
 * Card art: the app's Classic faces and the blue-scales back
 * (assets/images/cards/basic, cardbacks/card_back_1.webp) in two sizes:
 *   img/cards/<id>.webp, img/back.webp           300 × 450 (tablets, desktop, celebrations)
 *   img/cards-s/<id>.webp, img/cards-s/back.webp  160 × 240 (phones)
 * The table picks a set from its card width × devicePixelRatio. A view is
 * shown only once the back and every face it shows face up are decoded, and
 * cards draw them with <img decoding="sync">, so a face is never painted
 * blank. The rest of the set decodes in the background.
 */

const IMG = new URL('../../../img/', import.meta.url);

/** URL of the 300 × 450 face of card `id` (suit*13 + rank): table.cardImage(), celebrations. */
export const faceUrl = (id) => new URL(`cards/${id}.webp`, IMG).href;
/** URL of the 300 × 450 card back. */
export const backUrl = () => new URL('back.webp', IMG).href;
/** URL of a table image (tile, carvings). */
export const tableUrl = (name) => new URL(name, IMG).href;

const SETS = {
  l: { face: faceUrl, back: backUrl },
  s: { face: (id) => new URL(`cards-s/${id}.webp`, IMG).href, back: () => new URL('cards-s/back.webp', IMG).href },
};

/** Device pixels across a card up to which the 160 px set stays sharp. */
export const SMALL_MAX = 160;

/** The set for cards `cardWidth` CSS px wide: 's' (phones) or 'l'. */
export const setFor = (cardWidth, dpr = globalThis.devicePixelRatio || 1) => (cardWidth * dpr <= SMALL_MAX ? 's' : 'l');

/** url → { img, promise, done }: one fetch and decode per URL per page. */
const loads = new Map();

function load(url, priority) {
  let e = loads.get(url);
  if (!e) {
    const img = new Image();
    img.decoding = 'async';
    if (priority) img.fetchPriority = priority;
    img.src = url;
    e = { img, done: false, promise: null };
    // a failed image still counts as done: it must not hold the table up
    e.promise = img.decode()
      .catch(() => console.warn('Solitaire table: card image did not load', url))
      .then(() => { e.done = true; });
    loads.set(url, e);
  }
  return e;
}

/** One card set as the table uses it. */
export class CardArt {
  /** @param {'s'|'l'} set */
  constructor(set) { this.set = set; }

  face(id) { return SETS[this.set].face(id); }
  back() { return SETS[this.set].back(); }

  /** The URLs a view needs: the back and the faces of `ids`. */
  urls(ids) { return [this.back(), ...ids.map((id) => this.face(id))]; }

  /** Are the back and these faces decoded? */
  has(ids) { return this.urls(ids).every((u) => loads.get(u)?.done); }

  /** Fetch and decode the back and these faces first. */
  ensure(ids) { return Promise.all(this.urls(ids).map((u) => load(u, 'high').promise)); }

  /** The rest of the set, in the background. */
  loadRest() {
    const all = [];
    for (let i = 0; i < 52; i++) all.push(i);
    return Promise.all(this.urls(all).map((u) => load(u, 'low').promise));
  }

  /** All of set `set` decoded (for a switch that can't show a blank face). */
  static whole(set) {
    const s = SETS[set];
    const urls = [s.back()];
    for (let i = 0; i < 52; i++) urls.push(s.face(i));
    return Promise.all(urls.map((u) => load(u, 'low').promise));
  }
}
