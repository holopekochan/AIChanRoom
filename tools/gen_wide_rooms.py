#!/usr/bin/env python3
"""Generate 21:9 ultrawide room backgrounds by outpainting left/right walls with gpt-image-1."""
import base64
import concurrent.futures
import io
import os
import sys
import urllib.request
from pathlib import Path
from PIL import Image

API_KEY = os.environ.get("OPENAI_API_KEY", "")
if not API_KEY:
    sys.exit("OPENAI_API_KEY not set")

ROOMS_DIR = Path("public/assets/rooms")
TARGETS = [
    ("wood", "day", "warm sunlit traditional Japanese wooden study room, timber beams, plaster walls, wooden floor planks"),
    ("wood", "night", "cozy night-lit traditional Japanese wooden study room, warm indoor lamp glow, timber beams, plaster walls, wooden floor"),
    ("loft", "day", "bright sunny Tokyo loft apartment, brick and plaster walls, warm wood floor, cozy anime illustration"),
    ("loft", "night", "cozy night-lit Tokyo loft apartment, warm ambient lighting, brick and plaster walls, wood floor"),
    ("apartment", "day", "bright cozy modern anime apartment living room, pastel walls, wooden floor, soft daylight"),
    ("apartment", "night", "cozy night-lit modern anime apartment living room, warm evening lamp light, wooden floor"),
    ("study", "day", "magical cozy anime library study chamber, ornate wood paneling, bookshelves, warm daylight"),
    ("study", "night", "magical cozy night-lit anime library study chamber, warm candlelight glow, ornate wood paneling"),
]


def multipart_edit(png_bytes: bytes, mask_bytes: bytes, prompt: str) -> bytes:
    boundary = "----AiChanRoomBoundary7MA4YWxkTrZu0gW"
    parts = []

    def add_field(name: str, val: str):
        parts.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{val}\r\n".encode())

    def add_file(name: str, filename: str, data: bytes):
        parts.append(
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"; filename=\"{filename}\"\r\nContent-Type: image/png\r\n\r\n".encode()
            + data
            + b"\r\n"
        )

    add_field("model", "gpt-image-2")
    add_field("size", "1536x1024")
    add_field("quality", "medium")
    add_field("prompt", prompt)
    add_file("image", "room.png", png_bytes)
    add_file("mask", "mask.png", mask_bytes)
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
    with urllib.request.urlopen(req, timeout=120) as resp:
        import json
        j = json.loads(resp.read().decode())
    return base64.b64decode(j["data"][0]["b64_json"])


def gen_one(room: str, time: str, desc: str):
    out_path = ROOMS_DIR / f"{room}_{time}_wide.webp"
    src = Image.open(ROOMS_DIR / f"{room}_{time}.webp").convert("RGBA")
    sw, sh = src.size  # 1536 x 1024

    # Place original centered at 1096 x 730 inside 1536 x 1024 canvas
    cw, ch = 1096, 730
    ox, oy = (1536 - cw) // 2, (1024 - ch) // 2  # 220, 147
    canvas = Image.new("RGBA", (1536, 1024), (27, 22, 38, 255))
    canvas.paste(src.resize((cw, ch), Image.Resampling.LANCZOS), (ox, oy))

    # Mask: opaque inside the original room, transparent outside (to outpaint)
    mask = Image.new("RGBA", (1536, 1024), (0, 0, 0, 0))
    opaque = Image.new("RGBA", (cw - 16, ch - 16), (255, 255, 255, 255))
    mask.paste(opaque, (ox + 8, oy + 8))

    b_img = io.BytesIO()
    canvas.save(b_img, format="PNG")
    b_mask = io.BytesIO()
    mask.save(b_mask, format="PNG")

    prompt = (
        f"Seamlessly outpaint and extend this {desc} outward to the left and right edges into one single continuous wide-angle interior. "
        "Keep the center room identical in layout, windows, doors, and floor perspective, with perfectly aligned continuous beams, baseboards, and floorboards and zero seams. "
        "Do not add any characters, text, or extra furniture."
    )
    print(f"[gen] {room}_{time}_wide ...")
    raw = multipart_edit(b_img.getvalue(), b_mask.getvalue(), prompt)
    gen = Image.open(io.BytesIO(raw)).convert("RGBA")

    # Use the single seamless outpainted horizontal band directly (zero hard paste seam!)
    pad_px = round(ox * (sh / ch))  # ~309px each side -> 2154 x 1024 (~21:9)
    wide = gen.crop((0, oy, 1536, oy + ch)).resize((sw + pad_px * 2, sh), Image.Resampling.LANCZOS)
    wide.convert("RGB").save(out_path, format="WEBP", quality=92, method=6)
    print(f"[done] {out_path} ({wide.size[0]}x{wide.size[1]})")


if __name__ == "__main__":
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        futs = [ex.submit(gen_one, r, t, d) for r, t, d in TARGETS]
        for f in concurrent.futures.as_completed(futs):
            f.result()
    print("All 8 ultrawide room backgrounds generated.")
