# Tall action redraws for issue #3

This batch covers 77 actions across 11 characters. The 128 transparent 1536×1024 sheets yielded 407 frames. Generation used the built-in image tool with the original P1/P2 references. No API key, white matte or background extraction was used.

| Action | Characters | Frames per character |
|---|---:|---:|
| Dance | 9 | 8, GPT face2 uses 6 |
| Eat | 10 | 6 |
| Gift | 11 | 6 |
| Petted | 9 | 6 |
| Read | 9 | 4 |
| Sit relaxed | 6 | 1 |
| Type facing forward | 10 | 4, including GPT face2 |
| Whiteboard | 6 | 6, MiniMax uses 3 |
| Water | 7 | 6 |

The approved cheer and stand pages are unchanged. The overlay supplies Gemini's missing sit_relax independently of the base packer's skip list. DeepSeek's existing gift page is replaced. Gemini's old dance scale adjustment is removed.

## Source and placement notes

- The first two Doubao dance strips were reviewed against the original stand before producing the rest. Each strip uses its own first figure for calibration. The target is 400 px, or 286 px for ERNIE. Raised hands may extend above the red standing guide.
- The original MiniMax P2 art has a different costume. The current M4 design was supplied as an additional wardrobe reference. Gemini also uses the owner's three-view reference. Back and side strips use the corresponding standing view first.
- The prompt templates and scoped cast lists are in scripts/jobs.py. Individual generations also used spacing, prop and pose continuity instructions. MiniMax's three-frame whiteboard strip keeps the marker in one hand.
- Seated strips use temporary magenta blocks except for ERNIE. The slicer removes the blocks and records their measured top. Seat heights vary with the generated pose and may differ from the 25% target. The game uses its own furniture positioning. Check these poses in a furnished scene when changing seating logic.
- Frame registration uses the median opaque x in the bottom 15% for moving figures. Seated loops share a crown line and upper-head center. These are hand-drawn variations, so expressions, hair and small accessories may move between frames.

## Local workflow

Use Python 3 with Pillow, NumPy and SciPy. Run from the repository root with the local develop branch available for the before images. Keep the raw sheets, individual sprites and review PNGs local. The tracked manifest points to those local sprite paths. The game loads only the packed WebP pages and atlas JSON.

1. Place generated sheets at the paths returned by build.raw. Split strips use suffixes _a and _b. Each has its own first figure.
2. Run `python3 art/batch-p10/scripts/build.py` to slice, register and write the manifest and zoomed comparison sheets.
3. Run `python3 art/batch-p10/scripts/review.py` and open `art/batch-p10/review/index.html` for playback and before/after inspection.
4. Run `python3 art/batch-p10/scripts/pack.py` after the base atlas exists. It overlays dedicated pages without rebuilding unrelated art. Both build and pack support `--char doubao --action dance`.
5. Run `python3 art/batch-p10/scripts/verify.py` to check coverage, every packed frame's visible pixels and alpha, seat key colour, bounds and unrelated pose records against develop.
