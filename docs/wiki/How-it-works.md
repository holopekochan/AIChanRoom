# How it works

TypeScript + [PixiJS 8](https://pixijs.com) for the room, plain HTML/CSS for panels, Vite.

| File | What it does |
|---|---|
| `src/main.ts` | loading screen, wiring settings to the game |
| `src/game.ts` | the room: layers, camera, furniture, nav grid, tasks, meetings, edit mode, effects, pointer input |
| `src/brain.ts` | what each character does (generator coroutines): idle actions, chats, desks, work, meetings; the cat |
| `src/actor.ts` | drawing a character: poses, walk cycle driven by distance, cross-fades, depth, tags, bubbles |
| `src/furniture.ts` | building furniture from its views; desk seats, use spots, the PC screen effect |
| `src/room.ts` | room geometry (floor, perspective scale), nav grid with A*, default layouts |
| `src/effects.ts` | confetti, hearts, notes, steam, bubbles, weather, wall clock |
| `src/dialogue.ts` | chat scripts between characters |
| `src/tasks.ts`, `src/ai/` | running a task against each AI service, streaming, history, key redaction |
| `src/store.ts` | settings, keys, chats, layouts in localStorage, with validation |
| `src/ui.ts`, `src/style.css` | dock, roster, chat, meetings, settings, toasts, photo |
| `tools/pack_assets.py` | packs the drawn sheets into `public/assets/` |

## The room
- World is 1536×1024. The floor scale grows toward the viewer: `ppm(y) = ppm0·(1 + 0.5·(y − backY)/(1024 − backY))`, depth foreshortened by 0.7.
- Character height = `ppm · 1.65 m · (chibi ? 0.62 : 1) · size`. Chibi mode also shrinks furniture.
- Everything in the room is depth-sorted by its floor y.
- A 16×8 px nav grid is built from furniture footprints; pockets cut off by furniture are closed. Use spots and desk approaches that can't be reached are flagged and skipped; desks can be approached from either side.
- Default layouts (`room.ts`, `PLANS`) are in bands: back wall pieces, a walkway, desks facing the viewer, a walkway, front desks with their backs to the viewer (screens visible), lounge on the right.

## Characters
- Each brain runs one coroutine at a time; `interrupt()` swaps it after a cleanup (stand up, free the spot, leave the chat).
- Idle choices are weighted (wander, chat, furniture, desk session, tea, window, music, peek, pet the cat, go out...) and scaled by the activity setting. Idle walks avoid spots others use; wandering avoids spots under the on-screen dock.
- Work: walk to a free desk, sit (pose by desk turn), type while text streams onto the screen, stand, present at the front; applause and confetti. Stop or an error ends it at any point.

## Animation
- Walk frames advance with distance walked (stride matched to height), so feet don't skate on average.
- Typing loops are aligned by head and shoulders at pack time; the out-of-line 4th drawing is dropped.
- Pose changes cross-fade briefly, except walk↔walk, sit/stand at desks and the cat.
