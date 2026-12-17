// 確認戰鬥／評分規則：評語、扣血（好一擊／一般兩擊）、自動清格、評分門檻、禁止顯示內容
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, section, summary } from './harness.ts';
import { DAMAGE, LEVELS } from '../src/levels.ts';
import { AUTO_CLEAR_DELAY_MS, resolveAttack } from '../src/battleRules.ts';
import { BATTLE_FEEDBACK, PRACTICE_FEEDBACK, PROGRESS_TEXT } from '../src/feedback.ts';
import { THRESHOLDS } from '../src/scoring.ts';
import { LEVEL1_SHAPES, T1A_SHAPES, T1B_SHAPES, T1C_SHAPES, STROKE_INTRO_ITEMS, LEVEL2_STROKES, LEVEL3_CHARS, LEVEL4_CHARS, LEVEL5_CHARS, LEVEL6_CHARS, TIER_BOSS_POOLS } from '../src/characters.ts';
import { PLAYER_HEARTS_DEFAULT, MINION_HP } from '../src/levels.ts';
import { fullHearts, heartsAfterTier, isOutOfHearts } from '../src/playerHearts.ts';
import { deckKindForFloor, newBattleDeck, poolFor } from '../src/battleDeck.ts';
import { BOSS_FLOOR } from '../src/levels.ts';
import { CHAR_GUIDE } from '../src/charGuide.ts';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

