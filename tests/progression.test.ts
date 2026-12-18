// 經驗值 / 進化 / 金幣 / 商店 / 地下城結構
import assert from 'node:assert/strict';
import { test, section, summary } from './harness.ts';
import { LEVELS, MINION_HP } from '../src/levels.ts';
import { resolveAttack } from '../src/battleRules.ts';
import {
  BOSS_COINS,
  DECORATIONS,
  EFFECTS,
  EVOLUTION_CLEARS,
  EVOLUTION_QUARTERS,
  PRACTICE_DAILY_QUARTER_CAP,
  PRACTICE_QUARTERS_PER_SET,
  QUARTERS_PER_CLEAR,
  SPIRITS,
  activeQuarters,
  displayStage,
  evolutionMeter,
  recordPracticeSuccess,
  practiceQuartersToday,
  wholeClears,
  applyDefeat,
  chooseStarter,
  DEFAULT_STARTER,
  ensureDefaultStarter,
  defaultSave,
  defeatReward,
  equipEffect,
  evolutionStage,
  floorMonster,
  moveTo,
  purchase,
  setActiveSpirit,
  spiritName,
  toggleDecoration,
  type SaveData,
} from '../src/progression.ts';
import { currentBattleTarget, deckKindForFloor, orderAvoiding, poolFor } from '../src/battleDeck.ts';
import { ART_FILES, artSources, monsterArtKey, spiritArtKey } from '../src/gameAssets.ts';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** 由頭打一關：3 隻小怪 + boss；回傳最後存檔同每次進化 */
function clearLevel(s: SaveData, levelIdx: number): { save: SaveData; evolutions: number[] } {
  const evolutions: number[] = [];
  for (let f = 0; f < 4; f++) {
    const r = applyDefeat(s, levelIdx, f, 0);
    if (r.evolvedTo) evolutions.push(r.evolvedTo);
    s = r.save;
  }
  return { save: s, evolutions };
}
const started = () => chooseStarter(defaultSave(), 'otter');

section('地下城：每關 3 小怪 + 1 boss');
test('每關第 0–2 層係小怪 (血少)，第 3 層係 boss (原本 HP)', () => {
  LEVELS.forEach((lv, i) => {
    for (let f = 0; f < 3; f++) {
      const m = floorMonster(i, f);
      assert.equal(m.isBoss, false);
      assert.equal(m.maxHp, MINION_HP);
      assert.equal(m.name, lv.minions[f].name);
    }
    const b = floorMonster(i, 3);
    assert.equal(b.isBoss, true);
    assert.equal(b.maxHp, lv.monster.maxHp);
  });
});
test('小怪血少過任何 boss；寫好 1 擊 / 一般 2 擊打低（HP60／90；傷害 90／45）', () => {
  assert.equal(MINION_HP, 60);
  assert.ok(LEVELS.every((l) => MINION_HP < l.monster.maxHp));
  assert.ok(LEVELS.every((l) => l.monster.maxHp === 90));
  let hp = MINION_HP; let n = 0;
  while (hp > 0) { hp = resolveAttack(hp, 'good').newHp; n++; }
  assert.equal(n, 1);
  hp = MINION_HP; n = 0;
  while (hp > 0) { hp = resolveAttack(hp, 'okay').newHp; n++; }
  assert.equal(n, 2);
  // boss 同樣：好 1、一般 2
  hp = 90; n = 0;
  while (hp > 0) { hp = resolveAttack(hp, 'good').newHp; n++; }
  assert.equal(n, 1);
  hp = 90; n = 0;
  while (hp > 0) { hp = resolveAttack(hp, 'okay').newHp; n++; }
  assert.equal(n, 2);
});
test('打低小怪 → 下一層；打低 boss → 關卡完成', () => {
  let s = started();
  for (let f = 0; f < 3; f++) {
    const r = applyDefeat(s, 2, f, 5 + f);
    assert.equal(r.levelCleared, false);
    assert.equal(r.save.dungeon.levelIdx, 2);
    assert.equal(r.save.dungeon.floor, f + 1);
    assert.equal(r.save.dungeon.itemIdx, 0); // 換層重新洗牌由 0 起
    assert.ok(r.save.dungeon.deck.length > 0);
    assert.equal(r.save.dungeon.deckKind, f + 1 === 3 ? 'boss' : 'tier');
    s = r.save;
  }
  const r = applyDefeat(s, 2, 3, 9);
  assert.equal(r.levelCleared, true);
  assert.deepEqual(r.save.clearedLevels, [3]);
});

