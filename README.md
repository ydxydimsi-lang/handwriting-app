# 小手寫字大冒險 (Chinese handwriting trainer)

Vite + React + TypeScript. UI 全部繁體中文。

- `npm install`
- `npm run dev -- --host` — 開發伺服器
- `npm test` — 全部測試 (Node, tsx)：評分引擎 + 原有規則 + 進度系統 + 存檔 + 香港筆順覆蓋 + 逐筆診斷
- `npm run typecheck` / `npm run build`
- `node scripts/screenshots.mjs` — 原有 headless 截圖 (需要 dev server 同 Chrome)
- `npm run screenshots:progression` — 進度系統截圖 (先 `npm run build && npx vite preview --port 4173`)，輸出 `screenshots/progression-*.png`

## 遊戲進度 (規格：`/workspace/game-design/progression-spec.md`)
- **開局三選一**主角精靈：水水獺 / 雷雷雀 / 葉葉兔 (先撳揀，再撳確認)。每隻三個階段。
- **地下城**：六關，每關 = 3 層小怪 + 1 層 boss (戴皇冠)。小怪 HP 40 (`MINION_HP`)，boss 沿用原本每關怪獸名同 HP (60–130)。打低三隻小怪先到 boss。
- **通關次數 (進度)**：打完成關 (3 小怪 + boss) = 通關 1 次，重玩舊關照計；小怪本身唔加進度。永不扣減。加落「出戰中」嘅精靈 (每隻精靈各自計)。內部用整數「四分一」(`quarters`) 儲存：1 次通關 = 4。
- **進化**：通關 4 次第一次、8 次第二次。進化畫面**只會**喺地下城關卡結果畫面 (打低 boss) 出現，戰鬥中途 / 練習都唔會。
- **印寫練習進度**：一組 = 5 個唔同嘅字寫得好 / 不錯 (同一組重複寫同一個字只計一次)，完成一組 = +¼ 次通關，每日最多 ½ (2 組，本機日期；時鐘調返轉頭唔會重設)。跨過門檻嘅話，進化留待下一次關卡結果畫面。
- **顯示**：頂部 4 格 (每格 = 1 次通關，練習以四分一填，好似 pizza) + 家長睇得明嘅「再通關 2 次就進化」；唔顯示小數。
- **金幣**：只由 boss 掉落 L1 10、L2 15、L3 20、L4 25、L5 30、L6 35 (重玩照掉)；寫得差永不扣。
- **商店**：新精靈 🪙100、精靈裝飾 (帽 / 頸巾 / 眼鏡…) 🪙30、攻擊特效 🪙50。買嘢要撳兩下 (買 → 確定) 防誤觸。
- **存檔**：localStorage key `hw-adventure-save`，有 `version` (而家 v2)。v1 經驗值存檔自動轉換：通關次數 = floor(xp / 6)，已睇過嘅進化唔會再彈。壞檔 / 缺欄位 / 舊版本 / 儲存空間用唔到都唔會死機 (見 `src/saveData.ts`)。

### 不可改嘅原有規則 (有測試 `tests/rules.test.ts` 守住)
- 扣血：寫得好 -30、一般 -14、差少少 0 (唔扣血、唔跳題)；每次攻擊後自動清格 (1100ms)。
- 評語只可正面簡短 (`src/feedback.ts`)；小朋友畫面唔顯示分數、px、筆數、公式 (通關次數 / 金幣數字可以顯示，唔顯示小數)。HP 只用血條，冇數字。
- 評分引擎、門檻、寬鬆度不變；**難度 / OT 檢查唔改評級**（唔再有「OT 改判斷」例外）。
  - 2026-10 經用戶批准嘅例外：評分加咗誤觸過濾 + 斷筆 / 連筆處理 (門檻、寬鬆度不變)；標準筆畫改跟香港筆順；「遊」改列 13 劃 (香港「辶」4 筆)。詳見下面「香港筆順、逐筆診斷、評分穩健性」。
  - **字庫（OT 2026-10-12 定稿）**：六關 = T1–T6（28/28/41/41/36/45）；原有 115 項全保留 + 第一學習階段新增。每場戰鬥洗牌；boss 只抽 `TIER_BOSS_POOLS`（較難半邊）。魚→T5；飛／鳥／龜→T6（唔放 T3）。Beery：右斜線＝`shape:backslash`＼、左斜線＝`shape:slash`／（唔翻轉幾何）。來源：`/workspace/game-design/character-curriculum.*`（唯讀）。`tests/rules.test.ts` 鎖項數同分級。

