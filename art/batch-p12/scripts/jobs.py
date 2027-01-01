"""Strip specifications for the two Tall and three Chibi dances."""
from pathlib import Path

BATCH = Path(__file__).resolve().parents[1]
ART = BATCH.parent
CHARS = ART.parent / "public/assets/chars"
CAST = "doubao claude deepseek ernie gemini glm gpt grok kimi minimax qwen".split()
STEPS = {
    "dance": [
        "right peak, lean clockwise resting joined hands by screen RIGHT cheek",
        "dip right with bent knees, joined hands lower by right shoulder",
        "bounce low at center, clasped palms crossing center of chest",
        "rising left, joined palms up at screen LEFT shoulder",
        "left peak, lean anticlockwise, joined hands by screen LEFT cheek, wink",
        "left dip, bent knees, hands together near left shoulder",
        "center low, hands together at center chest",
        "rising right, hands together by screen RIGHT shoulder, leaning clockwise",
    ],
    "dance_hop": [
        "bend knees low, hips right, both hands up like kitten paws near right ear, smile",
        "spring onto toes, hips right, paws higher, hair and skirt lift",
        "land knees bent passing center, hands dip to shoulder level",
        "rise toward left, paws lifting near left ear",
        "bend knees low, hips left, both hands up like kitten paws near left ear, wink",
        "spring onto toes, hips left, paws higher, hair and skirt lift",
        "land knees bent passing center, hands dip to shoulder level",
        "rise toward right, paws lifting near right ear",
    ],
    "dance_spin": [
        "step right smiling front, arms gracefully open to sides, skirt flaring",
        "turn three quarters toward screen RIGHT on toes, right arm sweeps overhead",
        "middle of twirl, right-facing rear three-quarter view showing her BACK, skirt flared",
        "completing turn in LEFT three-quarter view toward front, hair and skirt flowing",
        "land left facing viewer, cute V peace sign by cheek, bright wink",
        "gentle waltz dip left, knees soft, arms sweep left",
        "glide through center, arms curved across waist",
        "rise into right step, arms opening to sides, smiling front",
    ],
}
SEATED = {
    "dance": ["clasp hands by right cheek", "dip right", "clasp at chest", "raise hands left",
              "clasp at left cheek, wink", "dip left", "clasp at chest", "raise hands right"],
    "dance_hop": ["dip shoulders right, paws by head", "bounce up right, paws higher",
                  "paws down to shoulders at center", "paws rise left",
                  "dip shoulders left, paws by head, wink", "bounce up left, paws higher",
                  "paws down to shoulders at center", "paws rise right"],
    "dance_spin": ["sweep hands left", "wave upward left", "clap hands overhead",
                   "open arms high to right", "V sign near cheek with wink", "sweep down right",
                   "arms curve across waist", "arms opening left"],
}


def actions():
    for char in CAST:
        for style in ("full", "chibi"):
            for pose in STEPS:
                if style == "chibi" or pose != "dance":
                    yield char, style, pose


def raw(char, style, pose, strip):
    return BATCH / "raw" / char / style / f"{pose}_{strip}.png"


def job(char, style, pose, strip):
    phase = 1 if char in ("gpt", "claude", "deepseek", "gemini") else 2
    ref = ART / f"batch-p{phase}/sprites/{char}/{style}/stand_front.png"
    if char == "minimax":
        ref = BATCH / f"raw/minimax/{style}/stand_front.png"
    refs = [ref]
    if char == "gemini":
        refs.append(ART / "refs/gemini_3view_v2.png")
    if strip == "b":
        refs.append(raw(char, style, pose, "a"))
    start = 0 if strip == "a" else 4
    steps = (SEATED if char == "ernie" else STEPS)[pose]
    form = "big-headed tiny-bodied chibi" if style == "chibi" else "tall anime"
    stance = ("Seated in the identical forward-facing wheelchair throughout, fixed wheels, legs and seat."
              if char == "ernie" else "Shoes on a shared baseline. Feet stay close to the same spot.")
    prompt = (
        "Mandatory canvas aspect ratio 3:2, landscape 1536x1024 transparent PNG. Large EMPTY bands "
        "above and below. ONE horizontal row of exactly FIVE separated full-body figures each under "
        f"275 px wide with clear air between silhouettes. Figure 1 exact copy of reference 1 {form} "
        "stand_front as size anchor. Same head size, face, costume, hair, proportions, colours and "
        "linework in all columns. " + stance + " ONE continuous smooth 8-frame dance at 8 FPS. "
        "Four adjacent in-between poses of the same cycle. Directions are screen directions. "
        + " ".join(f"Column {i+2} (frame {start+i+1}): {s}." for i,s in enumerate(steps[start:start+4]))
        + " No shadows, floor, text, lines, motion streaks or clipping. Transparent background. "
        "Keep 3:2 canvas with wide empty margins above and below."
    )
    if strip == "b":
        prompt += " Last reference is frames 1–4, match scale but draw NEW frames 5–8."
    return dict(refs=refs, prompt=prompt, out=raw(char,style,pose,strip))
