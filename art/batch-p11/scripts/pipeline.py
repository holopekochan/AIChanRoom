"""Slice P11 sheets, write anchored frames, and render the black review loops."""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from jobs import ART, BATCH, CHARS, actions, raw

sys.path.append(str(ART / "batch-p10/scripts"))
from slice_sheet import slice_sheet

MANIFEST = BATCH / "manifest_p11.json"
BG = "#0A0A0E"


def render(char, pose, images, fps):
    folder = CHARS / char
    atlas = json.loads((folder / "full.json").read_text())
    pg, x, y, w, h, *_ = atlas["frames"]["s:stand_front"]
    with Image.open(folder / atlas["pages"][pg]) as page:
        stand = page.crop((x, y, x+w, y+h))
    cell = max(im.width for im in [stand, *images]) + 14
    height = max(im.height for im in [stand, *images]) + 24
    review = BATCH / "review"
    review.mkdir(exist_ok=True)
    sheet = Image.new("RGB", (cell * 7, height), BG)
    draw = ImageDraw.Draw(sheet)
    for y, colour in [(height-10-h, "#ec4c53"), (height-10, "#4885fd")]:
        draw.line((0,y,sheet.width,y), fill=colour)
    frames = []
    for n, im in enumerate([stand, *images]):
        pos = ((cell-im.width)//2, height-10-im.height)
        sheet.paste(im, (pos[0]+cell*n, pos[1]), im)
        if n:
            frame = Image.new("RGB", (cell, height), BG)
            frame.paste(im, pos, im)
            frames.append(frame)
    sheet.save(review / f"{char}_{pose}.png")
    times = [round(i*100/fps) for i in range(7)]
    durations = [(b-a)*10 for a,b in zip(times, times[1:])]
    indexed = []
    for frame in frames:
        pal = frame.quantize(256)
        colors = pal.getpalette()
        idx = pal.getpixel((0,0))*3
        colors[idx:idx+3] = [10,10,14]
        pal.putpalette(colors)
        indexed.append(pal)
    indexed[0].save(review / f"{char}_{pose}.gif", save_all=True, append_images=indexed[1:],
                    loop=0, duration=durations, optimize=False)


def trim_haze(image):
    # Faint ground shadows can extend well below the shoes. Keep antialiasing
    # around the solid silhouette without using the shadow as the floor.
    x, y, r, b = image.getchannel("A").point(lambda a: 255 if a >= 128 else 0).getbbox()
    if max(x, y, image.width-r, image.height-b) > 10:
        return image.crop((max(0,x-3),max(0,y-3),min(image.width,r+3),min(image.height,b+3)))
    return image


def build(char, pose):
    target = 286 if char == "ernie" else 400
    frames, anchors = [], []
    for strip in "ab":
        path = raw(char, pose, strip)
        with Image.open(path) as src:
            if src.size != (1536,1024):
                raise ValueError(path)
        ref, images, _ = slice_sheet(path, 4)
        ref = trim_haze(ref)
        for image in map(trim_haze, images):
            scale = target / ref.height
            if char == "ernie":
                # Keep the seated silhouette exactly 286 px despite small
                # variations in the height of the hair above the chair.
                if abs(image.height * scale - target) > 10:
                    raise ValueError(f"{path}: chair scale drift")
                scale = target / image.height
            im = image.resize(tuple(round(d*scale) for d in image.size), Image.Resampling.LANCZOS)
            im.putalpha(im.getchannel("A").point(lambda a: 0 if a < 12 else a))
            im = im.crop(im.getchannel("A").getbbox())
            mask = np.array(im.getchannel("A")) >= 128
            x = np.nonzero(mask[-round(im.height*.06):])[1]
            if not x.size:
                raise ValueError(f"{path}: no opaque foot or wheel at floor")
            anchors.append(round(float(np.mean(np.percentile(x, [1,99])))))
            frames.append(im)
    radius = max(max(x, im.width-x) for im,x in zip(frames, anchors))
    height = max(im.height for im in frames)
    paths, aligned = [], []
    for i,(im,x) in enumerate(zip(frames,anchors),1):
        tile = Image.new("RGBA", (2*radius, height))
        tile.paste(im, (radius-x, height-im.height))
        path = BATCH / f"sprites/{char}/full/{pose}_{i}.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        tile.save(path)
        paths.append(path.relative_to(BATCH).as_posix())
        aligned.append(tile)
    fps = 6 if pose == "petted" else 8
    render(char, pose, aligned, fps)
    return dict(frames=paths, width=2*radius, height=height, feet_x=radius, floor_y=height,
                stand_ref_px=target, fps=fps)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pilot", action="store_true")
    parser.add_argument("--char")
    parser.add_argument("--pose")
    parser.add_argument("--ready", action="store_true", help="Build only complete, changed pairs")
    args = parser.parse_args()
    data = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {"characters": {}}
    for i,(char,pose) in enumerate(actions()):
        if (args.pilot and i>=6) or args.char not in (None,char) or args.pose not in (None,pose):
            continue
        if args.ready:
            files = [raw(char,pose,s) for s in "ab"]
            gif = BATCH / f"review/{char}_{pose}.gif"
            if not all(p.exists() for p in files) or (gif.exists() and all(p.stat().st_mtime < gif.stat().st_mtime for p in files)):
                continue
        try:
            entry = build(char,pose)
        except (ValueError, OSError) as exc:
            if not args.ready:
                raise
            print(char, pose, exc, file=sys.stderr)
            continue
        full = data["characters"].setdefault(char, {"full":{"sprites":{}, "loops":{}}})["full"]
        full["loops"][pose] = entry
        MANIFEST.write_text(json.dumps(data, indent=1)+"\n")
        print(char, pose, entry["width"], entry["height"])
