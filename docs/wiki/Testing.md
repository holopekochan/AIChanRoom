# Testing

- `npx tsc --noEmit -p .` type-checks; `npm run build` builds.
- Test mode (see [AI keys](AI-keys.md)) lets you play every flow without keys.
- Console helpers: `game` and `ui`. `game.showNav()` draws the walkable floor; `game.brainMap.get("claude")` shows a character's state (`coName`, `mode`, `seated`, `a.poseName`).
- Headless browser checks used Playwright with software WebGL (`--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`). For exact animation frames: `game.app.ticker.stop()`, then `game.app.ticker.update(t)` per frame.

## Tester rounds so far (2026-12-06)
Two rounds each of: gameplay on desktop and phones (iPhone portrait, landscape), animation smoothness frame by frame, code review, and design ideas. Fixed: blocked furniture pockets, meetings that never ended, typing twitch, sit/stand glide and double legs, sofa height, Stop reacting late, phone layouts, characters bunching up, overlapping name tags, and more. The final run had no console errors in any room or style.
