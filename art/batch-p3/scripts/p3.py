import json, os, sys
import batch, gen

B = batch.B
REFS = batch.REFS
ART = batch.ART
ALL = batch.PHASE1 + batch.PHASE2
TBOX = ("Each seated figure sits on a plain flat box of pure magenta colour (#FF00FF) with no shading, outline or shadow, "
        "its top at sofa height (about 25% of her standing height); the box will be removed. No sofa, chair or other "
        "furniture is drawn.")
CBOX = ("Each seated figure sits on a plain flat box of pure magenta colour (#FF00FF) with no shading, outline or shadow, "
        "its top at her knee height; the box will be removed. No sofa, chair or other furniture is drawn.")
WHEEL = "She sits in her wheelchair in every figure, exactly as in the reference."
ROWS = "Every figure at the same scale, each row's figures on that row's shared baseline, wide gaps, nothing touching."


def char_action_jobs(ck):
    c = batch.CHARS[ck]
    wheel = bool(c.get("wheelchair"))
    tref = os.path.join(REFS, f"{ck}_3view.png")
    master = batch.MASTER_B if ck == "gpt" else os.path.join(B, "raw", ck, f"{ck}_c_master.png")
    who = f"The character is {c['name']}, {c['desc']}. Same face, hair, outfit and colours as the reference."
    cwho = f"The same chibi character as the reference ({c['name']}): same face, hair, outfit and colours."
    back = batch.BACKVIS.get(ck, "")
    J = []
    if wheel:
        dance = ("four frames of one happy seat-dance loop in her wheelchair facing the viewer: 1) swaying left, arms up; "
                 "2) centre, hands clapping; 3) swaying right, arms up; 4) centre, arms wide")
        cheer = "1) cheering in her wheelchair, both arms up; 2) cheering, fists up, a little bounce"
        relax = "relaxing in her wheelchair, leaning back, hands on her lap, content smile"
        read = "1) reading an open book held in both hands, in her wheelchair; 2) turning a page"
        wb = ("1) seen exactly from behind, in her wheelchair at a whiteboard, one arm raised writing at head height with a "
              "marker; 2) the same, arm moved a little sideways")
        water = ("1) in left profile facing left in her wheelchair, holding a small watering can tilted to pour; 2) the "
                 "same, can level")
        seat = WHEEL
    else:
        dance = ("four frames of one cheerful dance loop facing the viewer: 1) arms up to her right, hip to the right; 2) "
                 "arms crossed in front, knees bent; 3) arms up to her left, hip to the left; 4) arms out wide, one foot "
                 "raised")
        cheer = "1) cheering facing the viewer, both arms up, a small hop; 2) cheering, fists up, landing"
        relax = "sitting relaxed facing the viewer, leaning back, hands resting on her lap, content smile"
        read = ("1) seated facing the viewer, holding an open book in both hands, reading; 2) the same, turning a page")
        wb = ("1) standing seen EXACTLY FROM BEHIND at a whiteboard (not drawn), one arm raised writing at head height "
              "with a marker; 2) the same, the arm moved a little sideways. " + back)
        water = ("1) standing in left profile facing left, holding a small watering can tilted to pour; 2) the same, can "
                 "level")
        seat = None
    T = batch.tall_style(c)

    def add(jid, style, prompt, refs, n, names, size="1536x1024"):
        J.append({"id": f"{ck}_{jid}", "char": ck, "style": style, "prompt": prompt, "ref": refs if len(refs) > 1 else refs[0],
                  "size": size, "quality": "medium", "n": n, "names": names, "kind": "action"})

    tseat = seat or TBOX
    cseat = seat or CBOX
    add("x_t_dance", "full", f"A sprite sheet of {dance}, in two rows of two. {who} {T} {ROWS} {ART}", [tref], 4,
        [f"dance_{i}" for i in range(1, 5)])
    add("x_t_cheer", "full", f"A sprite sheet of three figures in one row: {cheer}; 3) {relax}. The third figure: "
        f"{tseat} {who} {T} Same scale, wide gaps, nothing touching. {ART}", [tref], 3, ["cheer_1", "cheer_2", "sit_relax"])
    add("x_t_readwb", "full", f"A sprite sheet in two rows of two. Top row: {read}. Bottom row: {wb}. The reading "
        f"figures: {tseat} {who} {T} {ROWS} {ART}", [tref], 4, ["read_1", "read_2", "whiteboard_1", "whiteboard_2"])
    add("x_t_water", "full", f"A sprite sheet of two figures in one row: {water}. {who} {T} Same scale, wide gaps, "
        f"nothing touching. {ART}", [tref], 2, ["water_1", "water_2"])
    add("x_c_dance", "chibi", f"A sprite sheet of {dance}, in one row. {cwho} {batch.chibi_style()} {ROWS} {ART}",
        [master], 4, [f"dance_{i}" for i in range(1, 5)])
    add("x_c_cheerwb", "chibi", f"A sprite sheet of four figures in one row: {cheer}; then {wb}. {cwho} "
        f"{batch.chibi_style()} {ROWS} {ART}", [master], 4, ["cheer_1", "cheer_2", "whiteboard_1", "whiteboard_2"])
    add("x_c_readwater", "chibi", f"A sprite sheet of four figures in one row: {read}; then {water}. The reading "
        f"figures: {cseat} {cwho} {batch.chibi_style()} {ROWS} {ART}", [master], 4,
        ["read_1", "read_2", "water_1", "water_2"])
    add("x_c_relax", "chibi", f"One chibi figure, {relax}. {cseat} {cwho} {batch.chibi_style()} {ART}", [master], 1,
        ["sit_relax"], size="1024x1024")
    return J


