#!/usr/bin/env python3
"""Pack the GPT-drawn art branches into small, game-ready assets.

Usage: python3 tools/pack_assets.py OUT_DIR ART_ROOT [ART_ROOT ...]
Each ART_ROOT is a folder holding a manifest*.json and the files it names
(for example an unpacked art/batch-p1 folder). Later roots override earlier ones.

Output (OUT_DIR):
  chars/<id>/<style>.json + <style>_<n>.webp   texture atlases with anchors
  furniture/<room>.json + <room>_<n>.webp      furniture atlases
  rooms/<room>_<day|night>.webp                backgrounds
  portraits/<id>/<expr>.webp                   chat portraits
  title.webp, index.json                       catalogue of everything
"""
import json, os, sys, glob
import numpy as np
from PIL import Image

TARGET = {"full": 400, "chibi": 300}   # standing height in atlas pixels
FURN_MAX = 600                          # longest side of a furniture view
PAGE = 2048
PAD = 2

ALIASES = {"face2_wave_front": "face2_wave", "face2_walk_left": "face2_walk_side"}

POSE_FIX = {("cheer", "full"): 1.14, ("dance", "full"): 1.05}

# frames the image model drew wrong (too big, leaning, extra halo): left out of the loop
DROP_FRAMES = {("claude", "full", "type_back"): {2, 3}, ("deepseek", "full", "type_side"): {3}}
# the image model drew the fourth typing frame out of line on nearly every sheet (the head jumps)
DROP_TYPING = {3}

# poses drawn bigger or smaller than the character
SCALE_FIX = {("gemini", "full", "cheer"): 1 / 1.14, ("deepseek", "full", "cheer"): 1 / 1.14,
             ("gpt", "full", "cheer"): 1 / 1.14, ("gemini", "full", "dance"): 1 / 1.10,
             ("claude", "full", "type_back"): 1.15,
             ("doubao", "chibi", "type_back"): 1.11}
SKIP_POSES = {("gemini", "full", "sit_relax")}

CHAIR_SEAT_FRAC = {"wood": 0.525, "loft": 0.545, "apartment": 0.525, "study": 0.625}
SOFA_SEAT_FRAC = {"wood": 0.56, "loft": 0.56, "apartment": 0.57, "study": 0.64}
SCREEN_FIX = {
    ("study", "laptop", "front"): [48.0, 20.0, 394.0, 240.0],
    ("study", "laptop", "side_turned"): [21.0, 22.0, 286.0, 258.0],
    ("study", "laptop", "back"): None,
}

# loops whose frames get lined up with each other by their head and shoulders,
# so a frame drawn a little off in its cell doesn't make the whole body jump:
# (region share from the top, axes to align, share of the vertical shift to apply)
ALIGN = {"type_side": (0.45, "xy", 1.0), "type_front": (0.45, "xy", 1.0), "type_back": (0.45, "xy", 1.0),
         "walk_side": (0.4, "x", 0.0), "walk_front": (0.4, "xy", 0.5), "walk_back": (0.4, "xy", 0.5),
         "read": (0.45, "xy", 1.0), "water": (0.4, "x", 0.0), "whiteboard": (0.4, "x", 0.0)}

STAND_LIKE = ["stand_front", "stand_side_left", "stand_back", "stand_ref", "idle_look",
              "face2_stand_front", "talk", "think", "turn_front"]


def load_rgba(path):
    return Image.open(path).convert("RGBA")


