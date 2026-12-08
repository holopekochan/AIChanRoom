import base64, json, os, sys, threading, time
from concurrent.futures import ThreadPoolExecutor
import requests

BASE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(BASE, "out", "test1", "raw")
SPEND = os.path.join(BASE, "spend.json")
MODEL = "gpt-image-2.6-sunburst"
PRICE = {"text_in": 5.0, "image_in": 8.0, "image_out": 30.0}
CAP = 3.00
FALLBACK = {"medium": 0.06, "high": 0.25}
RESERVE = {"medium": 0.12, "high": 0.40}
KEY = os.environ.get("OPENAI_API_KEY", "")
REF = os.path.join(BASE, "ref_gpt_3view.png")
lock = threading.Lock()

COMMON = ("Use the same character as the reference sheet with the same colours, hair, horns, wings, tail and outfit. "
          "Clean anime line art with soft cel shading, flat even lighting, no ground shadows, straight-on eye-level view. "
          "Every figure is full body from head to toe, all at the same scale with feet on one shared horizontal baseline, "
          "evenly spaced with clear gaps between them and not overlapping, wings and tail fully inside the picture. "
          "No text, labels, frames, grid lines or watermark.")
FULL = "Full-height style: tall, slender proportions exactly like the reference sheet."
CHIBI = ("Chibi style: about 2.5 heads tall, big head, small body, simplified outfit details but the same colours, "
         "white horns, lavender-white bat wings, scaled white dragon tail and long wavy white hair.")
POSES = {
    "1": ["standing facing the viewer", "standing in profile facing left", "standing facing away from the viewer",
          "walking toward the viewer with the left foot forward", "walking toward the viewer with the right foot forward"],
    "2": ["walking left in profile, step A", "walking left in profile, step B with the other leg forward",
          "walking away from the viewer, step A", "walking away from the viewer, step B with the other leg forward",
          "facing the viewer with a happy wave"],
    "3": ["seated in profile facing left as if on an invisible chair, both arms forward typing, near hand down",
          "the same seated typing pose with the near hand raised",
          "seated facing the viewer with hands resting forward as if on a table",
          "standing and thinking with a hand on the chin",
          "standing facing the viewer holding out a sheet of paper with a proud smile"],
}
BG_T = "Transparent background."
BG_M = "Background is one flat, pure magenta colour (#FF00FF) everywhere, with no gradient, no shadow and no other colour."


def sheet_prompt(style, k, bg):
    poses = "; ".join(f"{i + 1}) {p}" for i, p in enumerate(POSES[k]))
    row = "five figures in a single row from left to right" if style == "full" else \
        "five figures, in a single row from left to right, or three on top and two below if needed"
    return (f"A character sprite sheet of {row}. Poses: {poses}. {FULL if style == 'full' else CHIBI} {COMMON} {bg}")


def single_prompt(style, bg):
    return (f"One single figure of the character, standing facing the viewer, centred, full body from head to toe with "
            f"space around it. {FULL if style == 'full' else CHIBI} {COMMON} {bg}")


ROOM = ("Anime background art: the interior of an old wooden century house, painted as an empty room in one-point "
        "perspective and seen straight on from where the missing fourth wall would be. Wooden plank floor, a back wall "
        "with a window and a paper sliding door, side walls with dark wooden beams, warm daylight. No people, no loose "
        "furniture, no objects on the floor. The floor is large, clear and unobstructed and fills roughly the lower half "
        "of the picture, because characters will walk on it. No text or watermark.")
FURN = ("A single {obj}, matching the warm old wooden house in the reference picture (same wood tones and warm "
        "daylight), anime background art style with clean line art, straight-on view, the whole object centred and "
        "fully in frame, no shadow on the ground, nothing else in the picture. {bg}")
FURN_OBJ = {"desk": "low wooden work desk seen from the side with an open laptop computer on it",
            "chair": "wooden chair seen from the side", "bookshelf": "wooden bookshelf filled with books, seen from the front",
            "plant": "potted green plant in a ceramic pot"}


