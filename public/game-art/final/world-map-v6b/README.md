# World map art package — v6b

Approved 2026-11-23 for game integration. This folder is a byte-for-byte copy of the approved preview art. Do not retouch, extend, tile, or re-scale except for uniform viewport fitting described below.

Display 結構島 as **結構島**. Do not use 武士島. There is no 筆畫島 in this map.

## Layout

- World: **1836×720** design pixels, origin top-left.
- Viewport: **1280×720** (16:9). Home view is the left 1280 px (`pan = 0`).
- Max pan: **556** (`1836 − 1280`). At `pan = 556` the viewport shows world x = 556…1835.
- Camera: the complete background (sky + curved horizon + sea) and every island move **1:1** with pan. Do not pin the sky to the screen.

## Files

| Path | What |
| --- | --- |
| `background/sea-sky-panorama-v6b.png` | 1836×720 RGB sea/sky panorama |
| `islands/<id>/<id>-island.png` | Still sprite = animation frame 0 (paused / reduced motion) |
| `islands/<id>/frames/f00.png`–`f29.png` | 30 RGBA frames, **100 ms** each, loop |
| `islands/<id>/<id>-island-sheet.png` | Same 30 frames in one horizontal strip (frame `i` at `x = i * width`) |
| `islands/<id>/<id>-island-anim.webp` | Optional convenience: same 30-frame loop, lossless WebP |
| `ui/map-pan-arrow-left.png` / `…-right.png` | Native 24×24 RGBA arrows |
| `ui/map-pan-arrow-left@2x.png` / `…-right@2x.png` | 48×48 display size (exact nearest-neighbor 2×) |
| `preview/` | QC stills and GIFs from the approved preview |
| `manifest.json` | Machine-readable placements, sizes, hashes |
| `SHA256SUMS` | SHA-256 of every packaged art file |

## Island placements

Back-to-front draw order: background, 未知島, 練習島, 識字島, 結構島, 冒險島, 部首島.

| Island | ID | Size | Position `(x, y)` | Right, bottom |
| --- | --- | --- | --- | --- |
| 練習島 | `practice` | 383×217 | (6, 148) | 389, 365 |
| 冒險島 | `adventure` | 472×284 | (431, 299) | 903, 583 |
| 未知島 | `unknown` | 313×174 | (820, 98) | 1133, 272 |
| 識字島 | `literacy` | 320×214 | (925, 252) | 1245, 466 |
| 結構島 | `structure` | 400×267 | (1320, 90) | 1720, 357 |
| 部首島 | `radical` | 400×273 | (1320, 390) | 1720, 663 |

部首島 and 結構島 sit to the right of the home view; they become visible when panning right. Do not change these coordinates.

Animation: 30 frames, 100 ms, looping. Reduced motion or pause must use the still PNG (frame 0), not a different pose.

## Direction hints

These are **non-interactive** hints, not controls.

- Use the **48×48** `@2x` PNGs at design resolution.
- Pin them to the **visible viewport**, not the world: left at `(8, 336)`, right at `(1224, 336)` (vertical center, 8 px inset).
- `pointer-events: none`. No click handler, no keyboard handler, no tab stop, no `role="button"`.
- Show the left arrow only when `pan > 0`. Show the right arrow only when `pan < 556`. Hide the arrow on the side that has reached the end.
- Do not fade them into a clickable button or add a backplate.

## Map controls

Only these move the map:

- Drag / touch swipe, continuous pan in `0…556` design pixels.
- Horizontal wheel / trackpad: use `deltaX` only. Do not capture vertical page scroll.

Do **not** add a Home / 回到起點 control, on-screen 向左／向右 buttons, a slider, or keyboard arrow / Home panning. The hint arrows must not jump the camera.

Pointer mapping used in the preview: `worldDx = (cssDeltaX / viewportCssWidth) * 1280`. Dragging right decreases `pan`.

## Responsive fitting

All numbers above are design pixels. Scale the 16:9 viewport uniformly to the device; do not stretch. Keep `max_pan = 556` in design pixels (convert pointer/wheel deltas through the 1280-wide design viewport). Hints stay viewport-locked; the background and islands share one `-pan` translation.

## Preview QC

- `preview/home.png` — pan 0, 1280×720 (and `home.gif`, 30×100 ms).
- `preview/panned.png` — pan 556, shows 部首島 and 結構島 (and `pan.gif`, a short camera move).
- `preview/arrows-on-sea.png` — mid-pan 278 with both hints.
- `preview/arrows-checker-sheet.png` — enlarged checkerboard of the arrow pair.

## Checksums

Verify files against `SHA256SUMS` or the hashes in `manifest.json` before integrating.

## Art QC (packaged as approved, not retouched)

- Background and all sprites: no pure magenta `#FF00FF`.
- Island frames are RGBA with soft partial-alpha edges (foam, mist, glow). This is intentional in the approved art.
- A few islands still have a very small number of near-magenta fringe pixels from earlier background keying (practice, adventure, literacy, radical). They are not visible at normal map size and were left unchanged.
- Arrow PNGs are hard-edged (no partial alpha, no magenta). The 48×48 files are exact 2× nearest-neighbor of the 24×24 originals.
- Every packaged art file matches its source hash (`SHA256SUMS`).
