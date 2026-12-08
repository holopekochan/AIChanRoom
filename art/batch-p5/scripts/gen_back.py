import json, os, sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.expanduser("~/claude/ai-chan-art"))
import gen
import batch

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw")
ART = os.path.expanduser("~/claude/ai-chan-art/repo/art")
gen.SPEND = os.path.join(HERE, "spend.json")
gen.CAP = 3.00
ESTIMATE_USD = 13 * 0.09

WALK = ["gpt", "claude", "gemini", "deepseek", "qwen"]
TYPE = ["gpt", "claude", "gemini", "deepseek", "glm", "qwen", "kimi", "minimax"]

STAND_BACK = {"gpt": "batch-p1", "claude": "batch-p1", "gemini": "batch-p1", "deepseek": "batch-p1",
              "qwen": "batch-p2", "glm": "batch-p2", "kimi": "batch-p2", "minimax": "batch-p2"}


def stand_back(ck):
    return os.path.join(ART, STAND_BACK[ck], "sprites", ck, "chibi", "stand_back.png")


def master(ck):
    return batch.MASTER_B if ck == "gpt" else os.path.join(batch.B, "raw", ck, f"{ck}_c_master.png")


def head_share(ck):
    a = np.array(Image.open(stand_back(ck)).convert("RGBA"))[..., 3] > 40
    ys = np.nonzero(a.any(1))[0]
    h = ys.max() - ys.min() + 1
    top = a[ys.min():ys.min() + int(h * 0.3)]
    w = max((np.ptp(r.nonzero()[0]) + 1) if r.any() else 0 for r in top)
    return w / h


def refs(ck):
    r = [stand_back(ck), master(ck)]
    if ck == "gemini":
        r.append(os.path.join(ART, "refs", "gemini_3view_v2.png"))
    elif ck in batch.BACKVIS:
        r.append(os.path.join(batch.BACKREF, f"{ck}_back.png"))
    return r


def who(ck):
    c = batch.CHARS[ck]
    s = (f"The character is {c['name']} in chibi style. The FIRST reference is her approved chibi back view: copy its "
         f"head, hair, ears, ornaments, outfit, colours, outline and proportions exactly. The SECOND reference is her chibi "
         f"turnaround (front, side, back) for the rest of her design.")
    if ck == "gemini":
        s += (" The THIRD reference is the owner's three-view of her and is the authority for her back: from behind her "
              "long hair covers the whole back, there is NO star and no visible bow.")
    elif ck in batch.BACKVIS:
        s += " The THIRD reference is her tall back view; show only what it shows, on the same sides."
    if ck in batch.BACKVIS:
        s += " " + batch.BACKVIS[ck]
    if ck == "deepseek":
        s += batch.DS_TAIL
    return s


def size_rule(ck):
    return (f"Figure 1 is the size reference: a copy of the first reference, standing still, seen from behind. Every figure "
            f"has EXACTLY the same head size and body proportions as figure 1: the same big chibi head (about "
            f"{head_share(ck) * 100:.0f}% as wide as her standing height), the same body width, never slimmer, never a "
            f"smaller head.")


def walk_job(ck, tag=""):
    p = ("A sprite sheet of five chibi figures in one row, all seen EXACTLY FROM BEHIND (a straight back view, never her "
         "face, not diagonal): 1) standing still; 2-5) " + batch.WALK4B.replace("four frames of", "four frames of") +
         ". " + who(ck) + " " + size_rule(ck) + " Feet of all five on one shared baseline, wide gaps, nothing touching. "
         + batch.ART)
    return {"id": f"{ck}_c_walkback5", "char": ck, "style": "chibi", "size": "1536x1024", "quality": "medium",
            "ref": refs(ck), "n": 5, "names": ["ref"] + [f"walk_back_{i}" for i in range(1, 5)], "kind": "walk",
            "prompt": p, "tag": tag}


def type_job(ck, tag=""):
    box = batch.BOX.replace("its top only 22% of her standing height, just below the knee", "its top at her knee height")
    t3 = ("three frames of one smooth typing loop seen EXACTLY FROM BEHIND (we see her back and the back of her head, "
          "never her face, not diagonal), every frame SEATED on the low magenta box with her thighs on it and the box "
          "visible under her: a) left elbow moving, b) both still, c) right elbow moving. Body, hair, tail and box stay "
          "exactly the same; only the elbows move slightly")
    p = ("A sprite sheet of four chibi figures in one row: 1) standing still seen from behind, no box; 2-4) " + t3 + ". "
         + box + " " + who(ck) + (batch.GEM_SIT if ck == "gemini" else "") + " " + size_rule(ck) +
         " The seated figures are as big as figure 1 would be if she sat down: same head size. Wide gaps, nothing "
         "touching. " + batch.ART)
    return {"id": f"{ck}_c_typeback4", "char": ck, "style": "chibi", "size": "1536x1024", "quality": "medium",
            "ref": refs(ck), "n": 4, "names": ["ref"] + [f"type_back_{i}" for i in range(1, 4)], "kind": "type",
            "prompt": p, "tag": tag}


def jobs(sel=None):
    J = [walk_job(c) for c in WALK] + [type_job(c) for c in TYPE]
    if sel:
        J = [j for j in J if j["id"] in sel]
    return J


def run(J):
    os.makedirs(RAW, exist_ok=True)
    out = []
    for j in J:
        j["out_dir"] = RAW
        j["bg_mode"] = "transparent"
        for p in j["ref"]:
            if not os.path.exists(p):
                out.append({"id": j["id"], "status": "missing_ref", "ref": p})
                break
        else:
            out.append(None)
    todo = [j for j, o in zip(J, out) if o is None]
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(4) as ex:
        res = list(ex.map(lambda j: gen.call(j, j.get("tag", "")), todo))
    return [o for o in out if o] + res


if __name__ == "__main__":
    if not gen.KEY:
        sys.exit("no OPENAI_API_KEY")
    sel = sys.argv[1].split(",") if len(sys.argv) > 1 and sys.argv[1] != "all" else None
    tag = sys.argv[2] if len(sys.argv) > 2 else ""
    J = jobs(sel)
    for j in J:
        j["tag"] = tag
    print("estimate_usd", round(len(J) * 0.09, 2), "cap_usd", gen.CAP, "jobs", [j["id"] for j in J])
    if os.environ.get("DRY"):
        print(J[0]["prompt"])
        sys.exit(0)
    for r in run(J):
        print(json.dumps(r), flush=True)
    print("total_usd", gen.load_spend()["total_usd"])