class Packer:
    """Simple shelf packer onto PAGE x PAGE pages."""
    def __init__(self):
        self.items = []

    def add(self, name, img, meta):
        bb = img.getbbox()
        if bb is None:
            img = Image.new("RGBA", (2, 2)); bb = (0, 0, 2, 2)
        meta = dict(meta)
        # crop to content and move anchors
        img = img.crop(bb)
        for k in ("ax",):
            if k in meta: meta[k] -= bb[0]
        for k in ("ay", "top", "seat"):
            if meta.get(k) is not None: meta[k] -= bb[1]
        if meta.get("screen"):
            sx0, sy0, sx1, sy1 = meta["screen"]
            meta["screen"] = [sx0 - bb[0], sy0 - bb[1], sx1 - bb[0], sy1 - bb[1]]
        meta["ow"], meta["oh"] = img.size
        self.items.append((name, img, meta))

    def pack(self, out_dir, prefix):
        items = sorted(self.items, key=lambda t: -t[1].size[1])
        pages, placed = [], {}
        cur = None
        def new_page():
            p = {"img": Image.new("RGBA", (PAGE, PAGE)), "x": 0, "y": 0, "row": 0, "used_h": 0}
            pages.append(p); return p
        for name, img, meta in items:
            w, h = img.size
            if w + PAD > PAGE or h + PAD > PAGE:
                s = (PAGE - 4) / max(w, h)
                img = img.resize((int(w * s), int(h * s)), Image.LANCZOS); w, h = img.size
                for k in ("ax", "ay", "seat", "hand", "top", "hx"):
                    if meta.get(k) is not None: meta[k] *= s
                meta["scale_fix"] = s
            placed_ok = False
            for p in pages:
                if p["x"] + w + PAD <= PAGE and p["y"] + h + PAD <= PAGE and h <= max(p["row"], h) and (p["row"] == 0 or h <= p["row"]):
                    break
            else:
                p = None
            if cur is None:
                cur = new_page()
            if cur["x"] + w + PAD > PAGE:
                cur["y"] += cur["row"] + PAD; cur["x"] = 0; cur["row"] = 0
            if cur["y"] + h + PAD > PAGE:
                cur = new_page()
            cur["img"].paste(img, (cur["x"], cur["y"]))
            placed[name] = dict(meta, page=len(pages) - 1, x=cur["x"], y=cur["y"], w=w, h=h)
            cur["x"] += w + PAD
            cur["row"] = max(cur["row"], h)
            cur["used_h"] = cur["y"] + cur["row"]
        files = []
        for i, p in enumerate(pages):
            img = p["img"].crop((0, 0, PAGE, min(PAGE, p["used_h"] + PAD)))
            fn = f"{prefix}_{i}.webp"
            img.save(os.path.join(out_dir, fn), "WEBP", quality=86, method=4)
            files.append(fn)
        return files, placed


def head_x(img):
    a = np.array(img)[..., 3] >= 96
    top = a[:max(1, int(a.shape[0] * 0.25))]
    xs = np.nonzero(top)[1]
    return float(xs.mean()) if len(xs) else a.shape[1] / 2


def _feat(img):
    a = np.asarray(img, dtype=np.float32) / 255.0
    alpha = (a[..., 3] > 0.5).astype(np.float32)
    gray = a[..., :3].mean(axis=2)
    return alpha * (0.55 + 0.45 * gray)


def align_shift(ref, rax, ray, img, ax, ay, frac, axes, max_shift=48):
    """Integer (dx, dy) that moves img's content onto ref's head-and-shoulders region (both anchored)."""
    R = _feat(ref)
    C = _feat(img)
    ys, xs = np.nonzero(R > 0)
    if not len(ys):
        return 0, 0
    r0, r1 = ys.min(), ys.min() + max(8, int((ys.max() - ys.min()) * frac))
    c0, c1 = xs.min(), xs.max() + 1
    region = R[r0:r1, c0:c1]
    P = max_shift + 4
    Cp = np.zeros((C.shape[0] + 2 * P + R.shape[0], C.shape[1] + 2 * P + R.shape[1]), np.float32)
    oy, ox = P + R.shape[0] // 2, P + R.shape[1] // 2
    Cp[oy:oy + C.shape[0], ox:ox + C.shape[1]] = C
    bx = int(round(ax - rax))
    by = int(round(ay - ray))
    def score(dx, dy):
        y0 = r0 + by - dy + oy
        x0 = c0 + bx - dx + ox
        if y0 < 0 or x0 < 0 or y0 + region.shape[0] > Cp.shape[0] or x0 + region.shape[1] > Cp.shape[1]:
            return 1e9
        return float(np.abs(Cp[y0:y0 + region.shape[0], x0:x0 + region.shape[1]] - region).mean())
    rng_y = range(-max_shift, max_shift + 1, 3) if "y" in axes else [0]
    best = min(((score(dx, dy), dx, dy) for dx in range(-max_shift, max_shift + 1, 3) for dy in rng_y))
    _, bx0, by0 = best
    rng_y = range(by0 - 2, by0 + 3) if "y" in axes else [0]
    best = min(((score(dx, dy), dx, dy) for dx in range(bx0 - 2, bx0 + 3) for dy in rng_y))
    return best[1], best[2]


