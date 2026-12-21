"""Makes the pictures search engines and social cards use, into public/assets/seo/:
  product-<id>.webp   the product's square photo (960 px), the address given in its structured data
  og-<id>.jpg         the product's share card (1200x630), shown when its page is shared or previewed
  og-default.jpg      the site's share card, for the home page, the lists and every page without its own
  logo-600.png        the logo on white (emblem + wordmark), the address given in the Organization structured data
and, into public/ (Google shows the site's icon beside each search result; every page links the same set):
  favicon.ico (16/32/48), favicon.png (96), icon-192.png, icon-512.png, apple-touch-icon.png (180)

Run from the frontend folder:  python scripts/make-seo-images.py
Needs Pillow (scripts/requirements.txt). The fonts are Windows' Arial Bold / Black; change FONT_* on another system."""
import os
import shutil
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, 'src', 'assets', 'products')
OUT = os.path.join(ROOT, 'public', 'assets', 'seo')
LOGO = os.path.join(ROOT, 'public', 'assets', 'logo-word.webp')
FONT_BOLD = 'C:/Windows/Fonts/arialbd.ttf'
FONT_BLACK = 'C:/Windows/Fonts/ariblk.ttf'

GROUND = (233, 239, 227)   # --ground
FOREST = (36, 80, 42)      # --forest
INK = (31, 68, 35)         # --ink
SAGE = (111, 158, 76)      # --sage
STAGE = (182, 203, 165)    # --stage

# id -> (name on the card, what it is)
PRODUCTS = {
    'gummies': ('Lung Booster Gummies', 'Respiratory wellness'),
    'inhaler': ('BreatheFree Inhaler', 'Aromatherapy, smoke-free support'),
    'rollon': ('CycleRelief Roll-On', 'Menstrual comfort'),
    'reviva': ('Reviva Roll-On', 'Daily wellness massage roll-on'),
    'liver': ('Liver Booster', 'Polyherbal liver wellness'),
    'energy': ('Energy Booster', 'Energy and vitality'),
}


def font(path, size):
    return ImageFont.truetype(path, size)


def rounded(im, radius):
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.size[0] - 1, im.size[1] - 1), radius, fill=255)
    out = im.convert('RGBA')
    out.putalpha(mask)
    return out


def wrap(draw, text, fnt, width):
    lines, line = [], ''
    for word in text.split():
        trial = f'{line} {word}'.strip()
        if draw.textlength(trial, font=fnt) <= width:
            line = trial
        else:
            lines.append(line)
            line = word
    return lines + [line]


def logo(height):
    im = Image.open(LOGO).convert('RGBA')
    return im.resize((round(im.width * height / im.height), height), Image.LANCZOS)


def product_card(pid, name, what):
    card = Image.new('RGB', (1200, 630), GROUND)
    photo = Image.open(os.path.join(SRC, f'{pid}.webp')).convert('RGB').resize((630, 630), Image.LANCZOS)
    card.paste(photo, (570, 0))
    d = ImageDraw.Draw(card)
    mark = logo(54)
    card.paste(mark, (64, 64), mark)
    f_name = font(FONT_BLACK, 70)
    lines = wrap(d, name, f_name, 470)
    y = 230
    for line in lines:
        d.text((64, y), line, font=f_name, fill=INK)
        y += 80
    d.text((64, y + 12), what, font=font(FONT_BOLD, 32), fill=SAGE)
    d.text((64, 556), 'tranzlife.in', font=font(FONT_BOLD, 28), fill=FOREST)
    return card