section('通關次數 / 進化');
test('小怪唔加進度；boss (= 通關) +1 次 (4 個四分一)', () => {
  for (let i = 0; i < LEVELS.length; i++) {
    for (let f = 0; f < 3; f++) assert.equal(defeatReward(i, f).quarters, 0);
    assert.equal(defeatReward(i, 3).quarters, QUARTERS_PER_CLEAR);
  }
  let s = started();
  for (let f = 0; f < 3; f++) {
    s = applyDefeat(s, 0, f, 0).save;
    assert.equal(activeQuarters(s), 0);
  }
  s = applyDefeat(s, 0, 3, 0).save;
  assert.equal(activeQuarters(s), 4);
  assert.equal(wholeClears(activeQuarters(s)), 1);
});
test('進化門檻：通關 4 次 / 8 次', () => {
  assert.deepEqual([...EVOLUTION_CLEARS], [4, 8]);
  assert.deepEqual([...EVOLUTION_QUARTERS], [16, 32]);
  assert.deepEqual([0, 15, 16, 31, 32, 99].map(evolutionStage), [1, 1, 2, 2, 3, 3]);
});
test('通關 4 次第一次進化、8 次第二次 (只喺通關嗰下)', () => {
  let s = started();
  const evo: [number, number][] = [];
  for (let k = 0; k < 9; k++) {
    const r = clearLevel(s, k % LEVELS.length);
    r.evolutions.forEach((e) => evo.push([k + 1, e]));
    s = r.save;
  }
  assert.equal(wholeClears(activeQuarters(s)), 9);
  assert.deepEqual(evo, [[4, 2], [8, 3]]);
});
test('重玩舊關照計通關次數', () => {
  let s = started();
  for (let k = 0; k < 4; k++) s = clearLevel(s, 0).save;
  assert.equal(wholeClears(activeQuarters(s)), 4);
  assert.equal(displayStage(s, 'otter'), 2);
});
test('打低小怪永遠唔會進化 (就算有待進化)', () => {
  const s: SaveData = { ...started(), spirits: { otter: { quarters: 17, shownStage: 1 } } };
  for (let f = 0; f < 3; f++) assert.equal(applyDefeat(s, 0, f, 0).evolvedTo, null);
  const r = applyDefeat(s, 0, 3, 0);
  assert.equal(r.evolvedTo, 2);
  assert.equal(r.evolvedFrom, 1);
});
test('一次通關只獎一次：同一個結果唔會重複進化 / 加兩次', () => {
  let s: SaveData = { ...started(), spirits: { otter: { quarters: 12, shownStage: 1 } } };
  const r1 = applyDefeat(s, 0, 3, 0);
  assert.equal(r1.evolvedTo, 2);
  assert.equal(activeQuarters(r1.save), 16);
  s = r1.save;
  const r2 = applyDefeat(s, 0, 3, 0); // 下一次通關
  assert.equal(r2.evolvedTo, null);
  assert.equal(activeQuarters(r2.save), 20);
});
test('最強形態之後唔再進化', () => {
  const s: SaveData = { ...started(), spirits: { otter: { quarters: 40, shownStage: 3 } } };
  assert.equal(applyDefeat(s, 0, 3, 0).evolvedTo, null);
});
test('精靈名按階段改變', () => {
  assert.equal(spiritName('otter', 0), SPIRITS.otter.names[0]);
  assert.equal(spiritName('bird', 16), SPIRITS.bird.names[1]);
  assert.equal(spiritName('bunny', 32), SPIRITS.bunny.names[2]);
  assert.deepEqual([SPIRITS.otter.names[0], SPIRITS.bird.names[0], SPIRITS.bunny.names[0]], ['水水獺', '雷雷雀', '葉葉兔']);
});

