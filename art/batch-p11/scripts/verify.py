"""Check the P11 atlases, alpha, review loops and exact scope against develop."""
import argparse
import json
import subprocess

import numpy as np
from PIL import Image, ImageSequence

from jobs import BATCH, CHARS, actions, raw


def check_loop(char, pose, entry, atlas):
    eager = pose == "petted"
    file = f"full_redraw_{pose}.webp"
    if eager:
        pg = atlas["pages"].index(file)
        keys = atlas["poses"][pose]["frames"]
        assert keys == [f"l:petted:{i}" for i in range(6)]
        frames = [atlas["frames"][k] for k in keys]
        assert atlas["poses"][pose]["fps"] == entry["fps"]
    else:
        lazy = atlas["lazyPoses"][pose]
        assert file == lazy["page"] and file not in atlas["pages"]
        assert pose not in atlas["poses"] and lazy["fps"] == entry["fps"] == 8
        pg,frames = 0,lazy["frames"]
    assert len(frames) == len(entry["frames"]) == 6
    assert entry["stand_ref_px"] == (286 if char == "ernie" else 400)
    for s in "ab":
        with Image.open(raw(char,pose,s)) as src:
            assert src.size == (1536,1024) and src.mode == "RGBA"
            assert src.getchannel("A").getextrema()[0] == 0
    page = CHARS/char/file
    with page.open("rb") as f:
        assert f.read(16)[12:] == b"VP8L", page
    with Image.open(page) as image:
        assert max(image.size) <= 2048 and image.mode == "RGBA"
        distinct = set()
        used = np.zeros((image.height,image.width),bool)
        for i,(rect,path) in enumerate(zip(frames,entry["frames"]),1):
            p,x,y,w,h,ax,ay,*extra = rect
            assert p == pg and extra == [None]*3 and ax == entry["feet_x"] and ay == h
            assert (w,h) == (entry["width"],entry["height"]) and 0 < ax < w
            assert 0 <= x < x+w <= image.width and 0 <= y < y+h <= image.height
            assert not used[y:y+h,x:x+w].any()
            used[y:y+h,x:x+w] = True
            assert path == f"sprites/{char}/full/{pose}_{i}.png"
            pixels = np.array(image.crop((x,y,x+w,y+h)))
            with Image.open(BATCH/path) as src:
                expected = np.array(src)
            alpha = pixels[...,3]
            visible = alpha > 0
            rows = np.flatnonzero((alpha >= 128).any(axis=1))
            assert h-rows[-1] <= 4, path
            assert abs(rows[-1]+1-rows[0]-entry["stand_ref_px"]) <= 22, path
            if char == "ernie":
                assert h == 286, path
            distinct.add(pixels.tobytes())
            assert alpha.min()==0 and alpha.max()>=240 and alpha[visible].min()>=12
            assert np.array_equal(alpha,expected[...,3]),path
            assert np.array_equal(pixels[visible],expected[visible]),path
        assert len(distinct) == 6, page
        assert not np.any(np.array(image)[...,3][~used]), page
    with Image.open(BATCH/f"review/{char}_{pose}.gif") as gif:
        assert gif.n_frames == 6 and gif.info["loop"] == 0
        t = 0
        for frame in ImageSequence.Iterator(gif):
            assert frame.convert("RGB").getpixel((0,0)) == (10,10,14)
            t += frame.info["duration"]
        assert abs(t-6000/entry["fps"]) <= 5


def main(pilot):
    data = json.loads((BATCH/"manifest_p11.json").read_text())["characters"]
    changed = {}
    for i,(char,pose) in enumerate(actions()):
        if pilot and i>=6:
            break
        atlas = json.loads((CHARS/char/"full.json").read_text())
        check_loop(char,pose,data[char]["full"]["loops"][pose],atlas)
        changed.setdefault(char,[]).append(pose)
    for char,poses in changed.items():
        atlas = json.loads((CHARS/char/"full.json").read_text())
        old = json.loads(subprocess.check_output(
            ["git","show",f"develop:public/assets/chars/{char}/full.json"],cwd=BATCH))
        for pose in poses:
            if pose == "petted":
                for key in old["poses"][pose]["frames"]:
                    atlas["frames"][key] = old["frames"][key]
            else:
                del atlas["lazyPoses"][pose]
        if "lazyPoses" not in old and not atlas.get("lazyPoses"):
            atlas.pop("lazyPoses",None)
        assert old == atlas, f"Unexpected change in {char}"
    print(sum(map(len,changed.values()))*6,"frames verified, unrelated atlas records unchanged")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pilot",action="store_true")
    main(parser.parse_args().pilot)
