"""P11 sheet order and animation prompts. The first six loops are the pilot."""
from pathlib import Path

BATCH = Path(__file__).resolve().parents[1]
ART = BATCH.parent
CHARS = ART.parent / "public/assets/chars"
CAST = "doubao claude deepseek ernie gemini glm gpt grok kimi minimax qwen".split()
GIFTS = {
    "gift_flowers": "a fresh pastel flower bouquet in ribboned blush paper, sniffing the flowers joyfully",
    "gift_plushie": "a cute soft brown teddy bear with round ears, hugging it warmly with a blush",
    "gift_star": "a glowing golden five-point star charm in both hands, subtle warm light on hands and face, sparkling eyes",
    "gift_ribbon": "a standalone pastel pink satin ribbon hair bow with two loops and two loose long V-cut tails, NO BOX or package, held near her cheek, admiring it with a bright smile",
    "gift_music_box": "a small ornate open wooden music box with gold wind-up key, listening with a delighted gentle sway",
}
ARC = [
    "happy surprised gasp, empty hands near chest", "reach both empty hands forward to receive",
    "cradle the gift warmly against chest", "joyful little bounce holding the same gift",
    "admire and show the gift proudly", "beaming grateful smile still holding it",
]
PAT = [
    "slight happy flinch, hands lift", "lean head into the pat with soft smile",
    "eyes close happily, slight sway", "sway gently the other way",
    "shyly peek one eye open", "warm smile, return upright",
]


def actions():
    yield "deepseek", "petted"
    for char in CAST:
        for pose in GIFTS:
            yield char, pose


def raw(char, pose, strip):
    return BATCH / "raw" / char / f"{char}_t_{pose}_{strip}.png"


def job(char, pose, strip):
    phase = 1 if char in ("claude", "deepseek", "gemini", "gpt") else 2
    refs = [ART / f"batch-p{phase}/sprites/{char}/full/stand_front.png"]
    if char == "minimax":
        refs = [BATCH / "raw/minimax/stand_front.png"]
    if char == "gpt" and pose in ("gift_ribbon", "gift_music_box") and strip == "a":
        refs.append(raw(char, "gift_flowers", "a"))
    if char == "gemini":
        refs.append(ART / "refs/gemini_3view_v2.png")
    if strip == "b":
        refs.append(raw(char, pose, "a"))
    start = 0 if strip == "a" else 3
    steps = PAT if pose == "petted" else ARC
    subject = ("Happy headpat reaction, NO extra hand or person." if pose == "petted"
               else f"Receiving {GIFTS[pose]}. The item is in her hands from animation frame 3 onward.")
    stance = ("She sits in her blue-and-silver wheelchair in every figure, exactly as in Figure 1. "
              "All four chairs identical with wheels on a shared baseline." if char == "ernie"
              else "Both feet planted on a shared baseline, no steps.")
    prompt = (
        "Landscape 1536x1024 transparent RGBA PNG sprite sheet. Exactly four complete full body "
        "figures facing the viewer in ONE horizontal row, generous transparent margins and gaps. "
        "Figure 1 is an exact copy of Reference 1 stand_front, the head and size anchor. "
        f"{stance} Figures 2 to 4 are consecutive frames of ONE smooth six-frame loop. {subject} "
        + " ".join(f"Figure {i+2} (frame {start+i+1}) {step}." for i, step in enumerate(steps[start:start+3]))
        + " Keep the exact same head size, body proportions, outfit, eye shape and colour, hair, "
        "thin anime lineart and soft painterly cel shading as Figure 1. Eye-level, no shadows, "
        "text, borders, effects, other people or scenery. Transparent background."
    )
    if strip == "b":
        prompt += " Match the last reference for scale and design, continuing the movement with three NEW poses."
    if char == "deepseek":
        prompt += " Preserve the exact slender face, jawline and chin of stand_front. Do NOT widen or round her cheeks or face."
    if char == "minimax":
        prompt += " Use current M4 red tentacle coat, dark plaid skirt, and octopus cap in all figures."
    if char == "gpt":
        prompt += " Keep the curved white dragon tail visible beside the skirt in every column."
        if pose != "gift_flowers":
            prompt += " No flowers. Use any flower sheet only for proportions."
    return refs, prompt
