import numpy as np
from PIL import Image
import slice as sl


def load_rgba(path, lo=24):
    a = np.array(Image.open(path).convert("RGBA"))
    al = a[..., 3].astype(np.int32)
    al = np.where(al < lo, 0, al)
    al = np.where(al >= 240, 255, al)
    a[..., 3] = al.astype(np.uint8)
    return a


def key_magenta(a):
    r, g, b = (a[..., i].astype(np.int32) for i in range(3))
    m = np.minimum(r, b) - g
    box = (m > 120) & (r > 170) & (b > 170) & (a[..., 3] > 0)
    from scipy import ndimage
    near = ndimage.binary_dilation(box, iterations=5)
    part = (m > 45) & ~box & (a[..., 3] > 0) & near
    a = a.copy()
    a[..., 3] = np.where(box, 0, a[..., 3])
    f = np.clip((120 - m) / 75.0, 0, 1)
    a[..., 3] = np.where(part, (a[..., 3] * f).astype(np.uint8), a[..., 3])
    cap = np.minimum(g + 40, 255)
    a[..., 0] = np.where(part, np.minimum(r, cap), r).astype(np.uint8)
    a[..., 2] = np.where(part, np.minimum(b, cap + 20), b).astype(np.uint8)
    a[..., 3] = np.where(a[..., 3] < 24, 0, a[..., 3])
    if box.any():
        band = ndimage.binary_dilation(box, iterations=7) & ~box
        solid = a[..., 3] >= 48
        thin = solid & ~ndimage.binary_opening(solid, structure=np.ones((6, 6)))
        a[..., 3] = np.where(thin & band, 0, a[..., 3])
    return a, box


class CountError(Exception):
    pass


def split_sheet(a, n, box=None):
    try:
        items, _, _ = sl.split(a, n)
    except SystemExit as e:
        sl.splits.clear()
        raise CountError(str(e))
    note = sum(sl.splits)
    sl.splits.clear()
    out = []
    for b, g in items:
        x0, y0, x1, y1 = b
        crop = a[y0:y1, x0:x1].copy()
        crop[..., 3] = np.where(g[y0:y1, x0:x1], crop[..., 3], 0)
        seat, scx = None, None
        if box is not None:
            bx = box[y0:y1, x0:x1]
            rs = bx.sum(axis=1)
            if rs.max() > 0:
                rows = np.nonzero(rs > 0.25 * rs.max())[0]
                seat = int(crop.shape[0] - rows.min())
                cols = np.nonzero(bx.any(axis=0))[0]
                scx = int(cols.mean())
        out.append({"img": crop, "bbox": b, "seat_h": seat, "seat_cx": scx})
    return out, note


def _shift_score(ref, m, dx, dy):
    H, W = ref.shape
    ys0, ys1 = max(0, dy), min(H, m.shape[0] + dy)
    xs0, xs1 = max(0, dx), min(W, m.shape[1] + dx)
    if ys1 <= ys0 or xs1 <= xs0:
        return -1
    sub = m[ys0 - dy:ys1 - dy, xs0 - dx:xs1 - dx]
    return int((ref[ys0:ys1, xs0:xs1] & sub).sum())


def _compose(frames, offs, top_align):
    W = max(f["img"].shape[1] for f in frames) + 120
    H = max(f["img"].shape[0] for f in frames) + 120
    out = []
    for f, (dx, dy) in zip(frames, offs):
        c = np.zeros((H, W, 4), np.uint8)
        h, w = f["img"].shape[:2]
        x = 60 - dx if top_align else 60 + dx
        y = (60 - dy) if top_align else (H - 60 - h + dy)
        x = max(0, min(W - w, x))
        y = max(0, min(H - h, y))
        c[y:y + h, x:x + w] = f["img"]
        out.append((c, x, y))
    allm = np.zeros(out[0][0].shape[:2], bool)
    for c, _, _ in out:
        allm |= c[..., 3] > 0
    x0, y0, x1, y1 = sl.bbox(allm)
    frames_out = [c[y0:y1, x0:x1] for c, _, _ in out]
    pos0 = (out[0][1] - x0, out[0][2] - y0)
    return frames_out, pos0


