import json, os, sys, time
from concurrent.futures import ThreadPoolExecutor
import gen

BASE = os.path.dirname(os.path.abspath(__file__))
B = os.path.join(BASE, "out", "batch")
gen.SPEND = os.path.join(B, "spend.json")
gen.CAP = 25.00
gen.RESERVE = {"medium": 0.08, "high": 0.12}
REFS = os.path.join(B, "refs")
GUIDE = os.path.join(BASE, "guide_seated.png")
MASTER_B = os.path.join(BASE, "out", "test1b", "raw", "masterB.png")
ROOM_OLD = os.path.join(BASE, "out", "test1", "raw", "room.png")
C1F = os.path.join(BASE, "out", "test1", "sprites", "furniture")
CCF = os.path.join(BASE, "out", "test1c", "sprites", "furniture")

CHARS = {
    "gpt": {"name": "GPT-chan", "winged": True,
            "desc": "a white dragon girl with long wavy white hair, white horns, lavender-white bat wings, a white "
                    "scaled dragon tail, a white dress with a long ruffled robe and white rose ornaments"},
    "claude": {"name": "Claude-chan", "winged": False,
               "desc": "a girl with very long orange hair, an orange flower hair ornament, a cream blouse with a "
                       "capelet and black ribbon tie, a black corset, a long cream skirt with orange and black panels "
                       "and white lace-up boots"},
    "gemini": {"name": "Gemini-chan", "winged": False,
               "desc": "a cat girl with very long, thick, wavy hair, blue-violet at the top fading to pink at the tips, "
                       "two side buns, blue cat ears, star clips on the right side of her head, pink and yellow "
                       "heterochromia eyes, a dark navy top with a white panel and a star gem, white detached sleeves "
                       "under dark navy over-sleeves, a navy skirt with white frills, dark coat tails with star charms, "
                       "a thigh band, a long blue-to-pink cat tail, white leg warmers with purple bows and stars, and "
                       "purple platform shoes"},
    "deepseek": {"name": "DeepSeek-chan", "winged": False,
                 "desc": "a whale girl with long wavy blue hair, a white maid headdress, whale-fin ears, a navy maid "
                         "dress with a white frilled apron, white tights and a navy whale tail"},
    "glm": {"name": "GLM-chan", "winged": False,
            "desc": "a fennec fox girl with very long straight black hair, large black fox ears, a black frilled "
                    "headdress, a black and white gothic dress with a white blouse and black corset, a big fluffy black "
                    "fox tail with a white tip and white lace-up boots"},
    "ernie": {"name": "ERNIE-chan", "winged": False, "wheelchair": True,
              "desc": "a girl with extremely long dark blue hair with one red streak, a blue hair clip, a white and blue "
                      "frilled dress with a blue capelet, white socks and slippers, who always sits in her blue and "
                      "silver wheelchair with logo wheel covers"},
    "qwen": {"name": "Qwen-chan", "winged": False,
             "desc": "a girl with very long wavy lavender-blue hair in a side braid, a small dark navy hat with a white "
                     "flower, a white and blue dress with tassels, a dark navy patterned shawl and navy heels"},
    "kimi": {"name": "Kimi-chan", "winged": False,
             "desc": "a girl with very long wavy silver-white hair, a white maid headpiece with a small rainbow prism "
                     "and a black K badge, a navy starry dress over a white frilled skirt, white tights and black shoes"},
    "doubao": {"name": "Doubao Seed-chan", "winged": False,
               "desc": "a girl with long purple-to-cyan gradient twin tails, a white crop top, a white jacket worn off "
                       "the shoulders, an ID badge on a lanyard, a white pleated skirt with long cyan and purple ribbons, "
                       "and white and blue sneakers"},
    "minimax": {"name": "MiniMax-chan", "winged": False,
                "desc": "a girl with short wavy orange hair, a white cap with a pink bow, a cream jacket, a brown plaid "
                        "pencil skirt with a pink slit panel, an ID badge, and white and pink sneakers"},
    "grok": {"name": "Grok-chan", "winged": False,
             "desc": "a girl with very long wavy blonde twin tails, small black bat wings on her head, a small dark "
                     "crown, pointed ears, blue eyes, a black and red gothic dress with gold details, black tights and "
                     "black heels"},
}
PHASE1 = ["gpt", "claude", "gemini", "deepseek"]
TALL_BACK_REF = {"gemini"}
PHASE2 = ["glm", "ernie", "qwen", "kimi", "doubao", "minimax", "grok"]
WHEEL = ("She sits in her wheelchair exactly as in the reference; the wheelchair is part of every figure. Hands at desk "
         "height on an invisible keyboard. No desk, keyboard, laptop or other props.")
