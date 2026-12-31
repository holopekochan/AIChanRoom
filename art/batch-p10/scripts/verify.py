"""Verify packed frames against P10 and unrelated atlas records against develop."""
import json
import subprocess

import numpy as np
from PIL import Image
from pack import BATCH, CHARS, COUNTS
from jobs import SEATED, jobs


def check(char, full):
    folder = CHARS / char
    atlas = json.loads((folder / "full.json").read_text())
    old = json.loads(subprocess.check_output(
        ["git", "show", f"develop:public/assets/chars/{char}/full.json"], cwd=BATCH))
    actions = {**full["loops"], **full["sprites"]}
    assert atlas["pages"][:len(old["pages"])] == old["pages"]
    assert len(atlas["pages"]) == len(set(atlas["pages"]))
    for k, v in old.items():
        if k not in ("pages", "frames", "poses", "poseScale"):
            assert atlas[k] == v
    for name, pose in old["poses"].items():
        if name not in actions:
            assert atlas["poses"][name] == pose
            for key in pose["frames"]:
                assert atlas["frames"][key] == old["frames"][key], (char, key)
    assert atlas.get("poseScale", {}) == {k: v for k, v in old.get("poseScale", {}).items() if k not in actions}
    n = 0
    for action, entry in actions.items():
        paths = [entry["file"]] if "file" in entry else entry["frames"]
        keys = atlas["poses"][action]["frames"]
        assert len(paths) == len(keys) and len(keys) in COUNTS[action]
        with Image.open(folder / f"full_redraw_{action}.webp") as page:
            for key, path in zip(keys, paths):
                p, x, y, w, h, ax, ay, *_ = atlas["frames"][key]
                assert atlas["pages"][p] == f"full_redraw_{action}.webp"
                assert (ax, ay) == (entry["feet_x"], h)
                assert x+w <= page.width and y+h <= page.height
                crop = np.array(page.crop((x, y, x+w, y+h)))
                with Image.open(BATCH / path) as src:
                    pixels = np.array(src)
                visible = pixels[..., 3] > 0
                assert np.array_equal(crop[..., 3], pixels[..., 3])
                assert np.array_equal(crop[visible], pixels[visible])
                assert pixels[..., 3][visible].min() >= 12
                if char != "ernie" and action.removeprefix("face2_") in SEATED:
                    r, g, b, alpha = pixels[h//2:].astype(int).transpose(2, 0, 1)
                    assert not ((np.minimum(r, b)-g > 150) & (alpha > 30)).any(), path
                n += 1
    return n


if __name__ == "__main__":
    data = json.loads((BATCH / "manifest_p10.json").read_text())
    for job in jobs():
        full = data["characters"][job["char"]]["full"]
        entry = {**full["sprites"], **full["loops"]}[job["action"]]
        files = entry.get("frames", [entry.get("file")])
        assert all(f"sprites/{job['char']}/full/{name}.png" in files for name in job["names"])
    print(sum(check(c, d["full"]) for c, d in data["characters"].items()), "frames verified")