section('進化格仔 (畫面)');
test('4 格，每格 = 1 次通關，練習以四分一填；冇小數', () => {
  const m = evolutionMeter({ ...started(), spirits: { otter: { quarters: 9, shownStage: 1 } } }, 'otter');
  assert.deepEqual(m.slots, [4, 4, 1, 0]);
  assert.equal(m.clearsToGo, 2); // 仲差 7/4 → 向上取整 2
  assert.ok(Number.isInteger(m.clearsToGo));
  assert.equal(m.pending, false);
});
test('第二階段格仔由 4 次通關開始計', () => {
  const m = evolutionMeter({ ...started(), spirits: { otter: { quarters: 22, shownStage: 2 } } }, 'otter');
  assert.deepEqual(m.slots, [4, 2, 0, 0]);
  assert.equal(m.clearsToGo, 3);
});
test('待進化：格仔滿晒、顯示舊樣、提示下次通關進化', () => {
  const s: SaveData = { ...started(), spirits: { otter: { quarters: 16, shownStage: 1 } } };
  const m = evolutionMeter(s, 'otter');
  assert.deepEqual(m.slots, [4, 4, 4, 4]);
  assert.equal(m.pending, true);
  assert.equal(displayStage(s, 'otter'), 1);
});
test('最強形態', () => {
  assert.equal(evolutionMeter({ ...started(), spirits: { otter: { quarters: 32, shownStage: 3 } } }, 'otter').maxed, true);
});

