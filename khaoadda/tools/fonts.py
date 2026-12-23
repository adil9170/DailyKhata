"""Trims the variable fonts to what the site needs (about 125 KB instead of 950).
Eczar speaks (names, headlines, the story), Anek informs (times, address, buttons).

  npm i --no-save @fontsource-variable/anek-latin @fontsource-variable/anek-devanagari @fontsource-variable/eczar
  pip install fonttools brotli uharfbuzz
  python tools/fonts.py

Latin keeps every basic letter. Hindi keeps only the shapes the words on the site use, because a
complete set would weigh ten times as much. So run this again whenever you add Hindi words to
src/content.js; `npm run build` tells you when it is needed.
"""
import json, os, re, sys, tempfile
import uharfbuzz as hb
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.environ.get('FONTS', os.path.join(SITE, 'node_modules/@fontsource-variable'))
OUT = os.path.join(SITE, 'public/f')
ANEK = {'wght': (400, 800), 'wdth': (75, 112.5)}
ECZAR = {'wght': (500, 800)}
TMP = tempfile.mkdtemp()


def source(name, axes):
    f = instancer.instantiateVariableFont(TTFont(os.path.join(FONTS, name)), axes)
    f.flavor = None
    path = os.path.join(TMP, os.path.basename(name) + '.ttf')
    f.save(path)
    return path


def write(font, name, features, **populate):
    o = subset.Options()
    o.layout_features, o.flavor, o.hinting, o.desubroutinize, o.notdef_outline, o.name_IDs = features, 'woff2', False, True, True, [1, 2, 4, 6]
    o.layout_closure = 'gids' not in populate
    s = subset.Subsetter(o)
    s.populate(**populate)
    s.subset(font)
    path = os.path.join(OUT, name)
    subset.save_font(font, path, o)
    print(name, round(os.path.getsize(path) / 1024, 1), 'KB')
    return path


# ---------------------------------------------------------------- Latin
latin = ''.join(map(chr, range(0x20, 0x7f))) + '’‘“”–—·…©×°é→↗'
write(TTFont(source('anek-latin/files/anek-latin-latin-standard-normal.woff2', ANEK)), 'anek-latin.woff2',
      ['kern', 'liga', 'tnum', 'lnum', 'case', 'mark', 'ccmp', 'locl', 'calt'], text=latin)
write(TTFont(source('eczar/files/eczar-latin-wght-normal.woff2', ECZAR)), 'eczar-latin.woff2',
      ['kern', 'liga', 'lnum', 'tnum', 'mark', 'ccmp', 'locl', 'calt'], text=latin)

# ---------------------------------------------------------------- Hindi: shape the exact words, keep the glyphs that shaping touches
words = {'०१२३४५६७८९', 'सुबह', 'शाम', 'बजे', 'खाओ', 'अड्डा'}
for f in ('content.js', 'page.js'):
    words |= set(re.findall(r'[\u0900-\u097f]+', open(os.path.join(SITE, 'src', f), encoding='utf8').read()))
words = sorted(words)


def shape(font, w, seen=None):
    b = hb.Buffer()
    b.add_str(w)
    b.guess_segment_properties()
    if seen is not None:
        b.set_message_func(lambda msg: seen.update(i.codepoint for i in (b.glyph_infos or [])) or True)
    hb.shape(font, b)
    if seen is not None:
        seen.update(i.codepoint for i in b.glyph_infos)
    return [(p.x_advance, p.x_offset, p.y_offset) for p in b.glyph_positions]


def hindi(name, axes, out):
    full = source(name, axes)
    face = hb.Face(hb.Blob.from_file_path(full))
    font = hb.Font(face)
    keep = set()
    for w in words:
        shape(font, w, keep)
    path = write(TTFont(full), out, ['*'], text=''.join(words) + ' ₹\u200c\u200d\u25cc', gids=[g for g in keep if g < face.glyph_count])
    # proof: every word is laid out exactly as with the complete font
    f = TTFont(path)
    f.flavor = None
    f.save(path := os.path.join(TMP, 'small.ttf'))
    small = hb.Font(hb.Face(hb.Blob.from_file_path(path)))
    if bad := [w for w in words if shape(font, w) != shape(small, w)]:
        sys.exit(f'{out}: shaping changed for {bad}')


hindi('anek-devanagari/files/anek-devanagari-devanagari-standard-normal.woff2', ANEK, 'anek-devanagari.woff2')
hindi('eczar/files/eczar-devanagari-wght-normal.woff2', ECZAR, 'eczar-devanagari.woff2')
json.dump(words, open(os.path.join(SITE, 'tools/hindi.json'), 'w', encoding='utf8'), ensure_ascii=False)
print(len(words), 'Hindi words, all shaped identically')
