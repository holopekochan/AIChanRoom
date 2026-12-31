# Art

All 2D art for the AI-chan room game: character sprites in two styles, rooms, furniture, a pet cat, chat portraits and title art. Everything here was drawn with OpenAI's image model (`gpt-image-2.6-sunburst`) from the fan character sheets, then sliced, cleaned and checked by the scripts in each folder's `scripts/`. The game's packed atlases under `public/assets/` are built from these files.

## Folders

| Folder | What | Manifest |
|---|---|---|
| `batch-p1/` | GPT, Claude, Gemini, DeepSeek (tall + chibi); old wooden house and modern loft (day/night + 12 furniture pieces each); chat portraits for all 11 characters | `manifest.json` |
| `batch-p2/` | GLM, ERNIE, Qwen, Kimi, Doubao Seed, MiniMax, Grok (tall + chibi); cozy apartment and magic study (day/night + furniture) | `manifest_p2.json` |
| `batch-p3/` | New actions for all 11 characters (dance, cheer, read, sit_relax, whiteboard, water); A-pose turnarounds; 6 extra furniture pieces per room; pet cat; clean title art (`title/title_art_v2.png`) | `manifest_p3.json` |
| `batch-p5/` | Chibi back views redrawn at the right size: walk_back (gpt, claude, gemini, deepseek, qwen), type_back (gpt, claude, gemini, deepseek, glm, qwen, kimi, minimax classic), sit_type_back (claude, glm, deepseek). Each sheet has a standing back figure as its size reference | `manifest_p5.json` |
| `batch-p6/` | ERNIE asleep lying down (`sleep_lie`, 4-frame breathing loop, no bed drawn) and her empty wheelchair (`chair_empty_front`, `chair_empty_side`), chibi and tall. Each sheet has her seated in her chair as the size reference | `manifest_p6.json` |
| `batch-p7/` | Tall typing-from-behind loops (`type_back`) redrawn as straight back views for Claude, DeepSeek, GPT and MiniMax (M4), sized to each one's `sit_type_back` | `manifest_p7.json` |
| `batch-p8/` | Tall lying-asleep loops (`sleep_lie`, 4 frames) for the 11 characters other than ERNIE, for napping in beds; each sheet has her standing as the size reference | `manifest_p8.json` |
| `batch-p9/` | Chibi lying-asleep loops (`sleep_lie`, 4 frames) for the 11 characters other than ERNIE, for napping in beds; drawn from each chibi master, sized by the standing figure on the same sheet | `manifest_p9.json` |
| `batch-p10/` | Tall action redraws for issue #3, calibrated against a reference on each strip. See [batch notes](batch-p10/REPORT.md). | `manifest_p10.json` |
| `batch-p11/` | Five on-demand Tall gift animations per character and DeepSeek’s Tall pat redraw. See [batch notes](batch-p11/REPORT.md). | `manifest_p11.json` |
| `refs/` | Owner's Gemini three-views. `gemini_3view_v2.png` is the authority for Gemini | |

Each batch folder has a `REPORT*.md` with what was made, the costs, the checks and the known issues, and a `scripts/` folder.

## Manifest format

```
characters.<char>.<full|chibi>.sprites.<pose>  -> file, width, height, feet_x, stand_ref_px (seated: seat_h, seat_cx, hand_h)
characters.<char>.<full|chibi>.loops.<loop>    -> frames[], fps, width, height, stand_ref_px, floor_y, seat_h, hand_h, offsets
rooms.<room>.<day|night>                        -> room picture
rooms.<room>.furniture.<item>.<view>            -> file, width, height (tables: top_y; chairs/sofas: seat_y; screens: screen_bbox)
pet.sprites / pet.loops                         -> cat (batch-p3 only)
```

- **Scaling:** `stand_ref_px` is the character's standing height in that sprite's pixels. To scale, divide the height you want on screen by it.
- **Loop frames:** frames are registered on the head and torso (typing) or on the ground line (walks, actions), so they don't shake when played.
- **Side views:** side views face left; the game mirrors them for right.
- **Furniture:** drawn from three sides; the fourth is a mirror.
- **Duplicate names:** later batches add to earlier ones. When a name appears twice, the later batch wins.

## Characters

| Key | Character | Notes |
|---|---|---|
| gpt | GPT-chan, white dragon girl | Chibi = the repo's Q-version design. Only GPT has a second face (`face2_*`, `"face": "crazy"`), shown sometimes |
| claude | Claude-chan | |
| gemini | Gemini-chan, cat girl | Drawn from the owner's sheet (`refs/`), not the repo sheet |
| deepseek | DeepSeek-chan, whale girl | Chibi has the long whale tail from her tall sheet |
| glm | GLM-chan, fennec fox girl | |
| ernie | ERNIE-chan | Her design includes a wheelchair: every pose is in it; she rolls instead of walking (`walk_*` loops are rolling) |
| qwen, kimi, doubao, minimax, grok | Qwen-chan, Kimi-chan, Doubao Seed-chan, MiniMax-chan, Grok-chan | |

## Rules learned along the way

- **Back views:** a back view shows only what the character's tall three-view back view shows, on the same side. Ornaments worn at the front of the head are hidden or only peek out.
- **Seated poses:** drawn on a flat magenta box that is keyed out afterwards. The box gives the exact seat height, so chairs and tables are sized to each drawing. Colour cleanup must stay within a few pixels of the box: an early version greyed pink and violet hair.
- **Chibi consistency:** every chibi pose is drawn from one approved chibi master per character, never from the tall sheet directly.
- **Sheet layout:** three figures per tall sheet and four per chibi sheet, with wide gaps. Loop frames always share one sheet.
- **Automatic checks:** figure count, touching figures, hazy backgrounds, seat box present, seated height and colour loss compared with the standing sprite (`colorcheck.py`).

## Cost

OpenAI credit used: $2.49 on tests and $24.14 on the batch (cap $25), $26.63 in total. Costs per image are in each REPORT.

## Licence

- Character designs from https://github.com/lmy414/ai-chan-sheets, CC BY-NC-SA 4.0: character designs by ZipZipPipe, sheet work by lmy414.
- The chibi style reference (GPT's Q-version sheet 13) has an unlabelled original artist and an unknown licence.
- The Gemini reference is the owner's three-view.
- Non-commercial fan project.
