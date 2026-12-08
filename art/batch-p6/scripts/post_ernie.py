import glob, json, os, shutil, sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.expanduser("~/claude/ai-chan-art"))
sys.path.insert(0, os.path.expanduser("~/claude/ai-chan-art/repo/tools"))
import artlib as al
import slice as sl
import pack_assets as pa

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw")
OUT = os.path.join(HERE, "art_p6")
WHEEL_RATIO = 0.72
LIE_FIX = {"chibi": 1.0, "full": 1.4}


def save(a, rel):
    p = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    Image.fromarray(a).save(p, optimize=True)
    return rel


def build():
    man = {"characters": {"ernie": {}}}
    for st in ("chibi", "full"):
        cm = {"sprites": {}, "loops": {}}
        a = al.load_rgba(os.path.join(RAW, f"ernie_{st}_sleeplie.png"))
        fr, _ = al.split_sheet(a, 5)
        ref = fr[0]["img"].shape[0] / WHEEL_RATIO
        lie = [f["img"] for f in fr[1:]]
        h_main = int(np.median([im.shape[0] for im in lie[1:]]))
        if abs(lie[0].shape[0] - h_main) > 2:
            im = Image.fromarray(lie[0])
            k = h_main / im.height
            lie[0] = np.array(im.resize((round(im.width * k), h_main), Image.LANCZOS))
        W = max(im.shape[1] for im in lie)
        H = max(im.shape[0] for im in lie)
        frames = []
        for i, im in enumerate(lie, 1):
            c = np.zeros((H, W, 4), np.uint8)
            x0 = (W - im.shape[1]) // 2
            c[H - im.shape[0]:, x0:x0 + im.shape[1]] = im
            frames.append(save(c, f"sprites/ernie/{st}/sleep_lie_{i}.png"))
        save(fr[0]["img"], f"sprites/ernie/{st}/ref_sleep.png")
        cm["loops"]["sleep_lie"] = {"frames": frames, "fps": 2, "width": W, "height": H,
                                   "stand_ref_px": round(ref / LIE_FIX[st], 1), "floor_y": H}
        b = al.load_rgba(os.path.join(RAW, f"ernie_{st}_chair.png"))
        fr, _ = al.split_sheet(b, 3)
        ref = fr[0]["img"].shape[0] / WHEEL_RATIO
        save(fr[0]["img"], f"sprites/ernie/{st}/ref_chair.png")
        for f, name in zip(fr[1:], ["chair_empty_front", "chair_empty_side"]):
            im = f["img"]
            cm["sprites"][name] = {"file": save(im, f"sprites/ernie/{st}/{name}.png"), "width": int(im.shape[1]),
                                   "height": int(im.shape[0]), "feet_x": sl.feet_x(im[..., 3] >= 96),
                                   "stand_ref_px": round(ref, 1)}
        man["characters"]["ernie"][st] = cm
    json.dump(man, open(os.path.join(OUT, "manifest_p6.json"), "w"), indent=1)
    return man


def patch(man, assets):
    tmp = os.path.join(HERE, "packtmp")
    shutil.rmtree(tmp, ignore_errors=True)
    orig_head_x = pa.head_x
    pa.head_x = lambda img: img.width / 2
    try:
        for st, cm in man["characters"]["ernie"].items():
            data = {"sprites": {n: dict(s, _root=OUT) for n, s in cm["sprites"].items()},
                    "loops": {n: dict(l, _root=OUT) for n, l in cm["loops"].items()}}
            pa.pack_character("ernie", st, data, tmp)
            new = json.load(open(os.path.join(tmp, "chars", "ernie", f"{st}.json")))
            dst = os.path.join(assets, "chars", "ernie")
            cur = json.load(open(os.path.join(dst, f"{st}.json")))
            cur["pages"] = [p for p in cur["pages"] if not p.startswith(f"{st}_bed_")]
            for old in glob.glob(os.path.join(dst, f"{st}_bed_*.webp")):
                os.remove(old)
            base = len(cur["pages"])
            for i, pg in enumerate(new["pages"]):
                fn = f"{st}_bed_{i}.webp"
                shutil.copy(os.path.join(tmp, "chars", "ernie", pg), os.path.join(dst, fn))
                cur["pages"].append(fn)
            for pose, pd in new["poses"].items():
                for fk in pd["frames"]:
                    v = list(new["frames"][fk])
                    v[0] += base
                    cur["frames"][fk] = v
                cur["poses"][pose] = pd
            json.dump(cur, open(os.path.join(dst, f"{st}.json"), "w"), separators=(",", ":"))
    finally:
        pa.head_x = orig_head_x


if __name__ == "__main__":
    man = build()
    if len(sys.argv) > 1:
        patch(man, sys.argv[1])
        print("patched", sys.argv[1])