section('印寫練習進度 (+¼ 一組，每日最多 ½)');
const SET = ['一', '二', '十', '人', '七'];
const DAY1 = new Date(2026, 9, 5, 10, 0, 0);
const DAY1_LATE = new Date(2026, 9, 5, 23, 59, 0);
const DAY2 = new Date(2026, 9, 6, 8, 0, 0);
function doSet(s: SaveData, now: Date, chars = SET) {
  let last = recordPracticeSuccess(s, chars[0], now);
  for (const c of chars.slice(1)) last = recordPracticeSuccess(last.save, c, now);
  return last;
}
test('一組 = 5 個唔同嘅字；完成一組 +1 個四分一', () => {
  let s = started();
  for (let i = 0; i < 4; i++) {
    const r = recordPracticeSuccess(s, SET[i], DAY1);
    assert.equal(r.setCompleted, false);
    assert.equal(r.quartersGained, 0);
    assert.equal(r.setProgress, i + 1);
    s = r.save;
  }
  const r = recordPracticeSuccess(s, SET[4], DAY1);
  assert.equal(r.setCompleted, true);
  assert.equal(r.quartersGained, PRACTICE_QUARTERS_PER_SET);
  assert.equal(r.setProgress, 0);
  assert.equal(activeQuarters(r.save), 1);
});
test('同一組入面重複寫同一個字唔會重複計 (冇 double award)', () => {
  let s = started();
  for (let i = 0; i < 10; i++) s = recordPracticeSuccess(s, '一', DAY1).save;
  assert.deepEqual(s.practice.roundTargets, ['一']);
  assert.equal(activeQuarters(s), 0);
});
test('每日上限 ½ 次通關 (2 組)；第 3 組溫和提示', () => {
  let s = started();
  const a = doSet(s, DAY1); s = a.save;
  const b = doSet(s, DAY1_LATE); s = b.save;
  const c = doSet(s, DAY1_LATE); s = c.save;
  assert.deepEqual([a.quartersGained, b.quartersGained, c.quartersGained], [1, 1, 0]);
  assert.equal(c.capReached, true);
  assert.equal(activeQuarters(s), PRACTICE_DAILY_QUARTER_CAP);
  assert.equal(s.practice.setsCompleted, 3);
});
test('第二日重新計', () => {
  let s = started();
  s = doSet(doSet(doSet(s, DAY1).save, DAY1).save, DAY1).save;
  const r = doSet(s, DAY2);
  assert.equal(r.quartersGained, 1);
  assert.equal(activeQuarters(r.save), 3);
});
test('時鐘倒退唔會重設上限', () => {
  let s = started();
  s = doSet(doSet(s, DAY2).save, DAY2).save; // DAY2 已滿
  const r = doSet(s, DAY1); // 時鐘調返去前一日
  assert.equal(r.quartersGained, 0);
  assert.equal(r.capReached, true);
});
// ---- 第 1 輪測試報告 #3：調時鐘繞過每日上限 ----
const DAY0 = new Date(2026, 9, 4, 9, 0, 0);
const DAY3 = new Date(2026, 9, 7, 9, 0, 0);
const otterQ = (s: SaveData) => s.spirits.otter?.quarters ?? 0;
test('上限滿 → 調返前一日 → 調返今日：都冇額外進度', () => {
  let s = started();
  s = doSet(doSet(s, DAY1).save, DAY1).save;
  const base = otterQ(s);
  const back = doSet(s, DAY0);
  assert.equal(back.quartersGained, 0);
  assert.equal(back.capReached, true);
  assert.equal(back.save.practice.date, '2026-10-05'); // 日期唔會被改細
  const again = doSet(back.save, DAY1);
  assert.equal(again.quartersGained, 0);
  assert.equal(otterQ(again.save), base);
});
test('調去聽日攞 ½ → 調返今日 → 真係到聽日：都唔會再多', () => {
  let s = started();
  s = doSet(doSet(s, DAY1).save, DAY1).save; // 今日 ½
  s = doSet(doSet(s, DAY2).save, DAY2).save; // 預支聽日 ½
  assert.equal(otterQ(s), 4);
  const back = doSet(s, DAY1);
  assert.equal(back.quartersGained, 0);
  const real = doSet(doSet(back.save, DAY2).save, DAY2);
  assert.equal(real.quartersGained, 0);
  assert.equal(otterQ(real.save), 4);
  // 後日先再有
  const d3 = doSet(real.save, DAY3);
  assert.equal(d3.quartersGained, 1);
});
test('亂調時鐘：總練習進度 ≤ ½ × 計數日行過嘅日數', () => {
  let s = started();
  const clock = [DAY1, DAY0, DAY2, DAY1, DAY0, DAY2, DAY1, DAY3, DAY0, DAY2, DAY3, DAY1];
  for (const d of clock) s = doSet(s, d).save;
  // 計數日：10/5、10/6、10/7 → 最多 3 × 2 = 6 個四分一
  assert.ok(otterQ(s) <= 6, `got ${otterQ(s)}`);
  assert.equal(otterQ(s), 6);
});
test('冇日期 / 壞日期 → 當新一日；壞計數唔會俾多咗', () => {
  const s = started();
  const bad: SaveData = { ...s, practice: { ...s.practice, date: 'garbage', quartersToday: 2 } };
  assert.equal(doSet(bad, DAY1).quartersGained, 1);
  const nan: SaveData = { ...s, practice: { ...s.practice, date: '2026-10-05', quartersToday: Number.NaN } };
  assert.equal(doSet(nan, DAY1).quartersGained, 0);
  const neg: SaveData = { ...s, practice: { ...s.practice, date: '2026-10-05', quartersToday: -5 } };
  assert.equal(doSet(doSet(doSet(neg, DAY1).save, DAY1).save, DAY1).save.spirits.otter?.quarters, 2);
});
test('practiceQuartersToday 跟計數日', () => {
  let s = started();
  assert.equal(practiceQuartersToday(s, DAY1), 0);
  s = doSet(s, DAY1).save;
  assert.equal(practiceQuartersToday(s, DAY1), 1);
  assert.equal(practiceQuartersToday(s, DAY0), 1); // 調返轉頭：仍然係 10/5 嘅計數
  assert.equal(practiceQuartersToday(s, DAY2), 0);
});
// ---- 第 1 輪測試報告 #2：3 組練習 → ½ (第 3 組到上限) ----
test('同一日完成 3 組：¼、½、然後到上限 (第 3 組 0)', () => {
  let s = started();
  const gains: number[] = [];
  for (let i = 0; i < 3; i++) {
    const r = doSet(s, DAY1);
    gains.push(r.quartersGained);
    s = r.save;
  }
  assert.deepEqual(gains, [1, 1, 0]);
  assert.equal(otterQ(s), 2);
  assert.deepEqual(evolutionMeter(s, 'otter').slots.slice(0, 2), [2, 0]); // 進化條第一格填咗一半 = ½
});
test('同一組重寫已計嘅字：alreadyCounted，唔會多一粒', () => {
  const s = started();
  const a = recordPracticeSuccess(s, SET[0], DAY1);
  assert.equal(a.alreadyCounted, false);
  const b = recordPracticeSuccess(a.save, SET[0], DAY1);
  assert.equal(b.alreadyCounted, true);
  assert.equal(b.setProgress, 1);
});
test('練習永遠唔會進化；跨過門檻要等下一次關卡結果畫面', () => {
  let s: SaveData = { ...started(), spirits: { otter: { quarters: 15, shownStage: 1 } } };
  const p = doSet(s, DAY1);
  s = p.save;
  assert.equal(activeQuarters(s), 16); // 已夠第一次進化
  assert.equal(s.spirits.otter?.shownStage, 1);
  assert.equal(displayStage(s, 'otter'), 1); // 畫面仲係舊樣
  assert.equal(evolutionMeter(s, 'otter').pending, true);
  // 打小怪：唔進化
  for (let f = 0; f < 3; f++) {
    const r = applyDefeat(s, 1, f, 0);
    assert.equal(r.evolvedTo, null);
    s = r.save;
  }
  // 關卡結果畫面 (打低 boss)：顯示進化
  const r = applyDefeat(s, 1, 3, 0);
  assert.equal(r.evolvedFrom, 1);
  assert.equal(r.evolvedTo, 2);
  assert.equal(displayStage(r.save, 'otter'), 2);
});
test('練習 + 通關可以一次過跳兩階 (由舊樣直接顯示最新階段)', () => {
  const s: SaveData = { ...started(), spirits: { otter: { quarters: 28, shownStage: 1 } } };
  const r = applyDefeat(s, 0, 3, 0);
  assert.equal(r.evolvedFrom, 1);
  assert.equal(r.evolvedTo, 3);
});
test('印寫練習唔會加金幣', () => {
  const r = doSet({ ...started(), coins: 7 }, DAY1);
  assert.equal(r.save.coins, 7);
});

