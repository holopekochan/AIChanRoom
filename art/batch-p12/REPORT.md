# Batch P12 · Tall and Chibi dances

Eleven characters have a new hop and spin for each style, plus a new Chibi sway. All 55 cycles last one second with eight frames at 8 FPS. The existing Tall sway, alternate faces, gifts and other actions keep their original records.

The regular Chibi sway uses the eight existing `l:dance:0` through `l:dance:7` keys and one appended page. The other 44 pages are independent lossless WebPs referenced by `lazyPoses`. Each frame uses local page index 0. The feature branch already supplies random selection and on-demand loading.

## Art and timing

Doubao was the pilot. Her five GIFs were reviewed on `#0A0A0E` before the other characters. Each GIF uses alternating 130 and 120 ms frame delays for a total of 1,000 ms.

The built-in image generator produced native transparent 1536×1024 sheets. Each A and B strip begins with a front reference followed by four consecutive poses. The source locations and base prompts are in `scripts/jobs.py`. Use the appropriate P1 or P2 front sprite, plus Gemini’s three-view sheet. MiniMax’s original P2 art shows her classic costume. Both styles here use the current M4 front references in `raw/minimax/{full,chibi}/stand_front.png`. Targeted redraws corrected repeated hand directions and background haze. No separate image API was used.

Each strip is scaled from its own first figure. Tall uses 400 px and Chibi uses the 300 px atlas stand height. ERNIE’s actual seated references are 286 and 215 px. The wheelchair stays grounded for the shoulder bounce and the wave and clap. For other characters, hop frames 2 and 6 lift by 3.5% of the reference height. The floor remains fixed in the atlas. The shoe or wheel midpoint determines horizontal alignment. GPT’s long hem sometimes covers the shoe band, so measured shoe offsets for those sheets are in `scripts/build.py`. Recheck those values if replacing her strips.

Small differences in hair, costume trim and head tilt can appear between beats. Gemini’s star and thigh ornament can change sides during the Tall hop.

## Rebuild

From `art/batch-p12`, with Python, Pillow, NumPy and SciPy installed, place sheets in `raw/<character>/<style>/<pose>_{a,b}.png` and run the following commands.

```sh
python3 scripts/build.py
python3 scripts/review.py
python3 scripts/pack.py
python3 scripts/verify.py
```

Use `--pilot` on build, pack and verify for Doubao alone. Use `build.py --ready` while new sheets arrive. The gallery at `review/index.html` links to the eight-frame contact sheets and synchronized previews. Source sheets, slices and reviews are ignored by Git.

The verifier compares the atlases with `fc342b8`, checks each packed frame against its source pixels, checks alpha, bounds, registration, GIF timing and page placement, and restores the intended edits in memory to confirm every other field matches.

From the repository root, run `npx tsc --noEmit && npm run build`. For a Chromium smoke test with Playwright Core and esbuild, run `node art/batch-p12/scripts/check-loader.mjs`. Optional environment variables `PLAYWRIGHT_CORE` and `CHROME_BIN` select a local module entry point and browser executable. The test checks regular playback metadata, initial requests, concurrent loads and repeat requests for both dances.

## Final checks

All 440 frames across 55 WebPs passed verification. TypeScript and the production build passed. Chromium loaded 22 character atlases, fetched no gifts or optional dances on initialization, and made 44 distinct hop and spin requests after activation. Repeated and concurrent calls reused the same page.