ROLL8 = ("eight frames in two rows of four (left to right, top row then bottom row) of one smooth loop of her rolling "
         "her wheelchair forward, every frame in left profile facing left: 1) hands reaching back on the hand rims; 2) "
         "hands at the top of the rims; 3) pushing forward; 4) hands at the front of the rims; 5) hands lifting off; 6) "
         "hands moving back; 7) hands reaching back again; 8) gripping the rims. The wheels' spokes turn a little each "
         "frame; her body and hair stay steady")
ROLL4F = ("four frames of her rolling her wheelchair straight toward the viewer, pushing the hand rims: 1) hands back "
          "on the rims; 2) pushing; 3) hands forward; 4) hands returning")
ROLL4B = ("four frames of her rolling her wheelchair straight away from the viewer, seen from behind: 1) hands back on "
          "the rims; 2) pushing; 3) hands forward; 4) hands returning")


def adapt_wheelchair(J):
    out = []
    for j in J:
        if j["id"].endswith(("_t_seat", "_c_seat")):
            continue
        p = j["prompt"]
        cb = BOX.replace("its top only 22% of her standing height, just below the knee", "its top at her knee height")
        for a, b in ((BOX, WHEEL), (cb, WHEEL), (GUIDE_TXT, ""), ("seated typing", "typing in her wheelchair"),
                     ("all seated", "all sitting in her wheelchair"),
                     ("every frame SEATED on the low magenta box with her thighs on it and the box visible under her",
                      "every frame sitting in her wheelchair"), ("standing facing", "sitting in her wheelchair facing"),
                     ("standing in left profile", "sitting in her wheelchair in left profile"),
                     ("Feet on one shared baseline", "Wheels on one shared baseline"),
                     ("feet on one shared baseline", "wheels on one shared baseline")):
            p = p.replace(a, b)
        p = p.replace(WALK8, ROLL8).replace(WALK4F, ROLL4F).replace(WALK4B, ROLL4B)
        p = p.replace("idle stretch with both arms raised above the head", "idle stretch with both arms raised above the head, seated")
        p = p.replace("a happy little jump", "a happy cheer with both fists up, seated")
        j["prompt"] = p
        if j["kind"] == "loop_type":
            j["kind"] = "loop_wheel"
        out.append(j)
    return out

ART = ("Clean anime line art with soft cel shading, flat even lighting, no ground shadows, straight-on eye-level view. "
       "No text, labels, frames, grid lines, motion marks or watermark. Transparent background.")
BOX = ("Each seated figure sits on a plain flat box of pure magenta colour (#FF00FF) with no shading, outline or "
       "shadow; the box is LOW, its top only 22% of her standing height, just below the knee; it stands in for a chair "
       "and will be removed. Thighs on the box top, lower legs vertical, feet flat on the floor, back upright, upper arms "
       "down, forearms level and forward, hands at elbow height on an invisible keyboard. No chair, desk, keyboard, "
       "laptop or other props.")
GUIDE_TXT = ("The guide image only shows sizes: the red line is the seated head height (75% of standing height), the "
             "blue bars the seat height. Do NOT draw any lines, boxes or colours from the guide.")
TYPE6 = ("six frames in two rows of three (left to right, top row then bottom row) of one smooth typing loop: 1) left "
         "hand pressing a key, right hand lifted a little; 2) both hands down; 3) right hand pressing, left lifted a "
         "little; 4) both hands down, head tilted slightly down toward the screen; 5) left hand pressing, eyes on the "
         "screen; 6) both hands down, head level. The body, legs, hair, tail and the box stay exactly the same in every "
         "frame; only the forearms, hands, fingers and head change slightly")
TYPE4B = ("four frames of one smooth typing loop seen EXACTLY FROM BEHIND (a straight back view: we see her back and the back of her head, never her face, not a diagonal or side view), every frame SEATED on the low magenta box with her thighs on it and the box visible under her: 1) left elbow moving, 2) both still, 3) right elbow "
          "moving, 4) head tilted slightly. The body, hair, tail and the box stay exactly the same; only the arms and "
          "head change slightly")