section('金幣');
test('金幣只由 boss 掉落：T1 段 10×4 + T2–T6 15…35', () => {
  assert.deepEqual([...BOSS_COINS], [10, 10, 10, 10, 15, 20, 25, 30, 35]);
  LEVELS.forEach((_, i) => {
    for (let f = 0; f < 3; f++) assert.equal(defeatReward(i, f).coins, 0);
    assert.equal(defeatReward(i, 3).coins, BOSS_COINS[i]);
  });
});
test('打完九關合共 165 金幣，重玩 boss 照掉', () => {
  let s = started();
  for (let i = 0; i < LEVELS.length; i++) s = clearLevel(s, i).save;
  assert.equal(s.coins, 165);
  s = clearLevel(s, LEVELS.length - 1).save;
  assert.equal(s.coins, 200);
  assert.equal(s.stats.coinsEarned, 200);
});
test('寫得差永不扣進度 / 金幣 (隨機戰鬥序列)', () => {
  let s: SaveData = { ...started(), coins: 40 };
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let level = 0; level < LEVELS.length; level++) {
    for (let f = 0; f < 4; f++) {
      let hp = floorMonster(level, f).maxHp;
      while (hp > 0) {
        const tier = (['good', 'okay', 'poor', 'poor'] as const)[Math.floor(rnd() * 4)];
        const before = { q: activeQuarters(s), coins: s.coins };
        hp = resolveAttack(hp, tier).newHp; // 攻擊本身唔掂存檔
        assert.deepEqual({ q: activeQuarters(s), coins: s.coins }, before);
      }
      const prev = { q: activeQuarters(s), coins: s.coins };
      s = applyDefeat(s, level, f, 0).save;
      assert.ok(activeQuarters(s) >= prev.q && s.coins >= prev.coins);
      if (f === 3) assert.equal(activeQuarters(s), prev.q + 4);
    }
  }
});

section('開局 / 精靈');
test('DEFAULT_STARTER 係水獺；ensureDefaultStarter 自動 stage-1', () => {
  assert.equal(DEFAULT_STARTER, 'otter');
  const s = ensureDefaultStarter(defaultSave());
  assert.equal(s.starter, 'otter');
  assert.equal(s.active, 'otter');
  assert.deepEqual(s.spirits, { otter: { quarters: 0, shownStage: 1 } });
  assert.equal(ensureDefaultStarter(s), s); // 已有 starter 唔改
});
test('chooseStarter 只可以揀一次（商店另購精靈仍可用）', () => {
  const s = chooseStarter(defaultSave(), 'bunny');
  assert.equal(s.starter, 'bunny');
  assert.equal(s.active, 'bunny');
  assert.deepEqual(s.spirits, { bunny: { quarters: 0, shownStage: 1 } });
  assert.equal(chooseStarter(s, 'bird'), s);
});
test('通關進度加落出戰精靈；轉精靈唔會扣舊精靈進度', () => {
  let s: SaveData = { ...started(), coins: 100 };
  s = clearLevel(s, 0).save; // otter 通關 1 次
  const r = purchase(s, 'spirit', 'bird');
  assert.ok(r.ok);
  s = setActiveSpirit(r.save, 'bird');
  s = clearLevel(s, 0).save;
  assert.equal(s.spirits.otter?.quarters, 4);
  assert.equal(s.spirits.bird?.quarters, 4);
  assert.equal(setActiveSpirit(s, 'bunny').active, 'bird'); // 未擁有唔可以出戰
});

