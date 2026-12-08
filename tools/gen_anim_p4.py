#!/usr/bin/env python3
"""Generate smooth multi-frame action sprite sheets (art/batch-p4) using gpt-image-2.

Upgrades low-frame actions from batch-p3:
  - dance:      4 -> 8 frames (2 rows x 4 cols)
  - read:       2 -> 6 frames (2 rows x 3 cols, magenta seat box)
  - cheer:      2 -> 6 frames (2 rows x 3 cols)
  - water:      2 -> 6 frames (2 rows x 3 cols)
  - whiteboard: 2 -> 6 frames (2 rows x 3 cols)

Usage:
  python3 tools/gen_anim_p4.py --chars claude,deepseek --styles chibi --max-sheets 10
"""
import argparse, base64, json, os, sys, threading, time, urllib.request, urllib.error, uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "art", "batch-p3", "scripts"))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import artlib as al
import slice as sl
import batch as bmeta
import pack_assets

P4 = "/tmp/aichan_p4"
RAW = os.path.join(P4, "raw")
SPR = os.path.join(P4, "sprites_p4")
MAN_PATH = os.path.join(P4, "manifest_p4.json")

ART_RULE = (
    "Clean anime game sprite art with soft cel shading, crisp thin dark outlines, NO white sticker border or glow halo, "
    "flat even lighting, no ground shadow, no text, no labels, no numbers. Transparent background."
)
GRID_RULE = (
    "Every figure at the exact same scale, well separated with wide empty gaps in a clean grid, nothing touching or overlapping, "
    "with generous empty margin around long tails, wings, and hair so nothing is ever clipped or cut off."
)
CBOX = (
    "Each seated figure sits on a plain flat box of pure magenta colour (#FF00FF) with no shading, outline or shadow, "
    "its top at her knee height; the box will be removed. No sofa, chair or other furniture is drawn."
)
TBOX = (
    "Each seated figure sits on a plain flat box of pure magenta colour (#FF00FF) with no shading, outline or shadow, "
    "its top at sofa height (about 25% of her standing height); the box will be removed. No sofa, chair or other furniture is drawn."
)
WHEEL = "She sits in her wheelchair in every frame, exactly matching the reference."


def find_stand_ref(ck, st):
    if ck == "minimax":
        m4 = f"/tmp/aichan_m4/sprites/{st}/stand_front.png"
        if os.path.exists(m4):
            return m4
    for bdir in ("batch-p1", "batch-p2"):
        p = os.path.join(ROOT, "art", bdir, "sprites", ck, st, "stand_front.png")
        if os.path.exists(p):
            return p
    return None


def find_p3_ref(ck, st, action):
    if action.startswith("face2_"):
        for cand in ("face2_stand_front.png", "face2_wave_front.png", "face2_walk_left.png"):
            p = os.path.join(ROOT, "art", "batch-p1", "sprites", ck, st, cand)
            if os.path.exists(p):
                return p
        return None
    p = os.path.join(ROOT, "art", "batch-p3", "sprites_p3", ck, st, f"{action}_1.png")
    return p if os.path.exists(p) else None


