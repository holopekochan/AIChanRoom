#!/usr/bin/env python3
"""Generate 4 new cozy room pets (shiba, bunny, fox, penguin) with gpt-image-2.6-sunburst.

Stages raw/sliced PNGs in /tmp/aichan_p4_pets to save root disk space, and packs
compact WebP atlases directly into public/assets/chars/pet/ + updates public/assets/index.json.
"""
import base64, json, os, sys, time, urllib.request, urllib.error, uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "art", "batch-p3", "scripts"))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import artlib as al
import pack_assets

P4_PETS = "/tmp/aichan_p4_pets"
RAW = os.path.join(P4_PETS, "raw")
SPR = os.path.join(P4_PETS, "sprites")
MAN_PATH = os.path.join(P4_PETS, "manifest_pets.json")

PETS = {
    "shiba": "a small, adorable Shiba Inu puppy with warm ginger-orange fur, cream cheeks, chest and paws, pointy ears, dark brown expressive eyes, and a fluffy curled tail, in clean anime game sprite style with soft cel shading",
    "bunny": "a small, fluffy cream-and-white lop-eared bunny with soft floppy ears, rosy cheeks, tiny pink nose, round cotton tail, and bright dark eyes, in clean anime game sprite style with soft cel shading",
    "fox": "a small, cozy baby red fox kit with soft orange-russet fur, white muzzle, chest and tail tip, dark paws, big fluffy ears, and a big fluffy tail, in clean anime game sprite style with soft cel shading",
    "penguin": "a small, chubby baby emperor penguin chick with soft blue-grey downy feathers, round white belly and face patch, tiny flippers, little orange beak and webbed feet, in clean anime game sprite style with soft cel shading",
}

COMMON_TAIL = "Same scale, shared baseline, wide empty gaps, nothing touching. Clean thin dark outlines, NO white sticker halo, flat even lighting, no ground shadow, no text. Transparent background."


def api_generate(prompt, api_key):
    body = json.dumps({
        "model": "gpt-image-2.6-sunburst",
        "prompt": prompt,
        "size": "1536x1024",
        "quality": "medium",
        "background": "transparent",
        "output_format": "png",
        "n": 1,
    }).encode()
    req = urllib.request.Request(
        "https://api.openai.com/v1/images/generations",
        data=body,
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            res = json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code}: {e.read().decode(errors='replace')}") from e
    return base64.b64decode(res["data"][0]["b64_json"])


def api_edit(prompt, ref_path, api_key):
    boundary = f"----AichanPet{uuid.uuid4().hex}"
    chunks = []
    for k, v in [
        ("model", "gpt-image-2.6-sunburst"),
        ("prompt", prompt),
        ("size", "1536x1024"),
        ("quality", "medium"),
        ("background", "transparent"),
        ("output_format", "png"),
    ]:
        chunks.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
    data = open(ref_path, "rb").read()
    chunks.append(
        f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="{os.path.basename(ref_path)}"\r\nContent-Type: image/png\r\n\r\n'.encode()
        + data
        + b"\r\n"
        + f"--{boundary}--\r\n".encode()
    )
    req = urllib.request.Request(
        "https://api.openai.com/v1/images/edits",
        data=b"".join(chunks),
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            res = json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code}: {e.read().decode(errors='replace')}") from e
    return base64.b64decode(res["data"][0]["b64_json"])


def safe_trim(a):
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


