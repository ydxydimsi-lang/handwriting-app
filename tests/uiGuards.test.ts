// 第 1 輪測試報告 #1 / #6：攻擊閘 (防 double-tap、舊 timer) + 窄畫面保持寫字格喺畫面
import assert from 'node:assert/strict';
import { test, section, summary } from './harness.ts';
import { createAttackGate } from '../src/attackGate.ts';
import { calcBoardSize, calcBoardSizeForLayout, isTablet, loadBattleLayout, loadWriteHandedness, NARROW_MAX_WIDTH, planScroll, resolveBattleLayout, saveBattleLayout, saveWriteHandedness } from '../src/keepInView.ts';
import { AUTO_CLEAR_DELAY_MS, clearPlan, resolveAttack } from '../src/battleRules.ts';
import { orientArtKey } from '../src/gameAssets.ts';
import { readFileSync } from 'node:fs';

section('攻擊閘 (attackGate)');
test('double-tap：第二下 begin 回傳 null，只會評一次', () => {
  const g = createAttackGate();
  const a = g.begin();
  assert.notEqual(a, null);
  assert.equal(g.begin(), null);
  assert.equal(g.busy, true);
});
test('end 只接受目前嘅 token', () => {
  const g = createAttackGate();
  const a = g.begin()!;
  g.end(a + 99);
  assert.equal(g.busy, true);
  g.end(a);
  assert.equal(g.busy, false);
  assert.notEqual(g.begin(), null);
});
test('轉題 cancel 之後，舊 token (舊 timer) 唔可以影響新一次攻擊', () => {
  const g = createAttackGate();
  const old = g.begin()!;
  g.cancel(); // 轉題 / 轉關 / 離開
  assert.equal(g.isCurrent(old), false);
  const fresh = g.begin()!;
  assert.notEqual(fresh, old);
  g.end(old); // 舊 timer 觸發
  assert.equal(g.isCurrent(fresh), true);
  assert.equal(g.busy, true);
});
test('模擬兩下同時撳攻擊：題號只會 +1', () => {
  // 同 BattleMode.attack 一樣嘅流程：begin → (await 評分) → timer 入面前進一題
  const g = createAttackGate();
  let qIdx = 0;
  const timers: Array<() => void> = [];
  const attack = () => {
    if (g.busy) return;
    const t = g.begin();
    if (t === null) return;
    const out = resolveAttack(100, 'good');
    timers.push(() => {
      if (!g.isCurrent(t)) return;
      if (out.advanceItem) qIdx = qIdx + 1;
      g.end(t);
    });
  };
  attack();
  attack(); // 同一 frame 第二下
  timers.forEach((f) => f());
  assert.equal(timers.length, 1);
  assert.equal(qIdx, 1);
});
test('寫得未好 (poor) 重複幾多次都唔會前進', () => {
  const g = createAttackGate();
  let qIdx = 0;
  for (let i = 0; i < 20; i++) {
    const t = g.begin()!;
    const out = resolveAttack(100, 'poor');
    if (out.advanceItem) qIdx++;
    g.end(t);
  }
  assert.equal(qIdx, 0);
});


