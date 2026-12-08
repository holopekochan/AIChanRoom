import json, os, sys, glob
import numpy as np
from PIL import Image

B = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out", "batch", "raw")
bad = []
for p in sorted(glob.glob(os.path.join(B, "*", "*.png"))):
    if "/rooms/" in p and ("_day" in p or "_night" in p):
        continue
    a = np.array(Image.open(p).convert("RGBA"))[..., 3]
    edge = np.concatenate([a[:30].ravel(), a[-30:].ravel(), a[:, :30].ravel(), a[:, -30:].ravel()])
    med = float(np.median(edge))
    p90 = float(np.percentile(edge, 90))
    if med > 12 or p90 > 60:
        bad.append({"file": os.path.relpath(p, B), "edge_median": med, "edge_p90": p90})
json.dump(bad, open(os.path.join(B, "..", "haze.json"), "w"), indent=1)
for b in bad:
    print(b)
print(len(bad))