def pack_single_pet(pid, pdata, out_dir):
    PET_TARGET = {"sit_front": 100, "sleep": 68, "stretch": 90, "walk_side": 108,
                  "turn_front": 108, "turn_side_left": 108, "turn_back": 108}
    pk = pack_assets.Packer()
    poses = {}

    def anchor(img):
        a = np.array(img)[..., 3] >= 96
        ys = np.nonzero(a.any(axis=1))[0]
        bottom = ys.max() if len(ys) else a.shape[0] - 1
        low = a[max(0, int(bottom - (bottom - ys.min()) * 0.2)):bottom + 1] if len(ys) else a
        xs = np.nonzero(low)[1]
        return (float(xs.mean()) if len(xs) else a.shape[1] / 2), float(bottom + 1)

    for n, s in pdata["sprites"].items():
        img = pack_assets.load_rgba(os.path.join(P4_PETS, s["file"]))
        img = img.crop(img.getbbox() or (0, 0, img.width, img.height))
        k = PET_TARGET.get(n, 108) / max(1, img.height)
        img = img.resize((max(1, round(img.width * k)), max(1, round(img.height * k))), Image.LANCZOS)
        ax, ay = anchor(img)
        pk.add(f"s:{n}", img, {"ax": ax, "ay": ay})
        poses[n] = {"frames": [f"s:{n}"], "fps": 1}

    for n, l in pdata["loops"].items():
        names = []
        imgs = [pack_assets.load_rgba(os.path.join(P4_PETS, f)) for f in l["frames"]]
        h0 = max((im.getbbox() or (0, 0, 1, im.height))[3] - (im.getbbox() or (0, 0, 1, 0))[1] for im in imgs)
        k = PET_TARGET.get(n, 108) / max(1, h0)
        ax0 = None
        for i, img in enumerate(imgs):
            img = img.resize((max(1, round(img.width * k)), max(1, round(img.height * k))), Image.LANCZOS)
            ax, ay = anchor(img)
            if ax0 is None:
                ax0 = ax
            fname = f"l:{n}:{i}"
            pk.add(fname, img, {"ax": ax0, "ay": ay})
            names.append(fname)
        poses[n] = {"frames": names, "fps": l.get("fps", 8)}

    pet_dir = os.path.join(out_dir, "chars", "pet")
    os.makedirs(pet_dir, exist_ok=True)
    files, placed = pk.pack(pet_dir, pid)
    frames = {name: [p["page"], p["x"], p["y"], p["w"], p["h"], round(p["ax"], 1), round(p["ay"], 1), None, None, None]
              for name, p in placed.items()}
    json.dump({"pages": files, "stand": 120, "frames": frames, "poses": poses},
              open(os.path.join(pet_dir, f"{pid}.json"), "w"), separators=(",", ":"))


