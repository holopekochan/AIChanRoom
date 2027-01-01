"""Calibrate transparent strips against their own reference and register each dance."""
import argparse
import json
import sys

import numpy as np
from PIL import Image

from jobs import ART, BATCH, CHARS, actions, raw

sys.path.append(str(ART / "batch-p10/scripts"))
from slice_sheet import slice_sheet

MANIFEST = BATCH / "manifest_p12.json"
REVIEW = BATCH / "review"
BG = (10, 10, 14)


# GPT's skirt reaches the floor. These are the measured horizontal distances
# from the silhouette midpoint to the midpoint of the two shoes in each tile.
SHOE_ADJUST = {
    ("gpt", "full", "dance_hop"): (-9, -25, -5, -4, 12, 0, -4, -6),
    ("gpt", "full", "dance_spin"): (-35, 0, 0, 0, -46, -43, -22, -35),
    ("gpt", "chibi", "dance"): (9, 3, 3, -3, 8, 0, 2, 0),
    ("gpt", "chibi", "dance_hop"): (-10, 0, 7, 10, 6, 0, -3, 2),
}


def save_gif(path, frames):
    # Share a palette to avoid flicker. GIF delay units are centiseconds.
    w, h = frames[0].size
    samples = Image.new("RGB", (w, h * len(frames)), BG)
    for i, frame in enumerate(frames):
        samples.paste(frame, (0, i*h))
    pal = samples.quantize(256)
    indexed = []
    for frame in frames:
        im = frame.quantize(palette=pal, dither=Image.Dither.NONE)
        off = 3 * im.getpixel((0, 0))
        colors = im.getpalette()
        colors[off:off+3] = BG
        im.putpalette(colors)
        indexed.append(im)
    indexed[0].save(path, save_all=True, append_images=indexed[1:], duration=[130,120]*4,
                    loop=0, optimize=False)


def clean(im):
    # Remove stray faint haze beyond the antialiased outline.
    a = im.getchannel("A")
    x, y, r, b = a.point(lambda n: 255 if n >= 128 else 0).getbbox()
    return im.crop((max(0,x-3),max(0,y-3),min(im.width,r+3),min(im.height,b+3)))


def midpoint(im):
    a = np.asarray(im.getchannel("A"))
    xs = np.nonzero(a[-round(im.height*.035):] >= 128)[1]
    return round(float(np.mean(np.percentile(xs, (1,99)))))


def build(c, style, pose):
    atlas = json.loads((CHARS/c/f"{style}.json").read_text())
    target = 400 if style == "full" else atlas["stand"]
    if c == "ernie":
        target = atlas["frames"]["s:stand_front"][4]
    frames, anchors = [], []
    for strip in "ab":
        path = raw(c,style,pose,strip)
        with Image.open(path) as src:
            if src.size != (1536,1024):
                raise ValueError(f"{path}: wrong size {src.size}")
        ref, images, _ = slice_sheet(path, 5)
        scale = target / clean(ref).height
        for src in images:
            src = clean(src)
            im = src.resize(tuple(round(d*scale) for d in src.size), Image.Resampling.LANCZOS)
            im.putalpha(im.getchannel("A").point(lambda n: n if n>=12 else 0))
            im = im.crop(im.getchannel("A").getbbox())
            anchors.append(midpoint(im))
            frames.append(im)
    correction = SHOE_ADJUST.get((c,style,pose), (0,)*8)
    anchors = [x + dx for x,dx in zip(anchors,correction,strict=True)]
    offsets = [0]*8
    if pose == "dance_hop" and c != "ernie":
        offsets[1] = offsets[5] = round(target*.035)
    radius = max(max(x, im.width-x) for x,im in zip(anchors,frames))
    height = max(im.height+lift for im,lift in zip(frames,offsets))
    paths, review = [], []
    for i,(im,x,lift) in enumerate(zip(frames,anchors,offsets),1):
        tile = Image.new("RGBA", (2*radius,height))
        tile.paste(im,(radius-x,height-lift-im.height))
        out = BATCH/f"sprites/{c}/{style}/{pose}_{i}.png"
        out.parent.mkdir(exist_ok=True,parents=True)
        tile.save(out)
        paths.append(out.relative_to(BATCH).as_posix())
        bg = Image.new("RGB",(tile.width+16,tile.height+20),BG)
        bg.paste(tile,(8,10),tile)
        review.append(bg)
    REVIEW.mkdir(exist_ok=True)
    stem = REVIEW/f"{c}_{style}_{pose}"
    sheet = Image.new("RGB",(bg.width*8,bg.height),BG)
    for i,frame in enumerate(review):
        sheet.paste(frame,(i*bg.width,0))
    sheet.save(stem.with_suffix(".png"))
    save_gif(stem.with_suffix(".gif"),review)
    return dict(frames=paths,width=2*radius,height=height,feet_x=radius,floor_y=height,
                offsets=offsets,stand_ref_px=target,fps=8)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--pilot", action="store_true")
    p.add_argument("--ready", action="store_true")
    p.add_argument("--char")
    args = p.parse_args()
    data = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {"characters":{}}
    for c,s,a in actions():
        if (args.pilot and c != "doubao") or args.char not in (None,c):
            continue
        if args.ready:
            files = [raw(c,s,a,t) for t in "ab"]
            gif = REVIEW/f"{c}_{s}_{a}.gif"
            if not all(f.exists() for f in files) or (gif.exists() and all(
                    f.stat().st_mtime < gif.stat().st_mtime for f in files)):
                continue
        try:
            entry = build(c,s,a)
        except (OSError,ValueError) as exc:
            if not args.ready:
                raise
            print(c,s,a,exc,file=sys.stderr)
            continue
        style = data["characters"].setdefault(c,{}).setdefault(s,{"loops":{}})
        style["loops"][a] = entry
        print(c,s,a,entry["width"],entry["height"])
        MANIFEST.write_text(json.dumps(data,indent=1)+"\n")