def merge_manifests(roots):
    chars, rooms, title = {}, {}, None
    portraits = {}
    pets = {}
    for root in roots:
        for mf in sorted(glob.glob(os.path.join(root, "manifest*.json"))):
            m = json.load(open(mf))
            for cid, cv in m.get("characters", {}).items():
                for st, sv in cv.items():
                    dst = chars.setdefault(cid, {}).setdefault(st, {"sprites": {}, "loops": {}})
                    for n, s in sv.get("sprites", {}).items():
                        dst["sprites"][n] = dict(s, _root=root)
                    for n, s in sv.get("loops", {}).items():
                        dst["loops"][n] = dict(s, _root=root)
            for rid, rv in m.get("rooms", {}).items():
                dst = rooms.setdefault(rid, {"furniture": {}})
                for k, v in rv.items():
                    if k == "furniture":
                        for fid, views in v.items():
                            dst["furniture"][fid] = {vn: dict(vv, _root=root) for vn, vv in views.items()}
                    else:
                        dst[k] = os.path.join(root, v)
            if m.get("title"):
                title = os.path.join(root, m["title"])
            if m.get("pet"):
                for n, s in m["pet"].get("sprites", {}).items():
                    pets.setdefault("sprites", {})[n] = dict(s, _root=root)
                for n, s in m["pet"].get("loops", {}).items():
                    pets.setdefault("loops", {})[n] = dict(s, _root=root)
        for pdir in glob.glob(os.path.join(root, "portraits", "*")):
            if os.path.isdir(pdir):
                for f in glob.glob(os.path.join(pdir, "*.png")):
                    portraits.setdefault(os.path.basename(pdir), {})[os.path.splitext(os.path.basename(f))[0]] = f
    return chars, rooms, title, portraits, pets


