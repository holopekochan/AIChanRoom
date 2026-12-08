"""Size every tall (full-height) character by her face instead of her height.

The tall drawings are packed so that standing is 400 px tall, which leaves faces at
different sizes: characters with long legs get small faces, and some loop sheets
(dance, cheer, eat, gift, petted, typing) were drawn with bigger heads than the
standing pose. This script measures the face in every drawing with the anime face
detector lbpcascade_animeface (nagadomi, MIT; downloaded, not committed) and writes
into each public/assets/chars/<id>/full.json:

  stand      400 * her face / the cast's median face, never shrinking anyone and growing
             by at most 10 %, so faces
             show at close to the same size on screen (the game divides by `stand`)
  poseScale  by default: cheer sized so her last cheer frame (standing, arms down) is as tall as stand_front;
             MiniMax's happy_jump and pet_cat fixed at 0.8; every other pose 1.
             Loops in REDRAWN were redrawn at her standing proportions and packed at her size: never scaled.
             With --per-pose instead (off: shrinking the big-head loops made characters jump in size)
             pose -> factor for poses whose face differs from her standing face by
             more than 6 % (loops) or 12 % (single drawings); poses without a readable face (back and side views)
             follow their front sibling, or keep 1
  faceSized  true (the game then drops ERNIE's tall wheelchair boost)

Sleeping poses are left alone: the game sizes those itself.

  pip install "opencv-python-headless<5" pillow numpy
  python3 tools/face_size.py [--cache faces.json] [--dry]
"""
import argparse, json, math, os, statistics as st, urllib.request

ROOT = os.path.join(os.path.dirname(__file__), "..", "public", "assets", "chars")
CASCADE_URL = "https://raw.githubusercontent.com/nagadomi/lbpcascade_animeface/master/lbpcascade_animeface.xml"
REF_POSES = ["stand_ref", "stand_front", "wave", "think", "talk", "present", "idle_look", "sit_type_front"]
SIBLING = {
    "walk_side": "walk_front", "walk_back": "walk_front",
    "sit_type_back": "sit_type_front", "sit_type_side_left": "sit_type_front",
    "face2_stand_front": "stand_front", "face2_wave": "wave", "face2_sit_type_front": "sit_type_front",
    "face2_walk_side": "walk_front", "face2_type_front": "type_front", "face2_dance": "dance",
}
SKIP = ("sleep", "chair_empty")
# the detector reads a turned head or raised arms as a smaller face: never trust these,
# nor any back or side view
UNREADABLE = {"idle_look", "idle_stretch", "stand_side_left", "stand_back", "whiteboard", "water"}
SIBLING_STAND = {"stand_back": "stand_front", "stand_side_left": "stand_front"}
# ERNIE sits in her wheelchair in every pose: resizing a pose would make the chair grow and shrink
SAME_SIZE_POSES = {"ernie"}
# loops are packed at her standing height; the standing ones (petted, dance, eat, gift) already show her standing
# body and stay at 1. Cheer is packed by its tallest frame (arms up), so it is sized by its last frame, where she
# stands again with arms down: that frame's height is matched to stand_front. MiniMax's jump and crouch have no
# standing frame and keep a fixed size.
BODY_FRAME = {"cheer": -1}
FIXED_POSE = {"happy_jump": 0.8, "pet_cat": 0.8}
BODY_NOISE = 0.04
REDRAWN = {"deepseek": ("dance", "cheer", "eat", "petted", "gift"), "gpt": ("dance", "cheer", "eat", "petted")}
NOISE_LOOP = 0.06  # loops: median of several frames
NOISE_SINGLE = 0.12  # one drawing: the detector alone wobbles about 8 %


