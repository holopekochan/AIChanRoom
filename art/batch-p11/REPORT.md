# Tall gift reactions and DeepSeek’s pat

The five gifts use separate lossless WebP pages for each of the 11 characters. Each six-frame reaction plays at 8 FPS. The first texture request happens when the character receives that gift. Only the frame metadata is in the initial character JSON. DeepSeek’s six pat frames reuse the original eager page slot and 6 FPS timing.

## Artwork

The pilot used DeepSeek’s pat and all five Doubao reactions. Check the GIFs on `#0A0A0E` before drawing the remaining cast. A six-frame GIF at 8 FPS lasts 750 ms using a mix of 120 and 130 ms delays.

Use `scripts/jobs.py` for the prompts and references. Each job uses two transparent 1536×1024 PNGs. Draw the front reference first on both sheets, with frames 1–3 on A and 4–6 on B. Supply A as an additional reference for B. Use the current M4 front reference in `raw/minimax/stand_front.png` and Gemini’s three-view sheet alongside her front reference. ERNIE stays in her wheelchair. The gift usually appears on frame 3, though some reaching poses already touch the gift.

Save the sheets at `raw/<character>/<character>_t_<pose>_{a,b}.png`. The built-in image generator was used without a separate API script. No billing data was available.

## Rebuild from local sheets

Run from `art/batch-p11` with Python, Pillow, NumPy and SciPy installed.

```sh
python3 scripts/pipeline.py
python3 scripts/review.py
python3 scripts/pack.py
python3 scripts/verify.py
```

For the pilot, pass `--pilot` to pipeline, pack and verify before packing the full batch. Open `review/index.html` for animated previews. Each opens a contact sheet with the standing reference and all six frames. The originals, sliced PNGs and reviews are ignored locally.

The slicer calibrates each strip against its first figure, using a 400 px standing reference or 286 px seated reference. The shoe or wheel midpoint and floor align all six tiles. The verifier compares visible pixels and alpha to the slices, checks frame bounds, timing and page placement, and checks unrelated atlas records against develop.

## Validation

All 336 frames passed verification. TypeScript and the production build passed. A local Chromium test loaded the 11 Tall character sheets, then requested each gift twice concurrently and again after loading. No gift pages loaded on character initialization. Each gift triggered one WebP request, 55 total. Each character JSON grew by 1,551 to 1,610 bytes before compression. The separate eager pat redraw adds 102,592 bytes to DeepSeek’s WebP.
