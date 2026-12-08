# Project notes

Decisions and working rules for AI-chan Room. The wiki pages are in `docs/wiki/` (start at [Home](docs/wiki/Home.md)).

## Decisions
- 2D first; 3D is postponed, not cancelled.
- Anime look in an original style; never copy another game's interface, assets or characters.
- Free, open source, unofficial non-commercial fan project licensed under CC BY-NC-SA 4.0 (see [LICENSE](LICENSE) and [CREDITS.md](CREDITS.md)).
- Real work comes from the player's own API keys, kept in the browser only.
- Tall and chibi styles for all eleven characters, switchable; main four (GPT, Claude, Gemini, DeepSeek) by default.
- Desks, PCs and chairs are separate pieces that turn in quarter turns; characters sit on the side the screen faces.
- Smooth animation: typing loops with code appearing on the PC, walk cycles driven by distance.
- GPT-chan's second face is optional and only sometimes.
- Characters without a key still live in the room; they never fall asleep.

## Working rules
- `main` is the playable game. Work on a branch, then fast-forward or open a PR.
- Never commit keys. Art spending needs an estimate and a hard cap first.

## History
- 2026-12-06: art tests, full art batch (≈$24 of a $25 cap), game foundation, two tester rounds and fixes; merged to main.
