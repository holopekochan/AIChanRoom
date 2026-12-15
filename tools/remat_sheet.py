import argparse, json, os
import numpy as np
from PIL import Image

os.environ.setdefault('U2NET_HOME', '/tmp/u2net_cache')
from rembg import remove, new_session

SKIP_PAGES = {'full_redraw_cheer.webp', 'full_cute_stand.webp'}
CTX = 12
SOLID = 0.9

def frame_alpha(session, cell):
    a = np.asarray(cell, dtype=np.float32)
    old = a[..., 3] / 255.0
    rgb = a[..., :3]
    flat = rgb * old[..., None] + 255.0 * (1 - old[..., None])
    h, w = old.shape
    big = Image.new('RGB', (w + 2 * CTX, h + 2 * CTX), (255, 255, 255))
    big.paste(Image.fromarray(flat.astype(np.uint8)), (CTX, CTX))
    m = np.asarray(remove(big, session=session, only_mask=True), dtype=np.float32)[CTX:CTX + h, CTX:CTX + w] / 255.0
    keep = np.clip((m - 0.15) / 0.5, 0, 1)
    new = np.where(old >= SOLID, old, old * keep)
    sat = rgb.max(-1) - rgb.min(-1)
    haze = (new < 0.6) & (rgb.min(-1) > 200) & (sat < 30) & (m < 0.6)
    new[haze] = 0
    new[new < 18 / 255.0] = 0
    return new

def remat(cid, style, session, out_root):
    base = f'public/assets/chars/{cid}'
    d = json.load(open(f'{base}/{style}.json'))
    pages = {}
    for key, fr in d['frames'].items():
        page = d['pages'][fr[0]]
        if page in SKIP_PAGES:
            continue
        pages.setdefault(page, []).append(fr[1:5])
    done = []
    for page, rects in sorted(pages.items()):
        src = f'{base}/{page}'
        im = Image.open(src).convert('RGBA')
        arr = np.array(im)
        seen = set()
        for x, y, w, h in rects:
            if (x, y, w, h) in seen or w <= 0 or h <= 0:
                continue
            seen.add((x, y, w, h))
            cell = Image.fromarray(arr[y:y + h, x:x + w])
            arr[y:y + h, x:x + w, 3] = np.round(frame_alpha(session, cell) * 255).astype(np.uint8)
        dst = os.path.join(out_root, cid, page) if out_root else src
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        Image.fromarray(arr).save(dst, 'WEBP', lossless=True, quality=100, method=6)
        done.append((page, len(seen)))
        print(f'{cid} {page}: {len(seen)} frames', flush=True)
    return done

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('chars', nargs='+')
    ap.add_argument('--style', default='full')
    ap.add_argument('--out', default=None)
    args = ap.parse_args()
    s = new_session('isnet-anime')
    for c in args.chars:
        remat(c, args.style, s, args.out)
