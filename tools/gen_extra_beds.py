#!/usr/bin/env python3
"""1) Restore original quilted Nap Mat sprites from git commit 1484841 into each room's <room>_sleep.webp.
2) Generate 3 extra blanket-free Bed styles/colors (bed_pink, bed_blue, bed_cat) — 3 sheets (~$0.15) —
   and pack them into public/assets/furniture/beds_extra.webp + register in all 4 room JSONs.
"""
import base64, io, json, os, subprocess, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor, as_completed
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "art", "batch-p3", "scripts"))
import artlib as al

TMP = "/tmp/aichan_extra_beds"
RAW = os.path.join(TMP, "raw")
os.makedirs(RAW, exist_ok=True)
FDIR = os.path.join(ROOT, "public", "assets", "furniture")

STYLES = {
    "bed_pink": (
        "cute pastel pink princess wooden single bed with scalloped cream headboard, tiny ribbon accent, "
        "smooth flat pastel pink fitted mattress sheet and fluffy cream-pink pillow (NO blanket, NO duvet, NO quilt)"
    ),
    "bed_blue": (
        "cozy sky-blue starry single bed with sleek white wood headboard, "
        "smooth flat pastel sky-blue fitted mattress sheet and soft fluffy cloud-shaped white pillow (NO blanket, NO duvet, NO quilt)"
    ),
    "bed_cat": (
        "adorable warm honey-wood cat-ear single bed whose headboard has cute rounded cat ears, "
        "smooth flat warm cream-peach fitted mattress sheet and cozy plush pillow (NO blanket, NO duvet, NO quilt)"
    ),
}

ART_RULE = (
    "Cozy anime interior game furniture sprite art, soft cel shading, warm hand-painted watercolor-like texture, "
    "crisp thin dark outlines, slight 3/4 top-down cozy room perspective matching a 2.5D room game, "
    "no ground shadow, no text, no labels, transparent background. "
    "Well separated with wide empty gap, nothing touching or overlapping."
)


def restore_old_mats():
    for room in ("wood", "loft", "apartment", "study"):
        old_json_bytes = subprocess.check_output(["git", "show", f"1484841:public/assets/furniture/{room}.json"])
        old_webp_bytes = subprocess.check_output(["git", "show", f"1484841:public/assets/furniture/{room}_sleep.webp"])
        old_data = json.loads(old_json_bytes)
        old_page = Image.open(io.BytesIO(old_webp_bytes)).convert("RGBA")

        cur_jpath = os.path.join(FDIR, f"{room}.json")
        cur_wpath = os.path.join(FDIR, f"{room}_sleep.webp")
        cur_data = json.loads(open(cur_jpath).read())
        cur_page = Image.open(cur_wpath).convert("RGBA")

        # Keep new blanket-free beds from cur_page, restore old mats from old_page
        def crop_frame(page, meta):
            _, x, y, w, h = meta["f"]
            return page.crop((x, y, x + w, y + h))

        bed_f = crop_frame(cur_page, cur_data["frames"]["bed_front"])
        bed_s = crop_frame(cur_page, cur_data["frames"]["bed_side"])
        mat_f = crop_frame(old_page, old_data["frames"]["mat_front"])
        mat_s = crop_frame(old_page, old_data["frames"]["mat_side"])

        pad = 4
        w0 = max(bed_f.width, mat_f.width)
        w1 = max(bed_s.width, mat_s.width)
        h0 = max(bed_f.height, bed_s.height)
        h1 = max(mat_f.height, mat_s.height)
        pw, ph = w0 + w1 + pad * 3, h0 + h1 + pad * 3
        page = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
        coords = [
            ("bed_front", pad, pad, bed_f, 0.56),
            ("bed_side", pad * 2 + w0, pad, bed_s, 0.56),
            ("mat_front", pad, pad * 2 + h0, mat_f, 0.30),
            ("mat_side", pad * 2 + w0, pad * 2 + h0, mat_s, 0.30),
        ]
        for _, x, y, im, _ in coords:
            page.paste(im, (x, y), im)
        page.save(cur_wpath, "WEBP", quality=88)

        pg_idx = cur_data["pages"].index(f"{room}_sleep.webp")
        for fname, x, y, im, seat_frac in coords:
            cur_data["frames"][fname] = {
                "f": [pg_idx, x, y, im.width, im.height],
                "seat": round(im.height * seat_frac, 1),
            }
        with open(cur_jpath, "w") as f:
            json.dump(cur_data, f, separators=(",", ":"))
        print(f"✓ Restored old quilted mat + kept blanket-free bed in {room}", flush=True)


