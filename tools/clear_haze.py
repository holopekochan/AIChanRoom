"""Clear the pale haze left around character drawings by background removal.

A pixel is haze when it is partly transparent (alpha < 190, or a light grey with
alpha < 235) AND it touches the transparent outside through other haze pixels.
Opaque or inner parts of a drawing are kept. GPT-chan keeps her see-through veil
and wings: for her only light grey haze is cleared.

usage: python tools/clear_haze.py [char or char/style ...]   (default: every character)
"""
import glob, json, sys
from collections import deque
import numpy as np
from PIL import Image

def haze_mask(a, strong=True):
    rgb = a[..., :3].astype(int); al = a[..., 3].astype(int)
    sat = rgb.max(-1) - rgb.min(-1); val = rgb.min(-1)
    cand = ((al < 235) & (sat < 45) & (val > 150)) | ((al > 0) & (al < 40))
    if strong:
        # the soft shadowy glow (any colour) that fades out from the outline
        cand |= (al > 0) & (al < 190)
    h, w = al.shape
    seen = al == 0
    out = np.zeros((h, w), bool)
    q = deque(zip(*np.where(seen)))
    while q:
        y, x = q.popleft()
        for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if 0 <= ny < h and 0 <= nx < w and not seen[ny, nx] and cand[ny, nx]:
                seen[ny, nx] = True; out[ny, nx] = True; q.append((ny, nx))
    return out

chars = sys.argv[1:] or sorted({p.split('/')[-2] for p in glob.glob('public/assets/chars/*/*.json')})
for c in chars:
    c, _, style = c.partition('/')
    for jf in sorted(glob.glob(f'public/assets/chars/{c}/{style or "*"}.json')):
        j = json.load(open(jf))
        if 'pages' not in j: continue
        d = jf.rsplit('/', 1)[0]
        pages = [np.array(Image.open(f'{d}/{p}').convert('RGBA')) for p in j['pages']]
        touched = set()
        n = 0
        for fr in j['frames'].values():
            pg, x, y, w, h = fr[:5]
            a = pages[pg][y:y + h, x:x + w]
            m = haze_mask(a, strong=(c != 'gpt')); n += int(m.sum())
            if m.any(): touched.add(pg)
            a[..., 3][m] = 0
        for i, (p, arr) in enumerate(zip(j['pages'], pages)):
            if i not in touched: continue
            Image.fromarray(arr).save(f'{d}/{p}', quality=92, method=6, alpha_quality=100)
        print(jf, 'cleared', n)