## 更換美術圖 (最終透明底圖)
所有圖片路徑只喺 **`src/gameAssets.ts`** (`ART_FILES`) 定義，其他組件只用 key。
1. `npm run art:list` 列出全部檔名：精靈 / 怪獸靜態圖 (`otter-1.png`、`l3-boss.png`)、待機動畫 (`otter-1-idle.png` ← 由 `starters/water-otter/otter-s1-idle-sheet.png` 自動砌)、UI (`ui-coin.png` ← `ui/coin@4x.png` 等)、裝飾 / 特效 / 背景 (未交)。
2. 設計師將圖放入 `/workspace/game-art/final/` (結構同 `final/MANIFEST.md`)。
3. `npm run art:final` (`scripts/sync-final-art.ts` + `scripts/build-final-art.py`)：
   - 複製靜態圖 + UI 素材去 `public/game-art/final/`；
   - 由 native idle sheet + native 靜態圖砌出同 app 正方形圖**像素對齊**嘅待機動畫 sheet (`<名>-idle.png`，4 格橫排，每格每邊留 8px 透明位畀超出框嘅動作，例如雷雷神鳥飛高)；
   - 讀 `anchors.json` → `src/generated/finalArt.ts` (`FINAL_ANCHORS` 錨點 + `FINAL_IDLE` 動畫資料，包括每格頭部上下移，裝飾會跟住郁)；
   - 核對 `MANIFEST.md` 每個檔案存在 + 尺寸、`ui/manifest.json` 嘅 frames / 9-slice 同 app 設定 (`UI_ART`) 一致，列出未交 / 唔啱 / 多出嘅檔案。
4. `.env` 寫 `VITE_ART_SET=final` (已設定)，再 `npm run build`。
- 載入次序：final 圖 → placeholder 圖 → emoji。未交嘅圖會自動用 placeholder / emoji，唔會空白。
- 待機動畫：精靈 / 怪獸 4 格 × 180ms (`src/SpriteSheet.tsx`，CSS steps)；`prefers-reduced-motion` → 停喺第 1 格；sheet 載入失敗 → 靜態圖 → placeholder → emoji。關卡進度細 icon 唔郁 (`still`)。
- UI 素材 (只限 final)：金幣 icon (狀態列 / 商店)、金幣轉動 6 格 × 100ms (打贏 boss 嘅金幣獎勵)、星星 icon + 9-slice 進度條 (進化格仔：每格一條 bar，按四分一填；CSS `border-image`，`src/UiArt.tsx`)。placeholder 模式用返 🪙 / 圓形格仔。
- 而家嘅 placeholder (`public/game-art/placeholder/`) 係由 `/workspace/game-art/approved/*.jpg` 自動切出嚟 (白底轉透明)：`npm run art:placeholder`。裝飾、特效、背景暫時用 emoji / CSS 漸變。

## 精靈裝飾位置 (錨點)
所有設定喺 **`src/decorAnchors.ts`**：
- 錨點類型：`headTop` (頭頂最高點)、`skullTop` (真正頭殼頂，有鬃毛 / 冠 / 花冠先有)、`eyes` (眼睛中間)、`neck` (頸 / 下巴下)、`headSide` (耳仔 / 頭側)。
  - `x`, `y`：% (0–100)，以**正方形精靈框**計。`scale`：裝飾闊度 = 框闊 × scale。`rotate`：度數，正數 = 順時針。`scaleX`：橫向壓扁 (3/4 側面)。
- **final 圖**：位置嚟自設計師嘅 `/workspace/game-art/final/anchors.json` (改完再 `npm run art:final`)；大細 / 角度 / 微調喺 `FINAL_TUNING`；唔寫 scale 就自動計：帽框闊 = 頭闊 (`headWidth`) × 1.0、眼鏡闊 = 眼距 × 2、頸巾框闊 = 頸闊 × 1.314 (按設計師 `shop/deco-anchors.json` 嘅比例：帽簷 0.85 × 頭闊、頸巾卷 1.15 × 頸闊)。設 `null` = 呢個階段冇呢個部位。
- **placeholder 圖**：`PLACEHOLDER_ANCHORS` (舊數值)。用邊套跟 `VITE_ART_SET`。
- `DECOR_PLACEMENT[裝飾 id]`：`anchor` + `fallback` (首選錨點冇就順序試；`[]` = 收埋)，`pivot` = 裝飾自己邊一點對準錨點 (帽 = 帽底)，`offset` = 每件微調。
  - 帽 → `skullTop` (後備 `headTop`)；眼鏡 → `eyes`；頸巾 → `neck` (冇頸就收埋)；鈴鐺 → `neck` (冇頸改掛 `headSide`)；蝴蝶結 → `headSide`。