WALK8 = ("eight frames in two rows of four (left to right, top row then bottom row) of one smooth walk cycle, every "
         "frame in left profile facing left: 1) contact, left foot forward, heel touching, legs apart; 2) down, weight "
         "on the left leg; 3) passing, right leg passing; 4) up on the left toes; 5) contact, right foot forward; 6) "
         "down on the right leg; 7) passing, left leg passing; 8) up on the right toes. Arms swing opposite to the legs")
WALK4F = ("four frames of one walk cycle walking straight toward the viewer, with clear steps: 1) left foot forward and "
          "down, right arm forward; 2) passing, right leg lifting; 3) right foot forward and down, left arm forward; "
          "4) passing, left leg lifting")
WALK4B = ("four frames of one walk cycle walking straight away from the viewer, seen from behind, with clear steps: 1) "
          "left foot forward; 2) passing; 3) right foot forward; 4) passing")


def tall_style(c):
    w = " Wings folded close to the back." if c["winged"] else ""
    return "Tall, slender proportions exactly like the reference sheet." + w


def chibi_style():
    return "Chibi with exactly the same proportions, outline and shading style as the reference."

BACKREF = os.path.join(B, "refs", "back")
BACKVIS = {
    "gpt": "From behind you see: long wavy white hair covering the back, the white horns, the lavender bat wings, the "
           "white scaled tail hanging below the hair; only the small white rose hair ornament peeks out at the upper "
           "RIGHT side of the head (viewer's right); no other ornaments. There is NO rose, tassel or ornament on the LEFT side of the head from behind.",
    "claude": "From behind you see: a braided crown of orange hair across the back of the head and very long orange hair "
              "covering the back; the orange flower ornament and black ribbon only peek out a little at the upper LEFT "
              "edge of the head (viewer's left), mostly hidden: the big orange flower is NOT visible from behind, only a sliver of black ribbon; the back of the black corset and the long orange sash "
              "panel down the back of the skirt.",
    "gemini": "From behind you see: NO star at all (the star clips are worn at the front); the two side buns and the "
              "blue cat ears; very long, thick, wavy hair, blue-violet at the top fading to pink at the tips, covering the "
              "whole back down to the thighs, so no bow or skirt shows; the dark coat tails with star charms peeking at "
              "both sides below the hair; the long blue-to-pink cat tail hanging down between the legs; white leg warmers "
              "with purple bows and stars on the outer sides; purple platform shoes.",
    "deepseek": "From behind you see: the white maid headdress band, the whale-fin ears at both sides, only two SMALL blue "
                "bows just peeking at the ends of the headdress, a big white ribbon bow at the back of the head with long "
                "tails, long wavy blue hair, the large white apron bow at the waist, the navy dress, and the LONG navy "
                "whale tail hanging from the waist down to the hem of the skirt.",
    "qwen": "From behind you see: the small navy hat on top, tilted to the RIGHT (viewer's right), its white flower only "
            "peeking at the right edge; a long braid down the LEFT side (viewer's left); long wavy lavender-blue hair; the "
            "dark navy patterned shawl covering the back.",
}
BACKRULE = ("The third reference is the character's own tall back view and is the authority for the back: show only what "
            "it shows, in the same places (left and right as on it); ornaments worn at the front of the head stay hidden "
            "or only peek at the edge. ")
GEM_SIT = (" Seated from behind on the low magenta box at real chair height: elbows bent and forearms forward toward a "
           "keyboard in front of her, so only her elbows show at her sides; her skirt rests naturally on the seat and falls "
           "softly over its edge with nothing showing under it; the coat tails hang straight down; her hair covers her back "
           "with the same blue-violet to pink colours as the reference; the tail hangs down below the seat.")
DS_TAIL = (" Her navy whale tail is LONG, as on her tall sheet: it hangs from her lower back down to the hem of her skirt "
           "or below, with a big fluke at the end.")


