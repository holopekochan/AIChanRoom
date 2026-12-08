import json, os
from PIL import Image, ImageDraw, ImageFont
import artlib as al

B = "out/batch/"
F = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 20)
FB = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 22)
m1 = json.load(open(B + "manifest.json"))
m2 = json.load(open(B + "manifest_p2.json"))
rows = []
for ck in ["gpt", "claude", "gemini", "deepseek", "qwen"]:
    M = m1 if ck != "qwen" else m2
    old_raw = B + f"raw/{ck}/{ck}_c_static1.png" if ck != "deepseek" else B + "raw/_rejected/backfix/deepseek_c_static1.png"
    fr, _ = al.split_sheet(al.load_rgba(old_raw), 4)
    old = Image.fromarray(fr[2]["img"])
    ref = Image.open(B + f"refs/back/{ck}_back.png").convert("RGBA")
    sp = M["characters"][ck]["chibi"]["sprites"]
    lp = M["characters"][ck]["chibi"]["loops"]
    items = [(old, "old chibi back"), (ref, "tall back (authority)"),
             (Image.open(B + sp["stand_back"]["file"]).convert("RGBA"), "new chibi back"),
             (Image.open(B + lp["walk_back"]["frames"][0]).convert("RGBA"), "new walk back"),
             (Image.open(B + lp["type_back"]["frames"][0]).convert("RGBA"), "new typing back")]
    rows.append((ck, items))
W, H = 5 * 300, len(rows) * 380 + 20
c = Image.new("RGB", (W, H), (124, 122, 132))
d = ImageDraw.Draw(c)
for r, (ck, items) in enumerate(rows):
    y = r * 380
    d.text((10, y + 6), ck, fill="white", font=FB)
    for i, (im, lab) in enumerate(items):
        t = im.copy()
        t.thumbnail((280, 310))
        c.paste(t, (i * 300 + 10, y + 36 + (310 - t.height)), t if t.mode == "RGBA" else None)
        d.text((i * 300 + 10, y + 350), lab, fill="white", font=F)
os.makedirs(B + "review_fix", exist_ok=True)
c.save(B + "review_fix/backfix_compare.jpg", quality=88)
o = Image.open(B + "raw/_rejected/backfix/deepseek_c_master.png").convert("RGBA")
n = Image.open(B + "raw/deepseek/deepseek_c_master.png").convert("RGBA")
cc = Image.new("RGB", (1536 * 2 + 40, 1084), (124, 122, 132))
dd = ImageDraw.Draw(cc)
cc.paste(o, (0, 60), o)
cc.paste(n, (1576, 60), n)
dd.text((20, 15), "DeepSeek chibi master: before", fill="white", font=FB)
dd.text((1596, 15), "after: longer whale tail, back view per tall sheet", fill="white", font=FB)
cc.thumbnail((2400, 2400))
cc.save(B + "review_fix/deepseek_master_compare.jpg", quality=88)
