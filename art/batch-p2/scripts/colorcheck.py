import json, os, sys
import numpy as np
from PIL import Image

B = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out", "batch")


def vivid(path):
    a = np.asarray(Image.open(os.path.join(B, path)).convert("RGBA")).astype(float)
    op = a[..., 3] > 200
    rgb = a[..., :3][op] / 255.0
    mx, mn = rgb.max(axis=1), rgb.min(axis=1)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    return float((sat > 0.25).mean())


out = []
for mf in ("manifest.json", "manifest_p2.json"):
    M = json.load(open(os.path.join(B, mf)))
    for ck, cm in M["characters"].items():
        for st in ("full", "chibi"):
            sp = cm[st]["sprites"]
            pairs = {"front": sp.get("stand_front"), "back": sp.get("stand_back"), "side": sp.get("stand_side_left")}
            def ref_for(name):
                for k in ("front", "back", "side"):
                    if k in name and pairs.get(k):
                        return pairs[k]
                return pairs["front"]
            items = [(n, lp["frames"][i]) for n, lp in cm[st]["loops"].items() if n.startswith("type")
                     for i in range(len(lp["frames"]))]
            items += [(n, sp[n]["file"]) for n in ("sit_type_front", "sit_type_back", "sit_type_side_left") if n in sp]
            for name, f in items:
                r = ref_for(name)
                if not r:
                    continue
                base = vivid(r["file"])
                ratio = vivid(f) / max(base, 1e-6)
                out.append({"char": ck, "style": st, "sprite": os.path.basename(f), "vivid_ratio": round(ratio, 2),
                            "flag": ratio < 0.7})
json.dump(out, open(os.path.join(B, "colorcheck.json"), "w"), indent=1)
bad = [o for o in out if o["flag"]]
print(len(out), "checked,", len(bad), "flagged")
for o in bad:
    print(o)
