import json, os, shutil, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageEnhance

BASE = os.path.dirname(os.path.abspath(__file__))
B = os.path.join(BASE, "out", "batch")
import sys
PHASE = sys.argv[1] if len(sys.argv) > 1 else "p1"
SFX = "" if PHASE == "p1" else "_p2"
REV = os.path.join(B, "review" + SFX)
M = json.load(open(os.path.join(B, f"manifest{SFX}.json")))
CHARS_P = ["gpt", "claude", "gemini", "deepseek"] if PHASE == "p1" else ["glm", "ernie", "qwen", "kimi", "doubao", "minimax", "grok"]
ROOMS_P = ["wood", "loft"] if PHASE == "p1" else ["apartment", "study"]
FONT = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 18)
FONTB = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 24)
TB = os.path.join(BASE, "out", "test1b")
TD = os.path.join(BASE, "out", "test1d")
os.makedirs(REV, exist_ok=True)


def img(rel, root=B):
    return Image.open(os.path.join(root, rel)).convert("RGBA")


def sc(im, k):
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)


def checker(w, h, s=16):
    im = Image.new("RGB", (w, h), (120, 120, 126))
    d = ImageDraw.Draw(im)
    for y in range(0, h, s):
        for x in range(0, w, s):
            if (x // s + y // s) % 2:
                d.rectangle([x, y, x + s - 1, y + s - 1], fill=(134, 134, 140))
    return im


def save_jpg(im, name, maxside=2400):
    im = im.convert("RGB")
    im.thumbnail((maxside, maxside), Image.LANCZOS)
    p = os.path.join(REV, name)
    q = 88
    while True:
        im.save(p, quality=q, optimize=True)
        if os.path.getsize(p) < 1.5e6 or q < 50:
            break
        q -= 8
    return name


def grid(items, cell_w, cell_h, cols, name):
    rows = (len(items) + cols - 1) // cols
    c = checker(cols * cell_w, rows * (cell_h + 30))
    d = ImageDraw.Draw(c)
    for i, (im, lab) in enumerate(items):
        x, y = (i % cols) * cell_w, (i // cols) * (cell_h + 30)
        t = im.copy()
        t.thumbnail((cell_w - 12, cell_h - 6), Image.LANCZOS)
        c.paste(t, (x + (cell_w - t.width) // 2, y + cell_h - t.height), t)
        d.text((x + cell_w / 2 - d.textlength(lab, font=FONT) / 2, y + cell_h + 4), lab, fill="white", font=FONT)
    return save_jpg(c, name)


def save_gif(frames, name, ms=100):
    pal = frames[0].convert("RGB").quantize(colors=200, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    q = [f.convert("RGB").quantize(palette=pal, dither=Image.Dither.NONE) for f in frames]
    q[0].save(os.path.join(REV, name), save_all=True, append_images=q[1:], duration=ms, loop=0, optimize=True)
    return name


def copy_extras():
    gp = M["characters"]["gpt"]
    tb = json.load(open(os.path.join(TB, "manifest.json")))
    for s in tb["sprites"]:
        if s["style"] == "chibiB" and s["pose"].startswith("turn_") and not (
                s["pose"] == "turn_back" and "note" in gp["chibi"]["sprites"].get("turn_back", {})):
            dst = os.path.join(B, "sprites", "gpt", "chibi", s["pose"] + ".png")
            shutil.copy(os.path.join(TB, s["file"]), dst)
            gp["chibi"]["sprites"][s["pose"]] = {"file": f"sprites/gpt/chibi/{s['pose']}.png", "from": "test1b masterB"}
    for f in glob.glob(os.path.join(TD, "sprites", "chibiB", "face2_*.png")):
        n = os.path.basename(f)[:-4]
        shutil.copy(f, os.path.join(B, "sprites", "gpt", "chibi", n + ".png"))
        gp["chibi"]["sprites"][n] = {"file": f"sprites/gpt/chibi/{n}.png", "from": "test1d face2_B", "face": "crazy"}
    for n, e in list(gp["full"]["sprites"].items()):
        if n.startswith("face2_"):
            e["face"] = "crazy"


def loop_panel(cs, base, H, t):
    lp = cs["loops"].get(base)
    if not lp or not lp.get("stand_ref_px"):
        return None
    k = H / lp["stand_ref_px"]
    fr = img(lp["frames"][t % len(lp["frames"])])
    return sc(fr, k), lp


def char_reviews(ck):
    cm = M["characters"][ck]
    out = {}
    for st in ("full", "chibi"):
        cs = cm[st]
        order = ["turn_front", "turn_side_left", "turn_back", "stand_front", "stand_side_left", "stand_back", "wave",
                 "think", "talk", "present", "idle_stretch", "idle_look", "idle_sip", "happy_jump", "sleepy",
                 "sit_type_front", "sit_type_back", "sit_type_side_left"]
        items = [(img(cs["sprites"][n]["file"]), n) for n in order if n in cs["sprites"]]
        items += [(img(cs["sprites"][n]["file"]), n) for n in sorted(cs["sprites"]) if n.startswith("face2_")]
        out[f"contact_{st}"] = grid(items, 220, 330 if st == "full" else 260, 6, f"{ck}_{st}_contact.jpg")
        H = 300 if st == "full" else 240
        panels = ["type_side", "type_front", "type_back", "walk_side", "walk_front", "walk_back"]
        frames = []
        W = 6 * 230
        for t in range(24):
            c = Image.new("RGBA", (W, H + 70), (226, 222, 232, 255))
            d = ImageDraw.Draw(c)
            for i, base in enumerate(panels):
                r = loop_panel(cs, base, H, t)
                if not r:
                    continue
                fr, lp = r
                c.alpha_composite(fr, (i * 230 + (230 - fr.width) // 2, H + 30 - fr.height))
                d.text((i * 230 + 115 - d.textlength(base, font=FONT) / 2, H + 40), base, fill=(60, 50, 80), font=FONT)
            frames.append(c)
        out[f"anim_{st}"] = save_gif(frames, f"{ck}_{st}_loops.gif")
    return out


FS = {"bookshelf": 1.8, "sofa": 0.85, "plant": 1.1, "floor_lamp": 1.6, "whiteboard": 1.7, "meeting_table": 0.75}
ROOMGEOM = {"wood": {"back_y": 570, "wall_m": 2.7}, "loft": {"back_y": 600, "wall_m": 3.0},
            "apartment": {"back_y": 580, "wall_m": 2.6}, "study": {"back_y": 580, "wall_m": 3.0}}


class Scene:
    def __init__(self, rk, tod, style):
        self.rk, self.tod, self.style = rk, tod, style
        self.room = img(M["rooms"][rk][tod])
        g = ROOMGEOM[rk]
        self.back_y, self.ppm0 = g["back_y"], g["back_y"] / g["wall_m"]
        self.F = M["rooms"][rk]["furniture"]
        self.fs = 1.0 if style == "full" else 0.7
        self.layers = []

    def ppm(self, y):
        return self.ppm0 * (1 + 0.5 * (y - self.back_y) / (1024 - self.back_y))

    def tint(self, im, kind):
        if self.tod != "night":
            return im
        a = np.array(im).astype(float)
        mul = (0.62, 0.6, 0.78) if kind == "furn" else (0.78, 0.76, 0.92)
        for i in range(3):
            a[..., i] *= mul[i]
        return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

    def furn(self, fk, view, x, y, height_m=None, height_px=None, mirror=False, top_px=None):
        e = self.F[fk][view]
        im = img(e["file"])
        if top_px is not None:
            k = top_px / (e["height"] - e.get("top_y", 0))
        elif height_px is not None:
            k = height_px / im.height
        else:
            k = self.ppm(y) * height_m * self.fs / im.height
        im = sc(im, k)
        if mirror:
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        self.layers.append((y, im, x - im.width / 2, y - im.height, "furn"))
        return im, k

    def put_rug(self, cx, y0, y1, w0, w1):
        e = self.F["rug"]["top"]
        im = img(e["file"])
        W = int(max(w0, w1)) + 2
        H = int(y1 - y0)
        quad = ((W - w0) / 2, 0, (W - w1) / 2, H, (W + w1) / 2, H, (W + w0) / 2, 0)
        src = (0, 0, 0, im.height, im.width, im.height, im.width, 0)
        coeffs = _persp(quad, src)
        out = im.transform((W, H), Image.PERSPECTIVE, coeffs, Image.BICUBIC)
        self.layers.append((-1, out, cx - W / 2, y0, "furn"))

    def char(self, ck, rel, k, feet_x, x, y):
        im = sc(img(rel), k)
        self.layers.append((y, im, x - feet_x * k, y - im.height, "char"))

    def render(self):
        c = self.room.copy()
        for y, im, x, top, kind in sorted(self.layers, key=lambda t: t[0]):
            c.alpha_composite(self.tint(im, kind), (round(x), round(top)))
        return c


def _persp(dst, src):
    A, Bv = [], []
    for (x, y), (X, Y) in zip(zip(dst[0::2], dst[1::2]), zip(src[0::2], src[1::2])):
        A.append([x, y, 1, 0, 0, 0, -X * x, -X * y])
        A.append([0, 0, 0, x, y, 1, -Y * x, -Y * y])
        Bv += [X, Y]
    return np.linalg.solve(np.array(A, float), np.array(Bv, float)).tolist()


def desk_side(S, ck, x, y, device):
    cs = M["characters"][ck][S.style]
    lp = cs["loops"]["type_side"]
    H = S.ppm(y) * 1.65 * (1 if S.style == "full" else 0.6)
    k = H / lp["stand_ref_px"]
    seat_px, top_px = lp["seat_h"] * k, lp["hand_h"] * k - 4
    left = x - lp["seat_cx"] * k
    ch = S.F["chair"]["side_left"]
    S.furn("chair", "side_left", x + 0.1 * ch["width"] * seat_px / (ch["height"] - ch["seat_y"]), y - 1,
           height_px=ch["height"] * seat_px / (ch["height"] - ch["seat_y"]))
    fr = img(lp["frames"][0])
    S.layers.append((y, sc(fr, k), left, y - lp["floor_y"] * k, "char"))
    hx = left + lp["hand_x"] * k
    tbl, tk = S.furn("work_table", "end", hx + 20, y + 2, top_px=top_px)
    ttop = y + 2 - tbl.height + S.F["work_table"]["end"]["top_y"] * tk
    dv = S.F[device]["side_turned"]
    dh = (0.62 if device == "desktop_pc" else 0.40) * top_px
    S.furn(device, "side_turned", hx + 20 - tbl.width * 0.22, ttop + 3, height_px=dh)
    S.layers[-1] = (y + 3, *S.layers[-1][1:])


def desk_front(S, ck, x, y, device):
    cs = M["characters"][ck][S.style]
    lp = cs["loops"]["type_front"]
    side = cs["loops"]["type_side"]
    H = S.ppm(y) * 1.65 * (1 if S.style == "full" else 0.6)
    k = H / lp["stand_ref_px"]
    ks = H / side["stand_ref_px"]
    top_px = side["hand_h"] * ks - 4
    ch = S.F["chair"]["front"]
    seat_px = lp["seat_h"] * k
    S.furn("chair", "front", x, y - 16, height_px=ch["height"] * seat_px / (ch["height"] - ch["seat_y"]))
    fr = img(lp["frames"][0])
    S.layers.append((y - 15, sc(fr, k), x - lp["seat_cx"] * k, y - 15 - lp["floor_y"] * k, "char"))
    tbl, tk = S.furn("work_table", "far_side", x, y, top_px=top_px)
    ttop = y - tbl.height + S.F["work_table"]["far_side"]["top_y"] * tk
    dh = (0.62 if device == "desktop_pc" else 0.40) * top_px
    S.furn(device, "back", x + tbl.width * 0.28, ttop + 3, height_px=dh)
    S.layers[-1] = (y + 1, *S.layers[-1][1:])


def stand(S, ck, pose, x, y, loop=None):
    cs = M["characters"][ck][S.style]
    H = S.ppm(y) * 1.65 * (1 if S.style == "full" else 0.6)
    if loop:
        lp = cs["loops"][loop]
        k = H / lp["stand_ref_px"]
        fr = img(lp["frames"][0])
        S.layers.append((y, sc(fr, k), x - fr.width * k / 2, y - fr.height * k, "char"))
        return
    e = cs["sprites"][pose]
    ref = e.get("stand_ref_px") or cs["sprites"]["stand_front"]["height"]
    k = H / ref
    S.char(ck, e["file"], k, e["feet_x"], x, y)


def mock(rk, tod, style):
    S = Scene(rk, tod, style)
    by = S.back_y
    S.put_rug(768, by + 150, by + 330, 520, 640)
    S.furn("bookshelf", "front", 150, by + 25, height_m=FS["bookshelf"])
    S.furn("whiteboard", "front", 560, by + 30, height_m=FS["whiteboard"])
    mt, mk = S.furn("meeting_table", "long_side", 900, by + 60, height_m=FS["meeting_table"])
    mtop = by + 60 - mt.height + S.F["meeting_table"]["long_side"].get("top_y", 0) * mk
    S.furn("drink", "front", 820, mtop + 6, height_m=0.25 if rk == "wood" else 0.4)
    S.layers[-1] = (by + 61, *S.layers[-1][1:])
    S.furn("plant", "front", 1440, by + 40, height_m=FS["plant"])
    S.furn("floor_lamp", "front", 1340, by + 30, height_m=FS["floor_lamp"])
    S.furn("sofa", "front", 1330, by + 330, height_m=FS["sofa"])
    if PHASE == "p1":
        desk_side(S, "claude", 330, 1000, "desktop_pc")
        desk_front(S, "gemini", 1080, by + 140, "laptop")
        stand(S, "deepseek", None, 760, 990, loop="walk_side")
        stand(S, "gpt", "talk", 640, by + 70)
    else:
        desk_side(S, "glm", 330, 1000, "desktop_pc")
        desk_front(S, "qwen", 1080, by + 140, "laptop")
        stand(S, "doubao", None, 760, 995, loop="walk_side")
        stand(S, "kimi", "talk", 640, by + 70)
        stand(S, "minimax", "wave", 1000, by + 260)
        stand(S, "grok", "idle_look", 300, by + 120)
        stand(S, "ernie", "wave", 560, by + 230)
    return save_jpg(S.render(), f"mock_{rk}_{tod}_{style}.jpg", 1536)


def room_reviews(rk):
    out = {}
    F = M["rooms"][rk]["furniture"]
    items = [(img(e["file"]), f"{fk} {v}") for fk, vs in F.items() for v, e in vs.items()]
    out["furniture"] = grid(items, 260, 220, 6, f"{rk}_furniture.jpg")
    for tod in ("day", "night"):
        out[tod] = save_jpg(img(M["rooms"][rk][tod]), f"{rk}_{tod}.jpg", 1536)
        for st in ("full", "chibi"):
            out[f"mock_{tod}_{st}"] = mock(rk, tod, st)
    return out


def masters():
    items = []
    for ck in CHARS_P:
        cs = M["characters"][ck]["chibi"]["sprites"]
        for n in ("turn_front", "turn_side_left", "turn_back"):
            if n in cs:
                items.append((img(cs[n]["file"]), f"{ck} {n[5:]}"))
    return grid(items, 260, 330, 6, "chibi_masters.jpg")


def face2():
    gp = M["characters"]["gpt"]
    items = [(img(e["file"]), "tall " + n[6:]) for n, e in sorted(gp["full"]["sprites"].items()) if n.startswith("face2_")]
    items += [(img(e["file"]), "chibi " + n[6:]) for n, e in sorted(gp["chibi"]["sprites"].items()) if n.startswith("face2_")]
    return grid(items, 260, 330, 4, "gpt_face2.jpg")


if __name__ == "__main__":
    os.makedirs(REV, exist_ok=True)
    R = {"chars": {}, "rooms": {}}
    if PHASE == "p1":
        copy_extras()
        json.dump(M, open(os.path.join(B, "manifest.json"), "w"), indent=1)
        R["face2"] = face2()
    R["masters"] = masters()
    for ck in CHARS_P:
        R["chars"][ck] = char_reviews(ck)
    for rk in ROOMS_P:
        R["rooms"][rk] = room_reviews(rk)
    if PHASE == "p1":
        shutil.copy(os.path.join(B, "portraits", "contact_portraits.jpg"), os.path.join(REV, "portraits.jpg"))
        R["portraits"] = "portraits.jpg"
    elif M.get("title"):
        R["title"] = save_jpg(img(M["title"]), "title_art.jpg", 1536)
    json.dump(R, open(os.path.join(REV, "review.json"), "w"), indent=1)
    for n in sorted(os.listdir(REV)):
        print(n, os.path.getsize(os.path.join(REV, n)))
