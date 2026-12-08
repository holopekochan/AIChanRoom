import glob, json, os, shutil, sys
import numpy as np
from PIL import Image
from scipy import ndimage

sys.path.insert(0, os.path.expanduser("~/claude/ai-chan-art"))
sys.path.insert(0, os.path.expanduser("~/claude/ai-chan-art/repo/tools"))
import artlib as al
import pack_assets as pa

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw")
OUT = os.path.join(HERE, "art_p7")
CHARS = ["claude", "deepseek", "gpt", "minimax"]
SEAT_FIX = {"claude": 302.4 / 336.6, "deepseek": 318.7 / 353.3, "gpt": 334.0 / 306.9, "minimax": 332.0 / 316.7}


def clear_haze(a):
    rgb = a[..., :3].astype(np.int16)
    light = (a[..., 3] < 200) & (rgb.min(-1) > 170)
    empty = a[..., 3] == 0
    lab, _ = ndimage.label(light | empty)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    kill = np.isin(lab, list(edge)) & light
    a = a.copy()
    a[kill, 3] = 0
    return a


def save(a, rel):
    p = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    Image.fromarray(a).save(p, optimize=True)
    return rel


def build():
    man = {"characters": {}}
    for ck in CHARS:
        a = al.load_rgba(os.path.join(RAW, f"{ck}_t_typeback5.png"))
        if al.is_hazy(a):
            a = al.dehaze(a)
        a, box = al.key_magenta(a)
        a = clear_haze(a)
        fr, _ = al.split_sheet(a, 5, box)
        ref_h = fr[0]["img"].shape[0]
        save(fr[0]["img"], f"sprites/{ck}/full/ref_typeback.png")
        frs = fr[1:]
        imgs, offs, pos0 = al.register_upper(frs)
        files = [save(clear_haze(im), f"sprites/{ck}/full/type_back_{i}.png") for i, im in enumerate(imgs, 1)]
        f0 = frs[0]
        man["characters"][ck] = {"full": {"sprites": {}, "loops": {"type_back": {
            "frames": files, "fps": 10, "width": int(imgs[0].shape[1]), "height": int(imgs[0].shape[0]),
            "stand_ref_px": round(ref_h / SEAT_FIX[ck], 1), "floor_y": int(pos0[1] + f0["img"].shape[0]), "seat_h": f0["seat_h"],
            "seat_cx": int(pos0[0] + f0["seat_cx"]) if f0["seat_cx"] is not None else None,
            "hand_h": None, "hand_x": None, "offsets": offs}}}}
        print(ck, "ref", ref_h, "frame", imgs[0].shape[:2], "seat_h", f0["seat_h"], "seated/standing",
              round(f0["img"].shape[0] / ref_h, 3))
    json.dump(man, open(os.path.join(OUT, "manifest_p7.json"), "w"), indent=1)
    return man


def patch(man, assets):
    tmp = os.path.join(HERE, "packtmp")
    shutil.rmtree(tmp, ignore_errors=True)
    saved = pa.DROP_TYPING
    pa.DROP_TYPING = set()
    try:
        for ck, d in man["characters"].items():
            cm = d["full"]
            data = {"sprites": {}, "loops": {n: dict(l, _root=OUT) for n, l in cm["loops"].items()}}
            fake = f"x_{ck}"
            pa.pack_character(fake, "full", data, tmp)
            new = json.load(open(os.path.join(tmp, "chars", fake, "full.json")))
            dst = os.path.join(assets, "chars", ck)
            cur = json.load(open(os.path.join(dst, "full.json")))
            cur["pages"] = [p for p in cur["pages"] if not p.startswith("full_typeback_")]
            for old in glob.glob(os.path.join(dst, "full_typeback_*.webp")):
                os.remove(old)
            base = len(cur["pages"])
            for i, pg in enumerate(new["pages"]):
                fn = f"full_typeback_{i}.webp"
                shutil.copy(os.path.join(tmp, "chars", fake, pg), os.path.join(dst, fn))
                cur["pages"].append(fn)
            for fk in [k for k in cur["frames"] if k.startswith("l:type_back:")]:
                del cur["frames"][fk]
            pd = new["poses"]["type_back"]
            pd["fps"] = cur["poses"].get("type_back", {}).get("fps", 10)
            for fk in pd["frames"]:
                v = list(new["frames"][fk])
                v[0] += base
                cur["frames"][fk] = v
            cur["poses"]["type_back"] = pd
            json.dump(cur, open(os.path.join(dst, "full.json"), "w"), separators=(",", ":"))
    finally:
        pa.DROP_TYPING = saved


if __name__ == "__main__":
    man = build()
    if len(sys.argv) > 1:
        patch(man, sys.argv[1])
        print("patched", sys.argv[1])