section('扣血（好一擊／一般兩擊）');
test('DAMAGE = good 90 / okay 45 / poor 0', () => {
  assert.deepEqual({ ...DAMAGE }, { good: 90, okay: 45, poor: 0 });
});
test('寫得好：一擊打死小怪（HP60），清格、唔轉題（勝利）', () => {
  assert.deepEqual(resolveAttack(60, 'good'), { damage: 90, newHp: 0, defeated: true, advanceItem: false, clearBoard: true });
});
test('寫得好：一擊打死 boss（HP90）', () => {
  assert.deepEqual(resolveAttack(90, 'good'), { damage: 90, newHp: 0, defeated: true, advanceItem: false, clearBoard: true });
});
test('一般：小怪 -45 HP（剩 15）、去下一題，清格；第二下打死', () => {
  assert.deepEqual(resolveAttack(60, 'okay'), { damage: 45, newHp: 15, defeated: false, advanceItem: true, clearBoard: true });
  assert.deepEqual(resolveAttack(15, 'okay'), { damage: 45, newHp: 0, defeated: true, advanceItem: false, clearBoard: true });
});
test('一般：boss 一擊剩一半；兩擊打死', () => {
  assert.deepEqual(resolveAttack(90, 'okay'), { damage: 45, newHp: 45, defeated: false, advanceItem: true, clearBoard: true });
  assert.deepEqual(resolveAttack(45, 'okay'), { damage: 45, newHp: 0, defeated: true, advanceItem: false, clearBoard: true });
});
test('差少少：唔扣血、唔跳題，但都清格', () => {
  assert.deepEqual(resolveAttack(60, 'poor'), { damage: 0, newHp: 60, defeated: false, advanceItem: false, clearBoard: true });
});
test('打低怪獸：HP 唔會少過 0，唔轉題 (顯示勝利)', () => {
  assert.deepEqual(resolveAttack(20, 'good'), { damage: 90, newHp: 0, defeated: true, advanceItem: false, clearBoard: true });
  assert.equal(resolveAttack(45, 'okay').defeated, true);
});
test('玩家愛心：預設 3；poor 扣 1；歸零', () => {
  assert.equal(PLAYER_HEARTS_DEFAULT, 3);
  assert.equal(MINION_HP, 60);
  let h = fullHearts(3);
  h = heartsAfterTier(h, 'good');
  assert.equal(h.current, 3);
  h = heartsAfterTier(h, 'okay');
  assert.equal(h.current, 3);
  h = heartsAfterTier(h, 'poor');
  assert.equal(h.current, 2);
  h = heartsAfterTier(fullHearts(3), 'poor');
  h = heartsAfterTier(h, 'poor');
  h = heartsAfterTier(h, 'poor');
  assert.equal(h.current, 0);
  assert.equal(isOutOfHearts(h), true);
  assert.equal(fullHearts(5).max, 5);
});
test('自動清格延遲沿用 1100ms', () => assert.equal(AUTO_CLEAR_DELAY_MS, 1100));
test('BattleMode 用 resolveAttack + 每次攻擊都 clear()', () => {
  const screen = readFileSync(join(srcDir, 'BattleScreen.tsx'), 'utf8');
  const hook = readFileSync(join(srcDir, 'useBattleState.ts'), 'utf8');
  assert.match(hook, /resolveAttack\(hp, tier\)/);
  assert.match(hook, /clearBoard\(\)/);
  assert.match(screen, /feedbackSentence\('battle', tier/);
  assert.match(readFileSync(join(srcDir, 'BattleMode.tsx'), 'utf8'), /BattleScreen as BattleMode/);
});
test('BattleMode 每次打中（好／一般）都播攻擊 VFX，含最後一擊', () => {
  const screen = readFileSync(join(srcDir, 'BattleScreen.tsx'), 'utf8');
  const hook = readFileSync(join(srcDir, 'useBattleState.ts'), 'utf8');
  const fx = readFileSync(join(srcDir, 'battleFx.tsx'), 'utf8');
  // Phase machine: victory only STAGE_CLEAR; FX plays through MONSTER_* even on killing blow
  assert.match(hook, /PARTNER_ATTACK/);
  assert.match(hook, /setHp\(out\.newHp\)/);
  assert.match(hook, /FX_SHEET\.hitVisibleMs|FX_SHEET\.flightTravelMs/);
  assert.doesNotMatch(screen, /effectHit = lastHit && lastHit !== 'poor' && !won/);
  assert.match(fx, /HitBurst|fx-ink-wash/);
  assert.match(fx, /FX_SHEET\.impactSize/);
  assert.match(screen, /showVictory/);
});
test('攻擊 VFX 播完會清 fxPlaying（唔掛怪身）', () => {
  const hook = readFileSync(join(srcDir, 'useBattleState.ts'), 'utf8');
  const screen = readFileSync(join(srcDir, 'BattleScreen.tsx'), 'utf8');
  // Phase returns to DRAWING / STAGE_CLEAR — effectHit false so HitFx unmounts
  assert.match(hook, /setPhase\('DRAWING'\)/);
  assert.match(hook, /setPhase\('STAGE_CLEAR'\)/);
  assert.match(screen, /phase === 'PROJECTILE_FLY'/);
  const sheet = readFileSync(join(srcDir, 'SpriteSheet.tsx'), 'utf8');
  assert.match(sheet, /onceDone/);
  assert.match(sheet, /return null/);
});
test('攻擊飛行軌跡由 live hero→monster rect 起點（唔用固定 %）', () => {
  const fx = readFileSync(join(srcDir, 'battleFx.tsx'), 'utf8');
  const screen = readFileSync(join(srcDir, 'BattleScreen.tsx'), 'utf8');
  const aim = readFileSync(join(srcDir, 'hitFxAim.ts'), 'utf8');
  assert.match(fx, /measureFlightAnchors/);
  assert.match(aim, /getBoundingClientRect/);
  assert.match(screen, /spiritRef/);
  assert.match(screen, /monsterRef/);
  assert.match(fx, /--fx-dx/);
  assert.match(fx, /fx-flight-trail|fx-hit-spark/);
  const css = readFileSync(join(srcDir, 'index.css'), 'utf8');
  assert.match(css, /--fx-dx/);
  assert.match(css, /fx-hit-spark/);
  assert.match(css, /fx-trail-dot/);
  assert.doesNotMatch(css, /@keyframes fx-fly \{[\s\S]*?left: 14%/);
});
test('PracticeMode 寫得未好自動清格 (原有) 仍然存在', () => {
  const src = readFileSync(join(srcDir, 'PracticeMode.tsx'), 'utf8');
  // r3：差少少即刻清格 (唔再延遲 900ms，免得清走之後寫嘅新筆畫)
  assert.match(src, /if \(clearPlan\(tier\)\.clearNow\) \{[\s\S]*?boardRef\.current\?\.clear\(\);/);
  assert.doesNotMatch(src, /\}, 900\)/);
});

section('OT wrong-feedback toast（寫字區正中）');
test('BattleMode：poor 用 write-center SoftToast「再試一次」，唔靠底欄主 UX', () => {
  const src = readFileSync(join(srcDir, 'BattleScreen.tsx'), 'utf8');
  const hook = readFileSync(join(srcDir, 'useBattleState.ts'), 'utf8');
  assert.match(src, /placement="write-center"/);
  assert.match(src, /setWriteToastText\([^\n]*BATTLE_FEEDBACK\.poor/);
  assert.match(src, /BATTLE_FEEDBACK/);
  assert.match(src, /recordSubmission\(/);
  assert.match(hook, /clearPlan\(tier\)/);
  const css = readFileSync(join(srcDir, 'index.css'), 'utf8');
  assert.match(css, /soft-toast-write-center/);
  assert.match(css, /\.write-stack > \.feedback:empty/);
});

section('評語 (不可改)');
test('怪獸大戰評語原文', () => {
  assert.deepEqual({ ...BATTLE_FEEDBACK }, { good: '擊中了！寫得很棒', okay: '寫得很好', poor: '再試一次' });
});
test('印寫練習評語原文', () => {
  assert.deepEqual({ ...PRACTICE_FEEDBACK }, { good: '字形清楚，繼續保持。', okay: '再試一次，留意筆畫方向。', poor: '再練習一次，慢慢寫。' });
});

section('書面文案：兒童可見字唔用口語粵語粒子');
test('評語／進度／提示唔含口語黑名單', () => {
  const ban = /咗|嘅|唔|嚟|嘢|喇|差少少|知道咗|印寫練習|攻擊！/;
  const texts = [
    ...Object.values(BATTLE_FEEDBACK),
    ...Object.values(PRACTICE_FEEDBACK),
    ...(Object.values(PROGRESS_TEXT) as unknown[]).filter((v): v is string => typeof v === 'string'),
    PROGRESS_TEXT.minionDefeated('藍泡泡'),
    PROGRESS_TEXT.bossDefeated('泡泡史萊姆'),
    PROGRESS_TEXT.bought('頸巾'),
  ];
  for (const s of texts) assert.doesNotMatch(s, ban, s);
});
test('Battle／Practice／App／Preplay 按鈕書面化', () => {
  const battle = readFileSync(join(srcDir, 'BattleScreen.tsx'), 'utf8');
  const practice = readFileSync(join(srcDir, 'PracticeMode.tsx'), 'utf8');
  const app = readFileSync(join(srcDir, 'App.tsx'), 'utf8');
  const profile = readFileSync(join(srcDir, 'shell/ProfileHub.tsx'), 'utf8');
  const tip = readFileSync(join(srcDir, 'PreplayPostureTip.tsx'), 'utf8');
  assert.match(battle, /再寫一次/);
  assert.match(battle, /攻擊/);
  assert.match(battle, /battle-control-label/);
  assert.doesNotMatch(battle, /⚔️ 攻擊|🔄 再寫一次|攻擊！/);
  assert.match(battle, /請先書寫/);
  assert.match(battle, /dungeon-split|writing-frame/);
  assert.match(practice, /✅ 寫好了/);
  assert.doesNotMatch(practice, /寫好喇/);
  // P1：主選單「書寫練習」喺 Profile 樞紐；App 仍唔准用「印寫練習」
  assert.match(profile, /書寫練習/);
  assert.doesNotMatch(app, /印寫練習/);
  assert.doesNotMatch(profile, /印寫練習/);
  assert.match(tip, /明白了/);
  assert.match(tip, /今日不再顯示/);
  assert.doesNotMatch(tip, /知道咗|今日唔再顯示/);
});


section('字卡 meaning 書面繁中');
test('CHAR_GUIDE meaning 唔含口語粒子／口語句式', () => {
  const ban = /[係唔咗嚟嘢喇咁嘅喺]|我哋|用嚟|好似|寫去右|落嚟|出嚟|睇嘢|拎嘢|男仔|女仔|返學|上堂|郁動|鍾意|乜都|畀人|瞓覺|差唔多|試吓|番梘|舖頭|人哋|呢度|呢個|唔識|唔遠|吹嚟|食嘢|講嘢|細路|做嘢|返工/;
  for (const [ch, g] of Object.entries(CHAR_GUIDE)) {
    assert.doesNotMatch(g.meaning, ban, `${ch}: ${g.meaning}`);
  }
  assert.match(CHAR_GUIDE['一'].meaning, /數字「一」；亦為「橫」筆畫，由左至右書寫。/);
});

section('小朋友畫面唔顯示分數 / px / 筆數 / 公式');
const FORBIDDEN = [/分數/, /px/i, /筆數/, /公式/, /得分/, /%/, /score/i, /distance/i];
const staticTexts: string[] = [
  ...Object.values(BATTLE_FEEDBACK),
  ...Object.values(PRACTICE_FEEDBACK),
  ...(Object.values(PROGRESS_TEXT) as unknown[]).filter((v): v is string => typeof v === 'string'),
  PROGRESS_TEXT.minionDefeated('藍泡泡'),
  PROGRESS_TEXT.bossDefeated('泡泡史萊姆'),
  PROGRESS_TEXT.evolveBody('水水獺', '浪浪獺'),
  PROGRESS_TEXT.bought('頸巾'),
  PROGRESS_TEXT.practiceSet,
  PROGRESS_TEXT.practiceCap,
  PROGRESS_TEXT.evoPending,
  PROGRESS_TEXT.evoMaxed,
];
test('練習 / 進化提示冇負面字眼', () => {
  for (const t of [PROGRESS_TEXT.practiceSet, PROGRESS_TEXT.practiceCap, PROGRESS_TEXT.evoPending]) {
    assert.doesNotMatch(t, /唔得|錯|失敗|不可以|冇用|差/, t);
  }
});
test('所有評語 / 進度文字冇禁用字眼', () => {
  for (const t of staticTexts) for (const re of FORBIDDEN) assert.doesNotMatch(t, re, `「${t}」含有 ${re}`);
});
test('評語冇任何數字', () => {
  for (const t of [...Object.values(BATTLE_FEEDBACK), ...Object.values(PRACTICE_FEEDBACK)]) assert.doesNotMatch(t, /\d/);
});
test('只有通關次數 / 金幣句子先有數字', () => {
  assert.equal(PROGRESS_TEXT.clearGain(1), '🏁 通關 +1 次');
  assert.equal(PROGRESS_TEXT.evoToGo(2), '再通關 2 次就進化');
  assert.equal(PROGRESS_TEXT.coinGain(10), '🪙 金幣 +10');
  for (const t of staticTexts) assert.doesNotMatch(t, /\d/, `「${t}」唔應該有數字`);
});
test('評語只係簡短句子 (≤ 18 字，跟 OT 定稿)', () => {
  for (const t of [...Object.values(BATTLE_FEEDBACK), ...Object.values(PRACTICE_FEEDBACK)]) assert.ok([...t].length <= 18, t);
});
test('UI 組件冇顯示評分距離 / 分數 / 筆畫數', () => {
  for (const f of readdirSync(srcDir).filter((x) => x.endsWith('.tsx'))) {
    const src = readFileSync(join(srcDir, f), 'utf8');
    assert.doesNotMatch(src, /\.distance\b/, `${f} 用咗 distance`);
    assert.doesNotMatch(src, /strokes\.length\}/, `${f} 顯示咗筆畫數`);
    assert.doesNotMatch(src, /\{hp\}|\{hp \/|\{Math\.round\(hp/, `${f} 顯示咗 HP 數字`);
  }
});

test('進化畫面只喺地下城結果畫面 (BattleMode 勝利) 出現，練習 / 商店冇', () => {
  const hook = readFileSync(join(srcDir, 'useBattleState.ts'), 'utf8');
  const screen = readFileSync(join(srcDir, 'BattleScreen.tsx'), 'utf8');
  assert.match(hook, /r\.evolvedTo && r\.evolvedFrom/);
  assert.match(screen, /EvolutionOverlay/);
  for (const f of readdirSync(srcDir).filter((x) => x.endsWith('.tsx') && x !== 'EvolutionOverlay.tsx' && x !== 'BattleScreen.tsx' && x !== 'BattleMode.tsx')) {
    const src = readFileSync(join(srcDir, f), 'utf8');
    assert.doesNotMatch(src, /<EvolutionOverlay/, `${f} 唔應該顯示進化`);
  }
});

section('評分 / 關卡設定冇改');
test('評分門檻 good 0.065 / okay 0.15', () => assert.deepEqual({ ...THRESHOLDS }, { good: 0.065, okay: 0.15 }));
test('九關寬鬆度', () => assert.deepEqual(LEVELS.map((l) => l.leniency), [1.15, 1.15, 1.15, 1.1, 1.1, 1, 1, 1, 1]));
test('九關 boss HP 一律 90（唔跟等級遞增）；小怪 MINION_HP 60', () => {
  assert.equal(LEVELS.length, 9);
  assert.ok(LEVELS.every((l) => l.monster.maxHp === 90));
  assert.deepEqual(LEVELS.map((l) => l.key), ['T1a', 'T1b', 'T1c', 'T1s', 'T2', 'T3', 'T4', 'T5', 'T6']);
  assert.deepEqual(LEVELS.map((l) => l.name), ['形狀基礎', '形狀進階', '形狀組合', '認識筆劃', '筆畫書寫', '獨體字', '合體字', '幼小銜接', '小學字']);
});
test('字庫 = T1a/b/c + 認識筆劃 + T2–T6（項數鎖）', () => {
  assert.deepEqual(LEVELS.map((l) => l.items), [T1A_SHAPES, T1B_SHAPES, T1C_SHAPES, STROKE_INTRO_ITEMS, LEVEL2_STROKES, LEVEL3_CHARS, LEVEL4_CHARS, LEVEL5_CHARS, LEVEL6_CHARS]);
  assert.deepEqual(
    [T1A_SHAPES.length, T1B_SHAPES.length, T1C_SHAPES.length, STROKE_INTRO_ITEMS.length, LEVEL2_STROKES.length, LEVEL3_CHARS.length, LEVEL4_CHARS.length, LEVEL5_CHARS.length, LEVEL6_CHARS.length],
    [8, 9, 6, 28, 28, 61, 41, 36, 45],
  );
  assert.equal(LEVEL1_SHAPES.length, 23);
  assert.deepEqual(LEVEL1_SHAPES, [...T1A_SHAPES, ...T1B_SHAPES, ...T1C_SHAPES]);
});
test('T1 形狀按幼兒發展次序：K1 無斜線／方形，已移除波浪線等', () => {
  for (const forbiddenK1 of ['shape:backslash', 'shape:slash', 'shape:square', 'shape:x', 'shape:triangle', 'shape:diamond']) {
    assert.ok(!T1A_SHAPES.includes(forbiddenK1), `K1 不應含 ${forbiddenK1}`);
  }
  for (const forbiddenK2 of ['shape:triangle', 'shape:diamond']) {
    assert.ok(!T1B_SHAPES.includes(forbiddenK2), `K2 不應含 ${forbiddenK2}`);
  }
  for (const removed of ['shape:wave', 'shape:zigzag', 'shape:house', 'shape:diamond', 'shape:hook']) {
    assert.ok(!LEVEL1_SHAPES.includes(removed), `LEVEL1 不應含已移除項目 ${removed}`);
    for (let i = 0; i < 3; i++) {
      assert.ok(!TIER_BOSS_POOLS[i]!.includes(removed), `boss[${i}] 不應含 ${removed}`);
    }
  }
  for (let i = 0; i < 3; i++) {
    for (const item of TIER_BOSS_POOLS[i]!) {
      assert.ok(LEVELS[i]!.items.includes(item), `boss[${i}] 項目 ${item} 必須屬於 LEVELS[${i}]`);
    }
  }
});
test('魚 T5；飛／鳥／龜 T6；四字唔喺 T3', () => {
  assert.ok(LEVEL5_CHARS.includes('魚'));
  assert.ok(LEVEL6_CHARS.includes('飛') && LEVEL6_CHARS.includes('鳥') && LEVEL6_CHARS.includes('龜'));
  for (const c of ['魚', '飛', '鳥', '龜']) assert.ok(!LEVEL3_CHARS.includes(c), c);
});
test('Beery：T1 右斜線 backslash 喺 square 前、左斜線 slash 喺後', () => {
  const i = (t: string) => LEVEL1_SHAPES.indexOf(t);
  assert.ok(i('shape:backslash') < i('shape:square') && i('shape:square') < i('shape:slash'));
});
test('boss 題庫 = TIER_BOSS_POOLS；每場戰鬥洗牌', () => {
  assert.deepEqual(TIER_BOSS_POOLS.map((p) => p.length), [5, 5, 4, 14, 14, 32, 21, 18, 23]);
  for (let i = 0; i < LEVELS.length; i++) {
    assert.equal(deckKindForFloor(BOSS_FLOOR), 'boss');
    assert.equal(deckKindForFloor(0), 'tier');
    assert.deepEqual(poolFor(i, 'boss'), TIER_BOSS_POOLS[i]);
    const a = newBattleDeck(i, 0, () => 0.1);
    const b = newBattleDeck(i, BOSS_FLOOR, () => 0.1);
    assert.equal(a.deckKind, 'tier');
    assert.equal(b.deckKind, 'boss');
    assert.equal(a.deck.length, LEVELS[i].items.length);
    assert.equal(b.deck.length, TIER_BOSS_POOLS[i].length);
  }
});


section('寫字紀錄：小朋友畫面只可以 add');
test('Practice / Battle 經 recordSubmission，唔讀 judgement / list', () => {
  for (const f of ['PracticeMode.tsx', 'BattleScreen.tsx']) {
    const src = readFileSync(join(srcDir, f), 'utf8');
    assert.match(src, /recordSubmission/);
    assert.doesNotMatch(src, /\.judgement\b/);
    assert.doesNotMatch(src, /renderRecord|getOtResult/);
  }
});

summary();
