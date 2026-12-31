"""Tall action sheet specifications. Each strip starts with its own scale reference."""

from pathlib import Path

ART = Path(__file__).resolve().parents[2]
PHASE_ONE = {"gpt", "claude", "gemini", "deepseek"}

CAST = {
    "dance": "doubao minimax ernie qwen glm kimi claude gemini gpt deepseek grok",
    "face2_dance": "gpt",
    "eat": "deepseek glm minimax doubao qwen kimi claude gemini grok ernie",
    "gift": "gpt deepseek doubao minimax qwen kimi claude glm gemini grok ernie",
    "petted": "doubao minimax qwen glm kimi claude gemini grok ernie",
    "read": "glm doubao minimax qwen kimi claude gemini grok ernie",
    "sit_relax": "gemini minimax doubao qwen claude kimi",
    "type_front": "gpt glm doubao minimax qwen kimi claude gemini grok ernie",
    "whiteboard": "gpt qwen doubao minimax glm kimi claude gemini grok ernie",
    "water": "gpt qwen doubao minimax glm kimi claude gemini grok ernie",
}

# From a visual comparison of the corresponding standing and action views.
OVERSIZED = {
    "whiteboard": {"claude", "qwen", "minimax", "kimi", "doubao", "ernie"},
    "water": {"minimax", "doubao", "claude", "grok", "qwen", "ernie", "gemini"},
}

STYLE = (
    "Every figure has the EXACT same head size, eye shape/colour, hair strand detail, "
    "body proportions, outfit, colours, thin anime lineart, and soft painterly cel shading "
    "as Figure 1 (the first reference). Straight-on eye-level view, flat even lighting, "
    "no ground shadows, no text, no labels, no frames, no grid lines. Wide empty gaps "
    "between figures, nothing touching or overlapping. Transparent background."
)
WHEEL = (
    "She sits in her blue-and-silver wheelchair in every figure, exactly as in Figure 1; "
    "wheels aligned on one shared horizontal baseline, head crown height identical to Figure 1."
)
BOX = (
    "Each seated figure sits on a plain flat box of pure magenta colour (#FF00FF) with no "
    "shading, outline or shadow, its top at sofa/chair height (~25% of her standing height); "
    "the magenta box will be removed in post-processing. No sofa, chair, desk, keyboard, "
    "or other furniture is drawn."
)
SEATED = {"read", "sit_relax", "type_front"}
DESCRIPTIONS = {
    "dance": "one cheerful smooth idol dance loop facing the viewer",
    "seat_dance": "joyful seat-dance loop in her wheelchair facing the viewer",
    "eat": "joyful snack-eating loop facing the viewer holding the same cute small snack",
    "gift": "receiving a gift reaction loop facing the viewer",
    "petted": "shy happy headpat reaction loop facing the viewer (NO disembodied hand drawn)",
    "read": "seated facing the viewer, holding an open book in both hands",
    "sit_relax": "sitting relaxed facing the viewer",
    "type_front": (
        "seated facing the viewer, hands held forward at desk height typing on an invisible "
        "keyboard (no desk/keyboard drawn), slight alternating finger/hand typing motion, "
        "focused expression, head and shoulders steady"
    ),
    "whiteboard": (
        "seen EXACTLY FROM BEHIND at an invisible whiteboard (not drawn), one arm raised "
        "writing at head height with a marker, arm moving slightly sideways across frames, "
        "head and body steady"
    ),
    "water": "in left profile facing left holding a small watering can",
}
CONTINUITY = (
    "This is ONE continuous, smooth 8-frame animation cycle — adjacent frames must be "
    "closely related in-between steps of the same rhythmic left-right hip-sway dance, "
    "NOT unrelated random poses. Keep torso, head size, and foot placement tightly "
    "consistent so the loop plays smoothly at 8 FPS. "
    "Directions are screen directions. The hands travel together on a compact U-shaped "
    "arc, fingers pointing up, elbows bent. Mirror the motion only, preserving all "
    "asymmetric costume and hair details. No spins, jumps or outstretched arms."
)

