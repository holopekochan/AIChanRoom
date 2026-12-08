import json, os, sys

sys.path.insert(0, os.path.expanduser("~/claude/ai-chan-art"))
import gen
import batch

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw")
REF = os.path.join(HERE, "refs")
gen.SPEND = os.path.join(HERE, "spend.json")
gen.CAP = 1.00
ESTIMATE_USD = 4 * 0.08

CHARS = ["claude", "deepseek", "gpt", "minimax"]
M4 = ("MiniMax-chan in her current design: copy her hair, hat, outfit and colours exactly from the references, which "
      "are her only authority (ignore any other MiniMax design).")


def refs(ck):
    r = [os.path.join(REF, f"{ck}_stand_back.png")]
    if os.path.exists(os.path.join(REF, f"{ck}_sit_type_back.png")):
        r.append(os.path.join(REF, f"{ck}_sit_type_back.png"))
    if ck == "minimax":
        r.append(os.path.join(REF, "minimax_stand_front.png"))
    else:
        r.append(os.path.join(batch.BACKREF, f"{ck}_back.png"))
    return r


def who(ck):
    c = batch.CHARS[ck]
    s = M4 if ck == "minimax" else f"The character is {c['name']}, {c['desc']}."
    s += (" The FIRST reference is her approved back view standing: copy her hair, outfit, colours, outline and proportions "
          "exactly, and show from behind only what it shows.")
    if ck in batch.BACKVIS:
        s += " " + batch.BACKVIS[ck]
    if ck == "deepseek":
        s += batch.DS_TAIL
    return s


def job(ck):
    p = ("A sprite sheet of five figures in one row, wide empty gaps, nothing touching: 1) she stands seen exactly from "
         "behind, a copy of the first reference (the size reference); 2-5) four frames of one small typing loop, seen "
         "EXACTLY FROM BEHIND, a straight back view, never three-quarter, never her face or profile: she sits upright and "
         "centred, hips straight, both knees and feet together under her, no leg sticking out to the side; upper arms "
         "down, forearms forward so her hands are in front of her at keyboard height and hidden by her body, only the "
         "elbows show slightly at her sides. Between frames only the shoulders and elbows move a little: 2) left elbow "
         "moves, 3) both still, 4) right elbow moves, 5) head tilts slightly. " + batch.BOX + " Every figure has exactly "
         "the same head size as figure 1. " + who(ck) + " " + batch.tall_style(batch.CHARS[ck]) + " " + batch.ART)
    return {"id": f"{ck}_t_typeback5", "char": ck, "style": "full", "size": "1536x1024", "quality": "medium",
            "ref": refs(ck), "n": 5, "names": ["ref"] + [f"type_back_{i}" for i in range(1, 5)], "kind": "type",
            "prompt": p}


if __name__ == "__main__":
    if not gen.KEY:
        sys.exit("no OPENAI_API_KEY")
    sel = sys.argv[1].split(",") if len(sys.argv) > 1 and sys.argv[1] != "all" else CHARS
    tag = sys.argv[2] if len(sys.argv) > 2 else ""
    J = [job(c) for c in sel]
    os.makedirs(RAW, exist_ok=True)
    for j in J:
        j.update(out_dir=RAW, bg_mode="transparent", tag=tag)
        for p in j["ref"]:
            if not os.path.exists(p):
                sys.exit(f"missing ref {p}")
    print("estimate_usd", round(len(J) * 0.08, 2), "cap_usd", gen.CAP, [j["id"] for j in J])
    if os.environ.get("DRY"):
        print(J[-1]["prompt"][:1500])
        sys.exit(0)
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(4) as ex:
        for r in ex.map(lambda j: gen.call(j, tag), J):
            print(json.dumps(r), flush=True)
    print("total_usd", gen.load_spend()["total_usd"])