def backfix_jobs(ck, J, master):
    if ck not in BACKVIS:
        return J
    bref = os.path.join(BACKREF, f"{ck}_back.png")
    c = CHARS[ck]
    cwho = f"The same chibi character as the first reference ({c['name']}): same face, hair, outfit and colours."
    cb = BOX.replace("its top only 22% of her standing height, just below the knee", "its top at her knee height")
    tail = DS_TAIL if ck == "deepseek" else ""
    tref = os.path.join(REFS, f"{ck}_3view.png")
    backstand_raw = os.path.join(B, "raw", ck, f"{ck}_c_backstand.png")
    for j in J:
        if ck == "gemini" and j["id"] in (f"{ck}_c_typeback", f"{ck}_t_typeback"):
            j["prompt"] += GEM_SIT
        if ck == "deepseek" and j.get("style") == "chibi" and j["id"] != f"{ck}_c_master":
            j["prompt"] = j["prompt"].replace(cwho, cwho + DS_TAIL)
        if j["id"] == f"{ck}_c_typeback":
            j["prompt"] = j["prompt"].replace(cwho, cwho + " " + BACKVIS[ck] + " " + BACKRULE + tail)
            j["ref"] = [master, tref, bref]
    common = (" " + cwho + " " + BACKVIS[ck] + " " + BACKRULE + tail + " " + chibi_style() + " Same scale, feet on one "
              "shared baseline, wide gaps, nothing touching. " + ART)
    J.append({"id": f"{ck}_c_backstand", "char": ck, "style": "chibi", "size": "1024x1024", "quality": "medium",
              "ref": [master, tref, bref], "n": 1, "names": ["stand_back"], "kind": "static",
              "prompt": "One chibi figure standing seen EXACTLY FROM BEHIND, a straight back view, centred." + common})
    if ck == "gemini":
        for j in J:
            if j["id"] == f"{ck}_c_typeback":
                j["ref"] = [backstand_raw, tref, bref]
                j["prompt"] = j["prompt"].replace("The same chibi character as the first reference",
                                                  "The same chibi character as the first reference (her exact back view: copy its head, buns, ears and hair parting exactly)")
    J.append({"id": f"{ck}_c_walkback", "char": ck, "style": "chibi", "size": "1536x1024", "quality": "medium",
              "ref": [backstand_raw if ck == "gemini" else master, tref, bref], "n": 4, "names": [f"walk_back_{i}" for i in range(1, 5)], "kind": "loop_walk",
              "prompt": "A sprite sheet of " + WALK4B + ", in one row, seen EXACTLY FROM BEHIND." + common})
    return J