def build_pet(pid, desc, api_key):
    p_turn = os.path.join(RAW, f"{pid}_turn.png")
    p_walk = os.path.join(RAW, f"{pid}_walk.png")
    p_poses = os.path.join(RAW, f"{pid}_poses.png")

    if not os.path.exists(p_turn):
        print(f"[{pid}] Generating turnaround...", flush=True)
        prompt = (f"A character turnaround of one pet, {desc}: three figures in one row, left to right: "
                  f"front view, left profile facing left, back view, standing naturally. {COMMON_TAIL}")
        open(p_turn, "wb").write(api_generate(prompt, api_key))

    def gen_walk():
        if not os.path.exists(p_walk):
            print(f"[{pid}] Generating 6-frame walk...", flush=True)
            gait = "waddling walk cycle" if pid == "penguin" else "hopping/walking cycle" if pid == "bunny" else "walk cycle"
            prompt = (f"A sprite sheet of six frames in two rows of three (left to right, top row then bottom row) of one "
                      f"smooth {gait} of exactly the pet in the reference ({desc}), every frame in left profile facing left, "
                      f"legs/feet alternating smoothly. {COMMON_TAIL}")
            open(p_walk, "wb").write(api_edit(prompt, p_turn, api_key))

    def gen_poses():
        if not os.path.exists(p_poses):
            print(f"[{pid}] Generating poses (sit/sleep/stretch)...", flush=True)
            prompt = (f"A sprite sheet of exactly the pet in the reference ({desc}), four figures in one row left to right: "
                      f"1) sitting happily facing the viewer; 2) sleeping curled up peacefully with eyes closed; "
                      f"3) the same sleeping pose breathing in gently, slightly rounder; 4) a cute playful stretch. {COMMON_TAIL}")
            open(p_poses, "wb").write(api_edit(prompt, p_turn, api_key))

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(gen_walk)
        f2 = pool.submit(gen_poses)
        f1.result()
        f2.result()

    out_spr = os.path.join(SPR, pid)
    os.makedirs(out_spr, exist_ok=True)
    pdata = {"sprites": {}, "loops": {}}

    a = al.load_rgba(p_turn)
    if al.is_hazy(a): a = al.dehaze(a)
    frs, _ = al.split_sheet(a, 3, None)
    for name, f in zip(["turn_front", "turn_side_left", "turn_back"], frs):
        im = safe_trim(f["img"])
        rel = f"sprites/{pid}/{name}.png"
        Image.fromarray(im).save(os.path.join(P4_PETS, rel), optimize=True)
        pdata["sprites"][name] = {"file": rel}

    a = al.load_rgba(p_walk)
    if al.is_hazy(a): a = al.dehaze(a)
    frs, _ = al.split_sheet(a, 6, None)
    for f in frs: f["img"] = safe_trim(f["img"])
    imgs, _, _ = al.register_walk(frs)
    walk_files = []
    for i, im in enumerate(imgs, 1):
        rel = f"sprites/{pid}/walk_side_{i}.png"
        Image.fromarray(im).save(os.path.join(P4_PETS, rel), optimize=True)
        walk_files.append(rel)
    pdata["loops"]["walk_side"] = {"frames": walk_files, "fps": 10}

    a = al.load_rgba(p_poses)
    if al.is_hazy(a): a = al.dehaze(a)
    frs, _ = al.split_sheet(a, 4, None)
    for f in frs: f["img"] = safe_trim(f["img"])
    for name, f in zip(["sit_front", "sleep_1", "sleep_2", "stretch"], frs):
        rel = f"sprites/{pid}/{name}.png"
        Image.fromarray(f["img"]).save(os.path.join(P4_PETS, rel), optimize=True)
        if name in ("sit_front", "stretch"):
            pdata["sprites"][name] = {"file": rel}
    pdata["loops"]["sleep"] = {"frames": [f"sprites/{pid}/sleep_1.png", f"sprites/{pid}/sleep_2.png"], "fps": 2}

    pack_single_pet(pid, pdata, os.path.join(ROOT, "public", "assets"))
    print(f"  ✓ Packed pet: {pid}", flush=True)
    return pid, pdata


def main():
    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key:
        raise SystemExit("OPENAI_API_KEY is not set.")
    os.makedirs(RAW, exist_ok=True)
    os.makedirs(SPR, exist_ok=True)
    man = json.load(open(MAN_PATH)) if os.path.exists(MAN_PATH) else {"pets": {}}

    with ThreadPoolExecutor(max_workers=4) as pool:
        futs = {pool.submit(build_pet, pid, desc, api_key): pid for pid, desc in PETS.items()}
        for fut in as_completed(futs):
            pid = futs[fut]
            try:
                _, pdata = fut.result()
                man["pets"][pid] = pdata
            except Exception as e:
                print(f"  [!] Pet {pid} failed: {e}", flush=True)

    json.dump(man, open(MAN_PATH, "w"), indent=2)

    idx_path = os.path.join(ROOT, "public", "assets", "index.json")
    idx = json.load(open(idx_path))
    idx.setdefault("pet", {})
    idx["pet"]["cat"] = "chars/pet/cat.json"
    for pid in man["pets"]:
        idx["pet"][pid] = f"chars/pet/{pid}.json"
    json.dump(idx, open(idx_path, "w"), indent=1)
    print("Updated public/assets/index.json with pets:", sorted(idx["pet"].keys()), flush=True)


if __name__ == "__main__":
    main()