- `STAGE_OVERRIDES['<精靈>-<階段>']`：個別處理，可以用裝飾 id 或者 `hat` (全部帽)，有 `dx/dy/scale/rotate`、`layer: 'behind'` (畫喺精靈後面)、`hide`。
- 設計師備註點處理：
  - 雷雷雀第 1 階段冇頸 → `neck: null`：頸巾收埋 (商店顯示「呢個樣仲戴唔到，進化之後就見到喇！」)，鈴鐺改掛頭側。
  - 閃電鷹 / 雷霆神鳥 (第 2 / 3 階段) 只見一隻眼 → 眼鏡細啲、`scaleX 0.75` 壓扁、向鳥嘴方向移少少，好似 3/4 側面戴眼鏡。
  - 花花兔 (第 2 階段) 頭頂有朵花 → 帽向左移 + 側 14°，唔遮晒朵花；森林兔王 (第 3 階段) 有花冠 → 帽畫喺精靈後面 (花冠喺前)，升高 + 放大少少露出帽頂。
  - 海神獺 / 閃電鷹 / 雷霆神鳥 / 森林兔王有 `skullTop` → 帽戴喺頭殼頂，唔會浮喺鬃毛 / 冠頂。
  - 幼頸階段鈴鐺放大 (`STAGE_OVERRIDES`)。
- 檢查：`npm run dev` 後開 `/decor-sheet.html` (加 `?only=scarf-red` 只睇一件)，即時睇 3 精靈 × 3 階段 × 6 裝飾、錨點位置 (紅 = 頭頂、橙 = 頭殼頂、藍 = 眼、綠 = 頸、紫 = 頭側) 同每格用咗邊個錨點。`npm run decor:sheet` 輸出 `screenshots/decor-anchors-sheet.png` (要開住 dev server，預設 port 5173，可以傳 URL)。
- `npm test` 會檢查兩套錨點：每隻精靈每個階段都有 headTop / eyes / headSide、neck (除咗標明冇頸)、數值 / 次序合理、final 位置 = anchors.json、每件裝飾都對應有效錨點 / fallback、33 個待機動畫資料齊。
- 裝飾圖仲未交 (emoji；頸巾用自繪 placeholder)。設計師交咗 `deco-<id>.png` 後可能要再調 `pivot` / `scale`。

## 香港筆順、逐筆診斷、評分穩健性 (2026-10)

詳細分析：`/workspace/game-design/scoring-review.md`。

- **香港筆順覆蓋**：`src/data/hkStrokeOrder.json` (每個字一條：自動比對結果 `auto`、香港次序 `order`、要反轉方向嘅筆 `reverse`、字形來源 `glyph`、OT 核實狀態 `status`)，由 `src/hkStrokeOrder.ts` 嘅 `applyHkOverride` 喺 `strokeData.ts` 載入字形後套用 → **筆順示範動畫同評分標準用同一份香港次序**。
  - 已覆蓋 16 字：學 贏 葉 藍 藥 貓 快 動 童 龜 體 (次序)、飯 聽 (運筆方向)、花 警 遊 (香港字形，改用 AnimCJK 繁體字形，授權見 `src/data/ANIMCJK-LICENSE.md`，Arphic Public License)。
  - 只記錄筆畫次序事實；**冇複製教育局 (EDB) 嘅圖形或動畫**。內部比對用嘅 EDB 檔案 (`/workspace/tmp/scoring-experiments/edb-cache/`) 唔可以放入 project / 再分發 (測試會檢查)。
- **OT 核實工具** (開發用)：`npm run dev` → `http://localhost:5173/hk-stroke-check.html`。逐字播放香港筆順、編號圖、對照 EDB 字詞表 (新分頁)，可撳筆重新排次序 / 反轉方向，標記「已確認 / 有疑問」→「匯出」新嘅 `hkStrokeOrder.json` 交開發者覆蓋原檔。`npm run test:hk-strict` = 要求全部字已確認。
- **逐筆診斷** (`src/diagnostics.ts`)：筆順 (inversion / MAE / 邊幾筆)、反方向、漏筆、多筆、斷筆、連筆、誤觸。**只寫入記錄** (`src/diagnosticsLog.ts`，localStorage key `hw-diagnostics-log-v1`，最多 300 條) 畀將來家長 / 老師頁；小朋友畫面同 good/okay/poor 唔受診斷影響。
- **評分穩健性** (`src/scoring.ts`，會改 tier，已獲批准)：極短而且離開字嘅誤觸點 (移除後配對更好先移除) 唔再拉闊字框；一筆分幾段寫 (斷筆) 會合併比對；一筆寫晒幾筆 (連筆) 會串連比對 (輕微扣分)。錯字 / 亂畫仍然 poor (`tests/scoring.test.ts` 第 8 組)。