def action_spec(ck, st, action):
    c = bmeta.CHARS[ck]
    wheel = bool(c.get("wheelchair"))
    back = bmeta.BACKVIS.get(ck, "")
    style_desc = (
        "Cute chibi anime character (~2.3 heads tall, big expressive eyes, small body) matching the exact proportions, hair, outfit and colours of the reference."
        if st == "chibi"
        else f"Full-proportion anime character ({c['name']}, {c['desc']}) matching the exact face, hair, outfit and colours of the reference."
    )
    seat_rule = WHEEL if wheel else (CBOX if st == "chibi" else TBOX)

    if action == "sleep":
        pose_base = "curled up peacefully dozing in her wheelchair facing slightly right" if wheel else "curled up peacefully sleeping on her side (facing right) as if lying on a cozy bed or nap mat"
        motion = (
            f"4-frame smooth looping peaceful sleeping animation {pose_base} (1 horizontal row of 4, left-to-right): "
            "1) eyes gently closed, soft peaceful smile, hands tucked near cheek, calm breath out; "
            "2) chest and hair rising very gently on a slow breath in; "
            "3) peaceful peak breath in, rosy serene sleeping expression; "
            "4) gentle slow breath out settling back toward frame 1. "
            "Do NOT draw any bed, mat, pillow, blanket, or Zzz text—character only."
        )
        return 4, 2, f"A sprite sheet of {motion} {style_desc} {GRID_RULE} {ART_RULE}"

    if action == "petted":
        pose_base = "in her wheelchair facing the viewer" if wheel else "standing facing the viewer"
        motion = (
            f"6-frame smooth looping happy headpat reaction {pose_base} (2 rows of 3, left-to-right top then bottom): "
            "1) looking up with rosy blushing cheeks and a warm shy smile, hands raised near her chest; "
            "2) gently closing her eyes in happy comfort, head tilting slightly left; "
            "3) cozy blissful smile with closed curved eyes, leaning softly into the pat; "
            "4) swaying gently to the right with rosy cheeks and happy closed eyes; "
            "5) opening her sparkling eyes with a bright delighted smile, small happy bounce; "
            "6) settling back warmly with rosy cheeks preparing to loop to frame 1. Do NOT draw any disembodied hand."
        )
        return 6, 6, f"A sprite sheet of {motion} {style_desc} {GRID_RULE} {ART_RULE}"

    if action == "eat":
        pose_base = "in her wheelchair facing the viewer" if wheel else "standing facing the viewer"
        snack = "a small blue-and-white porcelain bowl of fluffy white rice and chopsticks" if ck == "deepseek" else "a cute small strawberry shortcake slice on a tiny plate"
        motion = (
            f"6-frame smooth looping snack eating animation {pose_base} (2 rows of 3, left-to-right top then bottom): "
            f"1) happily holding {snack} in front of her with both hands, eyes sparkling; "
            "2) lifting a bite toward her mouth with an excited smile; "
            "3) taking a cute bite with puffed rosy cheeks; "
            "4) chewing happily with closed curved smiling eyes and slight head tilt left; "
            "5) chewing happily with rosy cheeks and slight head tilt right; "
            "6) beaming with delight holding her treat, ready to loop to frame 1."
        )
        return 6, 6, f"A sprite sheet of {motion} {style_desc} {GRID_RULE} {ART_RULE}"

    if action == "gift":
        pose_base = "in her wheelchair facing the viewer" if wheel else "standing facing the viewer"
        motion = (
            f"6-frame smooth looping receiving-a-gift animation {pose_base} (2 rows of 3, left-to-right top then bottom): "
            "1) holding a cute ribbon-wrapped gift box with both hands at chest height, eyes wide with happy surprise; "
            "2) hugging the ribboned gift box closer to her chest with a huge joyful smile; "
            "3) swaying happily to the left while hugging the gift box, sparkling expression; "
            "4) little joyful bounce lifting the gift box slightly with a radiant grin; "
            "5) swaying happily to the right while holding the gift box close; "
            "6) smiling warmly holding the gift box with both hands, ready to loop to frame 1."
        )
        return 6, 6, f"A sprite sheet of {motion} {style_desc} {GRID_RULE} {ART_RULE}"

    if action == "dance":
        if wheel:
            motion = (
                "8-frame smooth looping seat-dance in her wheelchair facing the viewer (2 rows of 4, left-to-right top then bottom): "
                "1) leaning slightly left, arms raising; 2) swaying left, both arms happily up; 3) returning to center, hands coming together; "
                "4) center clap, bright smile; 5) leaning slightly right, arms opening; 6) swaying right, both arms happily up; "
                "7) returning to center, arms wide; 8) gentle center bounce preparing to loop back to frame 1."
            )
        else:
            motion = (
                "8-frame smooth looping cheerful dance facing the viewer (2 rows of 4, left-to-right top then bottom): "
                "1) knees slightly bent, arms starting to lift right; 2) swaying right, both arms up to her right; "
                "3) stepping back to center, arms swinging down; 4) center bounce, hands clasped/crossed in front; "
                "5) knees slightly bent, arms starting to lift left; 6) swaying left, both arms up to her left; "
                "7) stepping to center, arms opening wide with one foot lightly tapped; 8) gentle center bounce returning smoothly toward frame 1."
            )
        return 8, 8, f"A sprite sheet of {motion} {style_desc} {GRID_RULE} {ART_RULE}"

    if action == "read":
        motion = (
            "6-frame smooth looping seated book-reading animation facing the viewer (2 rows of 3, left-to-right top then bottom), "
            "holding the same open book in both hands: "
            "1) calmly reading the left page; 2) eyes following across to the right page, slight head tilt; "
            "3) right hand lifting the corner of the page; 4) smoothly turning the page mid-flip; "
            "5) settling the new page open with both hands; 6) cozy content smile reading the new page."
        )
        return 6, 4, f"A sprite sheet of {motion} {seat_rule} {style_desc} {GRID_RULE} {ART_RULE}"

    if action == "cheer":
        if wheel:
            motion = (
                "6-frame smooth looping celebration in her wheelchair facing the viewer (2 rows of 3, left-to-right top then bottom): "
                "1) leaning forward excitedly, hands by chest; 2) arms shooting upward; 3) both arms raised high cheering; "
                "4) joyful sway with fists pumping up; 5) arms coming slightly down in a happy bounce; 6) beaming smile ready to cheer again."
            )
        else:
            motion = (
                "6-frame smooth looping cheering animation facing the viewer (2 rows of 3, left-to-right top then bottom): "
                "1) small anticipation crouch, fists near chest; 2) springing upward, arms lifting; "
                "3) joyful mid-air hop, both arms raised high; 4) peak smile, arms pumping high; "
                "5) soft landing with knees slightly bent, arms wide; 6) happy standing recovery with bright smile."
            )
        return 6, 7, f"A sprite sheet of {motion} {style_desc} {GRID_RULE} {ART_RULE}"

    if action == "water":
        motion = (
            "6-frame smooth looping plant-watering animation in left profile facing left (2 rows of 3, left-to-right top then bottom), "
            "holding the same small watering can (NO plant drawn): "
            "1) holding watering can level; 2) tilting can slightly forward; 3) tilting can further down to pour; "
            "4) gentle forward lean while pouring steadily; 5) tilting can smoothly back up; 6) holding can level with happy smile."
        )
        extra = WHEEL if wheel else ""
        return 6, 6, f"A sprite sheet of {motion} {extra} {style_desc} {GRID_RULE} {ART_RULE}"

    if action == "whiteboard":
        motion = (
            "6-frame smooth looping writing-on-whiteboard animation seen EXACTLY FROM BEHIND (2 rows of 3, left-to-right top then bottom, "
            "NO whiteboard drawn): "
            "1) right arm raised at head height holding marker on the left side; 2) hand drawing smoothly toward center-left; "
            "3) hand drawing across center; 4) hand extending slightly right; 5) hand dipping slightly for a second line; "
            "6) hand lifting smoothly back toward frame 1."
        )
        extra = WHEEL if wheel else back
        return 6, 6, f"A sprite sheet of {motion} {extra} {style_desc} {GRID_RULE} {ART_RULE}"

    if action == "face2_walk_side":
        motion = (
            "6-frame smooth looping goofy walk cycle in left profile facing left (2 rows of 3, left-to-right top then bottom), "
            "with her comedic blank white wide-open eyes and tiny drooling mouth from the second reference image (crazy/spaced-out face), "
            "legs and arms swinging smoothly in a full walk cycle."
        )
        return 6, 9, f"A sprite sheet of {motion} {style_desc} {GRID_RULE} {ART_RULE}"

    if action == "face2_type_front":
        motion = (
            "4-frame smooth looping seated keyboard typing animation facing the viewer (1 row of 4, left-to-right), "
            "with her comedic blank white wide-open eyes and tiny drooling mouth from the second reference image, "
            "both hands forward typing eagerly at an invisible keyboard (no desk/laptop drawn), fingers alternating between frames."
        )
        return 4, 8, f"A sprite sheet of {motion} {seat_rule} {style_desc} {GRID_RULE} {ART_RULE}"

    if action == "face2_dance":
        motion = (
            "6-frame smooth looping silly goofy happy dance facing the viewer (2 rows of 3, left-to-right top then bottom), "
            "with her comedic blank white wide-open eyes and tiny drooling mouth from the second reference image, "
            "swaying left, arms waving wildly up, center bounce, swaying right, arms out wide, joyful hop."
        )
        return 6, 8, f"A sprite sheet of {motion} {style_desc} {GRID_RULE} {ART_RULE}"

    raise ValueError(f"Unknown action: {action}")


