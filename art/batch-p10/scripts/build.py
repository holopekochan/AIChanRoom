"""Calibrate complete native-alpha strips, register frames and make review sheets."""
import argparse
import json
import subprocess
from io import BytesIO
from functools import lru_cache
from collections import defaultdict
from statistics import median

import numpy as np
from PIL import Image, ImageDraw

from jobs import jobs, SEATED
from pack import BATCH
from slice_sheet import slice_sheet


def raw(job):
    suffix = "_" + job["strip"] if job["strip"] else ""
    return BATCH / "raw" / job["char"] / f"{job['char']}_t_{job['action']}{suffix}.png"


def normalized(frame, scale, keyed):
    size = tuple(round(d * scale) for d in frame.size)
    im = frame.resize(size, Image.Resampling.LANCZOS)
    if keyed:
        # Lanczos can restore a saturated magenta pixel at a seat edge.
        rgba = np.array(im)
        lower = rgba[im.height//2:]
        r, g, b, alpha = lower.transpose(2, 0, 1)
        alpha[np.minimum(r, b).astype(int) - g > 150] = 0
        im = Image.fromarray(rgba)
    im.putalpha(im.getchannel("A").point(lambda a: a if a >= 12 else 0))
    return im.crop(im.getchannel("A").getbbox())


def dance_center(im, band=.06):
    # A median can jump across the gap between shoes when one knee bends.
    # Use both edges of the planted stance and ignore isolated alpha specks.
    mask = np.asarray(im.getchannel("A")) >= 128
    x = np.nonzero(mask[-round(im.height * band):])[1]
    return round(float(np.mean(np.percentile(x, [1, 99]))))


def center(im, head=False):
    mask = np.asarray(im.getchannel("A")) >= 128
    region = mask[:round(im.height * .22)] if head else mask[round(im.height * .85):]
    return round(float(np.median(np.nonzero(region)[1])))


@lru_cache(maxsize=8)
def baseline(char, filename):
    return subprocess.check_output(
        ["git", "show", f"develop:public/assets/chars/{char}/{filename}"], cwd=BATCH)


def previous(char, action):
    data = json.loads(baseline(char, "full.json"))
    pose = data["poses"].get(action, {})
    result = []
    for key in pose.get("frames", []):
        p, x, y, w, h, *_ = data["frames"][key]
        with Image.open(BytesIO(baseline(char, data["pages"][p]))) as page:
            result.append(page.crop((x, y, x+w, y+h)))
    return result, pose.get("fps", 1)


def compare(char, action, frames, target):
    stand = previous(char, "stand_front")[0][0]
    old, fps = previous(char, action)
    rows = [("before", old), ("redraw", frames)] if old else [("redraw", frames)]
    cell = max(i.width for i in [stand, *old, *frames]) + 16
    height = max(i.height for i in [stand, *old, *frames]) + 56
    sheet = Image.new("RGB", (cell * (1 + max(len(old), len(frames))), height * len(rows)), "#0A0A0E")
    pen = ImageDraw.Draw(sheet)
    for row, (label, images) in enumerate(rows):
        floor = (row+1)*height - 12
        for y, color in [(floor-target, "#ee4646"), (floor, "#378eff")]:
            pen.line((0, y, sheet.width, y), fill=color)
        for col, im in enumerate([stand, *images]):
            x = col * cell + (cell-im.width)//2
            sheet.paste(im, (x, floor-im.height), im)
            pen.text((col*cell+8, row*height+6), "stand_front" if not col else f"{label} {col}", fill="white")
    out = BATCH / "review" / f"{char}_{action}.png"
    out.parent.mkdir(exist_ok=True)
    sheet.resize((sheet.width*2, sheet.height*2), Image.Resampling.LANCZOS).save(out)
    return fps


def build(char, action, strips, manifest):
    target = 286 if char == "ernie" else 400
    seated = action.removeprefix("face2_") in SEATED
    frames, seats, files = [], [], []
    for job in strips:
        path = raw(job)
        with Image.open(path) as sheet:
            if sheet.size != (1536, 1024):
                raise ValueError(f"{path}: expected 1536x1024")
        ref, poses, heights = slice_sheet(
            path, 1 + len(job["names"]), seated and char != "ernie", watering=action == "water"
        )
        scale = target / ref.height
        print(path.name, ref.height, "->", target)
        frames.extend(normalized(im, scale, h is not None) for im, h in zip(poses, heights))
        seats.extend(round(h * scale) for h in heights if h is not None)
        files.extend(f"sprites/{char}/full/{name}.png" for name in job["names"])

    # Align stationary heads to one crown line and horizontal center. For
    # moving poses keep the ground fixed and register on the supporting feet.
    if action in ("dance", "face2_dance"):
        # Grok's trailing hem enters the normal shoe band during the dip.
        band = .03 if char == "grok" else .06
        anchors = [dance_center(im, band) for im in frames]
        if char == "gpt" and action == "dance":
            # The gown touches the floor. Register the shoe seams measured
            # relative to the hem midpoint in these eight normalized frames.
            offsets = (1, -15, -16, -9, 2, -16, -18, -8)
            anchors = [x + dx for x, dx in zip(anchors, offsets, strict=True)]
    else:
        anchors = [center(im, seated) for im in frames]
    radius = max(max(x, im.width-x) for x, im in zip(anchors, frames))
    height = max(im.height for im in frames)
    aligned = []
    for path, im, anchor in zip(files, frames, anchors):
        canvas = Image.new("RGBA", (2*radius, height))
        canvas.paste(im, (radius-anchor, 0 if seated else height-im.height))
        (BATCH / path).parent.mkdir(parents=True, exist_ok=True)
        canvas.save(BATCH / path)
        aligned.append(canvas)
    fps = compare(char, action, aligned, target)
    entry = dict(width=2*radius, height=height, stand_ref_px=target, feet_x=radius)
    if seats:
        entry["seat_h"] = median(h + height-im.height for im, h in zip(frames, seats))
    full = manifest["characters"].setdefault(char, {"full": {"sprites": {}, "loops": {}}})["full"]
    if len(files) == 1:
        full["sprites"][action] = dict(entry, file=files[0])
    else:
        full["loops"][action] = dict(entry, frames=files, fps=fps, floor_y=height)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--char")
    parser.add_argument("--action")
    args = parser.parse_args()
    groups = defaultdict(list)
    for job in jobs(all_views=True):
        c, a = job["char"], job["action"]
        if args.char in (None, c) and args.action in (None, a):
            groups[c, a].append(job)
    path = BATCH / "manifest_p10.json"
    manifest = json.loads(path.read_text()) if path.exists() else {"characters": {}}
    built = 0
    for (c, a), strips in groups.items():
        if any(raw(s).exists() for s in strips):
            build(c, a, strips, manifest)
            built += 1
    if not built:
        parser.error("no matching raw sheets")
    path.write_text(json.dumps(manifest, indent=1) + "\n")