EXTRA = {
    "aquarium": "aquarium with colourful fish and plants on a stand",
    "beanbag": "big comfy beanbag chair",
    "side_table": "small side table with a bowl of snacks and a drink on it",
    "coat_rack": "standing coat rack with a coat and a scarf",
    "big_plant": "large floor plant in a big pot",
    "small_bookcase": None,
}
PLAYER = {"wood": "an old wooden radio", "loft": "a turntable record player", "apartment": "a turntable record player",
          "study": "an old brass gramophone"}


def room_extra_jobs(rk):
    r = batch.ROOMS[rk]
    day = os.path.join(B, "raw", "rooms", f"{rk}_day.png")
    J = []
    for fk, obj in EXTRA.items():
        o = obj or f"small low bookcase with books and {PLAYER[rk]} on top"
        J.append({"id": f"{rk}_x_{fk}", "kind": "furniture", "room": rk, "size": "1536x1024", "quality": "medium",
                  "ref": day, "n": 3, "names": ["front", "back", "side"],
                  "prompt": f"Three views of the SAME {o} that belongs in this {r['name']} room, in one row, left to "
                            "right: 1) seen from the front; 2) seen from behind; 3) seen from the side. Same design, same "
                            "colours, same scale, all on one shared baseline, wide gaps, nothing touching. " + batch.CAM})
    return J


PET = os.path.join(B, "raw", "pet", "pet_design.png")
PET_DESC = ("a small, cute grey-and-white cat with a grey back and head, white muzzle, chest and paws, green eyes and a "
            "long grey tail, in clean anime style with soft cel shading")


def pet_jobs():
    return [
        {"id": "pet_design", "kind": "pet", "size": "1536x1024", "quality": "medium", "ref": None, "n": 3,
         "names": ["turn_front", "turn_side_left", "turn_back"], "bg_mode": "transparent",
         "prompt": f"A character turnaround of one pet cat, {PET_DESC}: three figures in one row, left to right: front "
                   "view, left profile facing left, back view, standing on all fours. Same scale, shared baseline, wide "
                   "gaps. Flat even lighting, no ground shadow, no text. Transparent background."},
        {"id": "pet_walk", "kind": "pet", "size": "1536x1024", "quality": "medium", "ref": PET, "n": 6,
         "names": [f"walk_side_{i}" for i in range(1, 7)],
         "prompt": "A sprite sheet of six frames in two rows of three (left to right, top row then bottom row) of one "
                   f"smooth walk cycle of exactly the cat in the reference ({PET_DESC}), every frame in left profile "
                   "facing left, legs alternating clearly. " + ROWS + " Flat even lighting, no ground shadow, no text. "
                   "Transparent background."},
        {"id": "pet_poses", "kind": "pet", "size": "1536x1024", "quality": "medium", "ref": PET, "n": 4,
         "names": ["sit_front", "stretch", "sleep_1", "sleep_2"],
         "prompt": f"A sprite sheet of exactly the cat in the reference ({PET_DESC}), four figures in one row: 1) sitting "
                   "facing the viewer; 2) sleeping curled up in a ball; 3) the same sleeping pose, breathing in, slightly "
                   "rounder; 4) a long stretch with the front legs forward and the back raised. Same scale, wide gaps, "
                   "nothing touching. Flat even lighting, no ground shadow, no text. Transparent background."},
    ]


def apose_jobs():
    J = []
    for ck in ALL:
        c = batch.CHARS[ck]
        tref = os.path.join(REFS, f"{ck}_3view.png")
        pose = ("sitting upright in her wheelchair, arms held slightly out to the sides" if c.get("wheelchair")
                else "standing straight in an A-pose, arms held out and down at about 45 degrees, feet slightly apart, "
                     "palms facing the body")
        J.append({"id": f"{ck}_x_apose", "char": ck, "style": "full", "kind": "action", "size": "1536x1024",
                  "quality": "medium", "ref": tref, "n": 3, "names": ["apose_front", "apose_side_left", "apose_back"],
                  "prompt": f"A turnaround for 3D modelling of {c['name']} ({c['desc']}): three figures in one row, left "
                            f"to right: front view, left profile facing left, back view, each {pose}, neutral calm "
                            "expression. " + batch.tall_style(c) + " " + (batch.BACKVIS.get(ck, "")) + " Same scale, "
                            "shared baseline, wide gaps, nothing touching. " + ART})
    return J


def title_job():
    t = os.path.join(B, "raw", "title", "title_art.png")
    return {"id": "title_art_v2", "kind": "title", "size": "1536x1024", "quality": "high", "ref": t,
            "bg_mode": "opaque",
            "prompt": "Exactly this same illustration, with every character, pose, colour and detail unchanged, except "
                      "the laptop: its lid is plain, with no logo or symbol on it. No text, no logo, no watermark."}


def stage(name):
    if name == "title":
        return [title_job()]
    if name == "actions":
        J = []
        for ck in ALL:
            J += char_action_jobs(ck)
        return J
    if name == "furniture":
        J = []
        for rk in ("wood", "loft", "apartment", "study"):
            J += room_extra_jobs(rk)
        return J
    if name == "pet1":
        return pet_jobs()[:1]
    if name == "pet2":
        return pet_jobs()[1:]
    if name == "apose":
        return apose_jobs()
    raise SystemExit("unknown stage")


if __name__ == "__main__":
    if not gen.KEY:
        sys.exit("no OPENAI_API_KEY")
    J = stage(sys.argv[1])
    if len(sys.argv) > 2:
        J = [j for j in J if any(p in j["id"] for p in sys.argv[2].split(","))]
    for j in J:
        if j.get("kind") == "pet":
            j["char"] = "pet"
    print("jobs", len(J))
    batch.run(J, workers=5)
    print("total_usd", gen.load_spend()["total_usd"])
