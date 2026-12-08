import json, os, sys

sys.path.insert(0, os.path.expanduser("~/claude/ai-chan-art"))
import gen
import batch

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw")
SPR = os.path.expanduser("~/claude/ai-chan-art/repo/art/batch-p2/sprites/ernie")
gen.SPEND = os.path.join(HERE, "spend.json")
gen.CAP = 1.00
ESTIMATE_USD = 4 * 0.07

C = batch.CHARS["ernie"]
SAFE = ("She is fully dressed in her usual outfit, modest and cute, a peaceful nap like a children's picture book.")


def refs(style):
    if style == "chibi":
        return [os.path.join(SPR, "chibi", "stand_front.png"), os.path.join(batch.B, "raw", "ernie", "ernie_c_master.png")]
    return [os.path.join(SPR, "full", "stand_front.png"), os.path.join(batch.REFS, "ernie_3view.png")]


def who(style):
    look = "chibi style, exactly the proportions, outline and shading of the references" if style == "chibi" else \
        "the same slender anime style, proportions, outline and shading as the references"
    return (f"The character is {C['name']}, {C['desc']}. Draw her in {look}. The FIRST reference shows her seated in "
            f"her wheelchair at the exact size to copy; the SECOND reference is her design sheet.")


def sleep_job(style):
    p = ("A sprite sheet of five figures with wide empty gaps, nothing touching. Top row: 1) she sits in her wheelchair "
         "facing the viewer, an exact copy of the first reference (the size reference); 2) she lies asleep. Bottom row: "
         "3), 4), 5) she lies asleep. Every sleeping figure: lying on her side seen from the front, body horizontal, head "
         "on the LEFT resting on her folded arm, knees slightly bent, eyes closed, calm sleeping smile, her very long hair "
         "spread behind her; as if lying on a mattress that is not drawn, so her underside is a flat straight line. The "
         "four sleeping figures are one gentle breathing loop: only the chest and shoulders rise and fall slightly, "
         "everything else identical. NO wheelchair, bed, pillow, blanket or floor under the sleeping figures. Every figure "
         "has exactly the same head size as figure 1. " + SAFE + " " + who(style) + " " + batch.ART)
    return {"id": f"ernie_{style}_sleeplie", "char": "ernie", "style": style, "size": "1536x1024", "quality": "medium",
            "ref": refs(style), "n": 5, "names": ["ref"] + [f"sleep_lie_{i}" for i in range(1, 5)], "kind": "sleep",
            "prompt": p}


def chair_job(style):
    p = ("A sprite sheet of three figures in one row, wide empty gaps, nothing touching, all on one shared floor line: "
         "1) she sits in her wheelchair facing the viewer, an exact copy of the first reference (the size reference); "
         "2) her EMPTY wheelchair alone, front view, exactly the same chair, same size and colours as in figure 1, nobody "
         "in it; 3) the same EMPTY wheelchair alone in left side view, facing left, same size. " + who(style) + " " +
         batch.ART)
    return {"id": f"ernie_{style}_chair", "char": "ernie", "style": style, "size": "1536x1024", "quality": "medium",
            "ref": refs(style), "n": 3, "names": ["ref", "chair_empty_front", "chair_empty_side"], "kind": "chair",
            "prompt": p}


def jobs(sel=None):
    J = [sleep_job("chibi"), sleep_job("full"), chair_job("chibi"), chair_job("full")]
    return [j for j in J if not sel or j["id"] in sel]


if __name__ == "__main__":
    if not gen.KEY:
        sys.exit("no OPENAI_API_KEY")
    sel = sys.argv[1].split(",") if len(sys.argv) > 1 and sys.argv[1] != "all" else None
    tag = sys.argv[2] if len(sys.argv) > 2 else ""
    J = jobs(sel)
    os.makedirs(RAW, exist_ok=True)
    for j in J:
        j.update(out_dir=RAW, bg_mode="transparent", tag=tag)
        for p in j["ref"]:
            if not os.path.exists(p):
                sys.exit(f"missing ref {p}")
    print("estimate_usd", round(len(J) * 0.07, 2), "cap_usd", gen.CAP, [j["id"] for j in J])
    if os.environ.get("DRY"):
        sys.exit(0)
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(4) as ex:
        for r in ex.map(lambda j: gen.call(j, tag), J):
            print(json.dumps(r), flush=True)
    print("total_usd", gen.load_spend()["total_usd"])