def call_openai_edit(prompt, ref_paths, api_key):
    boundary = f"----AichanP4{uuid.uuid4().hex}"
    chunks = []

    def add_field(name, value):
        chunks.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n".encode())

    def add_file(field, filepath):
        data = open(filepath, "rb").read()
        fn = os.path.basename(filepath)
        chunks.append(
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"{field}\"; filename=\"{fn}\"\r\nContent-Type: image/png\r\n\r\n".encode()
            + data
            + b"\r\n"
        )

    add_field("model", "gpt-image-2.6-sunburst")
    add_field("prompt", prompt)
    add_field("size", "1536x1024")
    add_field("quality", "medium")
    add_field("background", "transparent")
    add_field("output_format", "png")
    for p in ref_paths:
        add_file("image[]", p)
    chunks.append(f"--{boundary}--\r\n".encode())
    body = b"".join(chunks)

    req = urllib.request.Request(
        "https://api.openai.com/v1/images/edits",
        data=body,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            res = json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code}: {e.read().decode(errors='replace')}") from e
    return base64.b64decode(res["data"][0]["b64_json"])


def safe_trim_outer_fringe(a):
    """Peel up to 3px of pure-white/faint outer fringe without eating into white hair or dress."""
    a = a.copy()
    for _ in range(3):
        alpha = a[..., 3] > 10
        pad = np.pad(alpha, 1, constant_values=False)
        edge = alpha & ~(pad[:-2, 1:-1] & pad[2:, 1:-1] & pad[1:-1, :-2] & pad[1:-1, 2:])
        r, g, b, al = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int), a[..., 3]
        lum = (r + g + b) / 3.0
        sat = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)
        peel = edge & (((lum > 235) & (sat < 16)) | ((al < 160) & (lum > 205) & (sat < 28)))
        if not peel.any():
            break
        a[peel, 3] = 0
    return a


