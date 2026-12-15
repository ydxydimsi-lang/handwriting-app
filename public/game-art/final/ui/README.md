# 戰鬥＋書寫 UI 最終素材（drop-in）

日期：2026-10-26 Asia/Hong_Kong  
參考：`game-design/screens-battle-write-ui-ref-2026-10-26.jpg`、`game-art/approved/refs/battle-write-ui-ref-portrait.jpg`  
資產清單來源：`game-art/preview/battle-write-ui-asset-list.md`

書寫面板已接 **write-panel-frame**（外框，中心透明）＋ **write-panel-fill**（撕邊羊皮紙底）。  
米字格仍由 app 畫；示範字牌用 char-card-parchment（字由 app 畫）。其餘 HUD／掣可用 CSS placeholder，把 PNG drop 入即可。

版面：**戰鬥／書寫約 50/50**（用戶確認；唔跟 OT 草稿 35/65）。  
中文標籤由 app 疊字（書面繁中）：「請照此字書寫：」「再寫一次」「攻擊」「返回」——**唔好 bake 入圖**。

## 預期檔名（本目錄）

### A. 書寫面板皮（P0）
| 檔名 | 說明 |
|---|---|
| `write-panel-frame.png` | **P0 已接** 木石框＋藤蔓／水晶；中心透明；prefer `@4x` 來源 |
| `write-panel-fill.png` | **P0 已接** 撕邊羊皮紙底（喺 frame 下） |
| `write-panel-9slice.png` | （舊名／可選）已由 frame 取代 |
| `write-panel-corner-crystal-l.png` | （可選；已 bake 入 frame） |
| `write-panel-corner-crystal-r.png` | （可選；已 bake 入 frame） |
| `write-panel-vine.png` | （可選；已 bake 入 frame） |

### B. 米字格＋示範字框（P0）
| 檔名 | 說明 |
|---|---|
| `mi-grid.png` | 近白底＋紅虛線米字格；無字、無描紅 |
| `char-card-parchment.png` | **P0 已接** 示範字撕邊羊皮紙底（prefer `@4x`）；字由 app 畫 |
| `char-card-frame.png` | （舊／可選）小木牌框；已由 parchment 取代 |

### C. 底欄掣（P0）— **已接** write-btn-tray + btn-erase + btn-attack
| 檔名 | 說明 |
|---|---|
| `write-btn-tray.png` | **P0 已接** 底欄金屬／石托盤（prefer `@4x`）；兩掣坐入凹槽 |
| `btn-erase.png` | **P0 已接** 金色「再寫一次」掣（canonical；alias `btn-write-again.png`） |
| `btn-write-again.png` | （alias → erase）兼容舊 CSS／測試 |
| `btn-attack.png` | **P0 已接** 紅色「攻擊」掣（prefer `@4x`） |
| `btn-write-again-pressed.png` | 按下態（可選） |
| `btn-attack-pressed.png` | 按下態（可選） |
| `icon-rewrite.png` | 循環箭嘴（可選；已 bake 入 erase） |
| `icon-swords.png` | 交叉劍（可選；已 bake 入 attack） |

Full-bleed 舞台 BG 喺 `.mode.battle.battle-fullbleed`；寫字框 `background` 透明，木框＋羊皮紙浮喺山景上（唔再實心棕板）。

### D. 戰鬥 HUD（P0）
| 檔名 | 說明 |
|---|---|
| `heart-full.png` / `heart-empty.png` | 心心（唔顯示「HP」字） |
| `hp-bar-frame.png` | 華麗長血條外框（劍／盾 OK） |
| `hp-bar-fill.png` | 血條填色 |
| `btn-back.png` | 返回小掣 |
| `btn-speaker.png` | 音量（右下） |

## art:final 同步名（可選）

若走 `npm run art:final`，`gameAssets.ts` 會把 `source: ui/<file>` 複製成 `public/game-art/final/ui-<kebab>.png`。  
**Chrome CSS 直接讀本目錄扁平檔名**（上表）；兩條路徑擇一交稿即可，或兩邊各放一份。

## 唔好 bake
- 「請照此字書寫」「再寫一次」「攻擊」「返回」「HP」
- 示範字（如「秋」）→ app 字庫
- 關卡場景／怪／精靈穿過格內