def char_jobs(ck):
    c = CHARS[ck]
    tref = os.path.join(REFS, f"{ck}_3view.png")
    who = f"The character is {c['name']}, {c['desc']}. Same face, hair, outfit and colours as the reference."
    T, J = tall_style(c), []
    gap = "Same scale, feet on one shared baseline, very wide gaps, nothing touching."
    rows = "Every frame at the same scale, each row's figures on that row's shared baseline, wide gaps, nothing touching."

    def add(jid, style, prompt, refs, n, names, kind, quality="medium"):
        J.append({"id": f"{ck}_{jid}", "char": ck, "style": style, "prompt": prompt, "ref": refs if len(refs) > 1 else refs[0],
                  "size": "1536x1024", "quality": quality, "n": n, "names": names, "kind": kind})

    S3 = "A sprite sheet of three figures in one row, left to right: "
    add("t_static1", "full", S3 + "1) standing facing the viewer; 2) standing in left profile facing left; 3) standing "
        "facing away from the viewer. " + who + " " + T + " " + gap + " " + ART, [tref], 3,
        ["stand_front", "stand_side_left", "stand_back"], "static")
    add("t_static2", "full", S3 + "1) waving happily facing the viewer; 2) thinking with a hand on the chin; 3) talking "
        "and gesturing with one open hand, mouth open. " + who + " " + T + " " + gap + " " + ART, [tref], 3,
        ["wave", "think", "talk"], "static")
    add("t_static3", "full", S3 + "1) proudly presenting a result, holding out a sheet of paper toward the viewer; 2) "
        "idle stretch with both arms raised above the head; 3) idle, looking around to the side with curiosity. " + who +
        " " + T + " " + gap + " " + ART, [tref], 3, ["present", "idle_stretch", "idle_look"], "static")
    add("t_seat", "full", "A sprite sheet of four figures in one row, left to right: 1) standing facing the viewer, no "
        "box (the size reference); 2) seated typing facing the viewer; 3) seated typing seen from behind; 4) seated "
        "typing in left profile facing left. " + BOX + " " + GUIDE_TXT + " " + who + " " + T + " " + gap + " " + ART,
        [tref, GUIDE], 4, ["stand_ref", "sit_type_front", "sit_type_back", "sit_type_side_left"], "seat")
    add("t_typeside", "full", "A sprite sheet of " + TYPE6 + ", all seated in left profile facing left. " + BOX + " " +
        who + " " + T + " " + rows + " " + ART, [tref], 6, [f"type_side_{i}" for i in range(1, 7)], "loop_type")
    add("t_typefront", "full", "A sprite sheet of " + TYPE6 + ", all seated facing the viewer, hands low in front of the "
        "body. " + BOX + " " + who + " " + T + " " + rows + " " + ART, [tref], 6, [f"type_front_{i}" for i in range(1, 7)],
        "loop_type")
    tb_refs = [tref, os.path.join(BACKREF, f"{ck}_back.png")] if ck in TALL_BACK_REF else [tref]
    add("t_typeback", "full", "A sprite sheet of " + TYPE4B + ", in two rows of two. " + BOX + " " + who + " " + T + " " +
        rows + " " + ART + (" " + BACKVIS.get(ck, "") + " The second reference is her own back view and is the authority for the back." if ck in TALL_BACK_REF else ""),
        tb_refs, 4, [f"type_back_{i}" for i in range(1, 5)], "loop_type")
    add("t_walkside", "full", "A sprite sheet of " + WALK8 + ". " + who + " " + T + " " + rows + " " + ART, [tref], 8,
        [f"walk_side_{i}" for i in range(1, 9)], "loop_walk")
    add("t_walkfront", "full", "A sprite sheet of " + WALK4F + ", in two rows of two. " + who + " " + T + " " + rows +
        " " + ART, [tref], 4, [f"walk_front_{i}" for i in range(1, 5)], "loop_walk")
    add("t_walkback", "full", "A sprite sheet of " + WALK4B + ", in two rows of two. " + who + " " + T + " " + rows +
        " " + ART + (" " + BACKVIS.get(ck, "") + " The second reference is her own back view and is the authority for the back." if ck in TALL_BACK_REF else ""),
        tb_refs, 4, [f"walk_back_{i}" for i in range(1, 5)], "loop_walk")

    master = MASTER_B if ck == "gpt" else os.path.join(B, "raw", ck, f"{ck}_c_master.png")
    if ck != "gpt":
        add("c_master", "chibi", f"A chibi character turnaround of {c['name']} ({c['desc']}): three figures in one row, "
            "left to right: front view, left profile view facing left, back view. Draw the character from the FIRST "
            "reference (same hair, outfit, accessories and colours) in exactly the chibi style of the SECOND reference: "
            "the same head-to-body proportions, big head, large eyes, thick clean outline, soft cel shading. Calm "
            "friendly face. " + (BACKVIS.get(ck, "") + " The back view shows only what the tall sheet's back view shows. "
            + DS_TAIL if ck == "deepseek" else "") + " Same scale, feet on one shared baseline, wide gaps, nothing "
            "touching. " + ART,
            [tref, MASTER_B], 3, ["turn_front", "turn_side_left", "turn_back"], "static", quality="high")
    cwho = f"The same chibi character as the reference ({c['name']}): same face, hair, outfit and colours."
    C = chibi_style()
    S4 = "A sprite sheet of four figures in one row, left to right: "
    add("c_static1", "chibi", S4 + "1) standing facing the viewer; 2) standing in left profile facing left; 3) standing "
        "facing away; 4) waving happily. " + cwho + " " + C + " " + gap + " " + ART, [master], 4,
        ["stand_front", "stand_side_left", "stand_back", "wave"], "static")
    add("c_static2", "chibi", S4 + "1) thinking with a hand on the chin; 2) talking and gesturing, mouth open; 3) proudly "
        "presenting a result, holding out a sheet of paper; 4) idle stretch, arms up. " + cwho + " " + C + " " + gap +
        " " + ART, [master], 4, ["think", "talk", "present", "idle_stretch"], "static")
    add("c_static3", "chibi", S4 + "1) idle, looking around curiously; 2) idle, sipping a drink from a mug held in both "
        "hands; 3) a happy little jump; 4) a sleepy yawn. " + cwho + " " + C + " " + gap + " " + ART, [master], 4,
        ["idle_look", "idle_sip", "happy_jump", "sleepy"], "static")
    add("c_seat", "chibi", S4 + "1) standing facing the viewer, no box (the size reference); 2) seated typing facing "
        "the viewer; 3) seated typing seen from behind; 4) seated typing in left profile facing left. " +
        BOX.replace("its top only 22% of her standing height, just below the knee", "its top at her knee height") + " " +
        cwho + " " + C + " " + gap + " " + ART, [master], 4,
        ["stand_ref", "sit_type_front", "sit_type_back", "sit_type_side_left"], "seat")
    cbox = BOX.replace("its top only 22% of her standing height, just below the knee", "its top at her knee height")
    add("c_typeside", "chibi", "A sprite sheet of " + TYPE6 + ", all seated in left profile facing left. " + cbox + " " +
        cwho + " " + C + " " + rows + " " + ART, [master], 6, [f"type_side_{i}" for i in range(1, 7)], "loop_type")
    add("c_typefront", "chibi", "A sprite sheet of " + TYPE6 + ", all seated facing the viewer, hands low in front of "
        "the body. " + cbox + " " + cwho + " " + C + " " + rows + " " + ART, [master], 6,
        [f"type_front_{i}" for i in range(1, 7)], "loop_type")
    add("c_typeback", "chibi", "A sprite sheet of " + TYPE4B + ", in one row. " + cbox + " " + cwho + " " + C + " " +
        rows + " " + ART, [master], 4, [f"type_back_{i}" for i in range(1, 5)], "loop_type")
    add("c_walkside", "chibi", "A sprite sheet of " + WALK8 + ". " + cwho + " " + C + " " + rows + " " + ART, [master],
        8, [f"walk_side_{i}" for i in range(1, 9)], "loop_walk")
    add("c_walkfb", "chibi", "A sprite sheet in two rows of four. Top row: " + WALK4F + ". Bottom row: " + WALK4B +
        ". " + cwho + " " + C + " " + rows + " " + ART, [master], 8,
        [f"walk_front_{i}" for i in range(1, 5)] + [f"walk_back_{i}" for i in range(1, 5)], "loop_walk")
    if ck == "gpt":
        add("t_face2", "full", "A sprite sheet of four figures in one row, left to right: 1) standing facing the "
            "viewer; 2) waving happily facing the viewer; 3) seated typing facing the viewer; 4) walking in left profile "
            "facing left. " + who + " " + T + " Her expression is a comic 'gone a bit crazy' face drawn in the SAME "
            "delicate anime style as her normal face in the reference: keep her face shape, thin line weight, lashes and "
            "soft shading; her eyes keep their normal size and almond shape but the irises are gone, so they are blank "
            "white with a thin dark outline; a light pink blush; a small open mouth drawn like her normal mouth with "
            "fine lines and a hint of the upper teeth; one thin drop of drool at the corner of the mouth. No thick "
            "cartoon outlines, no oversized eyes or mouth. The seated figure: " + BOX + " " + gap + " " + ART, [tref], 4,
            ["face2_stand_front", "face2_wave", "face2_sit_type_front", "face2_walk_side"], "static")
    if c.get("wheelchair"):
        J = adapt_wheelchair(J)
    J = backfix_jobs(ck, J, master)
    return J


