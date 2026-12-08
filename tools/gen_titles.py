#!/usr/bin/env python3
"""Generate 3 matching anime title screen illustrations covering the remaining rooms and all 11 characters."""
import base64
import concurrent.futures
import io
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path
from PIL import Image

API_KEY = os.environ.get("OPENAI_API_KEY", "")
if not API_KEY:
    sys.exit("OPENAI_API_KEY not set")

OUT_DIR = Path("public/assets")

SCENES = [
    {
        "out": OUT_DIR / "title_loft.webp",
        "room": OUT_DIR / "rooms/loft_day.webp",
        "chars": [
            ("GLM", "art/batch-p2/sprites/glm/full/stand_front.png"),
            ("Qwen", "art/batch-p2/sprites/qwen/full/stand_front.png"),
            ("Grok", "art/batch-p2/sprites/grok/full/stand_front.png"),
            ("Doubao", "art/batch-p2/sprites/doubao/full/stand_front.png"),
        ],
        "prompt": (
            "Create a richly layered anime key visual matching the exact painterly anime illustration style, dynamic 3D room depth, "
            "and staggered foreground/midground/background staging of image 2 (NOT a flat side-by-side lineup!), "
            "set inside the sunlit Tokyo brick-and-plaster loft room (image 1) with tall city skyline windows and warm golden sunlight. "
            "Feature the exact 4 anime girl characters from images 3–6 at DIFFERENT depths in the room:\n"
            "- Far-left foreground (seated close to camera, three-quarter view at a wooden desk): Character from image 3 (black-haired fox-eared maid with sleep mask headband and Z badge) typing happily on a sleek laptop beside a warm brass lamp.\n"
            "- Center-back midground (further back near the sunny skyline window, smaller in perspective): Character from image 4 (elegant purple-haired lady with star hairpins and traditional dress) gazing warmly while gracefully holding her open folding fan near a potted plant.\n"
            "- Right-midground (leaning casually on a wooden loft railing/bookshelf, turned three-quarters): Character from image 5 (blonde twin-tailed gothic vampire girl with small dark bat-wing hair clips and black-and-gold outfit) smirking playfully.\n"
            "- Right foreground (walking toward the camera, full-body dynamic step): Character from image 6 (violet-and-cyan gradient haired girl with cyan hair ring and white-blue outfit) happily carrying a wooden tray with warm steamed buns and iced drinks.\n"
            "Show rich foreground props (flowers/books on corner tables) and full headroom above every character. No text, no logos, no UI overlays."
        ),
    },
    {
        "out": OUT_DIR / "title_apartment.webp",
        "room": OUT_DIR / "rooms/apartment_day.webp",
        "chars": [
            ("MiniMax", "art/batch-p2/sprites/minimax/full/stand_front.png"),
            ("Doubao", "art/batch-p2/sprites/doubao/full/stand_front.png"),
            ("Gemini", "art/batch-p1/sprites/gemini/full/stand_front.png"),
            ("DeepSeek", "art/batch-p1/sprites/deepseek/full/stand_front.png"),
        ],
        "prompt": (
            "Create a richly layered anime key visual matching the exact painterly anime illustration style, dynamic 3D room depth, "
            "and staggered foreground/midground/background staging of image 2 (NOT a flat side-by-side lineup!), "
            "set inside the bright sunlit modern anime apartment living room (image 1) with balcony doors, warm wooden floor, sofa, and potted plants. "
            "Feature the exact 4 anime girl characters from images 3–6 at DIFFERENT depths in the room:\n"
            "- Left foreground (standing close to camera, angled inward): Character from image 3 (coral-peach haired girl in white coat and plaid skirt with beret) holding a film clapperboard and camera cheerfully like a director framing the room.\n"
            "- Center-left background (further back by the sunlit balcony glass door, smaller in perspective): Character from image 4 (violet-and-cyan gradient haired girl with cyan hair ring) watering a potted plant and waving back.\n"
            "- Center midground (curled comfortably on the cozy sofa behind a low coffee table): Character from image 5 (blue-purple haired catgirl with heterochromatic eyes and star clips) sketching on a tablet with a cute cat-like smile.\n"
            "- Right foreground (walking cheerfully toward the viewer in full-body perspective): Character from image 6 (blue gradient haired whale-tail maid with whale ear fins) carrying a wooden tray with a steaming bowl of white rice and teacups.\n"
            "Show cozy foreground coffee-table details and full headroom above every character. No text, no logos, no UI overlays."
        ),
    },
    {
        "out": OUT_DIR / "title_study.webp",
        "room": OUT_DIR / "rooms/study_night.webp",
        "chars": [
            ("Kimi", "art/batch-p2/sprites/kimi/full/stand_front.png"),
            ("ERNIE", "art/batch-p2/sprites/ernie/full/stand_front.png"),
            ("Claude", "art/batch-p1/sprites/claude/full/stand_front.png"),
            ("GPT", "art/batch-p1/sprites/gpt/full/stand_front.png"),
        ],
        "prompt": (
            "Create a richly layered anime key visual matching the exact painterly anime illustration style, dynamic 3D room depth, "
            "and staggered foreground/midground/background staging of image 2 (NOT a flat side-by-side lineup!), "
            "set inside the enchanted candlelit library study room (image 1) with towering bookshelves, arched starry night window, glowing dust motes, and warm golden lamps. "
            "Feature the exact 4 anime girl characters from images 3–6 at DIFFERENT depths in the room:\n"
            "- Far-left midground (reaching up near the tall wooden bookshelves, further back in perspective): Character from image 3 (silver-white long-haired girl in starry midnight-blue dress with K badge) pulling a leather-bound book off a shelf while holding a stack.\n"
            "- Center-left foreground (closest to the camera, three-quarter angle): Character from image 4 (royal-blue haired girl seated in her ornate white-and-blue wheelchair) smiling gently with an open glowing book on her lap.\n"
            "- Center-right background (seated further back at an antique study desk under the arched starry window, smaller in perspective): Character from image 5 (long orange-haired scholar girl with sunburst hair clips and layered dress) writing in a notebook beside a glowing brass lamp and teacup.\n"
            "- Right foreground (standing gracefully near the camera, welcoming pose): Character from image 6 (white-haired dragon girl with pale lavender-white dragon wings, scaly white dragon tail, and flowing white dress). CRITICAL: draw her two horns strictly matching image 6 and image 2 — symmetric, smooth, medium-sized pale pearlescent horns curving cleanly upward like a crescent on top of her head (not crooked or sideways).\n"
            "Keep generous headroom above GPT's upward-curving horns and every character's head, with rich foreground books/lanterns on corner tables. No text, no logos, no UI overlays."
        ),
    },
]


