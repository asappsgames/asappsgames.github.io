#!/usr/bin/env python3
"""Copies the web Solitaire's UI strings out of the Flutter app's translation
files (lib/l10n/app_<locale>.arb, read only) into
play/solitaire/i18n/<locale>.json (a flat {key: text} object).

The keys are the ones play/solitaire/i18n/en.json holds: the app's strings
the web game shows (TriPeaks, Palace, coins, achievements, Premium… left out).
Values are copied verbatim (ICU placeholders included); the page's i18n code
resolves them. A key missing from a locale's file is left out, and the page
falls back to English for it, as Flutter does.

The app's Norwegian file is app_no.arb; the web names it nb (Bokmål), as the
web Sudoku does, so the browser's no / nn / nb all reach it.

  python3 _tools/solitaire-i18n.py            # every locale the app ships but English
  python3 _tools/solitaire-i18n.py de fr …    # just these
"""
import json
import sys
from pathlib import Path

APP = Path('/Volumes/SSD/_Flutter_VSCode_Games/solitaire_game/lib/l10n')
OUT = Path(__file__).resolve().parent.parent / 'play/solitaire/i18n'

# web locale → the app's file name, where they differ
APP_NAME = {'nb': 'no'}


def app_locales():
    names = sorted(p.stem[len('app_'):] for p in APP.glob('app_*.arb'))
    web = {v: k for k, v in APP_NAME.items()}
    return [web.get(n, n) for n in names if n != 'en']


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, indent=1, sort_keys=True) + '\n'


def main(locales):
    keys = sorted(json.loads((OUT / 'en.json').read_text()))
    for loc in locales:
        arb = json.loads((APP / f'app_{APP_NAME.get(loc, loc)}.arb').read_text())
        # a regional locale (es_MX, fr_CA, pt_PT, zh_TW) falls back to its language first, as
        # Flutter's generated AppLocalizationsEsMx extends AppLocalizationsEs; the page only
        # layers each locale over English
        base = loc.split('_')[0]
        if base != loc:
            arb = {**json.loads((APP / f'app_{base}.arb').read_text()), **arb}
        picked = {k: arb[k] for k in keys if isinstance(arb.get(k), str)}
        missing = [k for k in keys if k not in picked]
        (OUT / f'{loc}.json').write_text(dump(picked))
        note = f' ({len(missing)} missing → English: {", ".join(missing[:6])})' if missing else ''
        print(f'{loc}: {len(picked)} strings{note}')


if __name__ == '__main__':
    main(sys.argv[1:] or app_locales())