ROOMS = {
    "wood": {"name": "old wooden century house",
             "desc": "the interior of an old wooden century house: wooden plank floor, a back wall with a window and a "
                     "paper sliding door, side walls with dark wooden beams, warm natural materials",
             "drink": "a traditional Japanese tea set on a small wooden tray (teapot and two cups)"},
    "apartment": {"name": "cozy anime apartment",
                  "desc": "a cozy anime apartment living room: warm light wooden floor, pastel cream walls, a large "
                          "window with light curtains and a glass balcony door in the back wall, a wall shelf with small "
                          "plants and framed pictures high on the wall",
                  "drink": "a drip coffee maker with two mugs on a small tray"},
    "study": {"name": "fantasy magic study",
              "desc": "a fantasy magic study: dark wood floor, stone and dark wood walls, a tall arched window with "
                      "stained glass in the back wall, built-in wall shelves with potion bottles and old books, candle "
                      "sconces on the walls and a faint glowing magic circle painted on the back wall",
              "drink": "an ornate brass tea set with a teapot and two cups on a small tray"},
    "loft": {"name": "modern office loft",
             "desc": "a modern office loft: light oak floor, a back wall of large black-framed industrial windows "
                     "over a city view, white walls with one exposed brick wall, black steel details, a few pendant "
                     "lamps hanging high up",
             "drink": "a modern espresso coffee machine on a small stand"},
}
ROOM_COMMON = ("Anime background art, painted as an empty room in one-point perspective seen straight on from where the "
               "missing fourth wall would be, camera at eye level. Show only a little ceiling; the back wall fills the "
               "upper 45% of the picture. No people, no loose furniture, no objects on the floor. The floor is large, "
               "clear and unobstructed and fills the lower half, because characters will walk on it. No text or "
               "watermark.")