def pack_character(cid, st, data, out_dir):
    tgt = TARGET.get(st, 360)
    pk = Packer()
    poses = {}
    sprites = data["sprites"]
    # scale per sheet from a standing-like sprite on the same sheet
    sheet_ref = {}
    for n, s in sprites.items():
        sh = s.get("sheet")
        if sh is None: continue
        if n in STAND_LIKE:
            prev = sheet_ref.get(sh)
            rank = STAND_LIKE.index(n)
            if prev is None or rank < prev[0]:
                sheet_ref[sh] = (rank, s["height"])
    warn = []
    # arms-up poses were measured by their own height; shrink their reference so the body matches
    loops_all = data["loops"]
    cheer_fix = POSE_FIX.get(("cheer", st), 1.0)
    cheer_sheet = {}
    if "cheer" in loops_all and loops_all["cheer"].get("sheet"):
        cheer_sheet[loops_all["cheer"]["sheet"]] = loops_all["cheer"].get("stand_ref_px") or loops_all["cheer"]["height"]
    def fix_ref(name, sheet, ref, own_h):
        if ref and own_h and abs(ref - own_h) / own_h < 0.02 and (name, st) in POSE_FIX:
            return ref / POSE_FIX[(name, st)]
        if sheet in cheer_sheet and ref and abs(ref - cheer_sheet[sheet]) / cheer_sheet[sheet] < 0.02 and name != "cheer":
            return ref / cheer_fix
        return ref
    for n, s in sprites.items():
        if n.startswith("apose_"):
            continue
        img = load_rgba(os.path.join(s["_root"], s["file"]))
        if "height" not in s:
            bb = img.getbbox() or (0, 0, img.width, img.height)
            img = img.crop(bb)
            a = np.array(img)[..., 3] >= 96
            low = a[int(a.shape[0] * 0.9):]
            xs = np.nonzero(low)[1]
            s = dict(s, width=img.width, height=img.height,
                     feet_x=float(xs.mean()) if len(xs) else img.width / 2)
            if "sit" in n:
                s["stand_ref_px"] = img.height / 0.8
        n = ALIASES.get(n, n)
        if s.get("stand_ref_px"):
            ref = s["stand_ref_px"]
        elif s.get("sheet") in sheet_ref:
            ref = sheet_ref[s["sheet"]][1]
        elif s.get("sheet_ref_px"):
            ref = s["sheet_ref_px"]
        else:
            ref = s["height"]; warn.append(f"{n}: no scale ref")
        ref = fix_ref(n, s.get("sheet"), ref, s.get("height"))
        if (cid, st, n) in SKIP_POSES:
            continue
        k = tgt / ref * SCALE_FIX.get((cid, st, n), 1.0)
        hx_raw = head_x(img)
        img = img.resize((max(1, round(img.width * k)), max(1, round(img.height * k))), Image.LANCZOS)
        meta = {"ax": s.get("feet_x", s["width"] / 2) * k, "ay": s["height"] * k}
        if s.get("seat_h") is not None and s["seat_h"] < s["height"] * 0.48:
            meta["seat"] = s["seat_h"] * k
        if n in ("sit_relax", "read", "type_front", "type_back"):
            meta["ax"] = hx_raw * k
        elif s.get("seat_cx") is not None and "side" in n:
            meta["ax"] = s["seat_cx"] * k
        if s.get("hand_h") is not None:
            meta["hand"] = s["hand_h"] * k
            if s.get("hand_x") is not None: meta["hx"] = s["hand_x"] * k - meta["ax"]
        fname = f"s:{n}"
        pk.add(fname, img, meta)
        poses[n] = {"frames": [fname], "fps": 1}
    for n, l in data["loops"].items():
        ref = l.get("stand_ref_px") or l["height"]
        ref = fix_ref(n, l.get("sheet"), ref, l.get("height"))
        if (cid, st, n) in SKIP_POSES:
            continue
        k = tgt / ref * SCALE_FIX.get((cid, st, n), 1.0)
        drop = DROP_FRAMES.get((cid, st, n), DROP_TYPING if n.startswith("type") and len(l["frames"]) >= 4 else set())
        items = []
        hx = None
        for i, f in enumerate(l["frames"]):
            img = load_rgba(os.path.join(l["_root"], f))
            if (cid, st, n) == ("claude", "full", "type_back") and img.height > 469:
                arr = np.array(img)
                arr[469:, :, 3] = 0
                img = Image.fromarray(arr)
            if i in drop:
                continue
            if hx is None:
                hx = head_x(img)
            img = img.resize((max(1, round(img.width * k)), max(1, round(img.height * k))), Image.LANCZOS)
            if n == "type_side" and l.get("seat_cx") is not None:
                ax = l["seat_cx"] * k
            else:
                ax = hx * k
            floor_px = 469 if (cid, st, n) == ("claude", "full", "type_back") else (l.get("floor_y") or l["height"])
            ay = floor_px * k
            meta = {"ax": ax, "ay": ay}
            if l.get("seat_h") is not None and l["seat_h"] < floor_px * 0.48: meta["seat"] = l["seat_h"] * k
            if l.get("hand_h") is not None: meta["hand"] = l["hand_h"] * k
            if l.get("hand_x") is not None: meta["hx"] = l["hand_x"] * k - ax
            items.append((i, img, meta))
        al = ALIGN.get(n)
        if al and len(items) > 1:
            frac, axes, ykeep = al
            r_img, r_meta = items[0][1], items[0][2]
            shifts = [(0, 0)] + [align_shift(r_img, r_meta["ax"], r_meta["ay"], im, m["ax"], m["ay"], frac, axes) for _, im, m in items[1:]]
            mx = float(np.median([d[0] for d in shifts]))
            my = float(np.median([d[1] for d in shifts]))
            moved = []
            for (i, im, m), (dx, dy) in zip(items, shifts):
                dx, dy = dx - mx, (dy - my) * ykeep
                if abs(dx) >= 1 or abs(dy) >= 1:
                    moved.append(f"f{i}:{dx:+.0f},{dy:+.0f}")
                m["ax"] -= dx
                m["ay"] -= dy
                if m.get("hx") is not None: m["hx"] += dx
            if moved:
                warn.append(f"{n} aligned " + " ".join(moved))
        names = []
        for i, img, meta in items:
            fname = f"l:{n}:{i}"
            pk.add(fname, img, meta)
            names.append(fname)
        poses[n] = {"frames": names, "fps": l.get("fps", 10)}
    os.makedirs(os.path.join(out_dir, "chars", cid), exist_ok=True)
    files, placed = pk.pack(os.path.join(out_dir, "chars", cid), st)
    frames = {}
    for name, p in placed.items():
        frames[name] = [p["page"], p["x"], p["y"], p["w"], p["h"], round(p["ax"], 1), round(p["ay"], 1),
                        round(p["seat"], 1) if p.get("seat") is not None else None,
                        round(p["hand"], 1) if p.get("hand") is not None else None,
                        round(p["hx"], 1) if p.get("hx") is not None else None]
    out = {"pages": files, "stand": tgt, "frames": frames, "poses": poses}
    json.dump(out, open(os.path.join(out_dir, "chars", cid, f"{st}.json"), "w"), separators=(",", ":"))
    return warn, len(files)