POSES = {
    "dance": [
        "RIGHT peak, weight and hips right, straight knees, hands together at right cheek, "
        "head tilting right with a bright smile, hair and skirt trailing left",
        "RIGHT dip, still leaning right, knees bending in a cute bounce, elbows and hands "
        "lowering toward the right shoulder, hair and skirt settling",
        "low CENTER pass, knees bent, hips centered, both hands sweeping right to left "
        "across the lower chest, sparkling eyes",
        "rising LEFT, weight shifting onto left foot, knees straightening, hips moving left, "
        "both hands arcing up toward left shoulder",
        "LEFT peak, weight and hips left, straight knees, hands together at left cheek, "
        "head tilting left with a bright smile, hair and skirt trailing right",
        "LEFT dip, still leaning left, knees bending in a cute bounce, elbows and hands "
        "lowering toward the left shoulder, hair and skirt settling",
        "low CENTER pass, knees bent, hips centered, both hands sweeping left to right "
        "across the lower chest, sparkling eyes",
        "rising RIGHT, weight shifting onto right foot, knees straightening, hips moving right, "
        "hands arcing up toward right shoulder leading directly into the right peak",
    ],
    "seat_dance": [
        "RIGHT peak, torso and head sway right, both hands raised happily by right cheek",
        "RIGHT bounce-dip, shoulders and elbows dip softly right, hands at right shoulder, smiling",
        "CENTER pass toward left, hands gently clapping at chest",
        "rising toward LEFT, hands arcing upward-left",
        "LEFT peak, torso and head sway left, both hands raised happily by left cheek",
        "LEFT bounce-dip, shoulders and elbows dip softly left, eyes closed, happy smile",
        "CENTER pass toward right, hands gently clapping at chest",
        "rising toward RIGHT, hands arcing upward-right into the right peak",
    ],
    "eat": [
        "holding snack up happily", "bringing snack toward mouth to take a bite",
        "chewing with happy puffed cheeks and sparkling smile",
        "chewing happily with eyes closed smiling",
        "holding snack proudly with delighted expression", "satisfied smile lowering hand",
    ],
    "gift": [
        "surprised happy gasp, hands near chest", "reaching both hands forward excitedly to accept",
        "hugging a small ribboned gift box warmly to her chest with closed-eye smile",
        "hugging the small ribboned gift box with a happy bounce",
        "holding the gift box proudly with sparkling eyes", "beaming grateful smile",
    ],
    "petted": [
        "slight happy flinch, blushing, hands lifted slightly",
        "leaning head gently into the pat with soft smile",
        "eyes closed happily, cozy blush, slight sway",
        "contentedly swaying the other way with eyes closed",
        "peeking one eye open shyly", "warm blushing smile",
    ],
    "read": [
        "reading calmly", "eyes scanning page with slight nod",
        "turning a page", "absorbed gentle smile",
    ],
    "sit_relax": ["leaning back comfortably, hands resting on her lap, content peaceful smile"],
    "type_front": [
        "left fingers tapping", "left fingers lifting",
        "right fingers tapping", "right fingers lifting",
    ],
    "whiteboard": [
        "marker on the left", "moving a little right", "moving to center",
        "marker just right of center", "finishing the stroke on the right", "returning to the left",
    ],
    "water": [
        "can level", "tilting the can gently", "pouring",
        "still pouring", "tilting the can gently back", "leveling the can",
    ],
}


def references(char, action):
    batch = "batch-p1" if char in PHASE_ONE else "batch-p2"
    directory = ART / batch / "sprites" / char / "full"
    refs = [directory / "stand_front.png"]
    if action == "whiteboard":
        refs.insert(0, directory / "stand_back.png")
    elif action == "water":
        refs.insert(0, directory / "stand_side_left.png")
    if char == "gemini":
        refs.append(ART / "refs/gemini_3view_v2.png")
    return refs


def jobs(*, all_views=False):
    """Yield Doubao's two dance strips first, followed by the remaining priorities."""
    for variant, cast in CAST.items():
        action = variant.removeprefix("face2_")
        for char in cast.split():
            if not all_views and action in OVERSIZED and char not in OVERSIZED[action]:
                continue
            key = "seat_dance" if char == "ernie" and action == "dance" else action
            game = "face2_type_front" if char == "gpt" and action == "type_front" else variant
            poses = POSES[key]
            if game == "face2_dance":
                poses = poses[:3] + poses[4:7]
            if char == "minimax" and action == "whiteboard":
                poses = ["right hand writing near the head", "right hand slightly farther out",
                         "right hand extended a little farther right"]
            refs = references(char, action)
            if char == "ernie":
                baseline = WHEEL
            elif action in SEATED:
                baseline = BOX
            else:
                baseline = "All figures standing on one shared horizontal foot baseline."
            strips = ("a", "b") if len(poses) > 4 else ("",)
            width = len(poses) // len(strips)
            for i, strip in enumerate(strips):
                start = i * width
                steps = "; ".join(f"{n}) {pose}" for n, pose in enumerate(poses[start:start + width], 2))
                prompt = (
                    f"A sprite sheet of {width + 1} full-body figures in one horizontal row "
                    f"from left to right. {baseline} Figure 1 is an exact copy of Reference 1 "
                    f"({refs[0].stem}, size reference). Remaining figures show {DESCRIPTIONS[key]}: "
                    f"{steps}. {STYLE}"
                )
                if action == "dance":
                    motion = CONTINUITY.replace("8-frame", f"{len(poses)}-frame")
                    lock = ("Wheelchair, wheels and legs remain completely stationary."
                            if key == "seat_dance" else
                            "Keep both shoes planted at the same shoulder-width spacing throughout.")
                    prompt = (
                        f"Landscape 1536x1024 transparent PNG. {motion} {lock} "
                        f"This strip covers dance frames {start+1}–{start+width} of {len(poses)}. "
                        f"{prompt}"
                    )
                yield {
                    "char": char, "action": game, "strip": strip,
                    "names": [f"{game}_{n}" for n in range(start + 1, start + width + 1)],
                    "refs": refs, "prompt": prompt,
                }
