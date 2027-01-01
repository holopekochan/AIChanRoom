"""Pack P12 into lossless dance pages. Only the regular Chibi dance loads eagerly."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image

from jobs import BATCH, CHARS, actions

GAP = 4
LIMIT = 2048


def pack_page(style, pose, entry, atlas, stage):
    """Render all eight registered tiles, preserving the per-frame lift in the pixels."""
    page = f"{style}_redraw_{pose}.webp"
    if len(entry["frames"]) != 8 or entry["fps"] != 8:
        raise ValueError(f"{page} requires eight frames at 8 FPS")
    index = 0
    if pose == "dance":
        keys = [f"l:dance:{i}" for i in range(8)]
        if style != "chibi" or atlas["poses"][pose]["frames"] != keys:
            raise ValueError(f"Unexpected dance overlay for {page}")
        if page not in atlas["pages"]:
            atlas["pages"].append(page)
        index = atlas["pages"].index(page)
    elif (pose not in ("dance_hop", "dance_spin") or pose in atlas["poses"]
          or page in atlas["pages"]):
        raise ValueError(f"Expected an on-demand dance for {page}")

    w, h = entry["width"], entry["height"]
    ax, ay = entry["feet_x"], entry["floor_y"]
    # Prefer complete rows, especially for wide spins that cannot fit one row.
    cols = next((n for n in (8, 4, 2, 1) if GAP + n * (w + GAP) <= LIMIT), None)
    if not cols or GAP + (8 // cols) * (h + GAP) > LIMIT:
        raise ValueError(f"{page} exceeds {LIMIT}px")
    size = GAP + cols * (w + GAP), GAP + (8 // cols) * (h + GAP)
    canvas = Image.new("RGBA", size)
    rects = []
    for i, path in enumerate(entry["frames"]):
        x = GAP + (i % cols) * (w + GAP)
        y = GAP + (i // cols) * (h + GAP)
        with Image.open(BATCH / path) as tile:
            if tile.size != (w, h) or tile.mode != "RGBA":
                raise ValueError(f"Expected {w}×{h} RGBA tile at {path}")
            canvas.paste(tile, (x, y))
        rects.append([index, x, y, w, h, ax, ay, None, None, None])
    canvas.save(stage / page, lossless=True)
    if pose == "dance":
        atlas["frames"].update(zip(keys, rects, strict=True))
        atlas["poses"][pose]["fps"] = 8
    else:
        atlas.setdefault("lazyPoses", {})[pose] = dict(page=page, fps=8, frames=rects)


def main(pilot):
    data = json.loads((BATCH / "manifest_p12.json").read_text())["characters"]
    # Stage everything before replacing any game files. Publish pages before JSON.
    with TemporaryDirectory(dir=CHARS) as tmp:
        root = Path(tmp)
        atlases = {}
        for char, style, pose in actions():
            if pilot and char != "doubao":
                continue
            index = Path(char) / f"{style}.json"
            if index not in atlases:
                atlases[index] = json.loads((CHARS / index).read_text())
                (root / char).mkdir(exist_ok=True)
            entry = data[char][style]["loops"][pose]
            pack_page(style, pose, entry, atlases[index], root / char)
        for index, atlas in atlases.items():
            (root / index).write_text(json.dumps(atlas, separators=(",", ":")))
        pages = list(root.glob("*/*.webp"))
        if len(pages) != (5 if pilot else 55):
            raise ValueError(f"Incomplete batch of {len(pages)} pages")
        for page in pages:
            page.replace(CHARS / page.relative_to(root))
        for index in atlases:
            (root / index).replace(CHARS / index)
        print(f"Packed {len(pages)} dance pages across {len(atlases)} atlases")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pilot", action="store_true", help="Pack Doubao only")
    main(parser.parse_args().pilot)
