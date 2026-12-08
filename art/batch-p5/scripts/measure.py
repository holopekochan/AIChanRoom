import json, sys, os
import numpy as np
from PIL import Image

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser("~/claude/ai-chan-art/repo/public/assets/chars")
PAIRS = [("walk_back", "stand_back"), ("type_back", "type_front"), ("sit_type_back", "sit_type_front")]


def frames(ck, pose):
    d = json.load(open(f"{ROOT}/{ck}/chibi.json"))
    pages = {}
    out = []
    for fk in d["poses"].get(pose, {}).get("frames", []):
        p, x, y, w, h = d["frames"][fk][:5]
        if p not in pages:
            pages[p] = Image.open(f"{ROOT}/{ck}/{d['pages'][p]}").convert("RGBA")
        out.append(np.array(pages[p].crop((x, y, x + w, y + h)))[:, :, 3])
    return out


def size(a):
    ys, xs = np.where(a > 40)
    if not len(ys):
        return None
    y0, y1 = ys.min(), ys.max()
    h = y1 - y0 + 1
    top = a[y0:y0 + int(h * 0.3)] > 40
    hw = max((np.ptp(r.nonzero()[0]) + 1 if r.any() else 0) for r in top)
    return h, hw


def stats(ck, pose):
    s = [size(a) for a in frames(ck, pose)]
    s = [v for v in s if v]
    if not s:
        return None
    return float(np.mean([v[0] for v in s])), float(np.mean([v[1] for v in s]))


def report(chars):
    res = {}
    for ck in chars:
        for a, b in PAIRS:
            sa, sb = stats(ck, a), stats(ck, b)
            if not sa or not sb:
                continue
            dh, dw = sa[0] / sb[0] - 1, sa[1] / sb[1] - 1
            res[(ck, a)] = (dh, dw)
            print(f"{ck:16s} {a:14s} vs {b:14s} height {dh*100:+6.1f}%  head {dw*100:+6.1f}%  {'FAIL' if max(abs(dh),abs(dw))>0.08 else 'ok'}")
    return res


if __name__ == "__main__":
    chars = sorted(os.listdir(ROOT))
    report(chars)