section('窄畫面：寫字格跟可視區縮放 (calcBoardSize)');
test('闊螢幕：直版堆疊約 50/50，board 跟寫半區高度（上限 BOARD_MAX_WIDE）', () => {
  // 直版 50/50：扣頂欄＋寫半區 chrome，避免米字格被 overflow 裁頂／底
  assert.equal(calcBoardSize(1200, 900), 290);
  const short = calcBoardSize(1200, 800);
  assert.ok(short <= 290 && short >= 200, `got ${short}`);
});
test('平板直向 768×1024：layout-ot-plaque-c-fix2 目標 ≥320，落入 62% 洞', () => {
  const s = calcBoardSize(768, 1024);
  assert.ok(s >= 320 && s <= 380, `got ${s}`);
  const writeHalf = Math.round((1024 - 44) * 0.62);
  // writeChrome = framePadY(22%) + 154（tray＋mid 唇；貼 floor ≥320）
  const holeH = writeHalf - Math.round(writeHalf * 0.22) - 154;
  assert.equal(s, holeH);
  assert.ok(s <= holeH, `height overflow: ${s} > ${holeH}`);
});
test('平板直向 820×1180：格完整入洞 ≥320', () => {
  const s = calcBoardSize(820, 1180);
  assert.ok(s >= 320 && s <= 380, `got ${s}`);
  const writeHalf = Math.round((1180 - 44) * 0.62);
  const holeH = writeHalf - Math.round(writeHalf * 0.22) - 154;
  assert.ok(s <= holeH, `height overflow: ${s} > ${holeH}`);
  assert.ok(s <= 380, `BOARD_MAX: ${s}`);
});
test('平板橫向 1024×768：高度限制仍留寫字＋攻擊', () => {
  const s = calcBoardSize(1024, 768);
  assert.ok(s >= 200 && s <= 420, `got ${s}`);
  assert.ok(s <= 768 - 160, `too tall: ${s}`);
});
test('320×568：格仔縮到矮機可視區內（≥160、≤寬度）', () => {
  const s = calcBoardSize(320, 568);
  assert.ok(s >= 160 && s <= 288, `got ${s}`);
  assert.ok(s <= 568 - 340, `too tall for chrome: ${s}`);
});
test('390×844：layout-ot-plaque-c-fix2 米字格 ≥275，writeFits', () => {
  const s = calcBoardSize(390, 844);
  assert.ok(s >= 275 && s <= 300, `got ${s}`);
  assert.ok(s + 36 + 64 <= 390, `width overflow: ${s}`);
  const usable = 844 - 44;
  const writeHalf = Math.round(usable * 0.62);
  const framePadY = Math.round(writeHalf * 0.16);
  const writeBudget = writeHalf - framePadY - 135;
  assert.ok(s <= writeBudget, `height overflow: ${s} > ${writeBudget}`);
});
test('393×852：layout-ot-plaque-c-fix2 ≥280 且 write ≥ board', () => {
  const s = calcBoardSize(393, 852);
  assert.ok(s >= 280 && s <= 300, `board must be ≥280, got ${s}`);
  assert.ok(s + 36 + 64 <= 393, `width overflow: ${s}`);
  const usable = 852 - 44;
  const writeHalf = Math.round(usable * 0.62);
  const framePadY = Math.round(writeHalf * 0.16);
  const writeBudget = writeHalf - framePadY - 141;
  assert.ok(s <= writeBudget, `height overflow: ${s} > ${writeBudget}`);
  assert.ok(writeBudget >= 280, `write-row budget must be ≥280, got ${writeBudget}`);
});
test('844×390 橫放：左右分欄近滿高，board ≥280', () => {
  const s = calcBoardSize(844, 390);
  assert.ok(s >= 280 && s <= 380, `got ${s}`);
});

section('窄畫面：寫字格 + 掣保持喺畫面 (planScroll)');
test('已經睇得晒 → 唔郁', () => {
  assert.equal(planScroll(100, 600, 800, 0), null);
});
test('掣喺畫面下面 → 碌到掣底剛好見到', () => {
  assert.equal(planScroll(500, 1000, 700, 0), 1000 + 8 - 700);
});
test('格頂喺畫面上面 → 碌返上去', () => {
  assert.equal(planScroll(-120, 400, 700, 300), 300 - 128);
});
test('成段高過畫面 → 對齊寫字格頂', () => {
  assert.equal(planScroll(400, 1400, 700, 0), 392);
});
test('唔會碌去負數', () => {
  assert.equal(planScroll(-50, 300, 700, 10), 0);
});

