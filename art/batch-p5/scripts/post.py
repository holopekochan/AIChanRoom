import json, os, sys, glob, shutil
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.expanduser("~/claude/ai-chan-art"))
sys.path.insert(0, os.path.expanduser("~/claude/ai-chan-art/repo/tools"))
import artlib as al
import slice as sl
import pack_assets as pa

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw")
OUT = os.path.join(HERE, "art_p5")
GAME_ID = {"minimax": "minimax_classic"}
SIT_TOO = {"claude", "glm", "deepseek"}


def save(a, rel):
    p = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    Image.fromarray(a).save(p, optimize=True)
    return rel


def pick(ck, kind):
    fs = sorted(glob.glob(os.path.join(RAW, f"{ck}_c_{kind}*.png")), key=os.path.getmtime)
    return fs[-1] if fs else None


def process(ck, kind, path, cm, notes):
    a = al.load_rgba(path)
    if al.is_hazy(a):
        a = al.dehaze(a)
    box = None
    if kind == "typeback4":
        a, box = al.key_magenta(a)
    n = 5 if kind == "walkback5" else 4
    fr, note = al.split_sheet(a, n, box)
    if note:
        notes.append(f"{ck} {kind}: {note} touching figures split")
    ref_h = fr[0]["img"].shape[0]
    save(fr[0]["img"], f"sprites/{ck}/chibi/ref_{kind}.png")
    if kind == "walkback5":
        imgs, offs, pos0 = al.register_walk(fr[1:])
        files = [save(im, f"sprites/{ck}/chibi/walk_back_{i}.png") for i, im in enumerate(imgs, 1)]
        cm["loops"]["walk_back"] = {"frames": files, "fps": 10, "width": int(imgs[0].shape[1]),
                                    "height": int(imgs[0].shape[0]), "stand_ref_px": int(ref_h), "offsets": offs,
                                    "sheet": os.path.basename(path)}
    else:
        frs = fr[1:]
        imgs, offs, pos0 = al.register_upper(frs)
        files = [save(im, f"sprites/{ck}/chibi/type_back_{i}.png") for i, im in enumerate(imgs, 1)]
        f0 = frs[0]
        if not f0["seat_h"]:
            notes.append(f"{ck} {kind}: no magenta box under frame 1")
        cm["loops"]["type_back"] = {"frames": files, "fps": 10, "width": int(imgs[0].shape[1]),
                                    "height": int(imgs[0].shape[0]), "stand_ref_px": int(ref_h),
                                    "floor_y": int(pos0[1] + f0["img"].shape[0]), "seat_h": f0["seat_h"],
                                    "seat_cx": int(pos0[0] + f0["seat_cx"]) if f0["seat_cx"] is not None else None,
                                    "hand_h": None, "hand_x": None, "offsets": offs, "sheet": os.path.basename(path)}
        if ck in SIT_TOO:
            im = f0["img"]
            cm["sprites"]["sit_type_back"] = {"file": save(im, f"sprites/{ck}/chibi/sit_type_back.png"),
                                              "width": int(im.shape[1]), "height": int(im.shape[0]),
                                              "feet_x": sl.feet_x(im[..., 3] >= 96), "stand_ref_px": int(ref_h),
                                              "seat_h": f0["seat_h"], "seat_cx": f0["seat_cx"],
                                              "seated_over_standing": round(im.shape[0] / ref_h, 3)}


def build():
    man = {"characters": {}}
    notes = []
    for ck in sorted({os.path.basename(p).split("_c_")[0] for p in glob.glob(os.path.join(RAW, "*_c_*.png"))}):
        cm = {"sprites": {}, "loops": {}}
        for kind in ("walkback5", "typeback4"):
            p = pick(ck, kind)
            if p:
                try:
                    process(ck, kind, p, cm, notes)
                except al.CountError as e:
                    notes.append(f"{ck} {kind}: figure count {e}")
        man["characters"][ck] = {"chibi": cm}
    json.dump(man, open(os.path.join(OUT, "manifest_p5.json"), "w"), indent=1)
    return man, notes


def patch(man, assets, only=None):
    for k in [("claude", "chibi", "type_back"), ("doubao", "chibi", "type_back")]:
        pa.SCALE_FIX.pop(k, None)
    pa.DROP_FRAMES.pop(("gpt", "chibi", "type_back"), None)
    tmp = os.path.join(HERE, "packtmp")
    shutil.rmtree(tmp, ignore_errors=True)
    for ck, d in man["characters"].items():
        if only and ck not in only:
            continue
        cm = d["chibi"]
        data = {"sprites": {n: dict(s, _root=OUT) for n, s in cm["sprites"].items()},
                "loops": {n: dict(l, _root=OUT) for n, l in cm["loops"].items()}}
        if not data["sprites"] and not data["loops"]:
            continue
        gid = GAME_ID.get(ck, ck)
        pa.pack_character(gid, "chibi", data, tmp)
        new = json.load(open(os.path.join(tmp, "chars", gid, "chibi.json")))
        dst = os.path.join(assets, "chars", gid)
        cur = json.load(open(os.path.join(dst, "chibi.json")))
        cur["pages"] = [p for p in cur["pages"] if not p.startswith("chibi_back_")]
        base = len(cur["pages"])
        for old in glob.glob(os.path.join(dst, "chibi_back_*.webp")):
            os.remove(old)
        for i, pg in enumerate(new["pages"]):
            fn = f"chibi_back_{i}.webp"
            shutil.copy(os.path.join(tmp, "chars", gid, pg), os.path.join(dst, fn))
            cur["pages"].append(fn)
        for pose, pd in new["poses"].items():
            for fk in [f for f in cur["frames"] if f.startswith(("l:" + pose + ":", "s:" + pose)) and
                       (f == "s:" + pose or f.startswith("l:" + pose + ":"))]:
                del cur["frames"][fk]
            for fk in pd["frames"]:
                v = list(new["frames"][fk])
                v[0] += base
                cur["frames"][fk] = v
            cur["poses"][pose] = pd
        used = {f for p in cur["poses"].values() for f in p["frames"]}
        cur["frames"] = {k: v for k, v in cur["frames"].items() if k in used}
        json.dump(cur, open(os.path.join(dst, "chibi.json"), "w"), separators=(",", ":"))


if __name__ == "__main__":
    man, notes = build()
    print("\n".join(notes) or "no notes")
    if len(sys.argv) > 1:
        patch(man, sys.argv[1], set(sys.argv[2].split(",")) if len(sys.argv) > 2 else None)
        print("patched", sys.argv[1])