def to_png_bytes(path: Path, max_dim=1024) -> bytes:
    im = Image.open(path).convert("RGBA")
    im.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
    b = io.BytesIO()
    im.save(b, format="PNG")
    return b.getvalue()


def call_edit(images: list[tuple[str, bytes]], prompt: str) -> bytes:
    boundary = "----AiChanTitleBoundary9X4YWxkTrZu0gW"
    parts = []

    def add_field(name: str, val: str):
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{val}\r\n'.encode())

    def add_file(name: str, filename: str, data: bytes):
        parts.append(
            f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"; filename="{filename}"\r\nContent-Type: image/png\r\n\r\n'.encode()
            + data
            + b"\r\n"
        )

    add_field("model", "gpt-image-2")
    add_field("size", "1536x1024")
    add_field("quality", "high")
    add_field("prompt", prompt)
    for fn, data in images:
        add_file("image[]", fn, data)
    parts.append(f"--{boundary}--\r\n".encode())
    body = b"".join(parts)

    req = urllib.request.Request(
        "https://api.openai.com/v1/images/edits",
        data=body,
        headers={
            "Authorization": f"Bearer {API_KEY}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            j = json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code}: {e.read().decode()}") from e
    return base64.b64decode(j["data"][0]["b64_json"])


def gen_scene(sc: dict):
    out = sc["out"]
    print(f"[gen] {out.name} ...")
    imgs = [
        ("room.png", to_png_bytes(sc["room"], 1024)),
        ("style_ref.png", to_png_bytes(OUT_DIR / "title.webp", 1024)),
    ]
    for cname, cpath in sc["chars"]:
        imgs.append((f"{cname.lower()}.png", to_png_bytes(Path(cpath), 768)))
    raw = call_edit(imgs, sc["prompt"])
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    im.save(out, format="WEBP", quality=88, method=6)
    print(f"[done] {out} ({im.size[0]}x{im.size[1]})")


if __name__ == "__main__":
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
        futs = [ex.submit(gen_scene, s) for s in SCENES]
        for f in concurrent.futures.as_completed(futs):
            f.result()
    print("All 3 new title artworks generated.")
