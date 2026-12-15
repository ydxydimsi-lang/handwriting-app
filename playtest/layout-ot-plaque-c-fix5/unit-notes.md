# unit-notes — layout-ot-plaque-c-fix5

Verified: 2026-11-03 16:16 HKT (Asia/Hong_Kong).

## Intent (CD gate)

Feedback layer ABOVE writing frame (z-index) so scored text is readable on 393/1024; empty feedback stays `display:none`. Demo ≥64px is a **separate** round — this cut only feedback visibility. No regress: red 4 sides, plaque ink ~22px, accept-b, scoring.

## Scoring constants

| Constant | Required | Observed | Result |
|---|---|---|---|
| `SCORING_VERSION` | `3` | `3` (`src/scoring.ts`) | **PASS** |
| `THRESHOLDS` | `{ good: 0.065, okay: 0.15 }` | `{ good: 0.065, okay: 0.15 }` | **PASS** |
| `DAMAGE` | `{ good: 90, okay: 45, poor: 0 }` | `{ good: 90, okay: 45, poor: 0 }` | **PASS** |

Overall constants: **PASS** (`unchanged: true`)

## CSS — feedback visibility

| Check | Observed | Result |
|---|---|---|
| Source | `.app.mode-battle .write-stack > .feedback { z-index: 9; … }` | **PASS** |
| Empty hide | `.app.mode-battle .write-stack > .feedback:empty { display: none; }` | **PASS** |
| Built CSS (`index-DbSTq-rk.css`) | `write-stack>.feedback{z-index:9…}` + `feedback:empty{display:none}` | **PASS** |
| Live Drop | same selectors present after password smoke | **PASS** |

## Layout locks (local preview of dist @ 127.0.0.1:4173)

| Check | 393 | 768 | 1024 |
|---|---|---|---|
| board px | 280 | 320 | 320 |
| board z | 7 | 7 | 7 |
| empty feedback display | none | none | none |
| after-score feedback z | 9 | 9 | 9 |
| zOrder (fb > board) | true | true | true |
| inset red 4 sides | true | true | true |
| zero scroll | true | true | true |
| accept-b erase/attack | 150.6/150.6 (1.0) | 175/175 | 175/175 |
| plaque glyph | 22×22 | — | — |

Pill crop cream pixels (after inject 「再試一次吧」): 393→3780, 1024→1728 (readable cream pill; prior FAIL had ~0 on 393).

## Commands (`/workspace/handwriting-app`)

| Command | Exit | Result |
|---|---|---|
| `npm run typecheck` | 0 | **PASS** |
| `npm run build` | 0 | **PASS** (assets `index-DbSTq-rk.css` / `index-CCNBd6fH.js`) |
| `npm test` | 0 | **PASS** |

## Deploy

- **URL:** https://lambent-gecko-609818.netlify.app
- **Password:** My-Drop-Site
- **claim_by_hkt:** 2026-11-03 17:14:21 HKT
- **deploy_id:** 6ae997deef614cc4b10e484c
- **shots:** `/workspace/game-design/playtest/layout-ot-plaque-c-fix5/shots/`
- **blocker:** null

## Verdict

**PASS** — feedback ABOVE board (z9>z7); empty stays none; red/plaque22/accept-b/scoring/board≥280/zero-scroll intact; demo≥64 deferred.