def jobs(bg_mode):
    bg = BG_T if bg_mode == "transparent" else BG_M
    j = []
    for k in "123":
        j.append({"id": f"F{k}", "prompt": sheet_prompt("full", k, bg), "size": "1536x1024", "quality": "medium", "ref": REF})
    for k in "123":
        j.append({"id": f"C{k}", "prompt": sheet_prompt("chibi", k, bg), "size": "1536x1024", "quality": "medium", "ref": REF})
    j.append({"id": "S_full", "prompt": single_prompt("full", bg), "size": "1024x1536", "quality": "medium", "ref": REF})
    j.append({"id": "S_chibi", "prompt": single_prompt("chibi", bg), "size": "1024x1536", "quality": "medium", "ref": REF})
    j.append({"id": "room", "prompt": ROOM, "size": "1536x1024", "quality": "high", "ref": None, "opaque": True})
    for k, o in FURN_OBJ.items():
        j.append({"id": f"furn_{k}", "prompt": FURN.format(obj=o, bg=bg), "size": "1024x1024", "quality": "medium",
                  "ref": os.path.join(OUT, "room.png")})
    for x in j:
        x["bg_mode"] = "opaque" if x.get("opaque") else bg_mode
    return j


def load_spend():
    if os.path.exists(SPEND):
        return json.load(open(SPEND))
    return {"cap_usd": CAP, "total_usd": 0.0, "calls": []}


def save_spend(s):
    s["total_usd"] = round(sum(c["cost_usd"] for c in s["calls"]), 5)
    json.dump(s, open(SPEND + ".tmp", "w"), indent=1)
    os.replace(SPEND + ".tmp", SPEND)


def cost_of(usage, quality):
    if not usage or "input_tokens_details" not in usage:
        return FALLBACK[quality], "fallback"
    d = usage.get("input_tokens_details") or {}
    c = (d.get("text_tokens", 0) * PRICE["text_in"] + d.get("image_tokens", 0) * PRICE["image_in"]
         + usage.get("output_tokens", 0) * PRICE["image_out"]) / 1e6
    return c, "usage"


reserved = [0.0]


def call(job, tag):
    with lock:
        s = load_spend()
        if s["total_usd"] + reserved[0] + RESERVE[job["quality"]] > CAP:
            return {"id": job["id"], "status": "skipped_cap"}
        reserved[0] += RESERVE[job["quality"]]
    try:
        data = {"model": MODEL, "prompt": job["prompt"], "size": job["size"], "quality": job["quality"], "n": "1",
                "output_format": "png"}
        if job["bg_mode"] == "transparent":
            data["background"] = "transparent"
        hdr = {"Authorization": "Bearer " + KEY}
        t0 = time.time()
        if isinstance(job["ref"], list):
            fhs = [open(p, "rb") for p in job["ref"]]
            try:
                r = requests.post("https://api.openai.com/v1/images/edits", headers=hdr,
                                  files=[("image[]", (os.path.basename(p), fh, "image/png"))
                                         for p, fh in zip(job["ref"], fhs)], data=data, timeout=400)
            finally:
                for fh in fhs:
                    fh.close()
        elif job["ref"]:
            with open(job["ref"], "rb") as f:
                r = requests.post("https://api.openai.com/v1/images/edits", headers=hdr,
                                  files={"image": (os.path.basename(job["ref"]), f, "image/png")}, data=data, timeout=400)
        else:
            r = requests.post("https://api.openai.com/v1/images/generations", headers=hdr, json={**data, "n": 1}, timeout=400)
        if r.status_code != 200:
            return {"id": job["id"], "status": "error", "http": r.status_code, "body": r.text[:600]}
        res = r.json()
        c, src = cost_of(res.get("usage"), job["quality"])
        out = os.path.join(job.get("out_dir", OUT), f"{job['id']}{tag}.png")
        open(out, "wb").write(base64.b64decode(res["data"][0]["b64_json"]))
        with lock:
            s = load_spend()
            s["calls"].append({"id": job["id"] + tag, "quality": job["quality"], "size": job["size"],
                               "bg_mode": job["bg_mode"], "usage": res.get("usage"), "cost_source": src,
                               "cost_usd": round(c, 5), "seconds": round(time.time() - t0, 1), "file": out})
            save_spend(s)
        return {"id": job["id"], "status": "ok", "cost": round(c, 4), "file": out}
    finally:
        with lock:
            reserved[0] -= RESERVE[job["quality"]]


def main():
    if not KEY:
        sys.exit("no OPENAI_API_KEY")
    os.makedirs(OUT, exist_ok=True)
    bg_mode = sys.argv[1]
    ids = sys.argv[2].split(",")
    tag = sys.argv[3] if len(sys.argv) > 3 else ""
    todo = [j for j in jobs(bg_mode) if j["id"] in ids]
    with ThreadPoolExecutor(4) as ex:
        for r in ex.map(lambda j: call(j, tag), todo):
            print(json.dumps(r), flush=True)
    print("total_usd", load_spend()["total_usd"])


if __name__ == "__main__":
    main()
