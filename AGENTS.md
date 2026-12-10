---
description: UI, visual design, asset scale, and git/audio workflow rules for AI-chan Room.
---

# AI-chan Room Design & Workflow Rules

## 1. UI & Visual Design Consistency (Mandatory)
Every new UI control, input, dropdown, menu, modal, or HUD element **must** match AI-chan Room's cozy rounded pastel glassmorphic design language (`src/style.css`):
- **Never** leave raw browser-default `<input>` (e.g. `type="number"`) or native OS `<select>` dropdown menus unstyled. Always style controls using the project's design tokens (`--panel`, `--ink`, `--muted`, `--accent`, `--accent2`, `--line`, `--shadow`, `Nunito` rounded bold typography, pill `999px` or card `16px–26px` border-radius).
- For HUD popups and pickers (such as context menus and furniture pickers), use custom styled glassmorphic popovers rather than raw OS `<select>` popups.
- Always hide ugly browser number-input spin buttons and provide soft focus rings (`border-color: var(--accent)`).

## 2. Sprite & Furniture Asset Proportions (Mandatory)
Whenever adding or scaling character poses or room furniture (`src/furniture.ts`, `tools/pack_assets.py`):
- **Check aspect ratios (`w / h`) across all views (`front`, `side`, `back`)** before setting scale. Wide/flat side views (like beds or floor mats) must be bounded by world width in metres rather than stretched to the front view's vertical height.
- Verify scale against existing room baselines (`1.65m` tall character, `sofa`, `desk`, `beanbag`) and verify anchor/rotation alignment across all 4 furniture rotations (`rot = 0, 1, 2, 3`).
- Stage temporary raw/sliced PNGs in `/tmp` to preserve workspace disk space; commit only packed `.webp` + `.json` atlases.
- **Visual Verification Preview (Mandatory)**: Whenever fixing or generating images, sprites, or furniture assets, always show the user a Before/After (or generated) visual preview artifact so they can inspect the result directly.

## 3. Git & Audio Approval Rules
- Develop all new features on a dedicated `feature/<name>` branch off `develop`; never commit directly to `main` or `develop` without explicit user approval.
- Commit as `holopekochan <holopekochan@users.noreply.github.com>`.
- Never commit or push generated audio/voice clips until the user has listened to and approved them.
