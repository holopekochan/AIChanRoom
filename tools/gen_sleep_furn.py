#!/usr/bin/env python3
"""Generate cozy Bed & Nap Mat furniture for all 4 rooms (wood, loft, apartment, study).

4 sheets total (~$0.20), staged in /tmp/aichan_sleep_furn, and appended as a compact
<room>_sleep.webp page directly into public/assets/furniture/<room>.json.
"""
import base64, json, os, sys, time, urllib.request, urllib.error, uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "art", "batch-p3", "scripts"))
import artlib as al

TMP = "/tmp/aichan_sleep_furn"
RAW = os.path.join(TMP, "raw")
os.makedirs(RAW, exist_ok=True)

ROOMS = {
    "wood": "traditional warm Japanese wooden house style: warm honey oak wood bed frame with a smooth flat cream fitted mattress sheet and soft pillow (NO blanket, NO duvet, NO quilt), and a flat quilted floor nap mat with a soft pillow (NO blanket)",
    "loft": "modern sunny Tokyo loft style: sleek minimalist light-wood platform bed with a smooth flat crisp white fitted mattress sheet and soft pillow (NO blanket, NO duvet, NO quilt), and a flat stylish quilted floor nap mat with a plush cushion (NO blanket)",
    "apartment": "cozy pastel apartment style: soft cream wooden bed with a smooth flat pastel cream-lavender fitted mattress sheet and plush pillow (NO blanket, NO duvet, NO quilt), and a flat fluffy quilted floor nap mat with a cute round pillow (NO blanket)",
    "study": "cozy magic study style: ornate dark walnut carved wooden bed with a smooth flat deep navy fitted mattress sheet and velvet pillow (NO blanket, NO duvet, NO quilt), and a flat starry-accented velvet floor nap mat with a tassel pillow (NO blanket)",
}

ART_RULE = (
    "Cozy anime interior game furniture sprite art, soft cel shading, warm hand-painted watercolor-like texture, "
    "crisp thin dark outlines, slight 3/4 top-down cozy room perspective matching a 2.5D room game, "
    "no ground shadow, no text, no labels, transparent background. "
    "Well separated with wide empty gaps in a clean 2x2 grid, nothing touching or overlapping."
)


def gen_sheet(room, desc, out_path):
    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is not set")
    prompt = (
        f"A 2-row by 2-column furniture sprite sheet in {desc} (left-to-right top then bottom): "
        "1) Cozy single bed seen from the front/3-quarter view with headboard, smooth flat fitted mattress sheet and pillow only — NO blanket, NO duvet, NO folded quilt on top; "
        "2) The exact same cozy single bed seen from the side view with smooth flat mattress and pillow only — NO blanket or duvet; "
        "3) Cozy flat floor nap mat / futon pad with a small soft pillow seen from the front view — NO blanket on top; "
        "4) The exact same flat floor nap mat / futon pad with pillow seen from the side view — NO blanket on top. "
        + ART_RULE
    )
    body = json.dumps({
        "model": "gpt-image-2.6-sunburst",
        "prompt": prompt,
        "size": "1536x1024",
        "quality": "medium",
        "background": "transparent",
        "output_format": "png",
    }).encode()
    req = urllib.request.Request(
        "https://api.openai.com/v1/images/generations",
        data=body,
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
        method="POST",
    )
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=240) as resp:
                j = json.loads(resp.read().decode())
            with open(out_path, "wb") as f:
                f.write(base64.b64decode(j["data"][0]["b64_json"]))
            return
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504) and attempt < 3:
                time.sleep(2 ** attempt * 3)
                continue
            raise RuntimeError(f"HTTP {e.code}: {e.read().decode(errors='ignore')[:300]}")


def pack_room(room, raw_path):
    a = al.load_rgba(raw_path)
    if al.is_hazy(a):
        a = al.dehaze(a)
    frs, note = al.split_sheet(a, 4, None)
    if note:
        print(f"  [warn] {room}: {note}", flush=True)
    imgs = []
    for fr in frs:
        im = Image.fromarray(fr["img"])
        im = im.crop(im.getbbox() or (0, 0, im.width, im.height))
        im.thumbnail((560, 560), Image.LANCZOS)
        imgs.append(im)

    # Pack 4 sprites onto one compact <room>_sleep.webp page (2x2)
    pad = 4
    w0 = max(imgs[0].width, imgs[2].width)
    w1 = max(imgs[1].width, imgs[3].width)
    h0 = max(imgs[0].height, imgs[1].height)
    h1 = max(imgs[2].height, imgs[3].height)
    pw = w0 + w1 + pad * 3
    ph = h0 + h1 + pad * 3
    page = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    coords = [
        ("bed_front", pad, pad, imgs[0], 0.56),
        ("bed_side", pad * 2 + w0, pad, imgs[1], 0.56),
        ("mat_front", pad, pad * 2 + h0, imgs[2], 0.30),
        ("mat_side", pad * 2 + w0, pad * 2 + h0, imgs[3], 0.30),
    ]
    for _, x, y, im, _ in coords:
        page.paste(im, (x, y), im)

    fdir = os.path.join(ROOT, "public", "assets", "furniture")
    pg_name = f"{room}_sleep.webp"
    page.save(os.path.join(fdir, pg_name), "WEBP", quality=88)

    jpath = os.path.join(fdir, f"{room}.json")
    data = json.loads(open(jpath).read())
    if pg_name in data["pages"]:
        pg_idx = data["pages"].index(pg_name)
    else:
        pg_idx = len(data["pages"])
        data["pages"].append(pg_name)

    for fname, x, y, im, seat_frac in coords:
        data["frames"][fname] = {
            "f": [pg_idx, x, y, im.width, im.height],
            "seat": round(im.height * seat_frac, 1),
        }
    data["items"]["bed"] = {"front": "bed_front", "back": "bed_front", "side": "bed_side"}
    data["items"]["mat"] = {"front": "mat_front", "back": "mat_front", "side": "mat_side"}
    with open(jpath, "w") as f:
        json.dump(data, f, separators=(",", ":"))
    print(f"✓ Packed bed + mat into {room}.json ({pg_name}, {pw}x{ph})", flush=True)


def main():
    with ThreadPoolExecutor(max_workers=4) as ex:
        futs = {}
        for room, desc in ROOMS.items():
            out_path = os.path.join(RAW, f"{room}_sleep_furn.png")
            if not os.path.exists(out_path):
                print(f"Generating bed+mat for {room}...", flush=True)
                futs[ex.submit(gen_sheet, room, desc, out_path)] = (room, out_path)
            else:
                pack_room(room, out_path)
        for fut in as_completed(futs):
            room, out_path = futs[fut]
            fut.result()
            pack_room(room, out_path)


if __name__ == "__main__":
    main()