section('差少少之後即刻清格 (測試報告 r3 第 2 項)');
test('clearPlan：poor 即刻清、打中照舊延遲 1100ms', () => {
  assert.deepEqual(clearPlan('poor'), { clearNow: true, delayMs: 0 });
  assert.deepEqual(clearPlan('okay'), { clearNow: false, delayMs: AUTO_CLEAR_DELAY_MS });
  assert.deepEqual(clearPlan('good'), { clearNow: false, delayMs: AUTO_CLEAR_DELAY_MS });
});
test('模擬：差少少之後 0.5 秒開始寫嘅新筆畫唔會俾清走，下一次攻擊評到', () => {
  // 模擬 BattleMode / PracticeMode 嘅流程：假時鐘 + 假格仔
  let now = 0;
  const timers: Array<{ at: number; fn: () => void }> = [];
  const board: string[] = [];
  const g = createAttackGate();
  const scored: string[][] = [];
  const attack = (tier: 'poor' | 'good') => {
    const t = g.begin();
    if (t === null) return;
    scored.push([...board]);
    const plan = clearPlan(tier);
    const finish = () => {
      if (!g.isCurrent(t)) return;
      board.length = 0;
      g.end(t);
    };
    if (plan.clearNow) finish();
    else timers.push({ at: now + plan.delayMs, fn: finish });
  };
  const advance = (ms: number) => {
    now += ms;
    timers.filter((x) => x.at <= now).forEach((x) => x.fn());
  };
  board.push('wrong-1', 'wrong-2');
  attack('poor');
  advance(500);
  board.push('new-1'); // 差少少之後 0.5 秒開始寫
  advance(700); // 已經過咗原本 1.1 秒清格時間
  board.push('new-2');
  assert.deepEqual(board, ['new-1', 'new-2']);
  attack('good');
  assert.deepEqual(scored[1], ['new-1', 'new-2']);
});


section('平板橫直切換 (orient layout)');
test('isTablet：Node／無 window 時回 false（真正闊度喺瀏覽器量）', () => {
  assert.equal(isTablet(), false);
  assert.ok(NARROW_MAX_WIDTH === 899);
});
test('resolveBattleLayout：冒險島只做橫版', () => {
  assert.equal(resolveBattleLayout(1024, 768, 'portrait'), 'landscape');
  assert.equal(resolveBattleLayout(1180, 820, 'portrait'), 'landscape');
  assert.equal(resolveBattleLayout(1024, 768, 'landscape'), 'landscape');
  assert.equal(resolveBattleLayout(1024, 1366, 'portrait'), 'landscape');
  assert.equal(resolveBattleLayout(390, 844, 'landscape'), 'landscape');
  assert.equal(resolveBattleLayout(768, 1024, 'portrait'), 'landscape');
});
test('calcBoardSizeForLayout：平板橫版側欄滿高可大過直版堆疊，手機不變', () => {
  const portrait = calcBoardSizeForLayout(1024, 768, 'portrait');
  const landscape = calcBoardSizeForLayout(1024, 768, 'landscape');
  // layout-ot-plaque-c-fix2：橫版硬頂 320、目標 ≥320；四邊紅清 mid 唇
  assert.equal(portrait, 217);
  assert.ok(landscape >= portrait, `landscape ${landscape} vs portrait ${portrait}`);
  assert.ok(landscape >= 320 && landscape <= 320, `got ${landscape}`);
  const panelH = 768 - 52;
  const framePadY = Math.round(panelH * 0.24);
  const actionReserve = 72;
  assert.ok(landscape + framePadY + 64 + 18 + actionReserve + 20 <= panelH,
    `landscape chrome overflow: board ${landscape} + chrome > panel ${panelH}`);
  // 手機闊度：橫直偏好唔影響（仍用手機公式）
  assert.equal(calcBoardSizeForLayout(390, 844, 'landscape'), calcBoardSize(390, 844));
});
test('load/saveBattleLayout：session 偏好預設 landscape；可切 portrait', () => {
  const store: Record<string, string> = {};
  const g = globalThis as { sessionStorage?: Storage };
  const prev = g.sessionStorage;
  g.sessionStorage = {
    getItem: (k: string) => (k in store ? store[k] : null),
    setItem: (k: string, v: string) => { store[k] = v; },
    removeItem: (k: string) => { delete store[k]; },
    clear: () => { for (const k of Object.keys(store)) delete store[k]; },
    key: () => null,
    length: 0,
  };
  assert.equal(loadBattleLayout(), 'landscape');
  saveBattleLayout('portrait');
  assert.equal(loadBattleLayout(), 'portrait');
  saveBattleLayout('landscape');
  assert.equal(loadBattleLayout(), 'landscape');
  if (prev === undefined) delete g.sessionStorage;
  else g.sessionStorage = prev;
});


