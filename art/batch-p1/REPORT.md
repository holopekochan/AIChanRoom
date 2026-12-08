# Full batch, phase 1: GPT, Claude, Gemini, DeepSeek + wooden house and loft

## Spend

Batch cap: $25.00, kept separate from the $2.49 spent on tests. Phase 1 spent **$5.67** on 116 calls: 108 planned and 8 redraws.

| Part | Calls | Cost |
|---|---|---|
| GPT tall (incl. second face) / chibi | 11 / 10 | $0.53 / $0.47 |
| Claude tall / chibi (incl. master) | 11 / 12 | $0.53 / $0.59 |
| Gemini tall / chibi (incl. master) | 11 / 11 | $0.53 / $0.54 |
| DeepSeek tall / chibi (incl. master) | 11 / 11 | $0.53 / $0.54 |
| Rooms (4, high) + furniture (24 sheets) | 28 | $1.39 |

- A medium sheet costs about $0.047 ($0.060 with two references), and a high room about $0.05.
- Chat portraits were cut from the repo's expression boards and cost nothing.

## What was made

**Per character and style (tall and chibi B):**
- Static poses: stand front, side and back, wave, think, talk, present, and 2 idles (tall) or 4 (chibi: look, sip, jump, sleepy).
- A seated-height sheet: a standing reference plus seated typing from the front, back and side.
- Typing loops: side and front at 6 frames, back at 4.
- Walks: side at 8 frames, front and back at 4 each.
- Sheet layout: three figures per sheet for tall, four for chibi.

**Chibi masters:**
- GPT uses the test-1b master B, which is the repo's sheet-13 design with a calm face.
- Claude, Gemini and DeepSeek got new turnarounds drawn from their tall sheets, with master B as the style reference (quality high).
- DeepSeek has a Q-version sheet in the repo (folder 12), but it shows a winter outfit, so her master follows her normal tall outfit to keep both styles matching.

**GPT-chan's second face:**
- Tall: drawn try 1-style (blank eyes at normal size, a hint of teeth, one thin drool drop) from the tall sheet alone. It shows on all four key poses: stand, wave, seated typing and walk.
- Chibi: the sheet's gag face, reused from test 1d.

**Rooms:**
- Old wooden house: redrawn from the test room, with almost no ceiling.
- Modern loft: industrial windows over a city, a brick wall.
- Each room has day and night versions; night was drawn with the day picture as the reference, so the layout matches.

**Furniture per room** (each from 3 sides; the rug from above): work table, chair, meeting table, bookshelf, sofa, plant, floor lamp, whiteboard, drink (tea set or espresso machine), desktop PC, laptop, rug. The PC and laptop side views are turned 30 degrees so the screen shows.

**Chat portraits:** 8 expressions × 11 characters (smile, calm, surprised, shy, pout, giggle, serious, upset), 512 px squares in `portraits/`.

## Checks and redraws

Every sheet was checked automatically: figure count, touching figures, standing-height spread, magenta seat box present, seated height against standing, and hazy backgrounds. Facing direction was checked by eye, because the automatic test was unreliable. Each failing sheet was redrawn once.

Redrawn:
- **Hazy background:** claude_c_typeside, gemini_c_static3, gpt_c_walkside.
- **No seat box:** claude_t_typeback and deepseek_t_typeback.
- **Back typing drawn from the front, or standing:** gemini_t_typeback, deepseek_c_typeback, claude_c_typeback.

Still not perfect after the one redraw:
- **Haze:** claude_t_typeback, claude_c_typeback and deepseek_c_typeback came back hazy again. The haze is removed in code: background pixels that are not solid and connect to the edge are cleared. Edges on those sheets are a little harder.
- **Tall back typing:** GPT, Claude and DeepSeek are a three-quarter back view, not straight from behind. Usable.
- **Seated height (tall):** GPT is 0.84 and Claude 0.83 of standing height, above the 72–78% target; Gemini and DeepSeek pass. As in test 1d, the furniture is fitted to the measured seat and hand height of each drawing, so it looks right in the mocks.
- **Seated height (chibi):** 0.94–0.98 is natural for chibi legs; the 0.90 check limit was too strict for chibi.
- **Laptop turned view (wooden house):** it came out facing left and is stored mirrored (screen facing right).
- **Desktop PC (loft):** monitor, keyboard and mouse sit apart, so furniture is cut by column gaps, not by connected shapes.

## Files

- `sprites/<char>/<full|chibi>/`: all poses and loop frames; `sprites/rooms/<room>/`: furniture views
- `rooms/`: wood and loft, day and night
- `portraits/`
- `manifest.json`:
  - sprites: size, feet_x, and for seated sprites seat_h, seat_cx, hand_h, stand_ref_px
  - loops: frames, fps 10, stand_ref_px, floor_y, seat_cx, hand_h and hand_x, registration offsets
  - furniture: size, top_y for tables, seat_y for chairs and sofas, screen_bbox for screens
  - GPT's second-face sprites are marked `"face": "crazy"`
- `checks.json`: remaining check notes
- `review/`: contact sheets, loop GIFs, chibi masters, second face, furniture sheets, 8 room mocks (2 rooms × day/night × tall/chibi)

## Licence

- Character designs from https://github.com/lmy414/ai-chan-sheets: CC BY-NC-SA 4.0, character design by ZipZipPipe, sheet work by lmy414.
- The GPT chibi (master B) is based on the repo's Q-version sheet 13, whose original artist is unlabelled and whose licence is unknown.
- Claude, Gemini and DeepSeek chibi masters use master B as a style reference.
