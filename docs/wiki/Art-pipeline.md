# Art pipeline

All art was drawn for this project with OpenAI's image model (gpt-image), using lmy414's [ai-chan-sheets](https://github.com/lmy414/ai-chan-sheets) (CC BY-NC-SA 4.0; designs by ZipZipPipe) as references.

## Where the source art lives
The source art is in [`art/`](../../art/README.md) on main:
- `art/batch-p1`, `art/batch-p2`, `art/batch-p3`: the full batch (characters, furniture, rooms, title, portraits, pet, A-poses), each with its manifest, REPORT, and the scripts that drew it
- `art/refs`: reference sheets supplied by the owner (Gemini's authoritative three-view, `gemini_3view_v2.png`)

[`art/README.md`](../../art/README.md) has the manifest format, the character list (ERNIE-chan's wheelchair, GPT-chan's second face), the drawing rules and the costs.

## Packing
```sh
python3 -I tools/pack_assets.py /tmp/packout art/batch-p1 art/batch-p2 art/batch-p3 art/batch-p5
rm -rf public/assets && cp -r /tmp/packout public/assets
```
The packer scales each pose to the character's standing height, aligns loop frames, drops known bad frames (`DROP_FRAMES`, `DROP_TYPING`), fixes oversized poses (`SCALE_FIX`, `SKIP_POSES`) and writes WebP atlases plus JSON.

## Rules for any redraw
- Back views show only what the tall sheet's back view shows; derive all back frames from one back master.
- Chibi: draw one master turnaround first and use it as the only reference for chibi pose sheets.
- Gemini follows the owner's reference in `art/refs/gemini_3view_v2.png`, not the repo sheet.
- Give a cost estimate and set a hard cap in the script before drawing anything.
- Seated poses use a flat magenta box that is keyed out; the colour cleanup must stay next to the box (an early version greyed pink and violet hair).
- ERNIE-chan is always in her wheelchair; she rolls instead of walking.
