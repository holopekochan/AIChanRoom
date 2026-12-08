import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage

ROOMS = ["wood", "loft", "apartment", "study"]
SKIP = {("study", "plant")}
ROOT = sys.argv[1] if len(sys.argv) > 1 else "public/assets/furniture"


def holes(tile, h):
    rgb = tile[..., :3] / 255.0
    mx, mn = rgb.max(-1), rgb.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-6)
    white = (tile[..., 3] > 120) & (sat < 0.12) & (mx > 0.82)
    white[int(h * 0.6):] = False
    lab, n = ndimage.label(white)
    kill = np.zeros_like(white)
    for i in range(1, n + 1):
        blob = lab == i
        if blob.sum() < 25 or mx[blob].std() > 0.05:
            continue
        r, g, b = (rgb[..., c][blob].mean() for c in range(3))
        ring = ndimage.binary_dilation(blob, iterations=3) & ~blob & (tile[..., 3] > 120)
        rg, rb = rgb[..., 1][ring].mean(), rgb[..., 2][ring].mean()
        if b <= g + 0.01 and r >= g - 0.01 and rb <= rg + 0.03:
            kill |= blob
    edge = ndimage.binary_dilation(kill, iterations=1) & (sat < 0.15) & (mx > 0.75)
    return kill | edge


total = 0
for rk in ROOMS:
    meta = json.load(open(f"{ROOT}/{rk}.json"))["frames"]
    sheets = {}
    for key, v in meta.items():
        if "plant" not in key.split(":")[0] or (rk, key.split(":")[0]) in SKIP:
            continue
        a, x, y, w, h = v["f"]
        if a not in sheets:
            sheets[a] = np.array(Image.open(f"{ROOT}/{rk}_{a}.webp").convert("RGBA"))
        tile = sheets[a][y:y + h, x:x + w].astype(float)
        k = holes(tile, h)
        sheets[a][y:y + h, x:x + w, 3] = np.where(k, 0, sheets[a][y:y + h, x:x + w, 3])
        print(f"{rk} {key}: cleared {int(k.sum())} px")
        total += int(k.sum())
    for a, arr in sheets.items():
        Image.fromarray(arr).save(f"{ROOT}/{rk}_{a}.webp", lossless=True)
print("total", total)