def detect_all(cache):
    if cache and os.path.exists(cache):
        raw = json.load(open(cache))
        return {c: {n: (v[0] if isinstance(v, list) else v) for n, v in r.items()} for c, r in raw.items()}
    import cv2, numpy as np
    from PIL import Image
    xml = os.path.join(os.path.dirname(cache or "/tmp/x"), "lbpcascade_animeface.xml")
    if not os.path.exists(xml):
        urllib.request.urlretrieve(CASCADE_URL, xml)
    casc = cv2.CascadeClassifier(xml)

    def meas(im):
        w, h = im.size
        bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
        bg.alpha_composite(im)
        sizes = []
        for S in (2.5, 3, 3.5, 4):
            g = np.array(bg.convert("RGB").resize((int(w * S), int(h * S)), Image.LANCZOS))
            g = cv2.equalizeHist(cv2.cvtColor(g, cv2.COLOR_RGB2GRAY))
            fs = casc.detectMultiScale(g, scaleFactor=1.03, minNeighbors=4, minSize=(int(25 * S), int(25 * S)))
            fs = [f for f in fs if (f[1] + f[3] / 2) / S < h * 0.5]  # a face in the top half
            if len(fs):
                sizes.append(max(f[2] for f in fs) / S)
        return st.median(sizes) if len(sizes) >= 2 else None

    out = {}
    for ch in sorted(os.listdir(ROOT)):
        p = os.path.join(ROOT, ch, "full.json")
        if not os.path.exists(p):
            continue
        d = json.load(open(p))
        pages = [Image.open(os.path.join(ROOT, ch, pg)).convert("RGBA") for pg in d["pages"]]
        out[ch] = {n: meas(pages[f[0]].crop((f[1], f[2], f[1] + f[3], f[2] + f[4]))) for n, f in d["frames"].items()}
        print(ch, sum(1 for v in out[ch].values() if v), "/", len(out[ch]), "faces found", flush=True)
    if cache:
        json.dump(out, open(cache, "w"))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", help="face measurements file to reuse or write")
    ap.add_argument("--dry", action="store_true")
    ap.add_argument("--per-pose", action="store_true", help="also resize poses whose face differs (off: the owner found the size jumps worse)")
    a = ap.parse_args()
    faces = detect_all(a.cache)
    plan = {}
    for ch, res in faces.items():
        d = json.load(open(os.path.join(ROOT, ch, "full.json")))
        med = {}
        for pn, pz in d["poses"].items():
            v = [res[f] for f in pz["frames"] if res.get(f)]
            if v and len(v) >= max(1, math.ceil(len(pz["frames"]) / 2)):
                med[pn] = st.median(v)
        ref = st.median([med[p] for p in REF_POSES if p in med])
        ks = {}
        for pn in d["poses"]:
            if pn.startswith(SKIP):
                continue
            m = med.get(pn)
            if pn in UNREADABLE or "back" in pn or "side" in pn or m is None or not 0.8 <= m / ref <= 1.8:
                continue
            noise = NOISE_LOOP if len(d["poses"][pn]["frames"]) > 1 else NOISE_SINGLE
            if abs(ref / m - 1) >= noise:
                ks[pn] = ref / m
        for pn in d["poses"]:
            sib = SIBLING.get(pn) or SIBLING_STAND.get(pn)
            if pn not in ks and not pn.startswith(SKIP) and sib in ks and (pn not in med or pn in UNREADABLE or "back" in pn or "side" in pn):
                ks[pn] = ks[sib]
        full_ks = dict(ks)
        ks = {} if ch in SAME_SIZE_POSES else {p: round(k, 3) for p, k in ks.items()}
        plan[ch] = (ref, ks, med, full_ks)
    target = st.median([r for r, _, _, _ in plan.values()])
    # faces are drawn bigger on some characters (MiniMax): matching them fully made her far too small,
    # so the size change per character is capped
    CAP = 0.10
    for ch, (ref, ks, med, full) in plan.items():
        stand = round(400 * min(1.0, max(1 - CAP, ref / target)), 1)  # grow small faces, never shrink anyone
        if ch in SAME_SIZE_POSES:  # ERNIE: her face is small next to her big wheelchair; uncapped, or she looks too small
            stand = round(400 * min(1.0, ref / target), 1)
        print(f"{ch:16s} face {ref:5.1f}  size x{400 / stand:.3f}  stand {stand}  poses {ks}")
        if a.dry:
            continue
        p = os.path.join(ROOT, ch, "full.json")
        d = json.load(open(p))
        d["stand"] = stand
        if a.per_pose:
            d["poseScale"] = ks
        else:
            sf_ay = d["frames"][d["poses"]["stand_front"]["frames"][0]][6]
            d["poseScale"] = {}
            if ch not in SAME_SIZE_POSES:
                for pn, idx in BODY_FRAME.items():
                    if pn in d["poses"]:
                        k = sf_ay / d["frames"][d["poses"][pn]["frames"][idx]][6]
                        if abs(k - 1) >= BODY_NOISE:
                            d["poseScale"][pn] = round(k, 3)
                for pn, k in FIXED_POSE.items():
                    if pn in d["poses"]:
                        d["poseScale"][pn] = k
        for pn in REDRAWN.get(ch, ()):
            d["poseScale"].pop(pn, None)
        d["faceSized"] = True
        json.dump(d, open(p, "w"), separators=(",", ":"))


if __name__ == "__main__":
    main()