## 第 1 輪測試修正 (2026-10-05)
- **攻擊 / 檢查防 double-tap**：`src/attackGate.ts` 同步鎖；同一份筆跡只會評一次，打中只前進一題。轉題 / 轉關 / 離開畫面會取消舊嘅自動清格 timer，唔會喺新一題觸發。
- **評分同自動清格期間鎖住寫字格** (`.board-lock.locked`)：唔會寫咗一半俾自動清格清走。打中後題號即刻存檔，轉 tab 返嚟都係同一個字。
- **練習每日上限唔受調時鐘影響**：`practiceDay()` 用「單調計數日」(見過最新嘅日期，永遠唔會改細)。調返轉頭仍然當係嗰日；調前再調返轉頭都唔會多攞。代價係如果部機曾經調去好遠嘅將來，要等真實日期追返先再有練習進度 (通關進度唔受影響)。
- 練習畫面加咗「今日」2 格 (每日上限 ½)；同一組重寫已計嘅字會提示「呢個字今組已經計咗」。
- **窄畫面**：入戰鬥 / 練習 / 轉題時自動將寫字格同攻擊 (寫好喇) 掣捲入畫面 (`src/keepInView.ts`)；手機戰鬥嘅目標字改成橫排細格。
- 真瀏覽器回歸測試：`npm run build && npx vite preview --port 4173 &`，然後 `npm run test:browser`。

## OT 書寫檢查 + 難度 (2026-10-05；2026-10-12；**2026-10-22 戰鬥難度修訂**)
- 五項檢查 (`src/otChecks.ts`，純函數)：筆畫數目、筆順、運筆方向、部件距離、寫喺格仔中間。結果照計照記錄畀大人睇。
- **輔助**：普通保留描紅／筆順示範；困難隱藏（`assistanceForDifficulty` → Practice／HandwritingBoard）。
- **練習模式**：難度／OT **唔改** `good`／`okay`／`poor`（2026-10-12）；OT 唔過最多一句提示。
- **戰鬥／地下城**（amendment 2026-10-22）：普通難度下漏筆／加筆／部件太遠 → 最多「一般」（含 SCORING_VERSION 2 `MISSING_COVERAGE` force-poor 封頂）；困難可以由這三項去到「差」。方向／筆順／偏格仍只提示。接線：`mode: 'battle'` → `applyDifficulty`（`src/judge.ts` + `src/childJudge.ts`）。
- **寫喺格仔中間 (`offCentre`)**：永遠只係大人可開嘅提示（`judge.ts` advisory）。開咗都唔會改 good/okay/poor 或距離分數；字形評分本身已用 `normalizeStrokes` 置中，寫偏 / 出界只要字形啱都照收。
- **部件距離提示型** (`spacingAdvisory`)：評級完全唔變，只出提示 + 記錄。
- 小朋友只見一句正面廣東話提示 (例如「試下由上向下寫」)，冇數字；**難度永遠唔顯示畀小朋友** (`tests/otDifficulty.test.ts` 守住)。
- 預設開關按「寫啱都被判唔過」比率 (任何模型 > 5% = 預設關，結果見 `/workspace/game-design/ot-fp-results.md`)：運筆方向 開、部件距離 開、筆順 關、筆畫數目 關、寫喺中間 關。
- 每個小朋友設定：localStorage `hw-child-settings:<childId>` = `{difficulty, enabledChecks?, updatedAt, updatedByRole}` (唔放 SaveData)；`enabledChecks` 只記大人改過嘅項目。`childId` 第一次開 app 產生 (`hw-child-id`；randomUUID → getRandomValues → Math.random)。儲存經 `ChildSettingsAdapter` (將來雲端同步實作同一介面)。
- 大人設定頁 `src/adult/AdultSettings.tsx`：喺遊戲底部「🔒 大人專用」掣長撳 3 秒 (`src/adult/longPress.ts`) 先打開；蓋喺遊戲上面，返回後戰鬥進度照舊。

