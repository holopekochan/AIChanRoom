"""Size every tall (full-height) character by her face instead of her height.

The tall drawings are packed so that standing is 400 px tall, which leaves faces at
different sizes: characters with long legs get small faces, and some loop sheets
(dance, cheer, eat, gift, petted, typing) were drawn with bigger heads than the
standing pose. This script measures the face in every drawing with the anime face
detector lbpcascade_animeface (nagadomi, MIT; downloaded, not committed) and writes
into each public/assets/chars/<id>/full.json:

  stand      400 * her face / the cast's median face, so every character's face
             shows at the same size on screen (the game divides by `stand`)
  poseScale  pose -> factor for poses whose face differs from her standing face by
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
        ks = {} if ch in SAME_SIZE_POSES else {p: round(k, 3) for p, k in ks.items()}
        plan[ch] = (ref, ks, med)
    target = st.median([r for r, _, _ in plan.values()])
    for ch, (ref, ks, med) in plan.items():
        stand = round(400 * ref / target, 1)
        print(f"{ch:16s} face {ref:5.1f}  size x{target / ref:.3f}  stand {stand}  poses {ks}")
        if a.dry:
            continue
        p = os.path.join(ROOT, ch, "full.json")
        d = json.load(open(p))
        d["stand"] = stand
        d["poseScale"] = ks
        d["faceSized"] = True
        json.dump(d, open(p, "w"), separators=(",", ":"))


if __name__ == "__main__":
    main()
