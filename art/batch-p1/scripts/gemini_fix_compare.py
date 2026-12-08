import json, os
from PIL import Image, ImageDraw, ImageFont
import artlib as al

B = "out/batch/"
F = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 20)
FB = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 22)
M = json.load(open(B + "manifest.json"))["characters"]["gemini"]
ref = Image.open(B + "refs/back/gemini_back.png").convert("RGBA")
old_t, _ = al.split_sheet(al.load_rgba(B + "raw/_rejected/gemini_v2/gemini_t_static1.png"), 3)
old_c = al.load_rgba(B + "raw/_rejected/gemini_v2/gemini_c_backstand.png")
x0, y0, x1, y1 = al.sl.bbox(old_c[..., 3] >= 48)
rows = []
for st, old in (("tall", Image.fromarray(old_t[2]["img"])), ("chibi", Image.fromarray(old_c[y0:y1, x0:x1]))):
    k = "full" if st == "tall" else "chibi"
    sp, lp = M[k]["sprites"], M[k]["loops"]
    rows.append((st, [(ref, "your sheet (back)"), (old, "old back"),
                      (Image.open(B + sp["stand_back"]["file"]).convert("RGBA"), "new back"),
                      (Image.open(B + lp["walk_back"]["frames"][0]).convert("RGBA"), "new walk back"),
                      (Image.open(B + lp["type_back"]["frames"][0]).convert("RGBA"), "new typing back")]))
W, H = 5 * 300, len(rows) * 400 + 10
c = Image.new("RGB", (W, H), (124, 122, 132))
d = ImageDraw.Draw(c)
for r, (st, items) in enumerate(rows):
    y = r * 400
    d.text((10, y + 6), "Gemini " + st, fill="white", font=FB)
    for i, (im, lab) in enumerate(items):
        t = im.copy()
        t.thumbnail((280, 320))
        c.paste(t, (i * 300 + 10, y + 36 + (320 - t.height)), t if t.mode == "RGBA" else None)
        d.text((i * 300 + 10, y + 362), lab, fill="white", font=F)
os.makedirs(B + "review_fix", exist_ok=True)
c.save(B + "review_fix/gemini_fix_compare.jpg", quality=88)