PET_TARGET = {"turn_side_left": 120, "turn_front": 124, "turn_back": 124, "sit_front": 122,
              "stretch": 98, "sleep_1": 72, "sleep_2": 72, "walk_side": 120, "sleep": 72}


def pack_pet(data, out_dir):
    pk = Packer()
    poses = {}
    def anchor(img):
        a = np.array(img)[..., 3] >= 96
        ys = np.nonzero(a.any(axis=1))[0]
        bottom = ys.max() if len(ys) else a.shape[0] - 1
        low = a[max(0, int(bottom - (bottom - ys.min()) * 0.2)):bottom + 1] if len(ys) else a
        xs = np.nonzero(low)[1]
        return (float(xs.mean()) if len(xs) else a.shape[1] / 2), float(bottom + 1)
    for n, s in data.get("sprites", {}).items():
        img = load_rgba(os.path.join(s["_root"], s["file"]))
        img = img.crop(img.getbbox() or (0, 0, img.width, img.height))
        k = PET_TARGET.get(n, 110) / img.height
        img = img.resize((max(1, round(img.width * k)), max(1, round(img.height * k))), Image.LANCZOS)
        ax, ay = anchor(img)
        pk.add(f"s:{n}", img, {"ax": ax, "ay": ay})
        poses[n] = {"frames": [f"s:{n}"], "fps": 1}
    for n, l in data.get("loops", {}).items():
        names = []
        imgs = [load_rgba(os.path.join(l["_root"], f)) for f in l["frames"]]
        h0 = max((im.getbbox() or (0, 0, 1, im.height))[3] - (im.getbbox() or (0, 0, 1, 0))[1] for im in imgs)
        k = PET_TARGET.get(n, 110) / max(1, h0)
        ax0 = None
        for i, img in enumerate(imgs):
            img = img.resize((max(1, round(img.width * k)), max(1, round(img.height * k))), Image.LANCZOS)
            ax, ay = anchor(img)
            if ax0 is None: ax0 = ax
            fname = f"l:{n}:{i}"
            pk.add(fname, img, {"ax": ax0, "ay": ay})
            names.append(fname)
        poses[n] = {"frames": names, "fps": l.get("fps", 8)}
    os.makedirs(os.path.join(out_dir, "chars", "pet"), exist_ok=True)
    files, placed = pk.pack(os.path.join(out_dir, "chars", "pet"), "cat")
    frames = {name: [p["page"], p["x"], p["y"], p["w"], p["h"], round(p["ax"], 1), round(p["ay"], 1), None, None, None]
              for name, p in placed.items()}
    json.dump({"pages": files, "stand": 120, "frames": frames, "poses": poses},
              open(os.path.join(out_dir, "chars", "pet", "cat.json"), "w"), separators=(",", ":"))


def pack_furniture(rid, data, out_dir):
    pk = Packer()
    items = {}
    for fid, views in data["furniture"].items():
        items[fid] = {}
        for vn, v in views.items():
            img = load_rgba(os.path.join(v["_root"], v["file"]))
            k = min(1.0, FURN_MAX / max(img.size))
            img = img.resize((max(1, round(img.width * k)), max(1, round(img.height * k))), Image.LANCZOS)
            meta = {"ax": img.width / 2, "ay": img.height}
            if v.get("top_y") is not None: meta["top"] = v["top_y"] * k
            if fid == "chair" and rid in CHAIR_SEAT_FRAC:
                bb0 = img.getbbox() or (0, 0, img.width, img.height)
                meta["seat"] = bb0[1] + (bb0[3] - bb0[1]) * CHAIR_SEAT_FRAC[rid]
            elif fid == "sofa" and rid in SOFA_SEAT_FRAC:
                bb0 = img.getbbox() or (0, 0, img.width, img.height)
                meta["seat"] = bb0[1] + (bb0[3] - bb0[1]) * SOFA_SEAT_FRAC[rid]
            elif v.get("seat_y") is not None:
                meta["seat"] = v["seat_y"] * k
            name = f"{fid}:{vn}"
            if (rid, fid, vn) in SCREEN_FIX:
                sb = SCREEN_FIX[(rid, fid, vn)]
                if sb is not None:
                    bb0 = img.getbbox() or (0, 0, img.width, img.height)
                    meta["screen"] = [round(bb0[0] + sb[0], 1), round(bb0[1] + sb[1], 1), round(bb0[0] + sb[2], 1), round(bb0[1] + sb[3], 1)]
            elif v.get("screen_bbox"):
                meta["screen"] = [round(c * k, 1) for c in v["screen_bbox"]]
            pk.add(name, img, meta)
            items[fid][vn] = name
    os.makedirs(os.path.join(out_dir, "furniture"), exist_ok=True)
    files, placed = pk.pack(os.path.join(out_dir, "furniture"), rid)
    frames = {}
    for name, p in placed.items():
        entry = {"f": [p["page"], p["x"], p["y"], p["w"], p["h"]]}
        if p.get("top") is not None: entry["top"] = round(p["top"], 1)
        if p.get("seat") is not None: entry["seat"] = round(p["seat"], 1)
        if p.get("screen"): entry["screen"] = p["screen"]
        frames[name] = entry
    json.dump({"pages": files, "frames": frames, "items": items},
              open(os.path.join(out_dir, "furniture", f"{rid}.json"), "w"), separators=(",", ":"))
    return len(files)