def register_upper(frames):
    masks = [f["img"][..., 3] >= 96 for f in frames]
    r2 = masks[0][:int(masks[0].shape[0] * 0.45):2, ::2]
    offs = [(0, 0)]
    for m in masks[1:]:
        best = (-1, 0, 0)
        m2 = m[:int(m.shape[0] * 0.45):2, ::2]
        for dy in range(-12, 13):
            for dx in range(-20, 21):
                s = _shift_score(r2, m2, dx, dy)
                if s > best[0]:
                    best = (s, dx, dy)
        offs.append((best[1] * 2, best[2] * 2))
    imgs, pos0 = _compose(frames, offs, top_align=True)
    return imgs, offs, pos0


def register_walk(frames):
    rowkey = lambda f: round(f["bbox"][1] / 250)
    rows = {}
    for f in frames:
        rows.setdefault(rowkey(f), []).append(f)
    heads = []
    for f in frames:
        m = f["img"][..., 3] >= 96
        xs = np.nonzero(m[:max(1, int(m.shape[0] * 0.25))])[1]
        heads.append(xs.mean() if len(xs) else m.shape[1] / 2)
    offs = []
    for f, hx in zip(frames, heads):
        base = max(g["bbox"][3] for g in rows[rowkey(f)])
        offs.append((int(round(heads[0] - hx)), int(f["bbox"][3] - base)))
    imgs, pos0 = _compose(frames, offs, top_align=False)
    return imgs, offs, pos0


def hand_row(img, seat_h, lo_frac=0.08):
    m = img[..., 3] >= 96
    h = m.shape[0]
    upper = h - seat_h
    lo_row = int(h - seat_h - 0.65 * upper)
    hi_row = int(h - seat_h - lo_frac * upper)
    best = None
    for y in range(max(0, lo_row), max(lo_row + 1, hi_row)):
        xs = np.nonzero(m[y])[0]
        if len(xs) and (best is None or xs.min() < best[1]):
            best = (y, xs.min())
    return (int(h - best[0]), int(best[1])) if best else (None, None)


def faces_left_score(img):
    m = img[..., 3] >= 96
    h, w = m.shape
    up = m[:int(h * 0.4)]
    xs = np.nonzero(up.any(axis=0))[0]
    if not len(xs):
        return 0.0
    feet = sl.feet_x(m)
    return float(((xs.max() - feet) - (feet - xs.min())) / max(1, w))


def widest_band_top(al, frac=0.8):
    w = al.sum(axis=1)
    return int(np.argmax(w >= frac * w.max()))


def is_hazy(a):
    al_ = a[..., 3]
    edge = np.concatenate([al_[:30].ravel(), al_[-30:].ravel(), al_[:, :30].ravel(), al_[:, -30:].ravel()])
    return float(np.median(edge)) > 12 or float(np.percentile(edge, 90)) > 60


def dehaze(a):
    from scipy import ndimage
    soft = a[..., 3] < 240
    lab, n = ndimage.label(soft)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    kill = np.isin(lab, list(border))
    a = a.copy()
    a[..., 3] = np.where(kill, 0, a[..., 3])
    return a


def groups_by_gaps(a, n):
    m = a[..., 3] >= 48
    cols = m.any(axis=0)
    xs = np.nonzero(cols)[0]
    x0, x1 = xs.min(), xs.max() + 1
    gaps, run = [], None
    for x in range(x0, x1):
        if not cols[x]:
            run = [x, x] if run is None else [run[0], x]
        elif run is not None:
            gaps.append(run)
            run = None
    gaps.sort(key=lambda g: g[1] - g[0], reverse=True)
    if len(gaps) < n - 1:
        raise CountError(f"only {len(gaps) + 1} column groups, expected {n}")
    cuts = sorted((g[0] + g[1]) // 2 for g in gaps[:n - 1])
    edges = [x0] + cuts + [x1]
    out = []
    for e0, e1 in zip(edges, edges[1:]):
        sub = np.zeros_like(m)
        sub[:, e0:e1] = m[:, e0:e1]
        bx0, by0, bx1, by1 = sl.bbox(sub)
        crop = a[by0:by1, bx0:bx1].copy()
        crop[..., 3] = np.where(sub[by0:by1, bx0:bx1] | (crop[..., 3] > 0) & (np.arange(bx0, bx1)[None, :] >= e0) & (np.arange(bx0, bx1)[None, :] < e1), crop[..., 3], 0)
        out.append({"img": crop, "bbox": (bx0, by0, bx1, by1)})
    return out
