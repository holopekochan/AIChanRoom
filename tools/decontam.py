import numpy as np
from PIL import Image
chars = ['claude','qwen','kimi','doubao','glm','grok','gemini','minimax','ernie','gpt']
for cid in chars:
    for fn in ('full_redraw_cheer.webp','full_cute_stand.webp'):
        p = f'public/assets/chars/{cid}/{fn}'
        arr = np.array(Image.open(p).convert('RGBA')).astype(np.float32)
        rgb, a = arr[..., :3], arr[..., 3] / 255.0

        a2 = np.clip((a - 0.22) / 0.70, 0, 1)

        m = (a > 0.02) & (a < 0.999)
        safe = np.maximum(a, 0.05)[..., None]
        fg = (rgb - (1 - safe) * 255.0) / safe
        rgb = np.where(m[..., None], np.clip(fg, 0, 255), rgb)

        lum = rgb.mean(-1); sat = rgb.max(-1) - rgb.min(-1)
        haze = (a2 < 0.85) & (arr[..., :3].mean(-1) > 215) & (sat < 30)
        a2[haze] = 0
        out = np.dstack([rgb, a2 * 255]).astype(np.uint8)
        Image.fromarray(out).save(p, 'WEBP', lossless=True, quality=100, method=6)
    print('decontaminated', cid)
