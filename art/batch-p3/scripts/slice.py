import json, os
import numpy as np
from PIL import Image
from scipy import ndimage

BASE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(BASE, "out", "test1", "raw")
SPR = os.path.join(BASE, "out", "test1", "sprites")
POSES = {
    "1": ["stand_front", "stand_side_left", "stand_back", "walk_front_a", "walk_front_b"],
    "2": ["walk_left_a", "walk_left_b", "walk_back_a", "walk_back_b", "wave_front"],
    "3": ["sit_type_side_a", "sit_type_side_b", "sit_front", "think", "present_paper"],
}
SHEETS = [(f"{s}{k}", "full" if s == "F" else "chibi", POSES[k]) for s in "FC" for k in "123"]
SHEETS += [("S_full", "full", ["single_stand_front"]), ("S_chibi", "chibi", ["single_stand_front"])]
FURN = ["desk", "chair", "bookshelf", "plant"]


def clean_alpha(im):
    a = np.array(im.convert("RGBA"))
    al = a[..., 3].astype(np.int32)
    al = np.where(al < 16, 0, al)
    al = np.where(al >= 240, 255, al)
    a[..., 3] = al.astype(np.uint8)
    return a


def bbox(m):
    ys, xs = np.nonzero(m)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def feet_x(m):
    ys, xs = np.nonzero(m)
    y1 = ys.max()
    band = ys >= y1 - max(4, int(0.03 * (y1 - ys.min())))
    return int(np.median(xs[band]))


splits = []


def split(a, n):
    mask = a[..., 3] >= 48
    lab, k = ndimage.label(ndimage.binary_dilation(mask, iterations=2), structure=np.ones((3, 3)))
    lab = lab * mask
    areas = ndimage.sum(mask, lab, range(1, k + 1))
    order = np.argsort(areas)[::-1]
    big = [i + 1 for i in order if areas[i] > 0.15 * areas[order[0]]]
    rest = [i + 1 for i in order if i + 1 not in big]
    parts = [lab == b for b in big]
    widths = sorted(bbox(p)[2] - bbox(p)[0] for p in parts)
    while len(parts) < n:
        ws = [bbox(p)[2] - bbox(p)[0] for p in parts]
        med = widths[0] if len(parts) == 1 else sorted(ws)[len(ws) // 2 - (1 if len(ws) % 2 == 0 else 0)]
        j = int(np.argmax(ws))
        p = parts.pop(j)
        x0, _, x1, _ = bbox(p)
        kk = min(n - len(parts), max(2, round((x1 - x0) / med)))
        proj = p.sum(axis=0)
        cuts = []
        for i in range(1, kk):
            c = x0 + (x1 - x0) * i // kk
            lo, hi = max(x0 + 1, c - int(0.3 * med)), min(x1 - 1, c + int(0.3 * med))
            cuts.append(lo + int(np.argmin(proj[lo:hi])))
        edges = [x0] + cuts + [x1]
        for a0, a1 in zip(edges, edges[1:]):
            q = np.zeros_like(p)
            q[:, a0:a1] = p[:, a0:a1]
            parts.append(q)
        splits.append(len(cuts))
    figs = list(range(len(parts)))
    groups = dict(zip(figs, parts))
    boxes = {f: bbox(groups[f]) for f in figs}
    dropped = 0
    for i in rest:
        part = lab == i
        x0, y0, x1, y1 = bbox(part)
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2

        def dist(b):
            dx = max(b[0] - cx, 0, cx - b[2])
            dy = max(b[1] - cy, 0, cy - b[3])
            return (dx * dx + dy * dy) ** 0.5
        best = min(figs, key=lambda f: dist(boxes[f]))
        if dist(boxes[best]) > 60:
            dropped += 1
            continue
        groups[best] |= part
    items = [(bbox(g), g) for g in groups.values()]
    if len(items) != n:
        raise SystemExit(f"expected {n} figures, found {len(items)}")
    hs = np.median([b[3] - b[1] for b, _ in items])
    items.sort(key=lambda t: (round(((t[0][1] + t[0][3]) / 2) / hs), t[0][0]))
    return items, int(k), dropped


def main():
    manifest = {"sprites": [], "furniture": [], "notes": []}
    for sid, style, names in SHEETS:
        a = clean_alpha(Image.open(os.path.join(RAW, sid + ".png")))
        items, k, dropped = split(a, len(names))
        if splits:
            manifest["notes"].append(f"{sid}: {sum(splits)} touching figures split by column cut")
            splits.clear()
        if dropped:
            manifest["notes"].append(f"{sid}: dropped {dropped} stray specks")
        tallest = max(b[3] - b[1] for b, _ in items)
        os.makedirs(os.path.join(SPR, style), exist_ok=True)
        for (b, g), name in zip(items, names):
            x0, y0, x1, y1 = b
            x0, y0 = max(0, x0 - 2), max(0, y0 - 2)
            x1, y1 = min(a.shape[1], x1 + 2), min(a.shape[0], y1 + 2)
            crop = a[y0:y1, x0:x1].copy()
            crop[..., 3] = np.where(g[y0:y1, x0:x1] | ndimage.binary_dilation(g, iterations=2)[y0:y1, x0:x1],
                                    crop[..., 3], 0)
            fn = f"{style}/{name}.png"
            Image.fromarray(crop).save(os.path.join(SPR, fn), optimize=True)
            manifest["sprites"].append({"file": "sprites/" + fn, "pose": name, "style": style, "sheet": sid,
                                        "width": x1 - x0, "height": y1 - y0, "feet_x": feet_x(crop[..., 3] >= 48),
                                        "sheet_tallest_px": int(tallest)})
    os.makedirs(os.path.join(SPR, "furniture"), exist_ok=True)
    for f in FURN:
        a = clean_alpha(Image.open(os.path.join(RAW, f"furn_{f}.png")))
        items, _, _ = split(a, 1)
        m = a[..., 3] >= 48
        x0, y0, x1, y1 = bbox(m)
        crop = a[max(0, y0 - 2):y1 + 2, max(0, x0 - 2):x1 + 2]
        fn = f"furniture/{f}.png"
        Image.fromarray(crop).save(os.path.join(SPR, fn), optimize=True)
        manifest["furniture"].append({"file": "sprites/" + fn, "name": f, "width": crop.shape[1],
                                      "height": crop.shape[0], "feet_x": crop.shape[1] // 2})
    json.dump(manifest, open(os.path.join(BASE, "out", "test1", "manifest.json"), "w"), indent=1)
    for s in manifest["sprites"]:
        print(s["sheet"], s["pose"], s["width"], s["height"], s["feet_x"])
    print(manifest["notes"])


if __name__ == "__main__":
    main()
