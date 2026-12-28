"""Makes the website's own font files in src/assets/fonts/ (components/layout/Fonts.jsx loads them).

    pip install fonttools brotli
    python scripts/make-fonts.py

Archivo and Caveat (both SIL Open Font License) come from Google Fonts as variable fonts and are cut down to what the
site uses: weights 400-900 and widths 62-100% for Archivo, weights 500-600 for Caveat. If a style ever needs a lighter
weight or a wider width, change AXES here and the ranges in Fonts.jsx.
The rupee sign sits in Google's big latin-ext file, so it gets a tiny file of its own.
"""
import io, os, re, urllib.request
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'assets', 'fonts')
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
CSS = 'https://fonts.googleapis.com/css2?family=Archivo:ital,wdth,wght@0,62..125,100..900;1,62..125,100..900&family=Caveat:wght@400..700&display=swap'
ARCHIVO, CAVEAT = {'wght': (400, 900), 'wdth': (62, 100)}, {'wght': (500, 600)}
JOBS = [  # family, style, Google's subset, axes, only these characters, output
    ('Archivo', 'normal', 'latin', ARCHIVO, None, 'archivo'),
    ('Archivo', 'normal', 'latin-ext', ARCHIVO, [0x20B9], 'archivo-rupee'),
    ('Archivo', 'normal', 'latin-ext', ARCHIVO, None, 'archivo-ext'),
    ('Archivo', 'italic', 'latin', ARCHIVO, None, 'archivo-italic'),
    ('Caveat', 'normal', 'latin', CAVEAT, None, 'caveat'),
]


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=30).read()


faces = {}
for name, body in re.findall(r'/\* ([\w-]+) \*/\s*@font-face \{(.*?)\}', get(CSS).decode(), re.S):
    key = (re.search(r"font-family: '(.+?)'", body)[1], re.search(r'font-style: (\w+)', body)[1], name)
    faces[key] = re.search(r'url\((.+?)\)', body)[1]

os.makedirs(OUT, exist_ok=True)
for family, style, part, axes, chars, name in JOBS:
    font = TTFont(io.BytesIO(get(faces[(family, style, part)])))
    font = instancer.instantiateVariableFont(font, axes)
    if chars:
        plain = io.BytesIO()   # saved and read again: the subsetter needs the tables as the instancer leaves them on disk
        font.flavor = None
        font.save(plain)
        font = TTFont(io.BytesIO(plain.getvalue()))
        cut = subset.Subsetter(subset.Options(notdef_outline=True))
        cut.populate(unicodes=chars)
        cut.subset(font)
    font.flavor = 'woff2'
    path = os.path.join(OUT, name + '.woff2')
    font.save(path)
    print(f'{name}.woff2  {os.path.getsize(path) / 1024:.1f} KB  {len(font.getBestCmap())} characters')