def default_card():
    card = Image.new('RGB', (1200, 630), STAGE)
    d = ImageDraw.Draw(card)
    mark = logo(92)
    card.paste(mark, (64, 70), mark)
    d.text((64, 240), 'Plant-based wellness,', font=font(FONT_BLACK, 46), fill=INK)
    d.text((64, 298), 'rooted in Ayurveda.', font=font(FONT_BLACK, 46), fill=INK)
    d.text((64, 384), 'Innovating life beyond limits', font=font(FONT_BOLD, 30), fill=FOREST)
    d.text((64, 556), 'tranzlife.in', font=font(FONT_BOLD, 28), fill=FOREST)
    # three of the products, on the right
    for i, pid in enumerate(['inhaler', 'gummies', 'liver']):
        im = Image.open(os.path.join(SRC, f'{pid}.webp')).convert('RGB').resize((290, 290), Image.LANCZOS)
        im = rounded(im, 36)
        x, y = 640 + i * 150, 90 + (i % 2) * 190 + (40 if i == 2 else 0)
        card.paste(im, (x, y), im)
    return card


def emblem_tile(size, pad=0.1):
    """The tree-and-infinity emblem, cropped tight and centred on a white square (it stays readable at 16 px, on
    Google's white or dark results, and in a browser tab)."""
    em = Image.open(os.path.join(ROOT, 'public', 'assets', 'logo-emblem.webp')).convert('RGBA')
    alpha = em.getchannel('A').point(lambda v: 255 if v > 40 else 0)
    em = em.crop(alpha.getbbox())
    inner = round(size * (1 - 2 * pad))
    scale = inner / max(em.size)
    em = em.resize((max(1, round(em.width * scale)), max(1, round(em.height * scale))), Image.LANCZOS)
    tile = Image.new('RGB', (size, size), (255, 255, 255))
    tile.paste(em, ((size - em.width) // 2, (size - em.height) // 2), em)
    return tile


def icons():
    pub = os.path.join(ROOT, 'public')
    big = emblem_tile(512)
    big.save(os.path.join(pub, 'icon-512.png'), optimize=True)
    big.resize((192, 192), Image.LANCZOS).save(os.path.join(pub, 'icon-192.png'), optimize=True)
    big.resize((180, 180), Image.LANCZOS).save(os.path.join(pub, 'apple-touch-icon.png'), optimize=True)
    big.resize((96, 96), Image.LANCZOS).save(os.path.join(pub, 'favicon.png'), optimize=True)
    big.save(os.path.join(pub, 'favicon.ico'), sizes=[(16, 16), (32, 32), (48, 48)])


def logo_card():
    """The logo for structured data: emblem over the wordmark, on white, 600 x 600."""
    card = Image.new('RGB', (600, 600), (255, 255, 255))
    em = Image.open(os.path.join(ROOT, 'public', 'assets', 'logo-emblem.webp')).convert('RGBA')
    em = em.crop(em.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox())
    em = em.resize((round(em.width * 330 / em.height), 330), Image.LANCZOS)
    card.paste(em, ((600 - em.width) // 2, 70), em)
    word = Image.open(LOGO).convert('RGBA')
    word = word.crop(word.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox())
    word = word.resize((480, round(word.height * 480 / word.width)), Image.LANCZOS)
    card.paste(word, ((600 - word.width) // 2, 440), word)
    return card


def main():
    os.makedirs(OUT, exist_ok=True)
    for pid, (name, what) in PRODUCTS.items():
        photo = Image.open(os.path.join(SRC, f'{pid}.webp')).convert('RGB')
        photo.save(os.path.join(OUT, f'product-{pid}.webp'), 'WEBP', quality=84, method=6)
        product_card(pid, name, what).save(os.path.join(OUT, f'og-{pid}.jpg'), 'JPEG', quality=86, optimize=True)
    default_card().save(os.path.join(OUT, 'og-default.jpg'), 'JPEG', quality=86, optimize=True)
    logo_card().save(os.path.join(OUT, 'logo-600.png'), optimize=True)
    icons()
    for f in sorted(os.listdir(OUT)):
        print(f, os.path.getsize(os.path.join(OUT, f)) // 1024, 'KB')


if __name__ == '__main__':
    main()
