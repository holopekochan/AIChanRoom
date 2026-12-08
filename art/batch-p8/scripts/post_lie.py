import glob, json, os, shutil, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.expanduser("~/claude/ai-chan-art"))
sys.path.insert(0, os.path.expanduser("~/claude/ai-chan-art/repo/tools"))
import artlib as al
import pack_assets as pa

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "art_p8")
CH = ["claude", "deepseek", "doubao", "gemini", "glm", "gpt", "grok", "kimi", "minimax", "minimax_classic", "qwen"]
LIE_LEN = 0.85


def raw(ck):
    return os.path.join(HERE, "raw", f"{ck}_t_sleeplie_r2.png" if ck == "kimi" else f"{ck}_t_sleeplie.png")


def save(a, rel):
    p = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    Image.fromarray(a).save(p, optimize=True)
    return rel


def build():
    man = {"characters": {}}
    for ck in CH:
        a = al.load_rgba(raw(ck))
        if al.is_hazy(a):
            a = al.dehaze(a)
        fr, _ = al.split_sheet(a, 5)
        lie = [f["img"] for f in fr[1:]]
        h_main = int(np.median([im.shape[0] for im in lie[1:]]))
        if abs(lie[0].shape[0] - h_main) > 2:
            im = Image.fromarray(lie[0]); k = h_main / im.height
            lie[0] = np.array(im.resize((round(im.width * k), h_main), Image.LANCZOS))
        W = max(im.shape[1] for im in lie); H = max(im.shape[0] for im in lie)
        files = []
        for i, im in enumerate(lie, 1):
            c = np.zeros((H, W, 4), np.uint8); x0 = (W - im.shape[1]) // 2
            c[H - im.shape[0]:, x0:x0 + im.shape[1]] = im
            files.append(save(c, f"sprites/{ck}/full/sleep_lie_{i}.png"))
        save(fr[0]["img"], f"sprites/{ck}/full/ref_sleep.png")
        L = float(np.median([im.shape[1] for im in lie[1:]]))
        man["characters"][ck] = {"full": {"sprites": {}, "loops": {"sleep_lie": {
            "frames": files, "fps": 2, "width": W, "height": H, "stand_ref_px": round(L / LIE_LEN, 1), "floor_y": H}}}}
    json.dump(man, open(os.path.join(OUT, "manifest_p8.json"), "w"), indent=1)
    return man


def patch(man, assets):
    tmp = os.path.join(HERE, "packtmp"); shutil.rmtree(tmp, ignore_errors=True)
    orig = pa.head_x; pa.head_x = lambda img: img.width / 2
    try:
        for ck, d in man["characters"].items():
            data = {"sprites": {}, "loops": {n: dict(l, _root=OUT) for n, l in d["full"]["loops"].items()}}
            fake = f"x_{ck}"
            pa.pack_character(fake, "full", data, tmp)
            new = json.load(open(os.path.join(tmp, "chars", fake, "full.json")))
            dst = os.path.join(assets, "chars", ck)
            cur = json.load(open(os.path.join(dst, "full.json")))
            cur["pages"] = [p for p in cur["pages"] if not p.startswith("full_lie_")]
            for old in glob.glob(os.path.join(dst, "full_lie_*.webp")): os.remove(old)
            base = len(cur["pages"])
            for i, pg in enumerate(new["pages"]):
                fn = f"full_lie_{i}.webp"; shutil.copy(os.path.join(tmp, "chars", fake, pg), os.path.join(dst, fn)); cur["pages"].append(fn)
            for fk in [k for k in cur["frames"] if k.startswith("l:sleep_lie:")]: del cur["frames"][fk]
            pd = new["poses"]["sleep_lie"]
            for fk in pd["frames"]:
                v = list(new["frames"][fk]); v[0] += base; cur["frames"][fk] = v
            cur["poses"]["sleep_lie"] = pd
            json.dump(cur, open(os.path.join(dst, "full.json"), "w"), separators=(",", ":"))
    finally:
        pa.head_x = orig


if __name__ == "__main__":
    man = build()
    if len(sys.argv) > 1:
        patch(man, sys.argv[1]); print("patched")