def slice_and_register(raw_path, ck, st, action, n_frames, fps, is_magenta):
    a = al.load_rgba(raw_path)
    box = None
    if is_magenta:
        a, box = al.key_magenta(a)
    if al.is_hazy(a):
        a = al.dehaze(a)
    frs, note = al.split_sheet(a, n_frames, box)
    if note:
        print(f"  [warn] {ck}/{st}/{action}: {note} touching figure(s) split")
    for f in frs:
        f["img"] = safe_trim_outer_fringe(f["img"])
    imgs, offs, _ = al.register_walk(frs)
    hs = [f["img"].shape[0] for f in frs]
    wheel = bool(bmeta.CHARS[ck].get("wheelchair"))
    if wheel:
        ref = max(hs) / 0.72
    elif action == "read":
        ref = max(hs) / (0.80 if st == "full" else 0.92)
    else:
        ref = max(hs)

    rel_files = []
    out_dir = os.path.join(SPR, ck, st)
    os.makedirs(out_dir, exist_ok=True)
    for i, im in enumerate(imgs, 1):
        rel = f"sprites_p4/{ck}/{st}/{action}_{i}.png"
        Image.fromarray(im).save(os.path.join(P4, rel), optimize=True)
        rel_files.append(rel)

    entry = {
        "frames": rel_files,
        "fps": fps,
        "width": int(imgs[0].shape[1]),
        "height": int(imgs[0].shape[0]),
        "stand_ref_px": round(ref, 1),
        "offsets": offs,
        "sheet": f"{ck}_{st}_{action}",
    }
    if frs[0].get("seat_h"):
        entry["seat_h"] = frs[0]["seat_h"]
    return entry


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chars", required=True, help="Comma-separated char ids")
    ap.add_argument("--styles", default="chibi", help="Comma-separated styles (chibi,full)")
    ap.add_argument("--actions", default="dance,read,cheer,water,whiteboard")
    ap.add_argument("--max-sheets", type=int, default=10, help="Hard cap on API calls")
    ap.add_argument("--workers", type=int, default=6, help="Parallel API workers")
    ap.add_argument("--force", action="store_true", help="Regenerate even if raw sheet exists")
    ap.add_argument("--repack-only", action="store_true", help="Skip generation, just slice+repack existing raw sheets")
    args = ap.parse_args()

    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not args.repack_only and not api_key:
        raise SystemExit("OPENAI_API_KEY is not set.")

    chars_req = [x.strip() for x in args.chars.split(",") if x.strip()]
    styles_req = [x.strip() for x in args.styles.split(",") if x.strip()]
    actions_req = [x.strip() for x in args.actions.split(",") if x.strip()]

    os.makedirs(RAW, exist_ok=True)
    os.makedirs(SPR, exist_ok=True)
    man = json.load(open(MAN_PATH)) if os.path.exists(MAN_PATH) else {"characters": {}}

    tasks = []
    for ck in chars_req:
        for st in styles_req:
            stand_ref = find_stand_ref(ck, st)
            if not stand_ref:
                print(f"[skip] no stand_front ref for {ck}/{st}")
                continue
            for action in actions_req:
                n_frames, fps, prompt = action_spec(ck, st, action)
                raw_path = os.path.join(RAW, f"{ck}_{st}_{action}.png")
                refs = [stand_ref]
                p3ref = find_p3_ref(ck, st, action)
                if p3ref:
                    refs.append(p3ref)
                tasks.append((ck, st, action, n_frames, fps, prompt, raw_path, refs))

    lock = threading.Lock()
    spent_calls = [0]
    touched = set()

    def run_one(t):
        ck, st, action, n_frames, fps, prompt, raw_path, refs = t
        if not args.repack_only and (args.force or not os.path.exists(raw_path)):
            with lock:
                if spent_calls[0] >= args.max_sheets:
                    return (ck, st, action, "cap", None)
                spent_calls[0] += 1
                idx = spent_calls[0]
            print(f"[{idx}/{args.max_sheets}] Generating {ck}/{st}/{action} ({n_frames}f)...", flush=True)
            last_err = None
            for attempt in range(2):
                try:
                    png_bytes = call_openai_edit(prompt, refs, api_key)
                    with open(raw_path, "wb") as f:
                        f.write(png_bytes)
                    last_err = None
                    break
                except Exception as e:
                    last_err = e
                    time.sleep(2)
            if last_err:
                return (ck, st, action, f"gen-error: {last_err}", None)
        if os.path.exists(raw_path):
            try:
                entry = slice_and_register(raw_path, ck, st, action, n_frames, fps, is_magenta=(action in ("read", "face2_type_front") and not bmeta.CHARS[ck].get("wheelchair")))
                return (ck, st, action, "ok", entry)
            except Exception as e:
                return (ck, st, action, f"slice-error: {e}", None)
        return (ck, st, action, "missing", None)

    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futs = [pool.submit(run_one, t) for t in tasks]
        for fut in as_completed(futs):
            ck, st, action, status, entry = fut.result()
            if status == "ok" and entry:
                cm = man["characters"].setdefault(ck, {}).setdefault(st, {"sprites": {}, "loops": {}})
                cm["loops"][action] = entry
                touched.add((ck, st))
                print(f"  ✓ {ck}/{st}/{action}: {len(entry['frames'])}f @ {entry['fps']}fps", flush=True)
            elif status != "cap":
                print(f"  [!] {ck}/{st}/{action}: {status}", flush=True)

    json.dump(man, open(MAN_PATH, "w"), indent=2)
    print(f"Saved manifest -> {MAN_PATH} (API calls this run: {spent_calls[0]}, est ~${spent_calls[0] * 0.05:.2f})", flush=True)

    if touched:
        roots = [
            os.path.join(ROOT, "art", "batch-p1"),
            os.path.join(ROOT, "art", "batch-p2"),
            os.path.join(ROOT, "art", "batch-p3"),
            P4,
        ]
        all_chars, *_ = pack_assets.merge_manifests(roots)
        out_assets = os.path.join(ROOT, "public", "assets")
        for ck, st in sorted(touched):
            warn, n = pack_assets.pack_character(ck, st, all_chars[ck][st], out_assets)
            print(f"Repacked {ck}/{st}: {n} page(s) {'; '.join(warn)}", flush=True)


if __name__ == "__main__":
    main()
