# Art batch 3: actions, extra furniture, pet cat, A-poses, title fix

## Spend

| Part | Images | Cost |
|---|---|---|
| Title art without the laptop logo | 1 | $0.05 |
| New actions, 11 characters × 2 styles | 88 | $4.26 |
| Extra furniture, 6 pieces × 4 rooms | 24 | $1.13 |
| Pet cat | 3 | $0.13 |
| A-pose turnarounds, 11 characters | 11 | $0.52 |
| **This batch** | **127** | **$6.09** |
| **Batch total since the full-batch brief** | | **$24.14 of the $25.00 cap** |

The tests before the batch cost $2.49, so $26.63 of the OpenAI credit is used in all. All 127 images were generated, and none were skipped for the cap.

## What was made

**Actions** for every character, in tall and chibi B style:
- `dance`: 4-frame loop, facing the viewer
- `cheer`: 2 frames, arms up
- `read`: 2 frames, seated at sofa height, holding a book
- `sit_relax`: 1 frame, seated at sofa height
- `whiteboard`: 2 frames, seen from behind, writing at head height
- `water`: 2 frames, left profile, holding a watering can

All characters follow the back-view rule: a back view shows only what the tall back view shows.

**ERNIE-chan** does every action in her wheelchair:
- dance becomes a happy seat sway
- she cheers, reads and relaxes in the chair
- she writes on a whiteboard from her chair; the AI drew the whiteboard into her two frames
- she waters plants from the chair

**A-pose turnarounds** (front, left profile, back) of all 11 tall designs, for 3D later. ERNIE's is seated in her wheelchair with her arms held slightly out. These are in the manifest as sprites `apose_front`, `apose_side_left`, `apose_back`.

**Extra furniture** for each room (wood, loft, apartment, study), in that room's materials, each from front, back and side: aquarium on a stand, beanbag, side table with snacks, coat rack, large floor plant, and a small bookcase with a radio, record player or gramophone.

**Pet cat:** one grey-and-white cat shared by all rooms.
- Turnaround: front, side, back.
- 6-frame side walk loop.
- Sit facing the viewer.
- 2-frame sleeping loop.
- Stretch.
- The AI drew the stretch and sleep poses in a different order than asked; the names in the manifest match what is drawn.

**Title art:** the same illustration, with the logo removed from the laptop lid. It still shows Gemini-chan in her old repo design, because it was drawn before the v2 reference sheet.

## Manifest (`manifest_p3.json`)

The format is the same as phases 1 and 2:
- `characters.<char>.<full|chibi>.sprites`: single frames, `sit_relax` and the `apose_*` views, each with width, height, feet_x and stand_ref_px (seated sprites also have seat_h).
- `characters.<char>.<full|chibi>.loops`: `dance`, `cheer`, `read`, `whiteboard`, `water`, each with frames, fps (6–8), stand_ref_px and registration offsets. Frames are registered on the ground line and the head.
- `rooms.<room>.furniture.<item>.<front|back|side>`
- `pet`:
  - sprites: `turn_front`, `turn_side_left`, `turn_back`, `sit_front`, `stretch`, `sleep_1`, `sleep_2`
  - loops: `walk_side` (6 frames, 10 fps) and `sleep` (2 frames, 2 fps)
- `title`: `title/title_art_v2.png`

Sprite paths are relative to this folder and start with `sprites_p3/`.

## Checks

Every sheet passed the figure count.
- **Haze:** 9 sheets had a hazy background, removed in code. Those edges are slightly harder.
- **Touching figures:** 2 sheets had figures touching, cut apart at a column. The cut leaves a small sliver of the neighbouring figure on one frame.
- **Faint haze left:** Gemini's tall `cheer` and `sit_relax` still show some around the figure, because the haze was not dense enough to trigger the cleanup.
- **Colour fix:** the seat-box colour cleanup fixed tonight is used here too. It only touches pixels next to the box, so pink and violet hair keep their colour.

## Licence

- Character designs from https://github.com/lmy414/ai-chan-sheets: CC BY-NC-SA 4.0, character design by ZipZipPipe, sheet work by lmy414.
- Gemini-chan now follows the owner's three-view.
- The chibi style reference (master B) comes from the repo's Q-version sheet 13, whose original artist is unlabelled and whose licence is unknown.