def gen_bed(key, desc, out_path):
    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is not set")
    prompt = (
        f"A horizontal 1-row by 2-column furniture sprite sheet of a {desc} (left-to-right): "
        "1) Seen from the front/3-quarter view with headboard, smooth flat fitted mattress sheet and pillow only (NO blanket or duvet); "
        "2) The exact same single bed seen from the side view with smooth flat mattress and pillow only (NO blanket or duvet). "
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


def main():
    restore_old_mats()

    # Generate 3 extra bed styles in parallel
    with ThreadPoolExecutor(max_workers=3) as ex:
        futs = {}
        for key, desc in STYLES.items():
            out_path = os.path.join(RAW, f"{key}.png")
            if not os.path.exists(out_path):
                print(f"Generating {key}...", flush=True)
                futs[ex.submit(gen_bed, key, desc, out_path)] = (key, out_path)
        for fut in as_completed(futs):
            fut.result()

    # Slice and pack all 3 extra beds into one shared beds_extra.webp page (3 rows x 2 cols)
    rows = []
    for key in ("bed_pink", "bed_blue", "bed_cat"):
        a = al.load_rgba(os.path.join(RAW, f"{key}.png"))
        if al.is_hazy(a):
            a = al.dehaze(a)
        frs, _ = al.split_sheet(a, 2, None)
        pair = []
        for fr in frs:
            im = Image.fromarray(fr["img"])
            im = im.crop(im.getbbox() or (0, 0, im.width, im.height))
            im.thumbnail((560, 560), Image.LANCZOS)
            pair.append(im)
        rows.append((key, pair[0], pair[1]))

    pad = 4
    w0 = max(r[1].width for r in rows)
    w1 = max(r[2].width for r in rows)
    pw = w0 + w1 + pad * 3
    ph = pad + sum(max(r[1].height, r[2].height) + pad for r in rows)
    page = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    entries = []
    y = pad
    for key, f_im, s_im in rows:
        page.paste(f_im, (pad, y), f_im)
        page.paste(s_im, (pad * 2 + w0, y), s_im)
        entries.append((key, f"{key}_front", pad, y, f_im))
        entries.append((key, f"{key}_side", pad * 2 + w0, y, s_im))
        y += max(f_im.height, s_im.height) + pad

    pg_name = "beds_extra.webp"
    page.save(os.path.join(FDIR, pg_name), "WEBP", quality=88)

    for room in ("wood", "loft", "apartment", "study"):
        jpath = os.path.join(FDIR, f"{room}.json")
        data = json.loads(open(jpath).read())
        if pg_name in data["pages"]:
            pg_idx = data["pages"].index(pg_name)
        else:
            pg_idx = len(data["pages"])
            data["pages"].append(pg_name)
        for key, fname, x, yy, im in entries:
            data["frames"][fname] = {
                "f": [pg_idx, x, yy, im.width, im.height],
                "seat": round(im.height * 0.56, 1),
            }
        for key in ("bed_pink", "bed_blue", "bed_cat"):
            data["items"][key] = {"front": f"{key}_front", "back": f"{key}_front", "side": f"{key}_side"}
        with open(jpath, "w") as f:
            json.dump(data, f, separators=(",", ":"))
    print(f"✓ Packed 3 extra bed styles into {pg_name} ({pw}x{ph}) and registered in all 4 rooms!", flush=True)


if __name__ == "__main__":
    main()