def main():
    out_dir, roots = sys.argv[1], sys.argv[2:]
    os.makedirs(out_dir, exist_ok=True)
    chars, rooms, title, portraits, pets = merge_manifests(roots)
    index = {"characters": {}, "rooms": {}, "portraits": {}, "title": None, "pet": None}
    for cid in sorted(chars):
        index["characters"][cid] = {}
        for st in sorted(chars[cid]):
            warn, n = pack_character(cid, st, chars[cid][st], out_dir)
            index["characters"][cid][st] = f"chars/{cid}/{st}.json"
            print(cid, st, "pages", n, "; ".join(warn))
    # average seat and hand heights (as a share of standing height) per style, for desk sizing
    avg = {}
    for cid in index["characters"]:
        if cid == "ernie":
            continue  # wheelchair: her seat is her own chair
        for st, rel in index["characters"][cid].items():
            d = json.load(open(os.path.join(out_dir, rel)))
            for pose in ("type_front", "type_side", "type_back"):
                if pose not in d["poses"]:
                    continue
                f = d["frames"][d["poses"][pose]["frames"][0]]
                for i, key in ((7, "seat"), (8, "hand"), (9, "hx")):
                    if len(f) > i and f[i] is not None:
                        avg.setdefault(st, {}).setdefault(f"{pose}_{key}", []).append(f[i] / d["stand"])
    index["desk_fit"] = {st: {k: round(sum(v) / len(v), 4) for k, v in kv.items()} for st, kv in avg.items()}
    for rid, rv in sorted(rooms.items()):
        n = pack_furniture(rid, rv, out_dir)
        os.makedirs(os.path.join(out_dir, "rooms"), exist_ok=True)
        entry = {"furniture": f"furniture/{rid}.json"}
        for tod in ("day", "night"):
            if tod in rv:
                fn = f"rooms/{rid}_{tod}.webp"
                Image.open(rv[tod]).convert("RGB").save(os.path.join(out_dir, fn), "WEBP", quality=84, method=4)
                entry[tod] = fn
        index["rooms"][rid] = entry
        print("room", rid, "furniture pages", n)
    for cid, exprs in sorted(portraits.items()):
        os.makedirs(os.path.join(out_dir, "portraits", cid), exist_ok=True)
        index["portraits"][cid] = {}
        for ex, f in sorted(exprs.items()):
            img = load_rgba(f)
            img.thumbnail((256, 256), Image.LANCZOS)
            fn = f"portraits/{cid}/{ex}.webp"
            img.save(os.path.join(out_dir, fn), "WEBP", quality=84)
            index["portraits"][cid][ex] = fn
    if title:
        img = Image.open(title).convert("RGB"); img.thumbnail((1536, 1536))
        img.save(os.path.join(out_dir, "title.webp"), "WEBP", quality=84)
        index["title"] = "title.webp"
    if pets:
        pack_pet(pets, out_dir)
        index["pet"] = {"cat": "chars/pet/cat.json"}
    json.dump(index, open(os.path.join(out_dir, "index.json"), "w"), indent=1)


if __name__ == "__main__":
    main()