## 第 5 輪測試修正 (2026-10-05，`/workspace/game-design/test-report-5.md`)
- 大人閘 (`src/adult/longPress.ts` `createGuardedLongPress` + `AdultGate.tsx`)：撳住期間手指移動 > 10px / 離開個掣、第二隻手指掂到畫面任何位置、接觸面積 > 40px (手掌，PointerEvent width/height) → 即刻取消，要放手再撳。
- 紀錄頁 (`src/adult/Records.tsx` + `recordsView.ts`)：IndexedDB 用唔到時顯示「只會暫時保留」提示；每頁 50 條「載入更多」(冇 100 條上限)；時間 / 篩選日子一律香港時間 (Asia/Hong_Kong)。
- 小朋友回饋只得一句 (`feedbackSentence`)，例如「打中了！試下由左向右寫」。
- 部件距離提示型檢查 (`otChecks.ts` `spacingAdvisory` / `applyAdvisory`)：評級完全唔變，只出提示 + 記錄喺 `RecordOtResult.advisory`。
- 紀錄同評分分開 (`src/records/recordGuard.ts` `safeRecord`)；轉咗題唔寫舊題紀錄 (`itemKey` / `isSameAttempt`)。測試：`tests/round5.test.ts`。

## 檔案
- `src/characters.ts` — T1–T6 字庫 + `TIER_BOSS_POOLS`（OT 2026-10-12 curriculum）
- `src/levels.ts` — 六關設定、boss、小怪、HP、傷害
- `src/battleRules.ts` — 扣血 / 轉題 / 自動清格規則 (純函數)
- `src/progression.ts` — 通關進度、進化、練習進度、金幣、地下城、商店目錄同買賣 (純函數)
- `src/EvolutionMeter.tsx` — 4 格進化進度
- `src/saveData.ts` — 本機存檔 (版本、修補、migration)
- `src/gameAssets.ts` — 美術清單 (唯一寫圖片路徑嘅地方)；`src/GameImage.tsx` — 圖片 + 後備
- `src/decorAnchors.ts` — 裝飾錨點設定；`src/generated/finalArt.ts` — art:final 產生嘅錨點 / 待機動畫資料；`src/SpriteSheet.tsx` / `src/UiArt.tsx` — sprite sheet 動畫、金幣 / 星星 / 9-slice 進度條；`decor-sheet.html` + `src/dev/` — 開發用比較圖
- `src/StarterSelect.tsx` / `src/Shop.tsx` / `src/StatusBar.tsx` / `src/SpiritAvatar.tsx` / `src/EvolutionOverlay.tsx`
- `src/charGuide.ts` — 圖畫 + 意思
- `src/shapes.ts` — Level 1 圖形 / 部分 Level 2 筆畫路徑
- `src/strokeData.ts` — hanzi-writer-data 載入 (CDN) + 套用香港筆順
- `src/hkStrokeOrder.ts` + `src/data/hkStrokeOrder.json` — 香港筆順覆蓋 + OT 核實紀錄；`src/data/animcjkZhHant.json` — 花 / 警 / 遊 香港字形 (AnimCJK)
- `src/diagnostics.ts` — 逐筆診斷 (唔影響 tier)；`src/diagnosticsLog.ts` — 診斷記錄 (localStorage)
- `hk-stroke-check.html` + `src/dev/HkStrokeCheck.tsx` — OT 香港筆順核實工具 (開發用)
- `src/scoring.ts` — 評分引擎
- `src/HandwritingBoard.tsx` — 米字格手寫板 (描紅、筆順示範)
- `src/PracticeMode.tsx` — 印寫練習 (評分 / 評語 / 自動清格冇改；加咗練習進度)
- `src/BattleMode.tsx` — 怪獸大戰 (抄寫) + 地下城
- `src/TargetGlyph.tsx` — 大字 / 圖形顯示
- `src/feedback.ts` — 回饋句子
- `src/otChecks.ts` / `src/judge.ts` / `src/childJudge.ts` / `src/childSettings.ts` — OT 檢查、完整判斷、每個小朋友設定；`src/adult/` — 大人閘 + 大人設定頁
- `tests/scoring.test.ts` — 評分測試；`tests/rules.test.ts` — 原有規則；`tests/progression.test.ts` — 通關進度 / 進化 / 練習進度 / 金幣 / 商店；`tests/saveData.test.ts` — 存檔；`tests/decorAnchors.test.ts` — 裝飾錨點；`tests/hkStrokeOrder.test.ts` — 香港筆順覆蓋；`tests/diagnostics.test.ts` — 逐筆診斷 + 記錄；`tests/otDifficulty.test.ts` — OT 檢查 / 難度 / 小朋友設定 / 大人閘
