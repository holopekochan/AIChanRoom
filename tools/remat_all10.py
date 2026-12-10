import os, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

os.environ['U2NET_HOME'] = '/tmp/u2net_cache'
from rembg import remove, new_session

art = '/home/cyrus/.gemini/antigravity/brain/fca079ee-ac97-4dc8-bff1-a65946d6eef0'
session = new_session('isnet-anime')

SPECS = {
    'claude':  (f'{art}/claude_cheer_v3b_raw_1796797600422.jpg',          f'{art}/claude_stand_front_raw_1796796377689.jpg',       [1.0]*6),
    'qwen':    (f'{art}/qwen_cheer_v3_raw_1796825553841.jpg',             f'{art}/qwen_cute_stand_front_raw_1796829512226.jpg',    [1.0]*6),
    'kimi':    (f'{art}/kimi_cheer_v3_raw_refined_1796831066290.jpg',     f'{art}/kimi_cute_stand_front_raw_1796830936308.jpg',    [1.0]*6),
    'doubao':  (f'{art}/doubao_cheer_v3_raw_1796848099366.jpg',           f'{art}/doubao_cute_sf_raw_1796848033194.jpg',           [1.0]*6),
    'glm':     (f'{art}/glm_cheer_v3_raw_1796848117179.jpg',              f'{art}/glm_cute_sf_raw_1796848071211.jpg',              [1.0]*6),
    'grok':    (f'{art}/grok_cheer_v3_raw_1796848401096.jpg',             f'{art}/grok_cute_sf_raw_1796848368324.jpg',             [1.0]*6),
    'gemini':  (f'{art}/gemini_cheer_v3_final_raw_1796885033103.jpg',     f'{art}/gemini_cute_sf_raw_1796884892504.jpg',           [1.0]*6),
    'minimax': (f'{art}/minimax_cheer_v3_raw_1796884993738.jpg',          f'{art}/minimax_cute_sf_raw_1796884930997.jpg',          [1.0]*6),
    'ernie':   (f'{art}/ernie_cheer_v3_raw_1796885332268.jpg',            f'{art}/ernie_cute_sf_raw_1796885270571.jpg',            [1.0]*6),
    'gpt':     (f'{art}/gpt_cheer_v3_raw_1796885302051.jpg',              f'{art}/gpt_cute_sf_raw_1796885274501.jpg',              [1.0, 1.0, 1.02, 0.94, 1.0, 1.0]),
}

def matte_cell(cell_rgb):
    out = remove(cell_rgb, session=session).convert('RGBA')

    arr = np.array(out)
    arr[arr[:, :, 3] < 18, 3] = 0
    out = Image.fromarray(arr)
    bb = out.getbbox()
    return out.crop(bb) if bb else out

claude_ef_path = f'{art}/claude_v3_eye_fix_raw_1796798225468.jpg'

