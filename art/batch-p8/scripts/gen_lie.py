import json, os, sys

sys.path.insert(0, os.path.expanduser("~/claude/ai-chan-art"))
import gen
import batch

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw")
REF = os.path.join(HERE, "refs")
ART = os.path.expanduser("~/claude/ai-chan-art/repo/art")
gen.SPEND = os.path.join(HERE, "spend.json")
gen.CAP = 1.50
ESTIMATE_USD = 11 * 0.055

CHARS = ["claude", "deepseek", "doubao", "gemini", "glm", "gpt", "grok", "kimi", "minimax", "minimax_classic", "qwen"]
SAFE = "She is fully dressed in her usual outfit, modest and cute, a peaceful nap like a children's picture book."


def refs(ck):
    r = [os.path.join(REF, f"{ck}_stand_front.png")]
    if ck == "gemini":
        r.append(os.path.join(ART, "refs", "gemini_3view_v2.png"))
    elif ck == "minimax":
        r.append(os.path.join(REF, "minimax_stand_back.png"))
    else:
        r.append(os.path.join(batch.REFS, f"{'minimax' if ck == 'minimax_classic' else ck}_3view.png"))
    return r


def who(ck):
    if ck == "minimax":
        s = "The character is MiniMax-chan in her current design: copy her from the references only."
    else:
        c = batch.CHARS["minimax" if ck == "minimax_classic" else ck]
        s = f"The character is {c['name']}, {c['desc']}."
    s += (" The FIRST reference shows her standing at the exact size to copy; the SECOND reference is more of her design. "
          "Same face, hair, outfit, colours, outline and shading.")
    if ck == "deepseek":
        s += batch.DS_TAIL
    return s


def job(ck):
    st = batch.tall_style(batch.CHARS["minimax" if ck in ("minimax", "minimax_classic") else ck])
    p = ("A sprite sheet of five figures with wide empty gaps, nothing touching. Top row: 1) she stands facing the "
         "viewer, an exact copy of the first reference (the size reference); 2) she lies asleep. Bottom row: 3), 4), 5) "
         "she lies asleep. Every sleeping figure: lying on her side seen from the front, body horizontal, head on the "
         "LEFT resting on her folded arm, knees slightly bent, eyes closed, calm sleeping smile, hair, tail and wings "
         "(if she has them) resting naturally behind her; as if lying on a mattress that is not drawn, so her underside "
         "is a flat straight line. The four sleeping figures are one gentle breathing loop: only the chest and shoulders "
         "rise and fall slightly, everything else identical. NO bed, pillow, blanket or floor under the sleeping figures. "
         "Every figure has exactly the same head size as figure 1. " + SAFE + " " + who(ck) + " " + st + " " + batch.ART)
    return {"id": f"{ck}_t_sleeplie", "char": ck, "style": "full", "size": "1536x1024", "quality": "medium",
            "ref": refs(ck), "n": 5, "names": ["ref"] + [f"sleep_lie_{i}" for i in range(1, 5)], "kind": "sleep",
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
    print("estimate_usd", round(len(J) * 0.055, 2), "cap_usd", gen.CAP, [j["id"] for j in J])
    if os.environ.get("DRY"):
        sys.exit(0)
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(4) as ex:
        for r in ex.map(lambda j: gen.call(j, tag), J):
            print(json.dumps(r), flush=True)
    print("total_usd", gen.load_spend()["total_usd"])
