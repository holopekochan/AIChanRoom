# Full batch, phase 2 + back-view repair

## Spend (batch cap $25.00)

| Part | Cost |
|---|---|
| Phase 1 (reported before) | $5.67 |
| Phase 2: 7 characters, apartment and magic study rooms with furniture, title art (167 images + 3 redraws) | $8.35 |
| Back-view repair + DeepSeek longer chibi tail (25 images incl. 3 retries) | $1.69 |
| **Batch total** | **$15.71** of $25.00 |

The tests before the batch cost $2.49, so $18.20 of the OpenAI credit is used in all. The three-reference repair sheets cost about $0.067 each, more than a plain sheet at $0.047.

## Phase 2: what was made

- **Characters:** GLM, ERNIE, Qwen, Kimi, Doubao Seed, MiniMax and Grok, each in tall and chibi B style, with the same set as phase 1:
  - poses: stand front/side/back, wave, think, talk, present, plus idles (2 tall, 4 chibi)
  - a seated-height sheet
  - typing loops: 6 frames side and front, 4 back
  - walks: 8 frames side, 4 front, 4 back
- **Chibi masters:** each of the seven got a new turnaround drawn from its tall sheet, with GPT's master B as the style reference (quality high).
- **ERNIE-chan:** her design includes a wheelchair, so every pose of hers is drawn in it:
  - she rolls instead of walking: 8 frames from the side (hands pushing the rims), 4 from the front, 4 from the back
  - she types in the wheelchair from the side, front and back
  - she has no seat-box sheet; her standing scale is estimated as her height in the chair divided by 0.72 (`stand_ref_px` in the manifest)
- **Rooms:**
  - Cozy anime apartment: pastel walls, a balcony door, a wall shelf with plants.
  - Fantasy magic study: a stained-glass arched window, potion shelves, a glowing magic circle, candle sconces.
  - Each is drawn by day and by night, and each has 12 furniture pieces from 3 sides.
- **Title art:** the main four in the old wooden house, 1536x1024, high quality, no text. GPT waves, Claude types at a desk, Gemini points at a whiteboard, and DeepSeek carries tea.

## Phase 2: checks and fixes

- **Redrawn once:**
  - glm_c_typeback and grok_c_typefront were drawn without the seat box.
  - study_laptop's views came out fused together by haze.
- **Haze removed in code (no redraw):** ernie_t_static3, doubao_t_seat, doubao_c_static3, minimax_t_typefront.
- **Back typing:** all 14 back-typing views are true back views this time, thanks to the stricter "exactly from behind" wording.
- **Tall seated height:** Qwen 0.83, Kimi 0.84 and Grok 0.82 of standing height, above the 72–78% target. GLM, Doubao and MiniMax pass. As before, furniture is fitted to the measured seat and hands.
- **Chibi seated height:** 0.94–1.00 is normal for chibi legs.

## Back-view repair (feedback on the chibi back views)

**Rule now:** a back view shows only what the character's own tall three-view back view shows, in the same place. Ornaments worn at the front of the head are hidden or only peek at the edge.

**Method:**
- Each character's tall back view is cropped into `refs/back/`.
- Every chibi back-facing sheet is redrawn with three references: the chibi master, the tall sheet, and the tall back view.
- The prompt names which ornaments are visible from behind and on which side.

**Results:**
- **Redrawn for GPT, Claude, Gemini and Qwen:** chibi stand back (also used as the master's back view), the 4-frame back walk, and the 4-frame back typing.
- **DeepSeek:**
  - New chibi master with a long whale tail down to the skirt hem, as on her tall sheet.
  - All of her chibi sheets redrawn from it.
  - Her small blue bows only peek at the headdress ends.
- **Tall back views:** checked for all 11 characters. They already follow the tall sheet, so no redraw was needed.
- **GLM, ERNIE, Kimi, Doubao, MiniMax, Grok:** chibi backs already matched the tall back views.

**Still not perfect:**
- **Back typing, GPT:** the frames kept the rose on the wrong side after one retry. The sheet is mirrored in code, so the rose now sits on the right as on the tall back view.
- **Back typing, Claude and Gemini:** they still show the flower or star more than the tall back view does, after one retry. The model copies the master's back view. The fix I'd try next is to use the new, correct chibi back stand as the reference instead of the master, at about $0.13 for both.

## Files

- **Phase 2:** `manifest_p2.json`, `checks_p2.json`, `sprites/<glm|ernie|qwen|kimi|doubao|minimax|grok>/`, `sprites/rooms/<apartment|study>/`, `rooms/`, `title/title_art.png`, `review_p2/`.
- **Repair:** `review_fix/backfix_compare.jpg` (old back, tall back, new back, new walk back, new typing back) and `review_fix/deepseek_master_compare.jpg`. The repaired sprites are in the phase-1 manifest, and branch art/batch-p1 has been updated.

## Licence

- Character designs from https://github.com/lmy414/ai-chan-sheets: CC BY-NC-SA 4.0, character design by ZipZipPipe, sheet work by lmy414.
- The chibi style reference (master B) comes from the repo's Q-version sheet 13, whose original artist is unlabelled and whose licence is unknown.
