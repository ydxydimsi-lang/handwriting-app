# layout-ot-demo-side — tablet side plaque ≥64 + L/R handedness

**Live:** https://exquisite-choux-7a02df.netlify.app  
**Password:** `My-Drop-Site`  
**Claim by (HKT):** 2026-11-03 19:09:24 HKT  
**Claim URL:** see `deploy-preview-layout-ot-demo-side.json`

## Delta
- Demo character **beside** writing grid (user/CD/OT locked). Default **右利** = demo LEFT / grid RIGHT.
- One-tap **慣用手** flip → **左利** = demo RIGHT / grid LEFT (writing hand free of demo).
- Persist: `sessionStorage` key `hw-write-handedness`.
- Tablet (≥600) side plaque: glyph CSS **≥64px**, label **≥12px**, `overflow: visible` (no overflow:hidden clip to fake in-plaque).
- SoftToast `write-center` hangs on `.board-lock` so it stays board-centered after L/R flip.
- Phone ≤599 keeps prior ~22px path. Red inset frame kept. Scoring untouched.

## Measures (live Drop)
| VP | Hand | Glyph CSS px | Label px | Board | Demo side | Clear of lip | Red | Scroll |
|----|------|-------------:|---------:|------:|-----------|--------------|-----|--------|
| 768 portrait | R (default) | 96 | 12 | 320 | LEFT | yes (pad 12) | yes | none |
| 768 portrait | L (flip) | 96 | 12 | 320 | RIGHT | yes | yes | none |
| 1024 landscape | R | 96 | 12 | 320 | LEFT | yes (pad ~6.7) | yes | none |
| 1024 landscape | L | 96 | 12 | 320 | RIGHT | yes | yes | none |

Wrong toast @768 after flip: text「再試一次」, class `soft-toast soft-toast-write-center`, centeredOnBoard=true, feedback empty display:none, red kept.

## Scoring unchanged
- SCORING_VERSION=3, THRESHOLDS good0.065/okay0.15, DAMAGE good90/okay45/poor0

## Ship checks
- typecheck + build + npm test PASS (uiGuards 36 incl. demo-side)
- zips refreshed: handwriting-app.zip / handwriting-app-dist.zip
- Netlify Drop password gate smoke PASS
- blocker: none

## Shots
Under `game-design/playtest/layout-ot-demo-side/shots/` (mirrored in app playtest): tablet-768/1024-R/L, plaquezoom-*, board-*, wrong-toast-768*.