section('商店');
test('價錢：精靈 100、裝飾 30、特效 50', () => {
  assert.ok(DECORATIONS.every((d) => d.price === 30));
  assert.ok(EFFECTS.filter((e) => e.id !== 'boom').every((e) => e.price === 50));
  const s: SaveData = { ...started(), coins: 99 };
  assert.deepEqual(purchase(s, 'spirit', 'bird'), { ok: false, reason: 'not-enough-coins', save: s });
  const ok = purchase({ ...s, coins: 100 }, 'spirit', 'bird');
  assert.ok(ok.ok && ok.save.coins === 0 && ok.save.spirits.bird?.quarters === 0);
});
test('買裝飾：扣 30，擁有 + 自動戴上；再買 = 已擁有唔扣錢', () => {
  const s: SaveData = { ...started(), coins: 65 };
  const r = purchase(s, 'decoration', 'scarf-red');
  assert.ok(r.ok);
  assert.equal(r.save.coins, 35);
  assert.deepEqual(r.save.ownedDecorations, ['scarf-red']);
  assert.equal(r.save.equipped.neck, 'scarf-red');
  const again = purchase(r.save, 'decoration', 'scarf-red');
  assert.equal(again.ok, false);
  assert.equal(again.save.coins, 35);
  assert.equal(purchase({ ...r.save, coins: 29 }, 'decoration', 'hat-magic').ok, false);
});
test('裝飾可以除下 / 換；同一位置只戴一件', () => {
  let s: SaveData = { ...started(), coins: 60 };
  s = (purchase(s, 'decoration', 'hat-magic') as { save: SaveData }).save;
  s = (purchase(s, 'decoration', 'hat-straw') as { save: SaveData }).save;
  assert.equal(s.equipped.head, 'hat-straw');
  s = toggleDecoration(s, 'hat-magic');
  assert.equal(s.equipped.head, 'hat-magic');
  s = toggleDecoration(s, 'hat-magic');
  assert.equal(s.equipped.head, null);
  assert.equal(toggleDecoration(s, 'bell-gold'), s); // 未買
});
test('買攻擊特效：扣 50，自動使用；預設特效免費已擁有', () => {
  const s: SaveData = { ...started(), coins: 50 };
  assert.deepEqual(s.ownedEffects, ['boom']);
  const r = purchase(s, 'effect', 'rainbow');
  assert.ok(r.ok);
  assert.equal(r.save.coins, 0);
  assert.equal(r.save.equipped.effect, 'rainbow');
  assert.equal(equipEffect(r.save, 'boom').equipped.effect, 'boom');
  assert.equal(equipEffect(r.save, 'snow'), r.save); // 未買
});
test('唔存在嘅貨品 / 已擁有嘅開局精靈買唔到', () => {
  const s: SaveData = { ...started(), coins: 500 };
  assert.deepEqual(purchase(s, 'effect', 'laser'), { ok: false, reason: 'unknown-item', save: s });
  assert.deepEqual(purchase(s, 'spirit', 'otter'), { ok: false, reason: 'already-owned', save: s });
});
test('買嘢唔會改通關進度', () => {
  const s: SaveData = { ...started(), coins: 500, spirits: { otter: { quarters: 30, shownStage: 2 } } };
  const r = purchase(s, 'effect', 'stars');
  assert.equal(activeQuarters(r.save), 30);
});

