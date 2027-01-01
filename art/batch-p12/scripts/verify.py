"""Verify P12 pages, floor anchors and playback, then check scope against the branch base."""
import argparse
import json
import subprocess

import numpy as np
from PIL import Image, ImageSequence

from build import SHOE_ADJUST
from jobs import BATCH, CHARS, actions, raw

BASE = "fc342b8"


def check_sources(char, style, pose):
    for strip in "ab":
        path = raw(char, style, pose, strip)
        with Image.open(path) as src:
            assert src.format == "PNG" and src.mode == "RGBA" and src.size == (1536, 1024), path
            low, high = src.getchannel("A").getextrema()
            assert low == 0 and high >= 240, path
    path = BATCH / "review" / f"{char}_{style}_{pose}.gif"
    with Image.open(path) as gif:
        assert gif.n_frames == 8 and gif.info["loop"] == 0, path
        elapsed = 0
        for i, im in enumerate(ImageSequence.Iterator(gif), 1):
            assert im.convert("RGB").getpixel((0, 0)) == (10, 10, 14), path
            elapsed += im.info["duration"]
            # GIF delays round to centiseconds. The whole cycle must last 1 s.
            assert abs(elapsed - i * 125) <= 5, path


def check_page(path, entry, frames, page_id, corrections):
    assert len(frames) == len(entry["frames"]) == len(entry["offsets"]) == 8, path
    assert len(set(entry["frames"])) == 8 and entry["fps"] == 8, path
    with path.open("rb") as f:
        assert f.read(16)[12:] == b"VP8L", path
    with Image.open(path) as image:
        assert max(image.size) <= 2048 and image.mode == "RGBA", path
        pixels = np.asarray(image)
    used = np.zeros(pixels.shape[:2], dtype=bool)
    distinct = set()
    for rect, name, lift, dx in zip(frames, entry["frames"], entry["offsets"], corrections, strict=True):
        page, x, y, w, h, ax, ay, *extra = rect
        assert page == page_id and extra == [None] * 3, name
        assert (w, h, ax, ay) == (entry["width"], entry["height"], entry["feet_x"], entry["floor_y"]), name
        assert 0 < ax < w and 0 < ay <= h, name
        assert 0 <= x < x + w <= pixels.shape[1] and 0 <= y < y + h <= pixels.shape[0], name
        region = np.s_[y:y+h, x:x+w]
        assert not used[region].any(), name
        used[region] = True
        tile = pixels[region]
        with Image.open(BATCH / name) as src:
            assert src.mode == "RGBA" and src.size == (w, h), name
            expected = np.asarray(src)
        alpha = tile[..., 3]
        visible = alpha > 0
        assert alpha.min() == 0 and alpha.max() >= 240 and alpha[visible].min() >= 12, name
        # Catch sheets with a translucent wash extending beyond the sprite.
        assert np.mean(alpha[visible] < 230) < .20, name
        assert np.array_equal(alpha, expected[..., 3]), name
        assert np.array_equal(tile[visible], expected[visible]), name
        distinct.add(tile.tobytes())
        # Measure the bottom of each silhouette separately from the atlas anchor.
        # Ignore only the soft antialiased fringe when checking solid contact.
        assert isinstance(lift, int) and lift >= 0, name
        floor = ay - lift
        assert np.flatnonzero(visible.any(axis=1))[-1] + 1 == floor, name
        solid = np.flatnonzero((alpha >= 128).any(axis=1))
        assert 0 <= floor - solid[-1] - 1 <= 4, name
        top = np.flatnonzero(visible.any(axis=1))[0]
        band = round((floor-top)*.035)
        xs = np.nonzero(alpha[floor-band:floor] >= 128)[1]
        assert abs(np.mean(np.percentile(xs,[1,99])) + dx - ax) <= 1, name
    assert len(distinct) == 8 and not pixels[..., 3][~used].any(), path


def check_atlas(char, style, loops, poses):
    folder = CHARS / char
    index = folder / f"{style}.json"
    atlas = json.loads(index.read_text())
    old = json.loads(subprocess.check_output(
        ["git", "show", f"{BASE}:public/assets/chars/{char}/{index.name}"], cwd=BATCH))
    ref_height = 400 if style == "full" else old["stand"]
    if char == "ernie":
        ref_height = old["frames"]["s:stand_front"][4]
    for pose in poses:
        entry = loops[pose]
        assert entry["stand_ref_px"] == ref_height, (char, style, pose)
        if char == "ernie" or pose != "dance_hop":
            assert not any(entry["offsets"]), (char, style, pose)
        filename = f"{style}_redraw_{pose}.webp"
        if pose == "dance":
            assert style == "chibi" and atlas["pages"] == old["pages"] + [filename], index
            keys = [f"l:dance:{i}" for i in range(8)]
            assert atlas["poses"][pose] == dict(frames=keys, fps=8), index
            page_id = len(old["pages"])
            frames = [atlas["frames"][key] for key in keys]
            atlas["pages"].pop()
            for key in keys:
                atlas["frames"][key] = old["frames"][key]
        else:
            lazy = atlas["lazyPoses"].pop(pose)
            assert lazy["page"] == filename and lazy["fps"] == 8, index
            assert filename not in atlas["pages"] and pose not in atlas["poses"], index
            page_id, frames = 0, lazy["frames"]
        check_sources(char, style, pose)
        if pose == "dance_hop" and char != "ernie":
            lift = round(ref_height * .035)
            assert entry["offsets"] == [0,lift,0,0]*2
        check_page(folder / filename, entry, frames, page_id,
                   SHOE_ADJUST.get((char,style,pose), (0,)*8))
    # Undo just the expected overlays in memory. This also compares gifts,
    # alternate faces, original page order, scales and all unrelated poses.
    if "lazyPoses" not in old and not atlas["lazyPoses"]:
        del atlas["lazyPoses"]
    assert atlas == old, f"Unrelated change in {index}"


def main(pilot):
    if not __debug__:
        raise RuntimeError("Run verification without Python optimization")
    data = json.loads((BATCH / "manifest_p12.json").read_text())["characters"]
    groups = {}
    for char, style, pose in actions():
        if not pilot or char == "doubao":
            groups.setdefault((char, style), []).append(pose)
    count = sum(map(len, groups.values()))
    assert count == (5 if pilot else 55)
    for (char, style), poses in groups.items():
        check_atlas(char, style, data[char][style]["loops"], poses)
    print(f"Verified {count * 8} frames, {count} pages, GIFs and unchanged unrelated atlas records")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pilot", action="store_true", help="Check Doubao only")
    main(parser.parse_args().pilot)
