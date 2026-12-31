"""Render anchored dance loops at 7 and 8 fps, including comparisons with develop."""
import argparse
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw

from build import baseline, previous
from jobs import CAST
from pack import BATCH


BG = (10, 10, 14)


def save(path, frames, fps):
    # GIF stores centiseconds. Round cumulative times so an eight-frame
    # loop lasts exactly 1 s at 8 fps instead of losing 5 ms per frame.
    times = [math.floor(i * 100 / fps + 0.5) for i in range(len(frames) + 1)]
    durations = [(b - a) * 10 for a, b in zip(times, times[1:])]
    # A shared palette avoids colour flicker between neighboring drawings.
    w, h = frames[0].size
    samples = Image.new("RGB", (w, h * len(frames)), BG)
    for i, frame in enumerate(frames):
        samples.paste(frame, (0, i * h))
    palette = samples.quantize(256)
    indexed = [frame.quantize(palette=palette, dither=Image.Dither.NONE) for frame in frames]
    # Pillow maps close colours together. Pin the empty margin's palette
    # entry to the requested background after that mapping.
    for frame in indexed:
        offset = 3 * frame.getpixel((0, 0))
        colours = frame.getpalette()
        colours[offset:offset + 3] = BG
        frame.putpalette(colours)
    indexed[0].save(path, save_all=True, append_images=indexed[1:], duration=durations,
                    loop=0, optimize=False)


def grid(loops, labels, cols, scale=1):
    # Same origin and scale throughout, including the wrap back to frame 1.
    frames = [item for loop in loops for item in loop]
    radius = max(max(x, im.width - x) for im, x, _ in frames) + 10
    floor = max(y for _, _, y in frames) + (32 if labels else 10)
    width = radius * 2
    height = floor + max(im.height - y for im, _, y in frames) + 10
    cells = []
    for j, loop in enumerate(loops):
        row = []
        for im, x, y in loop:
            tile = Image.new("RGB", (width, height), BG)
            tile.paste(im, (radius - x, floor - y), im)
            if scale != 1:
                tile = tile.resize((round(width * scale), round(height * scale)), Image.Resampling.LANCZOS)
            if labels:
                ImageDraw.Draw(tile).text((tile.width // 2, 3), labels[j], anchor="mt",
                                          fill="#ffdece", font_size=13)
            row.append(tile)
        cells.append(row)
    # The original poses can have different lengths from the redraws.
    w, h = cells[0][0].size
    result = []
    for t in range(math.lcm(*map(len, cells))):
        frame = Image.new("RGB", (w * cols, h * math.ceil(len(cells) / cols)), BG)
        for j, loop in enumerate(cells):
            frame.paste(loop[t % len(loop)], (j % cols * w, j // cols * h))
        result.append(frame)
    return result


def main():
    cast = CAST["dance"].split()
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--char", choices=cast)
    parser.add_argument("--face2", action="store_true", help="Preview GPT’s six-frame alternate dance")
    parser.add_argument("--out", type=Path, default=BATCH / "review")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    data = json.loads((BATCH / "manifest_p10.json").read_text())["characters"]
    action = "face2_dance" if args.face2 else "dance"
    cast = CAST[action].split()
    if args.char and args.char not in cast:
        parser.error(f"{args.char} has no {action}")
    loops = []
    for char in [args.char] if args.char else cast:
        entry = data[char]["full"]["loops"][action]
        current = []
        for path in entry["frames"]:
            with Image.open(BATCH / path) as im:
                current.append((im.copy(), entry["feet_x"], entry["floor_y"]))
        loops.append(current)
        solo = grid([current], [], 1)
        for fps in (8, 7):
            save(args.out / f"{char}_{action}_{fps}fps.gif", solo, fps)
        old, _ = previous(char, action)
        atlas = json.loads(baseline(char, "full.json"))
        keys = atlas["poses"][action]["frames"]
        before = [(im, *map(round, atlas["frames"][k][5:7])) for im, k in zip(old, keys)]
        pair = grid([before, current], ["Before", "Redraw"], 2)
        save(args.out / f"{char}_{action}_compare.gif", pair, entry["fps"])
    if not args.char:
        save(args.out / f"{action}_all.gif", grid(loops, cast, 3, 0.58), entry["fps"])


if __name__ == "__main__":
    main()