for cid, (sleek_jpg, cute_jpg, frame_muls) in SPECS.items():
    base = f'public/assets/chars/{cid}'
    with open(f'{base}/full.json') as f:
        d = json.load(f)
    with open(f'{base}/full_cute.json') as f:
        dc = json.load(f)

    sf_h = float(d['frames'][d['poses']['stand_front']['frames'][0]][4])

    raw = Image.open(sleek_jpg).convert('RGB')
    W, H = raw.size
    cw, rh = W / 5.0, H / 2.0
    ref_cell = matte_cell(raw.crop((0, 0, int(cw), int(rh))))
    base_s = sf_h / ref_cell.height

    v3_frames = []
    idx = 0
    for r in range(2):
        for c in range(1, 4):
            k = matte_cell(raw.crop((int(c*cw), int(r*rh), int((c+1)*cw), int((r+1)*rh))))
            sc = base_s * frame_muls[idx]
            v3_frames.append(k.resize((round(k.width*sc), round(k.height*sc)), Image.LANCZOS))
            idx += 1

    if cid == 'claude' and os.path.exists(claude_ef_path):
        ef = Image.open(claude_ef_path).convert('RGB')
        efW, efH = ef.size
        ef_ref = matte_cell(ef.crop((0, 0, int(efW*0.33), efH)))
        ef_s = 400.0 / ef_ref.height
        f0 = matte_cell(ef.crop((int(efW*0.33), 0, int(efW*0.66), efH)))
        f0 = f0.resize((round(f0.width*ef_s), round(f0.height*ef_s)), Image.LANCZOS)
        f1 = matte_cell(ef.crop((int(efW*0.66), 0, efW, efH)))
        f1 = f1.resize((round(f1.width*ef_s), round(f1.height*ef_s)), Image.LANCZOS)

        p_sf, x_sf, y_sf, w_sf, h_sf = d['frames'][d['poses']['stand_front']['frames'][0]][:5]
        old_sf = Image.open(f'{base}/{d["pages"][p_sf]}').convert('RGBA').crop((x_sf, y_sf, x_sf+w_sf, y_sf+h_sf))
        sf_cx = old_sf.width // 2
        def graft_eyes(dst_im, dx_l, dy_l, dx_r, dy_r):
            dst = dst_im.copy()
            dcx = dst.width // 2
            for (x0, y0, x1, y1, dx, dy) in [(27, 30, 41, 42, dx_l, dy_l), (47, 30, 61, 42, dx_r, dy_r)]:
                patch = old_sf.crop((sf_cx - 45 + x0, y0, sf_cx - 45 + x1, y1))
                pw, ph = patch.size
                mask = Image.new('L', (pw, ph), 0)
                ImageDraw.Draw(mask).ellipse((1, 1, pw - 2, ph - 2), fill=255)
                mask = mask.filter(ImageFilter.GaussianBlur(1.2))
                dst.paste(patch, (dcx - 45 + x0 + dx, y0 + dy), mask)
            return dst
        v3_frames[0] = graft_eyes(f0, 1, 1, 2, 1)
        v3_frames[1] = graft_eyes(f1, 1, 0, 1, 0)

    pad = 4
    p_idx = d['pages'].index('full_redraw_cheer.webp')
    total_w = sum(im.width + pad for im in v3_frames) + pad
    max_h = max(im.height for im in v3_frames) + pad * 2
    page_img = Image.new('RGBA', (total_w, max_h), (0, 0, 0, 0))
    x = pad
    for i, im in enumerate(v3_frames):
        page_img.paste(im, (x, pad), im)
        a = np.array(im)[:, :, 3]
        bh = max(1, int(im.height * 0.15))
        xs = np.where(a[im.height - bh:, :] > 20)[1]
        ax = float(np.median(xs)) if len(xs) else im.width / 2.0
        d['frames'][f'l:cheer:{i}'] = [p_idx, x, pad, im.width, im.height, round(ax, 1), float(im.height), None, None, None]
        x += im.width + pad
    page_img.save(f'{base}/full_redraw_cheer.webp', 'WEBP', lossless=True, quality=100, method=6)
    with open(f'{base}/full.json', 'w') as f:
        json.dump(d, f, separators=(',', ':'))

    raw_c = Image.open(cute_jpg).convert('RGB')
    cW, cH = raw_c.size
    center = matte_cell(raw_c.crop((int(cW*0.34), 0, int(cW*0.66), cH)))
    cute_sf = center.resize((round(center.width * (sf_h / center.height)), round(sf_h)), Image.LANCZOS)
    cute_page = Image.new('RGBA', (cute_sf.width + pad * 2, cute_sf.height + pad * 2), (0, 0, 0, 0))
    cute_page.paste(cute_sf, (pad, pad), cute_sf)
    cute_page.save(f'{base}/full_cute_stand.webp', 'WEBP', lossless=True, quality=100, method=6)
    cp_idx = dc['pages'].index('full_cute_stand.webp')
    a = np.array(cute_sf)[:, :, 3]
    bh = max(1, int(cute_sf.height * 0.15))
    xs = np.where(a[cute_sf.height - bh:, :] > 20)[1]
    ax = float(np.median(xs)) if len(xs) else cute_sf.width / 2.0
    dc['frames']['s:stand_front'] = [cp_idx, pad, pad, cute_sf.width, cute_sf.height, round(ax, 1), float(cute_sf.height), None, None, None]
    with open(f'{base}/full_cute.json', 'w') as f:
        json.dump(dc, f, separators=(',', ':'))

    print(f'ISNET-ANIME {cid:8s}: sleek={[im.size for im in v3_frames]} cute={cute_sf.size}')
