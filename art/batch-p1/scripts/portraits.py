import json, os, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFont

BASE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(BASE, "out", "batch", "portraits")
D = os.path.join(BASE, "refs", "设定图")
CH = {"gpt": "02_", "deepseek": "03_", "gemini": "10_", "claude": "11_", "glm": "01_", "ernie": "04_", "qwen": "05_",
      "kimi": "06_", "doubao": "07_", "minimax": "08_", "grok": "09_"}
EXPR = ["smile", "calm", "surprised", "shy", "pout", "giggle", "serious", "upset"]
FONT = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 18)


def cards(im):
    a = np.asarray(im.convert("L")).astype(int)
    h, w = a.shape
    band = a[int(h * 0.3):int(h * 0.8)]
    col = (band < 235).mean(axis=0)
    content = col > 0.05
    runs, start = [], None
    for x in range(w):
        if content[x] and start is None:
            start = x
        elif not content[x] and start is not None:
            if x - start > w * 0.06:
                runs.append((start, x))
            start = None
    if start is not None and w - start > w * 0.06:
        runs.append((start, w))
    return runs


man = {}
os.makedirs(OUT, exist_ok=True)
for ck, pre in CH.items():
    p = glob.glob(os.path.join(D, pre + "*", "便于查看", "横版完整设定图_02_表情_查看用.jpg"))
    if not p:
        continue
    im = Image.open(p[0]).convert("RGB")
    h = im.height
    rs = cards(im)
    if len(rs) != 8:
        w8 = (im.width - 40) / 8
        rs = [(int(20 + i * w8), int(20 + (i + 1) * w8)) for i in range(8)]
        man.setdefault("_notes", []).append(f"{ck}: card detection fell back to equal split")
    man[ck] = []
    os.makedirs(os.path.join(OUT, ck), exist_ok=True)
    for (x0, x1), e in zip(rs, EXPR):
        cw = x1 - x0
        top = int(h * 0.135)
        side = min(cw - 16, int(h * 0.80))
        cx = (x0 + x1) // 2
        box = (cx - side // 2, top, cx + side // 2, top + side)
        por = im.crop(box).resize((512, 512), Image.LANCZOS)
        fn = f"{ck}/{e}.png"
        por.save(os.path.join(OUT, fn), optimize=True)
        man[ck].append({"file": "portraits/" + fn, "expression": e})
json.dump(man, open(os.path.join(OUT, "portraits.json"), "w"), indent=1)
sheet = Image.new("RGB", (8 * 140 + 120, len([k for k in man if not k.startswith("_")]) * 160), (40, 36, 48))
d = ImageDraw.Draw(sheet)
for r, ck in enumerate([k for k in man if not k.startswith("_")]):
    d.text((8, r * 160 + 60), ck, fill="white", font=FONT)
    for i, e in enumerate(man[ck]):
        t = Image.open(os.path.join(OUT, "..", e["file"])).resize((130, 130))
        sheet.paste(t, (120 + i * 140, r * 160 + 4))
        d.text((120 + i * 140, r * 160 + 136), e["expression"], fill=(220, 220, 230), font=FONT)
sheet.save(os.path.join(OUT, "contact_portraits.jpg"), quality=85)
print(man.get("_notes"), {k: len(v) for k, v in man.items() if not k.startswith("_")})