CAM = ("Each view is seen straight on from the named side, camera at eye level raised only slightly, no perspective "
       "convergence. Match the materials, colours and light of the room in the first reference. Anime background art "
       "style with clean line art. No ground shadow, no text, nothing else in the picture. Transparent background.")
FURN = {
    "work_table": ("plain work table, nothing on it", "1) seen from the sitter's long side, with a drawer; 2) seen from the "
                   "opposite long side, no drawer; 3) seen from one narrow end", "table_sitter_side.png"),
    "chair": ("chair", "1) seen from the front, a sitter would face us; 2) seen from behind: the back of the backrest "
              "fills the view and hides the seat; 3) seen from the side with the seat pointing left", "chair_front.png"),
    "meeting_table": ("long meeting table for four people, nothing on it, its table top surface visible as a strip",
                      "1) seen from a long side; 2) seen from the other long side; 3) seen from one narrow end", None),
    "bookshelf": ("bookshelf filled with books", "1) seen from the front; 2) seen from behind (plain back panel); 3) "
                  "seen from the side", "bookshelf.png"),
    "sofa": ("two-seat sofa", "1) seen from the front; 2) seen from behind; 3) seen from the side, seat pointing left",
             None),
    "plant": ("potted plant", "1) front; 2) back; 3) side", "plant.png"),
    "floor_lamp": ("floor lamp, switched off", "1) front; 2) back; 3) side", None),
    "whiteboard": ("whiteboard on a stand with a blank board", "1) seen from the front; 2) seen from behind; 3) seen "
                   "from the side", None),
    "drink": (None, "1) front; 2) back; 3) side", None),
    "desktop_pc": ("desktop computer set: one flat monitor on a stand with a keyboard and a mouse in front of it, drawn as "
                   "one group, no tower", "1) seen from the user's side, screen facing us with a plain soft pale-blue glow "
                   "and no text, keyboard nearest to us; 2) seen from behind, the back of the monitor; 3) seen from the "
                   "side but turned about 30 degrees toward the viewer so the glowing screen is clearly visible, the "
                   "screen facing right and the keyboard to the right of the monitor", "pc_front.png"),
    "laptop": ("open laptop", "1) seen from the user's side, screen facing us with a plain soft pale-blue glow and no "
               "text; 2) seen from behind, the back of the lid; 3) seen from the side but turned about 30 degrees toward "
               "the viewer so the glowing screen is clearly visible, the screen facing right", "laptop_front.png"),
}


def room_jobs(rk):
    r = ROOMS[rk]
    raw = os.path.join(B, "raw", "rooms")
    day = os.path.join(raw, f"{rk}_day.png")
    J = []
    if rk == "wood":
        J.append({"id": f"{rk}_day", "kind": "room", "room": rk, "size": "1536x1024", "quality": "high", "ref": ROOM_OLD,
                  "prompt": "Redraw this same old wooden century house room with the same style, materials and warm "
                            "daylight, but with the camera lower and less ceiling. " + r["desc"] + ". Warm daylight. " +
                            ROOM_COMMON})
    else:
        J.append({"id": f"{rk}_day", "kind": "room", "room": rk, "size": "1536x1024", "quality": "high", "ref": None,
                  "prompt": r["desc"] + ". Bright daylight. " + ROOM_COMMON})
    J.append({"id": f"{rk}_night", "kind": "room", "room": rk, "size": "1536x1024", "quality": "high", "ref": day,
              "prompt": "The exact same room as the reference, same layout, camera and every detail, but at night: the "
                        "windows show a dark blue night sky, warm lamps and ceiling lights are lit, soft warm pools of "
                        "light on the floor and walls, cosy and calm. No people, no furniture added. No text."})
    for fk, (obj, views, cut) in FURN.items():
        o = r["drink"] if fk == "drink" else obj
        refs = [day] + ([os.path.join(CCF if cut in ("table_sitter_side.png", "chair_front.png", "pc_front.png",
                                                       "laptop_front.png") else C1F, cut)] if (cut and rk == "wood") else [])
        if fk in ("desktop_pc", "laptop") and rk != "wood":
            refs.append(os.path.join(CCF, cut))
        J.append({"id": f"{rk}_{fk}", "kind": "furniture", "room": rk, "size": "1536x1024", "quality": "medium",
                  "ref": refs if len(refs) > 1 else refs[0], "n": 3, "names": ["a", "b", "c"],
                  "prompt": f"Three views of the SAME {o} that belongs in this {r['name']} room, in one row, left to "
                            f"right: {views}. Same design, same colours, same scale, all on one shared baseline, wide "
                            "gaps, nothing touching. " + CAM})
    J.append({"id": f"{rk}_rug", "kind": "furniture", "room": rk, "size": "1024x1024", "quality": "medium", "ref": day,
              "n": 1, "names": ["top"], "prompt": f"One rectangular rug that suits this {r['name']} room, seen from "
              "directly above, flat, filling most of the picture, no shadow, nothing else. Transparent background."})
    return J


