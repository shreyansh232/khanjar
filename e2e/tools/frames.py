# Pictures for the film tool (filmstrip.mjs, compare.mjs), from folders of 0000.jpg …:
#   frames.py sheet <out.png> <columns> <every> <folder>       every <every>th picture, <columns> to a row
#   frames.py rows <out.png> <columns> <folder> <folder>       the same instants of two films, one row each
#   frames.py pair <out folder> <today folder> <new folder>    two films side by side, picture by picture
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

LABELS = ('Today', 'New')
TILE_HEIGHT = 480


def pictures(folder):
    return sorted(Path(folder).glob('[0-9]*.jpg'))


def labelled(image, text):
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default(size=max(18, image.height // 30))
    box = draw.textbbox((12, 10), text, font=font)
    draw.rectangle((box[0] - 8, box[1] - 6, box[2] + 8, box[3] + 6), fill=(0, 0, 0))
    draw.text((12, 10), text, font=font, fill=(255, 255, 255))
    return image


def tile(path):
    image = Image.open(path).convert('RGB')
    return image.resize((image.width * TILE_HEIGHT // image.height, TILE_HEIGHT))


def grid(tiles, columns):
    width, height = tiles[0].size
    out = Image.new('RGB', (columns * width, (len(tiles) + columns - 1) // columns * height))
    for i, image in enumerate(tiles):
        out.paste(image, (i % columns * width, i // columns * height))
    return out


def sheet(out, columns, every, folder):
    grid([tile(p) for p in pictures(folder)[::int(every)]], int(columns)).save(out)


def rows(out, columns, *folders):
    columns = int(columns)
    films = [pictures(folder) for folder in folders]
    length = min(len(film) for film in films)
    instants = [round(i * (length - 1) / (columns - 1)) for i in range(columns)]
    tiles = []
    for name, film in zip(LABELS, films):
        row = [tile(film[i]) for i in instants]
        labelled(row[0], name)
        tiles += row
    grid(tiles, columns).save(out)


def pair(out, today, new):
    Path(out).mkdir(parents=True, exist_ok=True)
    for i, (left, right) in enumerate(zip(pictures(today), pictures(new))):
        sides = [labelled(Image.open(p).convert('RGB'), name) for p, name in zip((left, right), LABELS)]
        frame = Image.new('RGB', (sides[0].width + sides[1].width + 8, sides[0].height), (255, 255, 255))
        frame.paste(sides[0], (0, 0))
        frame.paste(sides[1], (sides[0].width + 8, 0))
        frame.save(Path(out) / f'{i:04d}.jpg', quality=93)


{'sheet': sheet, 'rows': rows, 'pair': pair}[sys.argv[1]](*sys.argv[2:])