test('OrientToggle：靜止態用 activeLayout 對應 *-pressed 資產（常駐狀態指示）', () => {
  assert.equal(orientArtKey('portrait-pressed'), 'ui:orient-portrait-pressed');
  assert.equal(orientArtKey('landscape-pressed'), 'ui:orient-landscape-pressed');
  const src = readFileSync(new URL('../src/UiArt.tsx', import.meta.url), 'utf8');
  assert.match(src, /\$\{layout\}-pressed/);
  assert.match(src, /轉橫向/);
  assert.match(src, /轉直向/);
  assert.match(src, /全螢幕/);
  assert.match(src, /退出全螢幕/);
  assert.doesNotMatch(src, /onPointerDown/);
});

test('write-btn-tray：托盤背景＋tray-slot 凹槽掣；landscape＝左戰鬥／右書寫', () => {
  const battle = readFileSync(new URL('../src/BattleScreen.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  assert.match(battle, /action-row write-btn-tray/);
  assert.match(battle, /tray-slot tray-slot-erase/);
  assert.match(battle, /tray-slot tray-slot-attack/);
  assert.match(battle, /battle-hud-tray/);
  /* beauty parchment-tray：掣縮細＋下移；兩掣組仍置中 */
  assert.match(css, /--tray-slot-top:\s*28%/);
  assert.match(css, /--tray-slot-height:\s*43\.3%/);
  assert.match(css, /--tray-slot-erase-left:\s*13\.25%/);
  assert.match(css, /--tray-slot-attack-left:\s*51\.25%/);
  assert.match(css, /--tray-slot-erase-width:\s*35\.5%/);
  assert.match(css, /--tray-slot-attack-width:\s*35\.5%/);
  assert.doesNotMatch(css, /--tray-slot-width:\s*/);
  assert.match(css, /aspect-ratio:\s*960\s*\/\s*298/);
  assert.match(css, /\.battle-layout\.dungeon-split\.layout-landscape\s*\{[\s\S]*?flex-direction:\s*row/);
  assert.match(css, /layout-landscape \.dungeon-top/);
  assert.match(css, /layout-landscape \.dungeon-bottom\.writing-frame/);
});


test('layout-ot-plaque：示範牌標籤可見；橫向 write-row 側並排；唔裁頂', () => {
  const battle = readFileSync(new URL('../src/BattleScreen.tsx', import.meta.url), 'utf8');
  const ui = readFileSync(new URL('../src/BattleUi.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  assert.match(battle, /BattleDemoCard/);
  assert.match(ui, /big-target char-plaque/);
  assert.match(ui, /請照此字書寫/);
  assert.match(css, /big-target\.char-plaque/);
  assert.match(css, /layout-landscape \.write-row[\s\S]*?flex-direction:\s*row/);
  assert.match(css, /char-plaque \.big-target-label[\s\S]*?max-width:\s*none/);
  assert.match(css, /layout-ot-plaque/);
});

test('layout-ot-plaque-c-fix3：battle-narrow 示範墨水全程入牌；board 四邊紅清唇唔退', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  assert.match(css, /layout-ot-plaque-c/);
  assert.match(css, /layout-ot-plaque-c-fix2/);
  assert.match(css, /layout-ot-plaque-c-fix3/);
  /* 393：inner 17.5cqh 清頂左露格；row L20＋padL7；plaque overflow hidden＋glyph 22 入羊皮紙 */
  assert.match(css, /battle-narrow \.write-row \.big-target\.char-plaque[\s\S]*?max-width:\s*min\(40px,\s*12%\)/);
  assert.match(css, /battle-narrow \.write-row \.big-target\.char-plaque[\s\S]*?overflow:\s*hidden/);
  assert.match(css, /battle-narrow \.write-row \.big-target\.char-plaque[\s\S]*?margin-top:\s*8px/);
  assert.match(css, /battle-narrow \.write-row \.big-target\.char-plaque \.glyph-svg[\s\S]*?width:\s*22px !important/);
  const glyphSrc = readFileSync(new URL('../src/TargetGlyph.tsx', import.meta.url), 'utf8');
  assert.match(glyphSrc, /className="glyph-svg"/);
  assert.match(glyphSrc, /aria-label="目標圖形"/);
  assert.match(css, /battle-narrow \.write-row \.board-lock[\s\S]*?margin-top:\s*0/);
  assert.match(css, /battle-narrow \.dungeon-bottom\.writing-frame[\s\S]*?padding:\s*0/);
  /* v1d：底 0 令 tray 貼木唇；頂／側 17.5／5.5 清唇 lock 仍在 */
  assert.match(css, /battle-narrow \.writing-frame-inner[\s\S]*?padding:\s*17\.5cqh 5\.5cqi 0 5\.5cqi/);
  assert.match(css, /battle-narrow \.write-stack[\s\S]*?flex:\s*0 0 auto/);
  assert.match(css, /write-row \.board-lock[\s\S]*?z-index:\s*7/);
  assert.match(css, /battle-narrow \.write-row \.big-target\.char-plaque \.big-target-label[\s\S]*?white-space:\s*normal/);
  assert.match(css, /battle-narrow \.write-row[\s\S]*?padding:\s*4px 8px 0 20px/);
  assert.match(css, /inset 0 0 0 3px #c43c3c/);
  assert.match(css, /layout-landscape \.write-row[\s\S]*?flex-direction:\s*row/);
});

test('戰鬥 chrome：冇轉直向掣；全螢幕同金幣留喺右上', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const battle = readFileSync(new URL('../src/BattleScreen.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  assert.match(app, /battle-overlay-tr/);
  assert.match(app, /FullscreenToggleButton/);
  assert.doesNotMatch(app, /OrientToggleButton/);
  assert.doesNotMatch(app, /轉直向/);
  assert.match(app, /battle-overlay-coins/);
  assert.doesNotMatch(battle, /OrientToggleButton/);
  assert.match(css, /battle-overlay-tr/);
  assert.match(css, /fullscreen-toggle/);
});

test('全螢幕掣：非戰鬥畫面亦有（shell-chrome-tr）；繁中 進入全螢幕／退出全螢幕', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  const ui = readFileSync(new URL('../src/UiArt.tsx', import.meta.url), 'utf8');
  assert.match(app, /shell-chrome-tr/);
  // login／starter／profile／seals／levels／practice|shop 都掛 shell-chrome-tr
  assert.equal((app.match(/shell-chrome-tr/g) || []).length >= 6, true);
  assert.match(css, /shell-chrome-tr/);
  assert.match(ui, /全螢幕/);
  assert.match(ui, /退出全螢幕/);
});



test('layout-ot-beauty-parchment-cover：窄機 inner::after 疊 frame 蓋頂／左上格；tray z≥9', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  assert.match(css, /layout-ot-beauty-parchment-cover/);
  assert.match(css, /writing-frame-inner::after/);
  assert.match(css, /writing-frame-inner::after[\s\S]*?z-index:\s*8/);
  assert.match(css, /writing-frame-inner::after[\s\S]*?write-panel-frame/);
  assert.match(css, /write-btn-tray[\s\S]*?z-index:\s*9/);
  /* v1d：底 0 tray 貼唇；頂／側 beauty 不變 */
  assert.match(css, /battle-narrow \.writing-frame-inner[\s\S]*?padding:\s*17\.5cqh 5\.5cqi 0 5\.5cqi/);
  /* fix-red-bot-cut：393 底紅唔被 stack shrink／overflow 裁；tray 唔再 min 126 食位 */
  assert.match(css, /layout-ot-beauty-parchment-cover-fix-red-bot-cut/);
  assert.match(css, /battle-narrow \.write-stack[\s\S]*?flex:\s*0 0 auto/);
  assert.match(css, /battle-narrow \.write-stack[\s\S]*?min-height:\s*280px/);
  assert.match(css, /battle-narrow \.write-stack[\s\S]*?overflow:\s*visible/);

});

test('羊皮紙：fill＋frame 同盒疊加；writing-frame-inner 唔鋪白／cream', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  // fill 喺 ::before、frame 喺 ::after（同 inset:0）
  assert.match(css, /writing-frame-wood::before\s*\{[\s\S]*?write-panel-fill/);
  assert.match(css, /writing-frame-wood::after\s*\{[\s\S]*?write-panel-frame/);
  // inner 透明、唔再掛 fill 圖／#fff8e7
  const innerIdx = css.indexOf('.writing-frame-inner {');
  assert.ok(innerIdx > 0);
  const innerBlock = css.slice(innerIdx, innerIdx + 500);
  assert.match(innerBlock, /background-color:\s*transparent/);
  assert.match(innerBlock, /background-image:\s*none/);
  assert.doesNotMatch(innerBlock, /#fff8e7/);
  assert.doesNotMatch(innerBlock, /write-panel-fill/);
});

test('戰鬥對峙精靈／怪：wrapper 透底（唔要淺灰矩形底板）', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  assert.match(css, /\.sprite-sheet img[\s\S]*background-color:\s*transparent/);
  assert.match(css, /battle-fullbleed[\s\S]*\.arena-spirit[\s\S]*transparent/);
  assert.match(css, /battle-fullbleed[\s\S]*\.monster-art[\s\S]*transparent/);
});

test('fullscreen helpers：Node 環境唔支援；toggle 回 false', async () => {
  const { canUseFullscreen, isFullscreenActive, toggleFullscreen, getFullscreenElement } = await import('../src/fullscreen.ts');
  assert.equal(canUseFullscreen(), false);
  assert.equal(isFullscreenActive(), false);
  assert.equal(getFullscreenElement(), null);
  assert.equal(await toggleFullscreen(), false);
});



section('layout-ot-demo-side：平板側牌 ≥64 + 慣用手 L/R');
test('慣用手 session：預設 right（demo LEFT）；可切 left', () => {
  const store: Record<string, string> = {};
  const g = globalThis as { sessionStorage?: Storage };
  const prev = g.sessionStorage;
  g.sessionStorage = {
    getItem: (k: string) => (k in store ? store[k] : null),
    setItem: (k: string, v: string) => { store[k] = v; },
    removeItem: (k: string) => { delete store[k]; },
    clear: () => { for (const k of Object.keys(store)) delete store[k]; },
    key: () => null,
    length: 0,
  };
  assert.equal(loadWriteHandedness(), 'right');
  saveWriteHandedness('left');
  assert.equal(loadWriteHandedness(), 'left');
  saveWriteHandedness('right');
  assert.equal(loadWriteHandedness(), 'right');
  if (prev === undefined) delete g.sessionStorage;
  else g.sessionStorage = prev;
});
test('BattleMode：寫字手掣（右手／左手）+ write-hand-*；SoftToast 掛 board-lock', () => {
  const battle = readFileSync(new URL('../src/BattleScreen.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  assert.match(battle, /write-handedness/);
  assert.match(battle, /aria-label="寫字手"/);
  assert.match(battle, /write-handedness-label">寫字手</);
  assert.match(battle, />\s*右手\s*</);
  assert.match(battle, />\s*左手\s*</);
  assert.doesNotMatch(battle, /aria-label="慣用手"/);
  assert.doesNotMatch(battle, /write-handedness-label">慣用手</);
  assert.doesNotMatch(battle, />\s*右利\s*</);
  assert.doesNotMatch(battle, />\s*左利\s*</);
  assert.match(battle, /write-hand-\$\{handedness\}/);
  assert.match(battle, /saveWriteHandedness/);
  assert.match(battle, /createPortal/);
  assert.match(battle, /battle-overlay-tr/);
  assert.match(css, /order:\s*-1/);
  assert.match(battle, /board-lock[\s\S]*SoftToast[\s\S]*write-center/);
  assert.match(css, /layout-ot-demo-side/);
  assert.match(css, /write-hand-left/);
  assert.match(css, /flex-direction:\s*row-reverse/);
  assert.match(css, /min-width:\s*64px !important/);
  assert.match(css, /min-height:\s*64px !important/);
  assert.match(css, /\.board-lock > \.soft-toast\.soft-toast-write-center/);
  // 手機 ≤599 仍保留 22px 路徑；平板 ≥600 覆蓋
  assert.match(css, /max-width:\s*599px[\s\S]*?width:\s*22px !important/);
  assert.match(css, /min-width:\s*600px[\s\S]*?min-width:\s*64px !important/);
});
test('平板側牌空間：768／1024 board 仍 ≥320（sideTarget／sidePlaque 加大後）', () => {
  const p768 = calcBoardSize(768, 1024);
  assert.ok(p768 >= 320 && p768 <= 380, `768 portrait board ${p768}`);
  const l1024 = calcBoardSizeForLayout(1024, 768, 'landscape');
  assert.ok(l1024 >= 320 && l1024 <= 320, `1024 landscape board ${l1024}`);
});

summary();

test('phase1-mizi-dash：battle board-layer 唔強制白底（米字紅虛線可見）', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  // white fill only on .board itself — not .board-layer (ink sits above grid canvas)
  assert.match(css, /\.app\.mode-battle \.write-row \.board \{[\s\S]*?background-color:\s*#ffffff/);
  assert.match(css, /\.app\.mode-battle \.write-row \.board \.board-layer \{[\s\S]*?background-color:\s*transparent/);
  // regression: never paint opaque white on board-layer under battle write-row
  assert.doesNotMatch(
    css,
    /\.app\.mode-battle \.write-row \.board \.board-layer\s*,[\s\S]{0,80}background-color:\s*#ffffff|\.app\.mode-battle \.write-row \.board,\s*\.app\.mode-battle \.write-row \.board \.board-layer\s*\{[\s\S]*?background-color:\s*#ffffff/,
  );
});

test('layout-ot-writeboard-v1d：tray 貼木唇；橫版 50/50；唔加 CSS 啡框', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  assert.match(css, /layout-ot-writeboard-v1d/);
  /* landscape 50/50（唔再 40/60） */
  assert.match(css, /layout-landscape \.dungeon-top[\s\S]*?flex:\s*1 1 50%/);
  assert.match(css, /layout-landscape \.dungeon-bottom\.writing-frame[\s\S]*?flex:\s*1 1 50%/);
  assert.doesNotMatch(css, /layout-landscape \.dungeon-top[\s\S]*?flex:\s*1 1 40%/);
  /* 啡框：writing-frame 唔再用 #5a3a22 */
  assert.doesNotMatch(css, /#5a3a22/);
  assert.match(css, /dungeon-bottom\.writing-frame[\s\S]*?background-color:\s*transparent/);
  /* tray pin + write-stack center above tray */
  assert.match(css, /action-row\.write-btn-tray[\s\S]*?margin-top:\s*auto/);
  assert.match(css, /:has\(> \.action-row\.write-btn-tray\)[\s\S]*?write-stack[\s\S]*?justify-content:\s*center/);
  /* locks 仍在 */
  assert.match(css, /inset 0 0 0 3px #c43c3c/);
  assert.match(css, /battle-narrow \.write-stack[\s\S]*?min-height:\s*280px/);
  assert.match(css, /feedback:empty[\s\S]*?display:\s*none/);
});

test('phase1-red-frame-complete：四邊 inset 紅＋overflow 可見（唔靠外陰影）', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  assert.match(css, /phase1-red-frame-complete-2026-11-09/);
  // inset only on battle board (outer 0 0 0 shadow was clipped on left)
  assert.match(css, /\.app\.mode-battle \.write-row \.board[\s\S]*?box-shadow:\s*inset 0 0 0 3px #c43c3c/);
  assert.match(css, /outline:\s*2px solid #c43c3c/);
  assert.match(css, /layout-landscape \.writing-frame-inner[\s\S]*?overflow:\s*visible/);
  assert.match(css, /layout-landscape \.write-row \.board-lock[\s\S]*?overflow:\s*visible/);
  // board-layer stays transparent so mi dashes + inset red remain
  assert.match(css, /\.app\.mode-battle \.write-row \.board \.board-layer \{[\s\S]*?background-color:\s*transparent/);
});
