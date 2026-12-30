"""Make the strip of small herb photos for the round buttons in the Science section on phones and tablets.

    python scripts/make-herb-thumbs.py

One file for all eight (in the order of src/data/herbs.js), so the buttons do not load eight big photos.
"""
from pathlib import Path

from PIL import Image

FOLDER = Path(__file__).resolve().parent.parent / 'src/assets/process'
HERBS = ['peppermint', 'tulsi', 'eucalyptus', 'lavender', 'bhumyamalaki', 'turmeric', 'ginger', 'amla']
SIZE, ROOM = 156, 12   # one square, and the empty edge inside it

strip = Image.new('RGBA', (SIZE * len(HERBS), SIZE))
for index, name in enumerate(HERBS):
    photo = Image.open(FOLDER / f'ingredient-{name}.webp').convert('RGBA')
    photo = photo.crop(photo.getchannel('A').getbbox())
    photo.thumbnail((SIZE - 2 * ROOM, SIZE - 2 * ROOM), Image.LANCZOS)
    strip.alpha_composite(photo, (index * SIZE + (SIZE - photo.width) // 2, (SIZE - photo.height) // 2))
strip.save(FOLDER / 'herb-thumbs.webp', quality=72, alpha_quality=70, method=6)
