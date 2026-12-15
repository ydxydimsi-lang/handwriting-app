# 地圖功能列按鈕 v2（商店／圖鑑／家長專區）

Approved 2026-11-23 for game integration. This folder is a byte-for-byte copy of the approved v2 art. Do not retouch, re-extract, darken, or redraw. Only the **normal** state is supplied.

User accepted this version (「Very good」). v1 stays in `../work` / the v1 work folder and is not this package.

## Files

| Path | What |
| --- | --- |
| `source/btn-<id>-gen-1x1.jpg` | Original GenerateImage 1:1 output: **1024×1024 JPEG** |
| `source/btn-<id>-gen-1x1.png` | Lossless PNG decode of that JPEG (RGB 1024×1024), used for extraction |
| `extract/btn-<id>-square.png` | Tight square RGBA crop after background keying (hard alpha) |
| `native/btn-<id>.png` | **384×384** RGBA working masters, **box-downsampled** from the extracts — not the original generation size |
| `display/btn-<id>@64.png` | **64×64** RGBA, box-downsampled from the 384 masters (exactly 6×) |
| `preview/preview-row.png` | Approved opaque review sheet (1400×774): 384 detail row + actual 64px row with labels |
| `manifest.json` | Machine-readable sizes, labels, provenance, hashes |
| `SHA256SUMS` | SHA-256 of every packaged art file |

IDs: `shop`, `bestiary`, `parent`.

## Provenance and exact sizes

The image tool’s actual 1:1 output was **1024×1024 JPEG**, not a pixel-perfect pixel grid. An earlier 16:9 1280×720 contact sheet was discarded as too soft/small per button and is not in this package.

Extracted square sizes differ because each button was generated separately:

| ID | Label (render in app) | Generation | Extract (actual) | Master (downsampled) | Display |
| --- | --- | --- | --- | --- | --- |
| `shop` | 商店 | 1024×1024 JPEG | **546×546** | 384×384 | 64×64 |
| `bestiary` | 圖鑑 | 1024×1024 JPEG | **627×627** | 384×384 | 64×64 |
| `parent` | 家長專區 | 1024×1024 JPEG | **614×614** | 384×384 | 64×64 |

The 384 masters are a common working size made by box-downsampling the extracts, then hardening alpha. Do not describe 384 as the original generation.

## Integration (normal state only)

- Draw the button **face at 64 CSS px**. Prefer `display/btn-<id>@64.png` at 1:1, or scale `native/btn-<id>.png` (384) down with area/box. Do not nearest-neighbor upscale the 64px PNG. Do not use v1 32px icons.
- Render Traditional Chinese labels **outside** the square, in the client: **商店**、**圖鑑**、**家長專區**. Do not bake them into the PNG. Noto Sans CJK TC Bold (or the app’s existing TC UI font) is appropriate.
- Keep the existing toolbar at **88 CSS px** total. Suggested stack: ≈3px top pad + 64px face + ≈3px gap + 16–18px label. **Do not enlarge the bar.**
- Recommended minimum touch target is **44 CSS px**. The 64×64 face already exceeds that; the hit area may extend to include the label. Do not grow the 88px bar to make a larger control.
- Only **normal** faces are supplied. There is no pressed, disabled, or hover art in this package. Do not bake those states by darkening, tinting, or recolouring these PNGs. If they are needed later, request new art.
- Three controls, one row, same size, square rounded-corner faces.

## QC (packaged as approved, not retouched)

Checked on the approved files; **no pixels were changed for this package.**

- Extracts, 384 masters, and 64px displays: hard alpha only (0 or 255). Rounded-square corners transparent, mid-edges opaque. No `#FF00FF`. No near-white silhouette fringe.
- A strict green-vs-red/blue scan still finds a few very dark olive edge pixels on high-res silhouettes (extract: shop 2, bestiary 2, parent 1; 384: shop 1, bestiary 2, parent 23 along the top edge). These are not neon chroma green, were already in the approved preview, and show **0** hits on the intended 64px displays. Left as approved.

Verify files against `SHA256SUMS` or the hashes in `manifest.json` before integrating.
