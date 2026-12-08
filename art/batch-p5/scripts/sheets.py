import json, os, sys
from PIL import Image, ImageDraw, ImageFont

BEFORE = os.path.expanduser("~/claude/ai-chan-art/repo/public/assets/chars")
AFTER = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser("~/claude/ai-chan-art/chibiback/assets_test/chars")
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.expanduser("~/claude/ai-chan-art/chibiback/review")
FONT = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 20)
CELL_W, CELL_H, BASE = 240, 340, 320
BG = (214, 208, 222, 255)


def frames(root, ck, pose):
    d = json.load(open(f"{root}/{ck}/chibi.json"))
    pages, out = {}, []
    for fk in d["poses"].get(pose, {}).get("frames", []):
        p, x, y, w, h, ax, ay = d["frames"][fk][:7]
        if p not in pages:
            pages[p] = Image.open(f"{root}/{ck}/{d['pages'][p]}").convert("RGBA")
        out.append((pages[p].crop((x, y, x + w, y + h)), ax, ay))
    return out


def cell(fr, label=None):
    c = Image.new("RGBA", (CELL_W, CELL_H), BG)
    if fr:
        im, ax, ay = fr
        c.alpha_composite(im, (int(CELL_W / 2 - ax), int(BASE - ay)))
    if label:
        ImageDraw.Draw(c).text((6, 4), label, fill=(40, 30, 60), font=FONT)
    return c


def contact(ck, poses):
    rows = []
    for tag, root in (("before", BEFORE), ("after", AFTER)):
        row = [cell(frames(root, ck, "stand_back")[0], f"{tag}: stand_back")]
        for pose in poses:
            fs = frames(root, ck, pose)
            for i, f in enumerate(fs):
                row.append(cell(f, f"{pose} {i + 1}" if i == 0 else None))
        rows.append(row)
    w = max(len(r) for r in rows) * CELL_W
    img = Image.new("RGB", (w, CELL_H * 2), (255, 255, 255))
    for j, r in enumerate(rows):
        for i, c in enumerate(r):
            img.paste(c.convert("RGB"), (i * CELL_W, j * CELL_H))
    img.save(os.path.join(OUT, f"{ck}_before_after.png"), optimize=True)


def gif(ck, pose):
    pair = [frames(BEFORE, ck, pose), frames(AFTER, ck, pose)]
    n = max(len(p) for p in pair)
    out = []
    for k in range(n * 3):
        img = Image.new("RGBA", (CELL_W * 2, CELL_H), BG)
        for j, fs in enumerate(pair):
            c = cell(fs[k % len(fs)], "before" if j == 0 else "after")
            img.alpha_composite(c, (j * CELL_W, 0))
        out.append(img.convert("RGB"))
    out[0].save(os.path.join(OUT, f"{ck}_{pose}.gif"), save_all=True, append_images=out[1:], duration=100, loop=0)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    plan = {"gpt": ["walk_back", "type_back"], "claude": ["walk_back", "type_back", "sit_type_back"],
            "gemini": ["walk_back", "type_back"], "deepseek": ["walk_back", "type_back", "sit_type_back"],
            "qwen": ["walk_back", "type_back"], "glm": ["type_back", "sit_type_back"], "kimi": ["type_back"],
            "minimax_classic": ["type_back"]}
    for ck, poses in plan.items():
        contact(ck, poses)
        for p in poses:
            if p != "sit_type_back":
                gif(ck, p)
    print("ok", OUT)
