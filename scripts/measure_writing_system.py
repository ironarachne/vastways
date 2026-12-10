"""Compare an exported writing-system SVG's base letters with real font outlines."""

import argparse
import hashlib
import io
import itertools
import json
import math
import re
import subprocess
from pathlib import Path
from statistics import median
from xml.etree import ElementTree as ET

from fontTools.ttLib import TTFont
from PIL import Image, ImageChops, ImageDraw, ImageFont

SVG = "{http://www.w3.org/2000/svg}"
SCRIPTS = {
    "Latin": "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    "Greek": "ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ",
    "Cyrillic": "АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ",
    "Georgian": "აბგდევზთიკლმნოპჟრსტუფქღყშჩცძწჭხჯჰ",
    "Hebrew": "אבגדהוזחטיכלמנסעפצקרשת",
}
# Render at four times word size so gaps narrower than one pixel are measurable.
SCALE = 4
HEIGHT = 16
TILE = 128


def specimen_ink(filename):
    root = ET.parse(filename).getroot()
    sheet = ET.Element(SVG + "svg", height=str(TILE))
    labels = []
    pending = False
    # Family rows pair each sign path with its reading. Stop before modifier
    # legends, the matrix, and the repeated letters in the sample words.
    for element in root:
        if element.tag == SVG + "text":
            if element.text in ("Vowel marks", "Sample writing"):
                break
            if pending:
                labels.append(element.text)
                pending = False
        if element.tag == SVG + "path" and element.get("fill") == "none":
            if pending:
                raise ValueError("Expected a reading for each inventory path")
            pending = True
            element.set("transform", f"translate({len(labels) * TILE} 0) scale({TILE / 100})")
            sheet.append(element)
    if len(labels) < 2 or not all(labels) or len(sheet) != len(labels) or len(set(labels)) != len(labels):
        raise ValueError("Expected labeled base glyphs in a writing-system specimen")
    sheet.set("width", str(TILE * len(labels)))
    png = subprocess.run(["rsvg-convert"], input=ET.tostring(sheet), capture_output=True, check=True)
    alpha = Image.open(io.BytesIO(png.stdout)).getchannel("A")
    return {label: alpha.crop((i * TILE, 0, (i + 1) * TILE, TILE)) for i, label in enumerate(labels)}


def font_ink(font, letters):
    result = {}
    for letter in letters:
        box = font.getbbox(letter)
        tile = Image.new("L", (box[2] - box[0], box[3] - box[1]))
        ImageDraw.Draw(tile).text((-box[0], -box[1]), letter, font=font, fill=255)
        result[letter] = tile
    return result


def mass(img):
    return sum(i * count for i, count in enumerate(img.histogram()))


def gap_counts(mask):
    # Count only white runs bounded by ink, across both axes. Outside margins
    # and gaps between successive letters cannot contribute to this measure.
    narrow = total = 0
    for direction in (mask, mask.transpose(Image.Transpose.TRANSPOSE)):
        data = direction.point(lambda p: 255 if p >= 128 else 0).tobytes()
        for start in range(0, len(data), direction.width):
            row = data[start:start + direction.width].strip(b"\x00")
            for gap in re.finditer(b"\x00+", row):
                total += 1
                narrow += gap.end() - gap.start() < SCALE
    return narrow, total


def directions(mask):
    # A distribution of contour normals describes a letter's preferred stroke
    # directions. Opposite sides of the same pen stroke vote for the same bin.
    mask = mask.crop((-1, -1, mask.width + 1, mask.height + 1))
    pixels = mask.load()
    hist = [0.0] * 8
    for y in range(1, mask.height - 1):
        for x in range(1, mask.width - 1):
            dx = pixels[x + 1, y] - pixels[x - 1, y]
            dy = pixels[x, y + 1] - pixels[x, y - 1]
            if dx or dy:
                direction = math.atan2(dy, dx) * len(hist) / math.pi
                lower = math.floor(direction)
                fraction = direction - lower
                strength = math.hypot(dx, dy)
                hist[lower % len(hist)] += strength * (1 - fraction)
                hist[(lower + 1) % len(hist)] += strength * fraction
    total = sum(hist)
    return [weight / total for weight in hist]


