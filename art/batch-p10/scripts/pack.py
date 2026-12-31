"""Overlay normalized Tall actions on existing atlases, preserving unrelated pages."""

import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image


BATCH = Path(__file__).resolve().parents[1]
CHARS = BATCH.parents[1] / "public/assets/chars"
COUNTS = {
    "dance": (8,), "face2_dance": (6,), "eat": (6,), "gift": (6,), "petted": (6,),
    "read": (4, 5, 6), "sit_relax": (1,), "type_front": (4,), "face2_type_front": (4,),
    "whiteboard": (3, 6), "water": (3, 6),
}


def make_page(batch, char, action, entry, atlas):
    """Build one lossless page and update only this action's runtime records."""
    files = [entry["file"]] if action == "sit_relax" else entry["frames"]
    if len(files) not in COUNTS[action]:
        raise ValueError(f"{char}/{action}: unexpected frame count {len(files)}")
    # The atlas 'stand' value includes face-size corrections. The actual stand
    # sprite is 400px (286 for ERNIE), so never scale these frames again.
    if entry["stand_ref_px"] != (286 if char == "ernie" else 400):
        raise ValueError(f"{char}/{action}: frames must already be normalized")

    filename = f"full_redraw_{action}.webp"
    pages = atlas["pages"]
    if filename not in pages:
        pages.append(filename)
    page = pages.index(filename)
    old = atlas["poses"].get(action, {})
    for key in old.get("frames", []):
        del atlas["frames"][key]
    atlas.get("poseScale", {}).pop(action, None)

    images = []
    names = []
    x = y = 4
    width = height = 0
    for i, path in enumerate(files):
        with Image.open(batch / path) as src:
            low, high = src.getchannel("A").getextrema() if src.mode == "RGBA" else (0, 0)
            if low != 0 or high < 240:
                raise ValueError(f"{path}: expected transparent RGBA sprite")
            image = src.copy()
        w, h = image.size
        if x + w + 4 > 2048:
            x, y = 4, height
        width = max(width, x + w + 4)
        height = max(height, y + h + 4)
        if max(width, height) > 2048:
            raise ValueError(f"{char}/{action}: page exceeds 2048px")

        def coord(field, default=None):
            value = entry.get(field, default)
            return value[i] if isinstance(value, list) else value

        ax = coord("feet_x", w / 2)
        ay = coord("floor_y", h)
        hand = coord("hand_x")
        name = f"s:{action}" if len(files) == 1 else f"l:{action}:{i}"
        atlas["frames"][name] = [
            page, x, y, w, h, ax, ay, coord("seat_h"), coord("hand_h"),
            hand - ax if hand is not None else None,
        ]
        names.append(name)
        images.append((image, (x, y)))
        x += w + 4

    atlas["poses"][action] = {"frames": names, "fps": entry.get("fps", old.get("fps", 1))}
    canvas = Image.new("RGBA", (width, height))
    for image, xy in images:
        canvas.paste(image, xy)
    return filename, canvas


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--batch", type=Path, default=BATCH)
    parser.add_argument("--chars", type=Path, default=CHARS)
    parser.add_argument("--char")
    parser.add_argument("--action", choices=COUNTS)
    args = parser.parse_args()
    characters = json.loads((args.batch / "manifest_p10.json").read_text())["characters"]
    # Validate and encode the entire selection before replacing any game files.
    with TemporaryDirectory(dir=args.chars) as temp:
        outputs = []
        for char, data in characters.items():
            if args.char and char != args.char:
                continue
            full = data["full"]
            actions = {**full.get("sprites", {}), **full.get("loops", {})}
            if args.action:
                actions = {k: v for k, v in actions.items() if k == args.action}
            if not actions:
                continue
            target = args.chars / char / "full.json"
            atlas = json.loads(target.read_text())
            stage = Path(temp) / char
            stage.mkdir()
            for action, entry in actions.items():
                filename, canvas = make_page(args.batch, char, action, entry, atlas)
                canvas.save(stage / filename, lossless=True)
                outputs.append((stage / filename, target.parent / filename))
            index = stage / "full.json"
            index.write_text(json.dumps(atlas, separators=(",", ":")))
            outputs.append((index, target))
        if not outputs:
            parser.error("no matching Tall actions in the manifest")
        for staged, dest in outputs:
            staged.replace(dest)
            print(dest)


if __name__ == "__main__":
    main()
