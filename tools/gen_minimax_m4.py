#!/usr/bin/env python3
"""Generate complete MiniMax M4 sprite set (Tall & Chibi + 6 portraits) from official @ZipZipPipe refs.

Stages all raw/sliced PNGs in /tmp/aichan_m4 and packs directly into:
  - public/assets/chars/minimax/{chibi,full}.{json,_*.webp}
  - public/assets/portraits/minimax/{smile,calm,serious,giggle,shy,upset}.webp

Total: 35 sheets (~$1.75) with 6 parallel workers.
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
import pack_assets

M4_DIR = "/tmp/aichan_m4"
RAW = os.path.join(M4_DIR, "raw")
SPR = os.path.join(M4_DIR, "sprites")
os.makedirs(RAW, exist_ok=True)
os.makedirs(SPR, exist_ok=True)

REF_CHIBI = os.path.expanduser("~/.gemini/antigravity/brain/fca079ee-ac97-4dc8-bff1-a65946d6eef0/.user_uploaded/media_1796729281134_e5cdf582.jpg")
REF_FULL = os.path.expanduser("~/.gemini/antigravity/brain/fca079ee-ac97-4dc8-bff1-a65946d6eef0/.user_uploaded/media_1796729390084_ec393229.jpg")

CHAR_DESC = (
    "MiniMax M4 anime girl: fluffy wavy coral-orange hair fading to pink tips, warm coral-red eyes, "
    "cream beret with a small cute red octopus plushie sitting on top, a MiniMax waveform logo on the beret, "
    "a red bow on the side of the beret, a coral-red director coat with dark grey cuffs and tentacle-shaped scalloped coat tails, "
    "white shirt with a lanyard ID badge, dark grey plaid pleated skirt with a tiny film clapperboard keychain on the belt, "
    "white socks and pink-and-white sneakers."
)

ART_RULE = (
    "Clean anime game sprite art with soft cel shading, crisp thin dark outlines, NO white sticker border or glow halo, "
    "flat even lighting, no ground shadow, no text, no labels, no numbers. Transparent background."
)
GRID_RULE = (
    "Every figure at the exact same scale, well separated with wide empty gaps in a clean grid, nothing touching or overlapping, "
    "with generous empty margin around the tentacle coat tails, beret, octopus plushie, and wavy hair so nothing is ever clipped."
)
CBOX = (
    "Each seated figure sits on a plain flat box of pure magenta colour (#FF00FF) with no shading, outline or shadow, "
    "its top at her knee height; the box will be removed. No sofa, chair or other furniture is drawn."
)
TBOX = (
    "Each seated figure sits on a plain flat box of pure magenta colour (#FF00FF) with no shading, outline or shadow, "
    "its top at sofa height (about 25% of her standing height); the box will be removed. No sofa, chair or other furniture is drawn."
)


def style_desc(st):
    if st == "chibi":
        return f"Cute chibi anime character (~2.4 heads tall, big expressive coral-red eyes, small body). {CHAR_DESC} Match the exact proportions, hair, outfit, and colours of the reference."
    return f"Full-proportion anime girl character. {CHAR_DESC} Match the exact face, hair, outfit, and colours of the reference."


def build_jobs():
    jobs = []
    # 1. Portrait sheet (6 expressions in 2x3 grid)
    jobs.append({
        "key": "portraits",
        "kind": "portraits",
        "ref": REF_FULL,
        "count": 6,
        "names": ["smile", "calm", "serious", "giggle", "shy", "upset"],
        "prompt": (
            f"A 2-row by 3-column grid of 6 chest-up anime character expression portraits of {CHAR_DESC} "
            "(left-to-right top row then bottom row): "
            "1) bright happy open-mouth smile; 2) gentle calm warm smile; 3) focused serious thinking expression; "
            "4) joyful giggling closed-eye laugh; 5) shy blushing smile looking slightly aside; 6) flustered cute worried expression. "
            "Exact same framing, bust-up crop, well separated with wide empty gaps. " + ART_RULE
        ),
    })

    for st in ("chibi", "full"):
        sd = style_desc(st)
        ref = REF_CHIBI if st == "chibi" else REF_FULL
        box = CBOX if st == "chibi" else TBOX
        # Turnaround (3 standing poses)
        jobs.append({
            "key": f"{st}_turn",
            "kind": "sprites",
            "style": st,
            "ref": ref,
            "count": 3,
            "names": ["stand_front", "stand_side_left", "stand_back"],
            "prompt": (
                "A horizontal row of 3 standing full-body views (left-to-right): "
                "1) front view standing relaxed facing the viewer with a bright smile; "
                "2) left side profile view standing facing left; "
                "3) back view facing away showing the back of her beret, red octopus plushie, wavy hair, and tentacle coat tails. "
                f"{sd} {GRID_RULE} {ART_RULE}"
            ),
        })
        # Social/idle poses sheet A (6 poses)
        jobs.append({
            "key": f"{st}_poses_a",
            "kind": "sprites",
            "style": st,
            "ref": ref,
            "count": 6,
            "names": ["wave", "think", "talk", "present", "idle_look", "idle_stretch"],
            "prompt": (
                "A 2-row by 3-column grid of 6 standing full-body poses facing the viewer (left-to-right top then bottom): "
                "1) cheerful wave with right hand raised; "
                "2) thinking pose with one finger near chin and tilted head; "
                "3) talking expressively with one hand gesturing warmly; "
                "4) proud presenting pose with both hands gesturing outward and bright smile; "
                "5) curious idle look glancing slightly to the side; "
                "6) cozy stretch with both arms raised above her head. "
                f"{sd} {GRID_RULE} {ART_RULE}"
            ),
        })
        # Social/idle poses sheet B (5 poses: 2 rows, 3 top + 2 bottom)
        jobs.append({
            "key": f"{st}_poses_b",
            "kind": "sprites",
            "style": st,
            "ref": ref,
            "count": 5,
            "names": ["idle_sip", "happy_jump", "sleepy", "sit_relax", "pet_cat"],
            "prompt": (
                "A clean 2-row grid of 5 full-body poses (3 on top row, 2 on bottom row, left-to-right): "
                "1) standing facing viewer happily sipping from a cute warm mug held in both hands; "
                "2) joyful mid-air happy jump facing viewer with arms up and big smile; "
                "3) sleepy yawn facing viewer with one hand near mouth and drowsy eyes; "
                f"4) relaxed seated pose facing viewer sitting comfortably ({box}); "
                "5) crouching/leaning left with a gentle smile reaching one hand down to pet a small cat (do NOT draw any cat). "
                f"{sd} {GRID_RULE} {ART_RULE}"
            ),
        })
        # Walk loops
        jobs.append({
            "key": f"{st}_walk_side",
            "kind": "loop",
            "style": st,
            "action": "walk_side",
            "ref": ref,
            "count": 6,
            "fps": 9,
            "prompt": (
                "A 2-row by 3-column sprite sheet of a smooth 6-frame looping side-view walking cycle facing LEFT (left-to-right top then bottom): "
                "1) left foot forward contact; 2) left foot passing down; 3) left foot pushing off; "
                "4) right foot forward contact; 5) right foot passing down; 6) right foot pushing off. "
                "Wavy hair and tentacle coat tails sway naturally. "
                f"{sd} {GRID_RULE} {ART_RULE}"
            ),
        })
        jobs.append({
            "key": f"{st}_walk_front",
            "kind": "loop",
            "style": st,
            "action": "walk_front",
            "ref": ref,
            "count": 4,
            "fps": 7,
            "prompt": (
                "A horizontal row of 4 frames of a smooth looping front-view walking cycle walking TOWARD the viewer (left-to-right): "
                "1) left foot stepping forward; 2) center passing; 3) right foot stepping forward; 4) center passing. "
                f"{sd} {GRID_RULE} {ART_RULE}"
            ),
        })
        jobs.append({
            "key": f"{st}_walk_back",
            "kind": "loop",
            "style": st,
            "action": "walk_back",
            "ref": ref,
            "count": 4,
            "fps": 7,
            "prompt": (
                "A horizontal row of 4 frames of a smooth looping back-view walking cycle walking AWAY from the viewer (left-to-right): "
                "1) left foot stepping forward; 2) center passing; 3) right foot stepping forward; 4) center passing. "
                f"{sd} {GRID_RULE} {ART_RULE}"
            ),
        })
        # Typing loops
        jobs.append({
            "key": f"{st}_type_side",
            "kind": "loop",
            "style": st,
            "action": "type_side",
            "ref": ref,
            "count": 4,
            "fps": 8,
            "prompt": (
                "A horizontal row of 4 frames of a looping seated typing animation facing LEFT (left-to-right), hands typing on an invisible keyboard at waist height: "
                "subtle alternating finger/hand motion and slight head nod. "
                f"{box} {sd} {GRID_RULE} {ART_RULE}"
            ),
        })
        jobs.append({
            "key": f"{st}_type_front",
            "kind": "loop",
            "style": st,
            "action": "type_front",
            "ref": ref,
            "count": 4,
            "fps": 8,
            "prompt": (
                "A horizontal row of 4 frames of a looping seated typing animation facing the VIEWER (left-to-right), hands typing on an invisible keyboard in front of her: "
                "subtle alternating hand motion and focused cheerful expression. "
                f"{box} {sd} {GRID_RULE} {ART_RULE}"
            ),
        })
        jobs.append({
            "key": f"{st}_type_back",
            "kind": "loop",
            "style": st,
            "action": "type_back",
            "ref": ref,
            "count": 4,
            "fps": 8,
            "prompt": (
                "A horizontal row of 4 frames of a looping seated typing animation facing AWAY from the viewer (left-to-right), back view sitting and typing: "
                "subtle shoulder/arm motion. "
                f"{box} {sd} {GRID_RULE} {ART_RULE}"
            ),
        })
        # Smooth 6-8f action loops
        jobs.append({
            "key": f"{st}_dance",
            "kind": "loop",
            "style": st,
            "action": "dance",
            "ref": ref,
            "count": 8,
            "fps": 8,
            "prompt": (
                "A 2-row by 4-column sprite sheet of an 8-frame smooth looping cheerful dance facing the viewer (left-to-right top then bottom): "
                "1) knees slightly bent, arms starting to lift right; 2) swaying right, both arms up; 3) stepping center; 4) center clap bounce; "
                "5) knees bent, arms lifting left; 6) swaying left, both arms up; 7) stepping center arms wide; 8) gentle bounce returning to frame 1. "
                f"{sd} {GRID_RULE} {ART_RULE}"
            ),
        })
        jobs.append({
            "key": f"{st}_read",
            "kind": "loop",
            "style": st,
            "action": "read",
            "ref": ref,
            "count": 6,
            "fps": 4,
            "prompt": (
                "A 2-row by 3-column sprite sheet of a 6-frame smooth looping seated reading animation facing the viewer holding an open book (left-to-right top then bottom): "
                "1) reading calmly; 2) eyes scanning; 3) right hand lifting to corner of page; 4) turning page halfway; 5) smoothing new page; 6) smiling softly reading. "
                f"{box} {sd} {GRID_RULE} {ART_RULE}"
            ),
        })
        jobs.append({
            "key": f"{st}_cheer",
            "kind": "loop",
            "style": st,
            "action": "cheer",
            "ref": ref,
            "count": 6,
            "fps": 7,
            "prompt": (
                "A 2-row by 3-column sprite sheet of a 6-frame smooth looping joyful cheering jump facing the viewer (left-to-right top then bottom): "
                "1) crouch with fists ready; 2) springing up arms rising; 3) peak jump both fists raised high beaming; 4) peak cheerful sway; "
                "5) landing softly arms open; 6) happy standing smile. "
                f"{sd} {GRID_RULE} {ART_RULE}"
            ),
        })
        jobs.append({
            "key": f"{st}_water",
            "kind": "loop",
            "style": st,
            "action": "water",
            "ref": ref,
            "count": 6,
            "fps": 6,
            "prompt": (
                "A 2-row by 3-column sprite sheet of a 6-frame smooth looping plant-watering animation facing LEFT holding a cute watering can (left-to-right top then bottom): "
                "1) holding watering can level; 2) tilting forward; 3) pouring gentle arc of water droplets; 4) continuing steady pour; "
                "5) tilting can back up; 6) holding can level smiling. Do NOT draw any plant or pot. "
                f"{sd} {GRID_RULE} {ART_RULE}"
            ),
        })
        jobs.append({
            "key": f"{st}_whiteboard",
            "kind": "loop",
            "style": st,
            "action": "whiteboard",
            "ref": ref,
            "count": 6,
            "fps": 6,
            "prompt": (
                "A 2-row by 3-column sprite sheet of a 6-frame smooth looping whiteboard-writing animation seen from the BACK (facing away, left-to-right top then bottom): "
                "right hand holding a marker writing smoothly across an invisible whiteboard from left to right and back. Do NOT draw any whiteboard. "
                f"{sd} {GRID_RULE} {ART_RULE}"
            ),
        })
        # 6f reward loops
        jobs.append({
            "key": f"{st}_petted",
            "kind": "loop",
            "style": st,
            "action": "petted",
            "ref": ref,
            "count": 6,
            "fps": 6,
            "prompt": (
                "A 2-row by 3-column sprite sheet of a 6-frame smooth looping happy headpat reaction standing facing the viewer (left-to-right top then bottom): "
                "1) looking up with rosy blushing cheeks and warm shy smile; 2) gently closing eyes in comfort tilting slightly left; "
                "3) blissful closed-eye smile leaning into the pat; 4) swaying gently right with rosy cheeks; 5) opening sparkling eyes with bright smile; "
                "6) settling back warmly. Do NOT draw any disembodied hand. "
                f"{sd} {GRID_RULE} {ART_RULE}"
            ),
        })
        jobs.append({
            "key": f"{st}_eat",
            "kind": "loop",
            "style": st,
            "action": "eat",
            "ref": ref,
            "count": 6,
            "fps": 6,
            "prompt": (
                "A 2-row by 3-column sprite sheet of a 6-frame smooth looping snack eating animation standing facing the viewer (left-to-right top then bottom): "
                "1) happily holding a cute strawberry shortcake slice on a tiny plate; 2) lifting a bite toward her mouth; 3) taking a cute bite with puffed rosy cheeks; "
                "4) chewing happily with closed curved smiling eyes tilting left; 5) chewing happily tilting right; 6) beaming with delight holding her treat. "
                f"{sd} {GRID_RULE} {ART_RULE}"
            ),
        })
        jobs.append({
            "key": f"{st}_gift",
            "kind": "loop",
            "style": st,
            "action": "gift",
            "ref": ref,
            "count": 6,
            "fps": 6,
            "prompt": (
                "A 2-row by 3-column sprite sheet of a 6-frame smooth looping receiving-a-gift animation standing facing the viewer (left-to-right top then bottom): "
                "1) holding a cute ribbon-wrapped gift box with both hands at chest height with happy surprise; 2) hugging the gift box closer with huge smile; "
                "3) swaying happily left holding the gift box; 4) joyful little bounce lifting the gift box; 5) swaying happily right; 6) smiling warmly holding the gift box. "
                f"{sd} {GRID_RULE} {ART_RULE}"
            ),
        })
        jobs.append({
            "key": f"{st}_sleep",
            "kind": "loop",
            "style": st,
            "action": "sleep",
            "ref": ref,
            "count": 4,
            "fps": 2,
            "prompt": f"4-frame peaceful sleeping loop. {sd} {GRID_RULE} {ART_RULE}",
        })
    return jobs


def gen_image(prompt, ref_path, out_path):
    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is not set")
    boundary = f"----AichanM4{uuid.uuid4().hex}"
    parts = []
    for k, v in [("model", "gpt-image-2.6-sunburst"), ("prompt", prompt), ("size", "1536x1024"), ("quality", "medium"), ("background", "transparent"), ("output_format", "png")]:
        parts.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode())
    with open(ref_path, "rb") as f:
        data = f.read()
    parts.append(
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"image[]\"; filename=\"{os.path.basename(ref_path)}\"\r\nContent-Type: image/jpeg\r\n\r\n".encode()
        + data + b"\r\n"
    )
    parts.append(f"--{boundary}--\r\n".encode())
    body = b"".join(parts)
    req = urllib.request.Request(
        "https://api.openai.com/v1/images/edits",
        data=body,
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=240) as resp:
                j = json.loads(resp.read().decode())
            b64 = j["data"][0]["b64_json"]
            with open(out_path, "wb") as f:
                f.write(base64.b64decode(b64))
            return
        except urllib.error.HTTPError as e:
            err_body = e.read().decode(errors="ignore")[:300]
            if e.code in (429, 500, 502, 503, 504) and attempt < 3:
                time.sleep(2 ** attempt * 3)
                continue
            raise RuntimeError(f"HTTP {e.code}: {err_body}")
        except Exception:
            if attempt < 3:
                time.sleep(3)
                continue
            raise


def run_job(job, idx, total):
    raw_path = os.path.join(RAW, f"{job['key']}.png")
    called = False
    if not os.path.exists(raw_path):
        print(f"[{idx}/{total}] Generating {job['key']} ({job['count']}f)...", flush=True)
        gen_image(job["prompt"], job["ref"], raw_path)
        called = True
    return job, raw_path, called


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--workers", type=int, default=6)
    args = ap.parse_args()

    jobs = build_jobs()
    api_calls = 0
    errors = []
    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = [ex.submit(run_job, j, i + 1, len(jobs)) for i, j in enumerate(jobs)]
        for fut in as_completed(futs):
            try:
                job, raw_path, called = fut.result()
                if called:
                    api_calls += 1
                print(f"  ✓ generated {job['key']}", flush=True)
            except Exception as e:
                errors.append(str(e))
                print(f"  [!] error: {e}", flush=True)

    print(f"Generation done (API calls: {api_calls}, est ~${api_calls * 0.05:.2f}, errors: {len(errors)})", flush=True)

    # Slice & pack portraits
    p_raw = os.path.join(RAW, "portraits.png")
    if os.path.exists(p_raw):
        a = al.load_rgba(p_raw)
        if al.is_hazy(a):
            a = al.dehaze(a)
        frs, _ = al.split_sheet(a, 6, None)
        out_pdir = os.path.join(ROOT, "public", "assets", "portraits", "minimax")
        os.makedirs(out_pdir, exist_ok=True)
        names = ["smile", "calm", "serious", "giggle", "shy", "upset"]
        for name, fr in zip(names, frs):
            fig = Image.fromarray(fr["img"])
            fig = fig.crop(fig.getbbox() or (0, 0, fig.width, fig.height))
            fig.thumbnail((320, 320), Image.LANCZOS)
            fig.save(os.path.join(out_pdir, f"{name}.webp"), "WEBP", quality=88)
        print(f"Packed {len(frs)} portraits -> {out_pdir}", flush=True)

    # Slice & pack character sheets for chibi and full
    for st in ("chibi", "full"):
        char_data = {"sprites": {}, "loops": {}}
        sdir = os.path.join(SPR, st)
        os.makedirs(sdir, exist_ok=True)
        stand_ref_px = None

        for job in [j for j in jobs if j.get("style") == st]:
            raw_path = os.path.join(RAW, f"{job['key']}.png")
            if not os.path.exists(raw_path):
                continue
            a = al.load_rgba(raw_path)
            has_box = job.get("action") in ("read", "type_side", "type_front", "type_back") or job["key"].endswith("_poses_b")
            box = None
            if has_box:
                a, box = al.key_magenta(a)
            if al.is_hazy(a):
                a = al.dehaze(a)
            frs, note = al.split_sheet(a, job["count"], box)
            if note:
                print(f"  [warn] {job['key']}: {note}", flush=True)
            if job["kind"] == "sprites":
                for name, fr in zip(job["names"], frs):
                    fig = Image.fromarray(fr["img"])
                    fig = fig.crop(fig.getbbox() or (0, 0, fig.width, fig.height))
                    rel = f"{st}/{name}.png"
                    fig.save(os.path.join(SPR, rel))
                    if name == "stand_front":
                        stand_ref_px = fig.height
                    char_data["sprites"][name] = {
                        "file": rel,
                        "_root": SPR,
                        "width": fig.width,
                        "height": fig.height,
                        "feet_x": fig.width / 2,
                        "stand_ref_px": int(fig.height / (0.80 if st == "full" else 0.92)) if name == "sit_relax" else fig.height,
                        "sheet": job["key"],
                    }
            elif job["kind"] == "loop":
                act = job["action"]
                frames_rel = []
                heights = []
                for i, fr in enumerate(frs):
                    fig = Image.fromarray(fr["img"])
                    fig = fig.crop(fig.getbbox() or (0, 0, fig.width, fig.height))
                    rel = f"{st}/{act}_{i + 1}.png"
                    fig.save(os.path.join(SPR, rel))
                    frames_rel.append(rel)
                    heights.append(fig.height)
                med_h = int(np.median(heights)) if heights else 300
                seat_loop = act in ("read", "type_side", "type_front", "type_back")
                ref_h = int(med_h / (0.80 if st == "full" else 0.92)) if seat_loop else med_h
                char_data["loops"][act] = {
                    "frames": frames_rel,
                    "_root": SPR,
                    "fps": job["fps"],
                    "height": med_h,
                    "stand_ref_px": ref_h,
                    "sheet": job["key"],
                }

        out_dir = os.path.join(ROOT, "public", "assets")
        warn, pages = pack_assets.pack_character("minimax", st, char_data, out_dir)
        print(f"Packed minimax/{st}: {pages} page(s) {'; '.join(warn)}", flush=True)


if __name__ == "__main__":
    main()