def measure(ink):
    crops = {}
    for key, img in ink.items():
        bounds = img.getbbox()
        if bounds is None:
            raise ValueError(f"No visible ink for {key!r}")
        crops[key] = img.crop(bounds)
    # One scale per inventory preserves the script's own relative letter sizes.
    scale = HEIGHT * SCALE / median(img.height for img in crops.values())
    masks = {}
    orientations = []
    gaps = total = 0
    for key, img in crops.items():
        dimensions = (max(1, round(img.width * scale)), max(1, round(img.height * scale)))
        mask = img.resize(dimensions, Image.Resampling.LANCZOS)
        orientations.append(directions(mask))
        narrow, all_gaps = gap_counts(mask)
        gaps += narrow
        total += all_gaps
        masks[key] = mask
    side = max(max(m.size) for m in masks.values()) + 2 * SCALE
    side += (-side) % SCALE
    for key, mask in masks.items():
        canvas = Image.new("L", (side, side))
        # Compare shape independently of bearings or placement on the grid.
        canvas.paste(mask, ((side - mask.width) // 2, (side - mask.height) // 2))
        masks[key] = canvas.resize((side // SCALE, side // SCALE), Image.Resampling.BOX)
    nearest = dict.fromkeys(masks, 1.0)
    pairs = []
    for (a, first), (b, second) in itertools.combinations(masks.items(), 2):
        intersection = mass(ImageChops.darker(first, second))
        union = mass(ImageChops.lighter(first, second))
        distance = 1 - intersection / union
        nearest[a] = min(nearest[a], distance)
        nearest[b] = min(nearest[b], distance)
        pairs.append((distance, a, b))
    distance, a, b = min(pairs)
    average = [sum(col) / len(ink) for col in zip(*orientations)]
    spread = median(sum(abs(x - y) for x, y in zip(hist, average)) / 2 for hist in orientations)
    return {
        "count": len(ink),
        "direction_spread": round(spread, 4),
        "median_nearest_distance": round(median(nearest.values()), 4),
        "closest_distance": round(distance, 4),
        "closest_pair": [a, b],
        "subpixel_gap_fraction": round(gaps / total, 4) if total else 0.0,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("specimen", type=Path)
    parser.add_argument("--font", default="DejaVuSans.ttf", help="TrueType reference font")
    parser.add_argument("--scripts", nargs="+", choices=SCRIPTS, default=list(SCRIPTS))
    args = parser.parse_args()
    font = ImageFont.truetype(args.font, TILE)
    with TTFont(font.path) as source:
        cmap = source.getBestCmap()
    inventory = specimen_ink(args.specimen)
    count = min(len(inventory), *(len(SCRIPTS[s]) for s in args.scripts))

    # Cover the whole inventory even when a reference alphabet is smaller.
    def sample(keys):
        return [keys[round(i * (len(keys) - 1) / (count - 1))] for i in range(count)]

    generated = measure(inventory)
    matched = generated
    if count != len(inventory):
        matched = measure({key: inventory[key] for key in sample(list(inventory))})
    references = {}
    for script in args.scripts:
        letters = sample(SCRIPTS[script])
        if any(ord(letter) not in cmap for letter in letters):
            parser.error(f"{font.path} lacks required {script} letters")
        references[script] = measure(font_ink(font, letters))
    flags = []
    for metric in ("subpixel_gap_fraction", "direction_spread", "median_nearest_distance"):
        values = [ref[metric] for ref in references.values()]
        if matched[metric] < min(values) or matched[metric] > max(values):
            position = "above" if matched[metric] > max(values) else "below"
            flags.append(f"{metric} {position} reference range")
    report = {
        "specimen": str(args.specimen),
        "font": font.getname(),
        "font_sha256": hashlib.sha256(Path(font.path).read_bytes()).hexdigest(),
        "median_ink_height_px": HEIGHT,
        "generated": generated,
        "matched_generated": matched,
        "references": references,
        "review_flags": flags,
    }
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
