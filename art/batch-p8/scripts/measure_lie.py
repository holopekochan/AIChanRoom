import os
import sys, numpy as np
from PIL import Image
sys.path.insert(0, os.path.expanduser('~/claude/ai-chan-art')); sys.path.insert(0, os.path.expanduser('~/claude/ai-chan-art/gptsize'))
import artlib as al
from headscale import gray, face_template
from numpy.lib.stride_tricks import sliding_window_view as sw
CH = ['claude','deepseek','doubao','gemini','glm','gpt','grok','kimi','minimax','minimax_classic','qwen']
def raw(ck): return f'raw/{ck}_t_sleeplie_r2.png' if ck == 'kimi' else f'raw/{ck}_t_sleeplie.png'
def best(t, g0):
    best = (-1, 1)
    for s in np.arange(0.6, 1.6, 0.025):
        th, tw = int(t.shape[0]*s), int(t.shape[1]*s)
        if th >= g0.shape[0] or tw >= g0.shape[1]: continue
        tt = np.asarray(Image.fromarray(t).resize((tw, th), Image.BILINEAR), np.float32)
        win = sw(g0, (th, tw))[::2, ::2]
        tz = (tt - tt.mean())/(tt.std()+1e-6)
        ncc = (((win - win.mean(axis=(-1,-2), keepdims=True))/(win.std(axis=(-1,-2), keepdims=True)+1e-6))*tz).mean(axis=(-1,-2))
        if ncc.max() > best[0]: best = (float(ncc.max()), float(s))
    return best
res = {}
for ck in CH:
    a = al.load_rgba(raw(ck)); fr, _ = al.split_sheet(a, 5)
    ref = Image.fromarray(fr[0]['img']); t = face_template(ref)
    lie = [f['img'] for f in fr[1:]]
    L = float(np.median([im.shape[1] for im in lie[1:]])); Hs = fr[0]['img'].shape[0]
    g = gray(Image.fromarray(lie[2]))
    n, s = best(t, g[:, : int(g.shape[1]*0.45)])
    res[ck] = dict(head=s, ncc=n, len_ratio=L/Hs, H=Hs, L=L, top=lie[0].shape, rest=lie[1].shape)
    print(f"{ck:16s} head x{s:.3f} ncc {n:.2f}  lying len/stand {L/Hs:.2f}  top {lie[0].shape[:2]} others {lie[1].shape[:2]}")
import json; json.dump(res, open('lie_measure.json','w'), indent=1)