def title_job():
    refs = [os.path.join(B, "raw", "rooms", "wood_day.png")] + [os.path.join(REFS, f"{k}_3view.png") for k in PHASE1]
    return {"id": "title_art", "kind": "title", "size": "1536x1024", "quality": "high", "ref": refs,
            "prompt": "A cheerful anime key visual for a cozy game: the four characters from references 2 to 5 together "
                      "in the old wooden house room from reference 1, warm daylight. GPT-chan (white dragon girl, "
                      "reference 2) waves at the viewer in the centre; Claude-chan (long orange hair, reference 3) sits "
                      "typing at a wooden desk with a laptop; Gemini-chan (cat girl with blue-pink hair, reference 4) "
                      "leans over a whiteboard pointing at it; DeepSeek-chan (whale girl in a navy maid dress, reference "
                      "5) carries a tray with tea. Each character keeps exactly her own hair, outfit and colours. "
                      "Full bodies, lively and warm, polished anime illustration. No text, no logo, no watermark."}


def all_jobs(chars, rooms):
    J = []
    for ck in chars:
        J += char_jobs(ck)
    for rk in rooms:
        J += room_jobs(rk)
    return J


def run(jobs, workers=5):
    for j in jobs:
        j.setdefault("bg_mode", "opaque" if j.get("kind") in ("room", "title") else "transparent")
    out = []
    with ThreadPoolExecutor(workers) as ex:
        futs = {ex.submit(run_one, j): j for j in jobs}
        for f in futs:
            try:
                r = f.result()
            except Exception as e:
                r = {"id": futs[f]["id"], "status": "exception", "error": str(e)[:300]}
            print(json.dumps(r), flush=True)
            out.append(r)
    return out


def run_one(j):
    sub = j["char"] if "char" in j else ("title" if j.get("kind") == "title" else "rooms")
    j["out_dir"] = os.path.join(B, "raw", sub)
    os.makedirs(j["out_dir"], exist_ok=True)
    target = os.path.join(j["out_dir"], j["id"] + j.get("tag", "") + ".png")
    if os.path.exists(target) and not j.get("force"):
        return {"id": j["id"], "status": "exists"}
    refs = j["ref"] if isinstance(j["ref"], list) else [j["ref"]]
    for p in refs:
        if p and not os.path.exists(p):
            return {"id": j["id"], "status": "missing_ref", "ref": p}
    return gen.call(j, j.get("tag", ""))


if __name__ == "__main__":
    if not gen.KEY:
        sys.exit("no OPENAI_API_KEY")
    sel = sys.argv[1]
    if sel.startswith("p2"):
        chars = PHASE2 if sel in ("p2", "p2chars") else []
        rooms = ["apartment", "study"] if sel in ("p2", "p2rooms") else []
    else:
        chars = PHASE1 if sel in ("p1", "p1chars") else []
        rooms = ["wood", "loft"] if sel in ("p1", "p1rooms") else []
    J = all_jobs(chars, rooms)
    if sel == "p2":
        J.append(title_job())
    if len(sys.argv) > 2:
        pat = sys.argv[2].split(",")
        J = [j for j in J if any(j["id"].endswith(p) or j["id"] == p or p in j["id"] for p in pat)]
    json.dump(all_jobs(CHARS.keys() & set(PHASE1), ["wood", "loft"]), open(os.path.join(B, "jobs_p1.json"), "w"), indent=1)
    print("jobs:", len(J), [j["id"] for j in J][:60])
    if os.environ.get("DRY"):
        sys.exit(0)
    run(J)
    print("total_usd", gen.load_spend()["total_usd"])