section('美術清單');
test('每隻精靈 3 階段、每關 4 隻怪獸都有清單項目 + placeholder 檔案', () => {
  const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'game-art', 'placeholder');
  const keys = [
    ...(['otter', 'bird', 'bunny'] as const).flatMap((id) => [1, 2, 3].map((st) => spiritArtKey(id, st as 1 | 2 | 3))),
    ...LEVELS.flatMap((_, i) => [0, 1, 2, 3].map((f) => monsterArtKey(i, f))),
  ];
  for (const k of keys) {
    assert.ok(ART_FILES[k], k);
    assert.ok(ART_FILES[k].placeholder, k);
    assert.ok(existsSync(join(pub, ART_FILES[k].file)), `${ART_FILES[k].file} missing`);
    assert.equal(artSources(k)[0], `/game-art/placeholder/${ART_FILES[k].file}`);
  }
});
test('冇 placeholder 圖嘅項目 (裝飾/特效) 直接用 emoji', () => {
  assert.deepEqual(artSources('deco:hat-magic'), []);
  assert.equal(ART_FILES['deco:hat-magic'].emoji, '🎩');
  assert.deepEqual(artSources('deco:scarf-red'), ['/game-art/placeholder/deco-scarf-red.png']); // 自繪頸巾

});

section('出題去重（同關換怪／換層唔重覆）');
test('orderAvoiding 未出過排先、已出過按最舊先排後並保持排列一致', () => {
  const res = orderAvoiding(['a', 'b', 'c'], ['c', 'a']);
  assert.equal(res[0], 'b');
  assert.deepEqual(res.slice(1), ['c', 'a']);
  assert.equal([...res].sort().join('\0'), ['a', 'b', 'c'].sort().join('\0'));
});

test('applyDefeat 打贏 boss 清空 used；moveTo 第 0 層重開重設 used 為第一題', () => {
  let s = moveTo(started(), 0, 0, 0);
  const first0 = currentBattleTarget(s.dungeon.deck, s.dungeon.itemIdx, []);
  assert.deepEqual(s.dungeon.used, [first0]);

  s = applyDefeat(s, 0, 0, 0).save;
  assert.equal(s.dungeon.floor, 1);
  assert.equal(s.dungeon.used.length, 2);

  const bossClear = applyDefeat(s, 0, 3, 0);
  assert.equal(bossClear.levelCleared, true);
  assert.deepEqual(bossClear.save.dungeon.used, []);

  const restarted = moveTo(s, 0, 0, 0);
  const restartFirst = currentBattleTarget(restarted.dungeon.deck, restarted.dungeon.itemIdx, []);
  assert.deepEqual(restarted.dungeon.used, [restartFirst]);
});

test('模擬每關 300 次通關：題庫未抽完絕不重覆、唔會連出同一題、deck 永遠係 pool 排列', () => {
  for (let levelIdx = 0; levelIdx < LEVELS.length; levelIdx++) {
    for (let iter = 0; iter < 300; iter++) {
      let s = moveTo(started(), levelIdx, 0, 0);
      const shown: string[] = [];
      for (let floor = 0; floor < 4; floor++) {
        const pool = poolFor(levelIdx, deckKindForFloor(floor));
        const poolKey = [...pool].sort().join('\0');
        assert.equal([...s.dungeon.deck].sort().join('\0'), poolKey);
        const q = 1 + Math.floor(Math.random() * 3);
        for (let k = 0; k < q; k++) {
          if (k > 0) {
            s = moveTo(s, levelIdx, floor, s.dungeon.itemIdx + 1, { freshDeck: false });
            assert.equal([...s.dungeon.deck].sort().join('\0'), poolKey);
          }
          const t = currentBattleTarget(s.dungeon.deck, s.dungeon.itemIdx, []);
          if (shown.includes(t)) {
            assert.ok(
              pool.every((p) => shown.includes(p)),
              `level ${levelIdx} floor ${floor} repeated ${t} before pool exhausted`,
            );
          }
          if (pool.length > 1 && shown.length > 0) {
            assert.notEqual(t, shown[shown.length - 1], `level ${levelIdx} floor ${floor} consecutive repeat ${t}`);
          }
          shown.push(t);
        }
        if (floor < 3) {
          s = applyDefeat(s, levelIdx, floor, 0).save;
          s = moveTo(s, levelIdx, floor + 1, 0, { freshDeck: false });
        }
      }
    }
  }
});

summary();
