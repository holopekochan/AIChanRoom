import json, os, re
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import slice as sl
import artlib as al
import batch, p3

B = batch.B
RAW = os.path.join(B, "raw")
SPR = os.path.join(B, "sprites_p3")
REV = os.path.join(B, "review_p3")
FONT = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 18)
STANDING = ("dance", "cheer", "whiteboard", "water", "apose")


def save(a, rel):
    p = os.path.join(SPR, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    Image.fromarray(a).save(p, optimize=True)
    return "sprites_p3/" + rel


def group_of(name):
    m = re.match(r"(.+)_(\d+)$", name)
    return m.group(1) if m else None


def load_sheet(j, checks):
    sub = j.get("char", "rooms")
    p = os.path.join(RAW, sub, j["id"] + ".png")
    if not os.path.exists(p):
        checks.append({"id": j["id"], "problem": "missing (not generated)"})
        return None, None
    a = al.load_rgba(p)
    box = None
    if "magenta" in j["prompt"]:
        a, box = al.key_magenta(a)
    if al.is_hazy(a):
        a = al.dehaze(a)
        checks.append({"id": j["id"], "problem": "hazy background removed in code"})
    return a, box


def process_figures(j, a, box, checks):
    if j["n"] == 1:
        x0, y0, x1, y1 = sl.bbox(a[..., 3] >= 48)
        crop = a[y0:y1, x0:x1]
        seat = None
        if box is not None and box.any():
            bx = box[y0:y1, x0:x1]
            rows = np.nonzero(bx.any(axis=1))[0]
            seat = int(crop.shape[0] - rows.min()) if len(rows) else None
        return [{"img": crop, "bbox": (x0, y0, x1, y1), "seat_h": seat, "seat_cx": None}]
    try:
        fr, note = al.split_sheet(a, j["n"], box)
    except al.CountError as e:
        checks.append({"id": j["id"], "problem": f"figure count: {e}"})
        return None
    if note:
        checks.append({"id": j["id"], "problem": f"{note} touching figure(s) split by a column cut"})
    return fr


def char_sheet(j, man, checks):
    a, box = load_sheet(j, checks)
    if a is None:
        return
    fr = process_figures(j, a, box, checks)
    if not fr:
        return
    ck, st = j["char"], j["style"]
    wheel = bool(batch.CHARS[ck].get("wheelchair"))
    cm = man["characters"].setdefault(ck, {"full": {"sprites": {}, "loops": {}}, "chibi": {"sprites": {}, "loops": {}}})[st]
    hs = {n: f["img"].shape[0] for f, n in zip(fr, j["names"])}
    stand = [h for n, h in hs.items() if n.startswith(STANDING)]
    if wheel:
        ref = max(hs.values()) / 0.72
    elif stand:
        ref = max(stand)
    else:
        ref = max(hs.values()) / (0.8 if st == "full" else 0.95)
    groups = {}
    for f, n in zip(fr, j["names"]):
        g = group_of(n)
        if g:
            groups.setdefault(g, []).append((n, f))
        else:
            e = {"file": save(f["img"], f"{ck}/{st}/{n}.png"), "width": int(f["img"].shape[1]),
                 "height": int(f["img"].shape[0]), "feet_x": sl.feet_x(f["img"][..., 3] >= 96),
                 "stand_ref_px": round(ref, 1), "sheet": j["id"]}
            if f.get("seat_h"):
                e["seat_h"] = f["seat_h"]
            cm["sprites"][n] = e
    for g, items in groups.items():
        frs = [f for _, f in items]
        imgs, offs, pos0 = al.register_walk(frs)
        files = [save(im, f"{ck}/{st}/{n}.png") for im, (n, _) in zip(imgs, items)]
        e = {"frames": files, "fps": 6 if g in ("read", "whiteboard", "water", "cheer") else 8,
             "width": int(imgs[0].shape[1]), "height": int(imgs[0].shape[0]), "stand_ref_px": round(ref, 1),
             "offsets": offs, "sheet": j["id"]}
        if frs[0].get("seat_h"):
            e["seat_h"] = frs[0]["seat_h"]
        cm["loops"][g] = e


def furniture_sheet(j, man, checks):
    a, _ = load_sheet(j, checks)
    if a is None:
        return
    try:
        fr = al.groups_by_gaps(a, 3)
    except al.CountError as e:
        checks.append({"id": j["id"], "problem": f"figure count: {e}"})
        return
    rk = j["room"]
    fk = j["id"].split("_x_", 1)[1]
    rm = man["rooms"].setdefault(rk, {"furniture": {}})
    rm["furniture"][fk] = {}
    for f, v in zip(fr, j["names"]):
        img = f["img"]
        rm["furniture"][fk][v] = {"file": save(img, f"rooms/{rk}/{fk}_{v}.png"), "width": int(img.shape[1]),
                                  "height": int(img.shape[0])}


def pet_sheet(j, man, checks):
    a, _ = load_sheet(j, checks)
    if a is None:
        return
    fr = process_figures(j, a, None, checks)
    if not fr:
        return
    pm = man.setdefault("pet", {"name": "cat", "sprites": {}, "loops": {}})
    groups = {}
    for f, n in zip(fr, j["names"]):
        g = group_of(n)
        if g and g != "sleep":
            groups.setdefault(g, []).append((n, f))
        else:
            pm["sprites"][n] = {"file": save(f["img"], f"pet/{n}.png"), "width": int(f["img"].shape[1]),
                                "height": int(f["img"].shape[0])}
    for g, items in groups.items():
        imgs, offs, _ = al.register_walk([f for _, f in items])
        pm["loops"][g] = {"frames": [save(im, f"pet/{n}.png") for im, (n, _) in zip(imgs, items)], "fps": 10,
                          "width": int(imgs[0].shape[1]), "height": int(imgs[0].shape[0]), "offsets": offs}
    if "sleep_1" in pm["sprites"] and "sleep_2" in pm["sprites"]:
        pm["loops"]["sleep"] = {"frames": [pm["sprites"]["sleep_1"]["file"], pm["sprites"]["sleep_2"]["file"]], "fps": 2}


def checker(w, h, s=16):
    im = Image.new("RGB", (w, h), (120, 120, 126))
    d = ImageDraw.Draw(im)
    for y in range(0, h, s):
        for x in range(0, w, s):
            if (x // s + y // s) % 2:
                d.rectangle([x, y, x + s - 1, y + s - 1], fill=(134, 134, 140))
    return im


def grid(items, cell_w, cell_h, cols, name):
    rows = (len(items) + cols - 1) // cols
    c = checker(cols * cell_w, max(1, rows) * (cell_h + 30))
    d = ImageDraw.Draw(c)
    for i, (rel, lab) in enumerate(items):
        im = Image.open(os.path.join(B, rel)).convert("RGBA")
        im.thumbnail((cell_w - 12, cell_h - 6), Image.LANCZOS)
        x, y = (i % cols) * cell_w, (i // cols) * (cell_h + 30)
        c.paste(im, (x + (cell_w - im.width) // 2, y + cell_h - im.height), im)
        d.text((x + cell_w / 2 - d.textlength(lab, font=FONT) / 2, y + cell_h + 4), lab, fill="white", font=FONT)
    c.thumbnail((2400, 2400), Image.LANCZOS)
    os.makedirs(REV, exist_ok=True)
    c.save(os.path.join(REV, name), quality=86, optimize=True)
    return name


def save_gif(frames, name, ms):
    pal = frames[0].convert("RGB").quantize(colors=200, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    q = [f.convert("RGB").quantize(palette=pal, dither=Image.Dither.NONE) for f in frames]
    q[0].save(os.path.join(REV, name), save_all=True, append_images=q[1:], duration=ms, loop=0, optimize=True)
    return name


def action_gif(ck, st, cm):
    panels = [g for g in ("dance", "cheer", "read", "whiteboard", "water") if g in cm["loops"]]
    if not panels:
        return None
    H = 260 if st == "full" else 210
    frames = []
    for t in range(8):
        c = Image.new("RGBA", (len(panels) * 220, H + 60), (226, 222, 232, 255))
        d = ImageDraw.Draw(c)
        for i, g in enumerate(panels):
            lp = cm["loops"][g]
            im = Image.open(os.path.join(B, lp["frames"][t % len(lp["frames"])])).convert("RGBA")
            k = H / lp["stand_ref_px"]
            im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
            c.alpha_composite(im, (i * 220 + (220 - im.width) // 2, max(0, H + 20 - im.height)))
            d.text((i * 220 + 110 - d.textlength(g, font=FONT) / 2, H + 32), g, fill=(60, 50, 80), font=FONT)
        frames.append(c)
    return save_gif(frames, f"{ck}_{st}_actions.gif", 160)


def main():
    man = {"characters": {}, "rooms": {}, "notes": []}
    checks = []
    for j in p3.stage("actions") + p3.stage("apose"):
        char_sheet(j, man, checks)
    for j in p3.stage("furniture"):
        furniture_sheet(j, man, checks)
    for j in p3.pet_jobs():
        j["char"] = "pet"
        pet_sheet(j, man, checks)
    t = os.path.join(RAW, "title", "title_art_v2.png")
    if os.path.exists(t):
        os.makedirs(os.path.join(B, "title"), exist_ok=True)
        Image.open(t).convert("RGB").save(os.path.join(B, "title", "title_art_v2.png"))
        man["title"] = "title/title_art_v2.png"
    json.dump(man, open(os.path.join(B, "manifest_p3.json"), "w"), indent=1)
    json.dump(checks, open(os.path.join(B, "checks_p3.json"), "w"), indent=1)
    R = {"chars": {}, "rooms": {}}
    for ck, cmm in man["characters"].items():
        for st in ("full", "chibi"):
            cm = cmm[st]
            items = [(e["file"], n) for n, e in cm["sprites"].items()]
            items += [(lp["frames"][0], g) for g, lp in cm["loops"].items()]
            if items:
                R["chars"].setdefault(ck, {})[st] = grid(items, 220, 320 if st == "full" else 250, 6,
                                                         f"{ck}_{st}_actions.jpg")
                g = action_gif(ck, st, cm)
                if g:
                    R["chars"][ck][st + "_gif"] = g
    for rk, rm in man["rooms"].items():
        items = [(e["file"], f"{fk} {v}") for fk, vs in rm["furniture"].items() for v, e in vs.items()]
        R["rooms"][rk] = grid(items, 260, 220, 6, f"{rk}_extra_furniture.jpg")
    if "pet" in man:
        pm = man["pet"]
        items = [(e["file"], n) for n, e in pm["sprites"].items()] + [(f, os.path.basename(f)[:-4]) for f in pm["loops"].get("walk_side", {}).get("frames", [])]
        R["pet"] = grid(items, 220, 200, 6, "pet.jpg")
        if "walk_side" in pm["loops"]:
            fr = []
            for t in range(12):
                c = Image.new("RGBA", (420, 260), (226, 222, 232, 255))
                lp = pm["loops"]["walk_side"]
                im = Image.open(os.path.join(B, lp["frames"][t % len(lp["frames"])])).convert("RGBA")
                im.thumbnail((380, 230))
                c.alpha_composite(im, ((420 - im.width) // 2, 245 - im.height))
                fr.append(c)
            R["pet_gif"] = save_gif(fr, "pet_walk.gif", 100)
    if man.get("title"):
        im = Image.open(os.path.join(B, man["title"])).convert("RGB")
        im.thumbnail((1536, 1536))
        im.save(os.path.join(REV, "title_art_v2.jpg"), quality=88)
        R["title"] = "title_art_v2.jpg"
    json.dump(R, open(os.path.join(REV, "review.json"), "w"), indent=1)
    for c in checks:
        print(c)
    print(len(os.listdir(REV)), "review files")


if __name__ == "__main__":
    main()
