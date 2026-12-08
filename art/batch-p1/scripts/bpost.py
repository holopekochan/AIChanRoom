import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import slice as sl
import artlib as al
import batch

B = batch.B
RAW = os.path.join(B, "raw")
SPR = os.path.join(B, "sprites")
FONT = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 18)
FURN_VIEWS = {"work_table": ["sitter_side", "far_side", "end"], "chair": ["front", "back", "side_left"],
              "desktop_pc": ["front", "back", "side_turned"], "laptop": ["front", "back", "side_turned"],
              "meeting_table": ["long_side", "other_side", "end"]}
FLIP = {("wood", "laptop", "side_turned")}
WHEEL_RATIO = 0.72
MIRROR_SHEETS = {"gpt_c_typeback"}
SEAT_MATCH = {"type_side": "sit_type_side_left", "type_front": "sit_type_front", "type_back": "sit_type_back"}


def save(a, rel):
    p = os.path.join(SPR, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    Image.fromarray(a).save(p, optimize=True)
    return "sprites/" + rel


def raw_path(j):
    sub = j.get("char", "rooms")
    return os.path.join(RAW, sub, j["id"] + ".png")


def process_char(ck, jobs, man, checks):
    cm = man.setdefault("characters", {}).setdefault(ck, {"full": {"sprites": {}, "loops": {}},
                                                           "chibi": {"sprites": {}, "loops": {}}})
    seat_info = {}
    wheel = bool(batch.CHARS[ck].get("wheelchair"))
    order = sorted(jobs, key=lambda j: 0 if j["kind"] == "seat" else 1)
    for j in order:
        p = raw_path(j)
        if not os.path.exists(p):
            checks.append({"id": j["id"], "problem": "missing"})
            continue
        st = j["style"]
        a = al.load_rgba(p)
        if j["id"] in MIRROR_SHEETS:
            a = np.ascontiguousarray(a[:, ::-1])
            checks.append({"id": j["id"], "problem": "sheet mirrored so the back ornaments sit on the side the tall back view shows"})
        if al.is_hazy(a):
            a = al.dehaze(a)
            checks.append({"id": j["id"], "problem": "hazy background removed in code"})
        box = None
        if j["kind"] in ("seat", "loop_type") or j["id"].endswith("face2"):
            a, box = al.key_magenta(a)
        try:
            fr, note = al.split_sheet(a, j["n"], box)
        except al.CountError as e:
            checks.append({"id": j["id"], "problem": f"figure count: {e}"})
            continue
        if note:
            checks.append({"id": j["id"], "problem": f"{note} touching figure(s) split by a column cut"})
        hs = [f["img"].shape[0] for f in fr]
        if j["kind"] == "static":
            for f, name in zip(fr, j["names"]):
                rel = save(f["img"], f"{ck}/{st}/{name}.png")
                cm[st]["sprites"][name] = {"file": rel, "width": int(f["img"].shape[1]), "height": int(f["img"].shape[0]),
                                           "feet_x": sl.feet_x(f["img"][..., 3] >= 96), "sheet": j["id"],
                                           "sheet_ref_px": int(max(hs))}
                if wheel:
                    cm[st]["sprites"][name]["stand_ref_px"] = int(max(hs) / WHEEL_RATIO)
                if "side_left" in name:
                    s = al.faces_left_score(f["img"])
                    if s < -0.05:
                        checks.append({"id": j["id"], "problem": f"{name} may face right (score {s:.2f})"})
            if j["id"].endswith("_c_backstand"):
                cm[st]["sprites"]["turn_back"] = dict(cm[st]["sprites"]["stand_back"], note="back view redrawn to match the tall back view")
            stand = [h for h, n in zip(hs, j["names"]) if n.startswith(("stand", "turn", "wave"))]
            if len(stand) >= 2 and (max(stand) - min(stand)) / max(stand) > 0.15:
                checks.append({"id": j["id"], "problem": f"standing heights differ {min(stand)}-{max(stand)} px"})
        elif j["kind"] == "seat":
            ref = fr[0]["img"].shape[0]
            for f, name in zip(fr, j["names"]):
                e = {"file": save(f["img"], f"{ck}/{st}/{name}.png"), "width": int(f["img"].shape[1]),
                     "height": int(f["img"].shape[0]), "feet_x": sl.feet_x(f["img"][..., 3] >= 96), "stand_ref_px": int(ref),
                     "seat_h": f["seat_h"], "seat_cx": f["seat_cx"]}
                if name == "sit_type_side_left" and f["seat_h"]:
                    e["hand_h"], e["hand_x"] = al.hand_row(f["img"], f["seat_h"], 0.25 if st == "full" else 0.08)
                if name.startswith("sit"):
                    ratio = f["img"].shape[0] / ref
                    e["seated_over_standing"] = round(ratio, 3)
                    lim = 0.81 if st == "full" else 0.90
                    if ratio > lim:
                        checks.append({"id": j["id"], "problem": f"{name} seated/standing {ratio:.2f} > {lim}"})
                    if not f["seat_h"]:
                        checks.append({"id": j["id"], "problem": f"{name}: no magenta box found"})
                cm[st]["sprites"][name] = e
                seat_info[(st, name)] = e
        elif j["kind"] in ("loop_type", "loop_wheel"):
            base = j["names"][0].rsplit("_", 1)[0]
            imgs, offs, pos0 = al.register_upper(fr)
            files = [save(im, f"{ck}/{st}/{n}.png") for im, n in zip(imgs, j["names"])]
            hmax = max(hs)
            if j["kind"] == "loop_wheel":
                vstand = hmax / WHEEL_RATIO
            else:
                match = seat_info.get((st, SEAT_MATCH[base]))
                vstand = hmax * match["stand_ref_px"] / match["height"] if match else None
                if not match:
                    checks.append({"id": j["id"], "problem": "no seat sheet to scale against"})
            f0 = fr[0]
            hh, hx = (al.hand_row(f0["img"], f0["seat_h"], 0.25 if st == "full" else 0.08)
                      if base == "type_side" and f0["seat_h"] else (None, None))
            floor_y = pos0[1] + f0["img"].shape[0]
            cm[st]["loops"][base] = {"frames": files, "fps": 10, "width": int(imgs[0].shape[1]),
                                     "height": int(imgs[0].shape[0]), "stand_ref_px": round(vstand, 1) if vstand else None,
                                     "floor_y": int(floor_y), "seat_h": f0["seat_h"],
                                     "seat_cx": int(pos0[0] + f0["seat_cx"]) if f0["seat_cx"] is not None else None,
                                     "hand_h": hh, "hand_x": int(pos0[0] + hx) if hx is not None else None,
                                     "offsets": offs}
            if not f0["seat_h"] and j["kind"] == "loop_type":
                checks.append({"id": j["id"], "problem": "frame 1 has no magenta box"})
            if base == "type_side":
                bad = [n for f, n in zip(fr, j["names"]) if al.faces_left_score(f["img"]) < -0.05]
                if bad:
                    checks.append({"id": j["id"], "problem": f"may face right: {bad}"})
        elif j["kind"] == "loop_walk":
            groups = [(j["names"], fr)]
            if j["id"].endswith("walkfb"):
                groups = [(j["names"][:4], fr[:4]), (j["names"][4:], fr[4:])]
            for names, frs in groups:
                base = names[0].rsplit("_", 1)[0]
                imgs, offs, pos0 = al.register_walk(frs)
                files = [save(im, f"{ck}/{st}/{n}.png") for im, n in zip(imgs, names)]
                cm[st]["loops"][base] = {"frames": files, "fps": 10, "width": int(imgs[0].shape[1]),
                                         "height": int(imgs[0].shape[0]),
                                         "stand_ref_px": int(max(f["img"].shape[0] for f in frs) / (WHEEL_RATIO if wheel else 1)),
                                         "offsets": offs}
                if base == "walk_side":
                    bad = [n for f, n in zip(frs, names) if al.faces_left_score(f["img"]) < -0.05]
                    if bad:
                        checks.append({"id": j["id"], "problem": f"may face right: {bad}"})


def process_room(rk, jobs, man, checks):
    rm = man.setdefault("rooms", {}).setdefault(rk, {"furniture": {}})
    for j in jobs:
        p = raw_path(j)
        if not os.path.exists(p):
            checks.append({"id": j["id"], "problem": "missing"})
            continue
        if j["kind"] == "room":
            im = Image.open(p).convert("RGB")
            rel = f"rooms/{j['id']}.jpg"
            os.makedirs(os.path.join(B, "rooms"), exist_ok=True)
            im.save(os.path.join(B, rel), quality=92)
            rm[j["id"].split("_", 1)[1]] = rel
            continue
        fk = j["id"].split("_", 1)[1]
        a = al.load_rgba(p)
        if fk != "rug" and al.is_hazy(a):
            a = al.dehaze(a)
            checks.append({"id": j["id"], "problem": "hazy background removed in code"})
        if j["n"] > 1:
            try:
                fr, note = al.groups_by_gaps(a, j["n"]), 0
            except al.CountError as e:
                checks.append({"id": j["id"], "problem": f"figure count: {e}"})
                continue
        else:
            x0, y0, x1, y1 = sl.bbox(a[..., 3] >= 48)
            fr, note = [{"img": a[y0:y1, x0:x1], "bbox": (x0, y0, x1, y1)}], 0
        if note:
            checks.append({"id": j["id"], "problem": f"{note} pieces split by a column cut"})
        views = FURN_VIEWS.get(fk, ["front", "back", "side"]) if j["n"] > 1 else ["top"]
        rm["furniture"][fk] = {}
        for f, v in zip(fr, views):
            img = f["img"]
            if (rk, fk, v) in FLIP:
                img = np.ascontiguousarray(img[:, ::-1])
            e = {"file": save(img, f"rooms/{rk}/{fk}_{v}.png"), "width": int(img.shape[1]), "height": int(img.shape[0])}
            m = img[..., 3] >= 96
            if fk in ("work_table", "meeting_table"):
                e["top_y"] = al.widest_band_top(m)
            if fk in ("chair", "sofa"):
                w = m.sum(axis=1)
                lo = int(0.35 * len(w))
                seg = w[lo:int(0.85 * len(w))]
                e["seat_y"] = lo + int(np.argmax(seg >= 0.95 * seg.max()))
            if fk in ("desktop_pc", "laptop"):
                r, g, b = (img[..., i].astype(int) for i in range(3))
                scr = (b > 190) & (b - r > 20) & (g > 170) & (img[..., 3] > 200)
                if scr.any():
                    e["screen_bbox"] = list(sl.bbox(scr))
            rm["furniture"][fk][v] = e


def main(phase="p1"):
    chars, rooms, sfx = (batch.PHASE1, ["wood", "loft"], "") if phase == "p1" else (batch.PHASE2, ["apartment", "study"], "_p2")
    jobs = batch.all_jobs(chars, rooms)
    man, checks = {}, []
    for ck in chars:
        process_char(ck, [j for j in jobs if j.get("char") == ck], man, checks)
    for rk in rooms:
        process_room(rk, [j for j in jobs if j.get("room") == rk], man, checks)
    if phase == "p2":
        t = os.path.join(RAW, "title", "title_art.png")
        if os.path.exists(t):
            os.makedirs(os.path.join(B, "title"), exist_ok=True)
            Image.open(t).convert("RGB").save(os.path.join(B, "title", "title_art.png"))
            man["title"] = "title/title_art.png"
        else:
            checks.append({"id": "title_art", "problem": "missing"})
    json.dump(man, open(os.path.join(B, f"manifest{sfx}.json"), "w"), indent=1)
    checks = [c for c in checks if "may face right" not in c["problem"]]
    json.dump(checks, open(os.path.join(B, f"checks{sfx}.json"), "w"), indent=1)
    for c in checks:
        print(c)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "p1")
