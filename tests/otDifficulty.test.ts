// OT 檢查 + 難度：練習模式 OT／難度唔改 tier；戰鬥普通漏／多／太遠最多一般、困難可以差；
// offCentre advisory-only；關咗嘅檢查冇提示；小朋友畫面唔顯示難度；
// 輔助：assistanceForDifficulty → loadActiveAssistance → Practice UI
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, section, summary } from './harness.ts';
import { mmahToCanvas, THRESHOLDS, type StrokePoints } from '../src/scoring.ts';
import { judgeHandwriting } from '../src/judge.ts';
import { judgeSubmission } from '../src/childJudge.ts';
import { clearPlan, resolveAttack } from '../src/battleRules.ts';
import { DAMAGE } from '../src/levels.ts';
import {
  ALL_HINT_TEXTS, applyAdvisory, applyDifficulty, assistanceForDifficulty, OT_BATTLE_GRADE_CHECKS,
  OT_CHECK_DEFAULTS, OT_CHECK_IDS, OT_RECORD_CHECKS, OT_TIER_CHECKS, resolveCheckConfig,
  type OtCheckConfig, type OtCheckResults,
} from '../src/otChecks.ts';
import {
  CHILD_ID_KEY, childSettingsKey, DEFAULT_CHILD_SETTINGS, effectiveChecks, generateUuid, getOrCreateChildId,
  loadActiveAssistance, loadActiveChildSettings, loadChildSettings, localSettingsAdapter, sanitizeChildSettings, saveActiveChildSettings,
  withCheck, withDefaultChecks, withDifficulty, withDemoSize, withGridSize, withVisualFxEnabled, type ChildSettings, type ChildSettingsAdapter,
} from '../src/childSettings.ts';
import {
  DEMO_SIZE_BATTLE_PX, DEMO_SIZE_PRACTICE_PX, battleDemoPx, practiceDemoPx, scaleBoardSize,
} from '../src/displaySize.ts';
import { memoryStore } from '../src/saveData.ts';
import { ADULT_GATE_HOLD_MS, createLongPress, type TimerApi } from '../src/adult/longPress.ts';

const here = dirname(fileURLToPath(import.meta.url));
const srcDir = join(here, '..', 'src');
const require = createRequire(import.meta.url);
const dataDir = dirname(require.resolve('hanzi-writer-data/package.json'));
const ref = (c: string): StrokePoints[] =>
  mmahToCanvas((JSON.parse(readFileSync(join(dataDir, `${c}.json`), 'utf8')) as { medians: number[][][] }).medians);

const B = 320;
const toBoard = (r: StrokePoints[]) => r.map((s) => s.map((p) => ({ ...p, x: (p.x * B) / 1024, y: (p.y * B) / 1024 })));
const REF = ref('王');
const GOOD = toBoard(REF);
/** 最後一筆 (橫) 由右向左寫：字形照好，運筆方向唔過 */
const REVERSED = GOOD.map((s, i) => (i === GOOD.length - 1 ? [...s].reverse() : s));
/** 第一同第二筆調轉次序：字形照好，筆順唔過 */
const SWAPPED = [GOOD[1], GOOD[0], ...GOOD.slice(2)];
const DEF = resolveCheckConfig();
const ALL_ON = Object.fromEntries(OT_CHECK_IDS.map((id) => [id, true])) as OtCheckConfig;
const ALL_OFF = Object.fromEntries(OT_CHECK_IDS.map((id) => [id, false])) as OtCheckConfig;
const PASS: OtCheckResults = { strokeCount: 'pass', order: 'pass', direction: 'pass', spacing: 'pass', offCentre: 'pass' };

section('預設開關 (FP 量度：> 5% 預設關)');
test('direction 開、spacing 開、order / strokeCount / offCentre 關', () => {
  assert.deepEqual({ ...OT_CHECK_DEFAULTS }, { strokeCount: false, order: false, direction: true, spacing: true, offCentre: false });
  assert.deepEqual(DEF, OT_CHECK_DEFAULTS);
});

section('練習預設：OT / 難度唔改評級 (純函數)');
test('普通 / 困難：字形好 + 已開檢查唔過 → tier 照好；failed 有紀錄；一句提示；傷害仍 DAMAGE.good', () => {
  for (const d of ['normal', 'hard'] as const) {
    const o = applyDifficulty('good', { ...PASS, direction: 'fail', spacing: 'fail' }, ALL_ON, d);
    assert.equal(o.tier, 'good', d);
    assert.deepEqual(o.failed, ['direction', 'spacing']);
    assert.equal(o.hint, 'direction');
    // HP > DAMAGE.good → 未打死，照前進；典型小怪／boss HP 會一擊殺
    assert.equal(resolveAttack(DAMAGE.good + 1, o.tier).damage, DAMAGE.good);
    assert.equal(resolveAttack(DAMAGE.good + 1, o.tier).advanceItem, true);
    assert.equal(resolveAttack(60, o.tier).defeated, true);
  }
});
test('普通 / 困難：字形一般 + 唔過 → 照一般（唔升唔降）', () => {
  for (const d of ['normal', 'hard'] as const) {
    assert.equal(applyDifficulty('okay', { ...PASS, direction: 'fail' }, ALL_ON, d).tier, 'okay');
  }
});
test('字形差少少：唔出 OT 提示，照差少少', () => {
  assert.deepEqual(applyDifficulty('poor', { ...PASS, direction: 'fail' }, ALL_ON, 'normal'), { tier: 'poor', failed: [], hint: null });
  assert.deepEqual(applyDifficulty('poor', { ...PASS, direction: 'fail' }, ALL_ON, 'hard'), { tier: 'poor', failed: [], hint: null });
});
test('關咗嘅檢查唔過：完全冇影響 (普通 / 困難)', () => {
  const allFail: OtCheckResults = { strokeCount: 'fail', order: 'fail', direction: 'fail', spacing: 'fail', offCentre: 'fail' };
  for (const d of ['normal', 'hard'] as const) {
    assert.deepEqual(applyDifficulty('good', allFail, ALL_OFF, d), { tier: 'good', failed: [], hint: null });
  }
  assert.equal(applyDifficulty('good', { ...PASS, order: 'fail', strokeCount: 'fail', offCentre: 'fail' }, DEF, 'hard').tier, 'good');
});
test('na (唔適用) 唔當唔過', () => {
  const na: OtCheckResults = { strokeCount: 'na', order: 'na', direction: 'na', spacing: 'na', offCentre: 'na' };
  assert.equal(applyDifficulty('good', na, ALL_ON, 'hard').tier, 'good');
});
test('字形門檻冇改 (good 0.065 / okay 0.15)', () => assert.deepEqual({ ...THRESHOLDS }, { good: 0.065, okay: 0.15 }));
test('OT_TIER_CHECKS 空（練習）；OT_BATTLE_GRADE_CHECKS = 筆畫數目+部件距離；OT_RECORD_CHECKS 有四項；offCentre 唔入', () => {
  assert.deepEqual([...OT_TIER_CHECKS], []);
  assert.deepEqual([...OT_BATTLE_GRADE_CHECKS], ['strokeCount', 'spacing']);
  assert.deepEqual([...OT_RECORD_CHECKS], ['strokeCount', 'order', 'direction', 'spacing']);
  assert.ok(!(OT_RECORD_CHECKS as readonly string[]).includes('offCentre'));
});
test('全開 + offCentre 唔過 → 評級唔變；經 advisory 先有提示', () => {
  for (const d of ['normal', 'hard'] as const) {
    const o = applyDifficulty('good', { ...PASS, offCentre: 'fail' }, ALL_ON, d);
    assert.equal(o.tier, 'good');
    assert.deepEqual(o.failed, []);
    assert.equal(o.hint, null);
  }
  const adv = applyAdvisory(applyDifficulty('good', { ...PASS, offCentre: 'fail' }, ALL_ON, 'hard'), 'good', ['offCentre'], ALL_ON);
  assert.equal(adv.tier, 'good');
  assert.deepEqual(adv.advisory, ['offCentre']);
  assert.equal(adv.hint, 'offCentre');
});
test('王寫偏格：offCentre 開 (普通/困難) → 字形好、評級好、只得提示', () => {
  const shifted = GOOD.map((s) => s.map((p) => ({ x: p.x - B * 0.35, y: p.y - B * 0.35 })));
  for (const d of ['normal', 'hard'] as const) {
    const j = judgeHandwriting(shifted, REF, { boardSize: B, difficulty: d, enabled: { ...DEF, offCentre: true } });
    assert.equal(j.shapeTier, 'good');
    assert.equal(j.tier, 'good');
    assert.equal(j.checks.offCentre, 'fail');
    assert.deepEqual(j.failed, []);
    assert.ok(j.advisory.includes('offCentre'));
    assert.equal(j.hint, 'offCentre');
    assert.match(j.hintText ?? '', /請寫在格中/);
  }
});
test('assistanceForDifficulty：普通有描紅+筆順；困難隱藏（評分唔用）', () => {
  assert.deepEqual(assistanceForDifficulty('normal'), { showTracingGuide: true, showStrokeOrderDemo: true });
  assert.deepEqual(assistanceForDifficulty('hard'), { showTracingGuide: false, showStrokeOrderDemo: false });
});
test('loadActiveAssistance：跟大人設定；hard 隱藏兩邊', () => {
  const store = memoryStore();
  const id = getOrCreateChildId(store);
  const adapter = localSettingsAdapter(store);
  assert.deepEqual(loadActiveAssistance({ store, adapter }), { showTracingGuide: true, showStrokeOrderDemo: true });
  adapter.write(id, withDifficulty(DEFAULT_CHILD_SETTINGS, 'hard', 'adult'));
  assert.deepEqual(loadActiveAssistance({ store, adapter }), { showTracingGuide: false, showStrokeOrderDemo: false });
  adapter.write(id, withDifficulty(DEFAULT_CHILD_SETTINGS, 'normal', 'adult'));
  assert.deepEqual(loadActiveAssistance({ store, adapter }), { showTracingGuide: true, showStrokeOrderDemo: true });
});


section('戰鬥難度修訂 2026-10-22（漏／多／太遠）');
test('練習 mode（預設）：MISSING_COVERAGE force-poor 唔封頂；spacing 唔過唔降級', () => {
  const o = applyDifficulty('poor', { ...PASS, strokeCount: 'fail' }, ALL_ON, 'normal', { missingCoverageForced: true });
  assert.equal(o.tier, 'poor');
  const sp = applyDifficulty('good', { ...PASS, spacing: 'fail' }, ALL_ON, 'hard');
  assert.equal(sp.tier, 'good');
});
test('戰鬥普通：missingCoverageForced poor → 封頂 okay；有提示', () => {
  const o = applyDifficulty('poor', { ...PASS, strokeCount: 'fail' }, ALL_ON, 'normal', {
    mode: 'battle',
    missingCoverageForced: true,
  });
  assert.equal(o.tier, 'okay');
  assert.deepEqual(o.failed, ['strokeCount']);
  assert.equal(o.hint, 'strokeCount');
  assert.equal(resolveAttack(60, o.tier).damage, DAMAGE.okay);
});
test('戰鬥困難：missingCoverageForced → 照 poor；唔出 OT 提示', () => {
  const o = applyDifficulty('poor', { ...PASS, strokeCount: 'fail' }, ALL_ON, 'hard', {
    mode: 'battle',
    missingCoverageForced: true,
  });
  assert.equal(o.tier, 'poor');
  assert.deepEqual(o.failed, []);
  assert.equal(o.hint, null);
  assert.equal(resolveAttack(60, o.tier).damage, DAMAGE.poor);
});
test('戰鬥困難：spacing／strokeCount 已開唔過 → 由 good 降到 poor', () => {
  assert.equal(
    applyDifficulty('good', { ...PASS, spacing: 'fail' }, ALL_ON, 'hard', { mode: 'battle' }).tier,
    'poor',
  );
  assert.equal(
    applyDifficulty('okay', { ...PASS, strokeCount: 'fail' }, ALL_ON, 'hard', { mode: 'battle' }).tier,
    'poor',
  );
});
test('戰鬥普通：spacing／strokeCount 唔過 → 唔降到 poor（字形好照好）', () => {
  assert.equal(
    applyDifficulty('good', { ...PASS, spacing: 'fail' }, ALL_ON, 'normal', { mode: 'battle' }).tier,
    'good',
  );
  assert.equal(
    applyDifficulty('okay', { ...PASS, strokeCount: 'fail' }, ALL_ON, 'normal', { mode: 'battle' }).tier,
    'okay',
  );
});
test('戰鬥：direction／order／offCentre 唔改 tier（普通／困難）', () => {
  for (const d of ['normal', 'hard'] as const) {
    assert.equal(
      applyDifficulty('good', { ...PASS, direction: 'fail', order: 'fail', offCentre: 'fail' }, ALL_ON, d, { mode: 'battle' }).tier,
      'good',
      d,
    );
  }
});
test('戰鬥普通：獨立 poor（亂畫／錯字，非 coverage）唔封頂', () => {
  const o = applyDifficulty('poor', PASS, ALL_ON, 'normal', { mode: 'battle', missingCoverageForced: false });
  assert.equal(o.tier, 'poor');
});
test('戰鬥 + 關咗嘅 spacing：困難唔降級', () => {
  assert.equal(
    applyDifficulty('good', { ...PASS, spacing: 'fail' }, { ...ALL_ON, spacing: false }, 'hard', { mode: 'battle' }).tier,
    'good',
  );
});
test('整合：送漏尾筆 — 練習／戰鬥困難 = poor；戰鬥普通 ≤ okay', () => {
  const song = ref('送');
  const miss = toBoard(song).slice(0, -1);
  const practice = judgeHandwriting(miss, song, { boardSize: B, difficulty: 'normal', enabled: DEF, mode: 'practice' });
  assert.equal(practice.shapeTier, 'poor');
  assert.equal(practice.tier, 'poor');
  const battleHard = judgeHandwriting(miss, song, { boardSize: B, difficulty: 'hard', enabled: DEF, mode: 'battle' });
  assert.equal(battleHard.shapeTier, 'poor');
  assert.equal(battleHard.tier, 'poor');
  const battleNormal = judgeHandwriting(miss, song, { boardSize: B, difficulty: 'normal', enabled: DEF, mode: 'battle' });
  assert.equal(battleNormal.shapeTier, 'poor');
  assert.equal(battleNormal.tier, 'okay');
});
test('整合：王寫啱 — 戰鬥普通／困難都係好', () => {
  for (const d of ['normal', 'hard'] as const) {
    const j = judgeHandwriting(GOOD, REF, { boardSize: B, difficulty: d, enabled: DEF, mode: 'battle' });
    assert.equal(j.tier, 'good', d);
  }
});
test('整合：judgeSubmission mode battle vs practice（同一漏筆）', () => {
  const song = ref('送');
  const miss = toBoard(song).slice(0, -1);
  const settings = { ...DEFAULT_CHILD_SETTINGS, difficulty: 'normal' as const };
  const practice = judgeSubmission(miss, song, { boardSize: B, mode: 'practice' }, settings);
  const battle = judgeSubmission(miss, song, { boardSize: B, mode: 'battle' }, settings);
  assert.equal(practice.tier, 'poor');
  assert.equal(battle.tier, 'okay');
  const hardSettings = { ...DEFAULT_CHILD_SETTINGS, difficulty: 'hard' as const };
  assert.equal(judgeSubmission(miss, song, { boardSize: B, mode: 'battle' }, hardSettings).tier, 'poor');
});

section('完整判斷 (王，真實筆畫)');
test('寫啱：普通 / 困難都係好、冇提示', () => {
  for (const d of ['normal', 'hard'] as const) {
    const j = judgeHandwriting(GOOD, REF, { boardSize: B, difficulty: d, enabled: DEF });
    assert.equal(j.tier, 'good');
    assert.equal(j.hintText, null);
  }
});
test('普通 / 困難 + 反方向：字形好 → tier 照好、傷害 DAMAGE.good、照前進；有提示', () => {
  for (const d of ['normal', 'hard'] as const) {
    const j = judgeHandwriting(REVERSED, REF, { boardSize: B, difficulty: d, enabled: DEF });
    assert.equal(j.shapeTier, 'good', d);
    assert.equal(j.checks.direction, 'fail', d);
    assert.equal(j.tier, 'good', d);
    assert.equal(j.hintText, '請由左向右寫', d);
    assert.deepEqual(j.failed, ['direction'], d);
    const out = resolveAttack(DAMAGE.good + 1, j.tier);
    assert.equal(out.damage, DAMAGE.good, d);
    assert.equal(out.advanceItem, true, d);
    assert.equal(resolveAttack(60, j.tier).defeated, true, d);
    assert.deepEqual(clearPlan(j.tier), { clearNow: false, delayMs: 1100 });
  }
});
test('方向檢查關咗：反方向照好、冇提示 (困難都係)', () => {
  const j = judgeHandwriting(REVERSED, REF, { boardSize: B, difficulty: 'hard', enabled: { ...DEF, direction: false } });
  assert.equal(j.checks.direction, 'fail'); // 照記錄
  assert.equal(j.tier, 'good');
  assert.equal(j.hintText, null);
  assert.deepEqual(j.failed, []);
});
test('筆順預設關：調轉筆順照好；大人開咗 → 仍然好 + 提示（唔封頂）', () => {
  const off = judgeHandwriting(SWAPPED, REF, { boardSize: B, difficulty: 'normal', enabled: DEF });
  assert.equal(off.shapeTier, 'good');
  assert.equal(off.checks.order, 'fail');
  assert.equal(off.tier, 'good');
  for (const d of ['normal', 'hard'] as const) {
    const on = judgeHandwriting(SWAPPED, REF, { boardSize: B, difficulty: d, enabled: { ...DEF, order: true } });
    assert.equal(on.tier, 'good', d);
    assert.equal(on.hintText, '請依照筆順書寫', d);
    assert.deepEqual(on.failed, ['order'], d);
  }
});
test('judgeSubmission（預設練習）：難度唔改 tier；關方向檢查先冇提示', () => {
  const hard: ChildSettings = { ...DEFAULT_CHILD_SETTINGS, difficulty: 'hard' };
  const revHard = judgeSubmission(REVERSED, REF, { boardSize: B }, hard);
  const revNormal = judgeSubmission(REVERSED, REF, { boardSize: B }, { ...DEFAULT_CHILD_SETTINGS });
  assert.equal(revHard.tier, 'good');
  assert.equal(revNormal.tier, 'good');
  assert.equal(revHard.shapeTier, revNormal.shapeTier);
  assert.equal(judgeSubmission(REVERSED, REF, { boardSize: B }, withCheck(hard, 'direction', false, 'adult')).tier, 'good');
  assert.equal(judgeSubmission(REVERSED, REF, { boardSize: B }, withCheck(hard, 'direction', false, 'adult')).hintText, null);
});

section('提示 (書面繁中、正面、無數字)');
test('提示冇數字 / 分數，包含 spec 四句', () => {
  for (const h of ALL_HINT_TEXTS) {
    assert.doesNotMatch(h, /[0-9０-９%]|分數|[兩二三四五六七八九十]筆|第.筆/, h);
    assert.ok(h.length <= 16, h);
  }
  for (const h of ['請依照筆順書寫', '請由上向下寫', '請寫齊每一筆', '請寫在格中']) assert.ok(ALL_HINT_TEXTS.includes(h), h);
});

section('小朋友設定 hw-child-settings:<childId>');
test('key 格式 + 冇記錄 = 預設 (普通、預設開關)', () => {
  assert.equal(childSettingsKey('abc'), 'hw-child-settings:abc');
  const s = loadChildSettings('abc', localSettingsAdapter(memoryStore()));
  assert.deepEqual(s, { ...DEFAULT_CHILD_SETTINGS });
  assert.deepEqual(effectiveChecks(s), OT_CHECK_DEFAULTS);
});
test('儲存 → 讀返一樣 (difficulty / enabledChecks / updatedAt / updatedByRole)', () => {
  const store = memoryStore();
  const ad = localSettingsAdapter(store);
  const now = new Date('2026-10-05T04:00:00.000Z');
  const s = withCheck(withDifficulty({ ...DEFAULT_CHILD_SETTINGS }, 'hard', 'adult', now), 'order', true, 'adult', now);
  assert.equal(ad.write('kid1', s), true);
  const raw = JSON.parse(store.getItem('hw-child-settings:kid1')!) as import('../src/childSettings.ts').ChildSettings;
  assert.deepEqual<unknown>(raw, { difficulty: 'hard', heartsMax: 3, demoSize: 'md', gridSize: 'md', visualFxEnabled: true, enabledChecks: { order: true }, updatedAt: now.toISOString(), updatedByRole: 'adult' });
  assert.deepEqual(loadChildSettings('kid1', ad), raw);
  assert.equal(effectiveChecks(raw).order, true);
  assert.equal(effectiveChecks(raw).direction, true);
  // 唔同小朋友唔會共用
  assert.equal(loadChildSettings('kid2', ad).difficulty, 'normal');
});
test('唔放入 SaveData', () => {
  const src = readFileSync(join(srcDir, 'saveData.ts'), 'utf8') + readFileSync(join(srcDir, 'progression.ts'), 'utf8');
  assert.doesNotMatch(src, /difficulty|enabledChecks/);
});
test('壞資料 → 合法預設；未知欄位 / 未知檢查唔理', () => {
  assert.deepEqual(sanitizeChildSettings('x'), { ...DEFAULT_CHILD_SETTINGS });
  assert.deepEqual(sanitizeChildSettings({ difficulty: 'insane', updatedAt: 'nope', updatedByRole: 'hacker', enabledChecks: { bogus: true, spacing: 'yes', order: true } }), {
    difficulty: 'normal', heartsMax: 3, demoSize: 'md', gridSize: 'md', visualFxEnabled: true, updatedAt: null, updatedByRole: 'system', enabledChecks: { order: true },
  });
  const store = memoryStore();
  store.setItem('hw-child-settings:k', '{not json');
  assert.deepEqual(loadChildSettings('k', localSettingsAdapter(store)), { ...DEFAULT_CHILD_SETTINGS });
});
test('還原預設檢查：難度唔變', () => {
  const s = withDefaultChecks(withCheck(withDifficulty({ ...DEFAULT_CHILD_SETTINGS }, 'hard', 'adult'), 'order', true, 'adult'), 'adult');
  assert.equal(s.difficulty, 'hard');
  assert.equal(s.enabledChecks, undefined);
});
test('寫唔到 (私隱模式) → write 回傳 false，唔會 throw', () => {
  const bad = { getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => {} };
  assert.equal(localSettingsAdapter(bad).write('k', { ...DEFAULT_CHILD_SETTINGS }), false);
});
test('adapter 介面：可以換成其他實作 (將來雲端同步)', () => {
  const m = new Map<string, ChildSettings>();
  const cloud: ChildSettingsAdapter = { read: (id) => m.get(id) ?? null, write: (id, s) => (m.set(id, s), true) };
  const store = memoryStore();
  assert.equal(saveActiveChildSettings(withDifficulty({ ...DEFAULT_CHILD_SETTINGS }, 'hard', 'therapist'), { store, adapter: cloud }), true);
  const got = loadActiveChildSettings({ store, adapter: cloud });
  assert.equal(got.difficulty, 'hard');
  assert.equal(got.updatedByRole, 'therapist');
  assert.equal(m.size, 1);
});

section('childId (UUID v4 + 後備)');
const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
test('第一次產生並記低，之後一樣', () => {
  const store = memoryStore();
  const a = getOrCreateChildId(store);
  assert.match(a, V4);
  assert.equal(store.getItem(CHILD_ID_KEY), a);
  assert.equal(getOrCreateChildId(store), a);
});
test('randomUUID 用唔到 → getRandomValues', () => {
  let called = 0;
  const id = generateUuid({ randomUUID: () => { throw new Error('insecure'); }, getRandomValues: (b) => { called++; b.fill(0xab); } });
  assert.equal(called, 1);
  assert.match(id, V4);
});
test('冇 crypto → Math.random', () => {
  assert.match(generateUuid(undefined), V4);
  assert.match(generateUuid({}), V4);
  assert.notEqual(generateUuid({}), generateUuid({}));
});
test('localStorage 寫唔到：照回傳 id', () => {
  const bad = { getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => {} };
  assert.match(getOrCreateChildId(bad), V4);
});
test('設定跟住 childId 存 (hw-child-settings:<childId>)', () => {
  const store = memoryStore();
  saveActiveChildSettings(withDifficulty({ ...DEFAULT_CHILD_SETTINGS }, 'hard', 'adult'), { store });
  const id = store.getItem(CHILD_ID_KEY)!;
  assert.equal(JSON.parse(store.getItem(`hw-child-settings:${id}`)!).difficulty, 'hard');
  assert.equal(loadActiveChildSettings({ store }).difficulty, 'hard');
});

section('大人閘：長撳 3 秒');
function fakeTimers() {
  let now = 0;
  let seq = 0;
  const pending = new Map<number, { at: number; fn: () => void }>();
  const api: TimerApi = {
    set: (fn, ms) => (pending.set(++seq, { at: now + ms, fn }), seq),
    clear: (h) => void pending.delete(h as number),
  };
  const advance = (ms: number) => {
    now += ms;
    for (const [k, t] of pending) if (t.at <= now) { pending.delete(k); t.fn(); }
  };
  return { api, advance };
}
test('ADULT_GATE_HOLD_MS = 3000', () => assert.equal(ADULT_GATE_HOLD_MS, 3000));
test('撳住 2.9 秒放手 → 唔開；撳足 3 秒 → 開一次', () => {
  const t = fakeTimers();
  let opened = 0;
  const lp = createLongPress(() => opened++, t.api);
  lp.start(); t.advance(2900); lp.cancel(); t.advance(5000);
  assert.equal(opened, 0);
  lp.start(); t.advance(2999);
  assert.equal(opened, 0);
  assert.equal(lp.isHolding(), true);
  t.advance(1);
  assert.equal(opened, 1);
  assert.equal(lp.isHolding(), false);
  t.advance(10000);
  assert.equal(opened, 1);
});
test('放手再撳：重新計 3 秒', () => {
  const t = fakeTimers();
  let opened = 0;
  const lp = createLongPress(() => opened++, t.api);
  lp.start(); t.advance(2000); lp.cancel(); lp.start(); t.advance(2000);
  assert.equal(opened, 0);
  t.advance(1000);
  assert.equal(opened, 1);
});

section('小朋友畫面唔顯示難度');
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
test('src/*.tsx (小朋友畫面) 冇難度字眼 / 唔讀設定', () => {
  const files = readdirSync(srcDir).filter((f) => f.endsWith('.tsx'));
  assert.ok(files.includes('BattleMode.tsx') && files.includes('PracticeMode.tsx'));
  for (const f of files) {
    const code = stripComments(readFileSync(join(srcDir, f), 'utf8'));
    assert.doesNotMatch(code, /難度|困難|普通|difficulty|DIFFICULT/i, f);
    if (f !== 'App.tsx') assert.doesNotMatch(code, /childSettings|otChecks|adult\//, f);
  }
});
test('App 經 loadActiveAssistance 傳 showTracingGuide／showStrokeOrderDemo 落 Practice', () => {
  const app = stripComments(readFileSync(join(srcDir, 'App.tsx'), 'utf8'));
  assert.match(app, /loadActiveAssistance/);
  assert.match(app, /showTracingGuide=\{assistance\.showTracingGuide\}/);
  assert.match(app, /showStrokeOrderDemo=\{assistance\.showStrokeOrderDemo\}/);
  const practice = stripComments(readFileSync(join(srcDir, 'PracticeMode.tsx'), 'utf8'));
  assert.match(practice, /showStrokeOrderDemo &&/);
  assert.match(practice, /demo-row/);
  assert.match(practice, /showTracingGuide=\{showTracingGuide\}/);
  const board = stripComments(readFileSync(join(srcDir, 'HandwritingBoard.tsx'), 'utf8'));
  assert.match(board, /showTracingGuide/);
  assert.match(board, /showStrokeOrderDemo/);
  assert.match(board, /showOutline:\s*showTracingGuide/);
  assert.match(board, /!showStrokeOrderDemo/);
});
test('Battle / Practice 經 judgeSubmission 判斷，只顯示 tier 評語 + 一句提示', () => {
  for (const f of ['BattleScreen.tsx', 'PracticeMode.tsx']) {
    const code = stripComments(readFileSync(join(srcDir, f), 'utf8'));
    assert.match(code, /judgeSubmission\(/, f);
    assert.doesNotMatch(code, /analyzeHandwriting|scoreHandwriting/, f);
    assert.match(code, /feedbackSentence\(/, f);
    assert.doesNotMatch(code, /feedback-hint/, f);
    assert.doesNotMatch(code, /judged\.(failed|checks|shapeTier|distance)\b[^,}]*<\//, f);
  }
});
test('App 只放大人閘掣，設定頁喺 src/adult/', () => {
  const code = stripComments(readFileSync(join(srcDir, 'App.tsx'), 'utf8'));
  assert.match(code, /<AdultGate /);
  // P1：大人樞紐 AdultHub（內含 AdultSettings／Records／摘要）
  assert.match(code, /from '\.\/adult\/AdultHub'/);
  const hub = readFileSync(join(srcDir, 'adult/AdultHub.tsx'), 'utf8');
  assert.match(hub, /AdultSettings/);
  assert.match(hub, /Records/);
});

section('Phase1 OT：visualFxEnabled／特效關');
test('預設 visualFxEnabled = true；明確 false 先關', () => {
  assert.equal(DEFAULT_CHILD_SETTINGS.visualFxEnabled, true);
  assert.equal(sanitizeChildSettings({}).visualFxEnabled, true);
  assert.equal(sanitizeChildSettings({ visualFxEnabled: false }).visualFxEnabled, false);
  assert.equal(sanitizeChildSettings({ visualFxEnabled: 'no' }).visualFxEnabled, true);
});
test('withVisualFxEnabled 寫入特效關', () => {
  const now = new Date('2026-11-09T04:00:00.000Z');
  const off = withVisualFxEnabled({ ...DEFAULT_CHILD_SETTINGS }, false, 'adult', now);
  assert.equal(off.visualFxEnabled, false);
  assert.equal(off.updatedByRole, 'adult');
  const on = withVisualFxEnabled(off, true, 'adult', now);
  assert.equal(on.visualFxEnabled, true);
});

section('ot-split：示範字／書寫格大小');
test('預設 demoSize／gridSize = md；壞值回退 md', () => {
  assert.equal(DEFAULT_CHILD_SETTINGS.demoSize, 'md');
  assert.equal(DEFAULT_CHILD_SETTINGS.gridSize, 'md');
  assert.equal(sanitizeChildSettings({ demoSize: 'xl', gridSize: 99 }).demoSize, 'md');
  assert.equal(sanitizeChildSettings({ demoSize: 'lg', gridSize: 'sm' }).demoSize, 'lg');
  assert.equal(sanitizeChildSettings({ demoSize: 'lg', gridSize: 'sm' }).gridSize, 'sm');
});
test('withDemoSize／withGridSize 獨立；困難唔改 size', () => {
  const now = new Date('2026-10-26T04:00:00.000Z');
  let s = withDemoSize({ ...DEFAULT_CHILD_SETTINGS }, 'lg', 'adult', now);
  s = withGridSize(s, 'sm', 'adult', now);
  assert.equal(s.demoSize, 'lg');
  assert.equal(s.gridSize, 'sm');
  assert.equal(s.difficulty, 'normal');
  const hard = withDifficulty(s, 'hard', 'adult', now);
  assert.equal(hard.demoSize, 'lg');
  assert.equal(hard.gridSize, 'sm');
});
test('displaySize 對映：練習 64/96/128；戰鬥 96/128/160；格倍率 0.82/1/1.18', () => {
  assert.deepEqual({ ...DEMO_SIZE_PRACTICE_PX }, { sm: 64, md: 96, lg: 128 });
  assert.deepEqual({ ...DEMO_SIZE_BATTLE_PX }, { sm: 96, md: 128, lg: 160 });
  assert.equal(practiceDemoPx('md'), 96);
  assert.equal(battleDemoPx('lg', false), 160);
  assert.equal(battleDemoPx('lg', true), 128);
  assert.equal(scaleBoardSize(300, 'md'), 300);
  assert.equal(scaleBoardSize(300, 'sm'), Math.round(300 * 0.82));
  assert.equal(scaleBoardSize(300, 'lg'), Math.round(300 * 1.18));
});
test('大人設定頁有示範字大小／書寫格大小兩條', () => {
  const src = readFileSync(join(srcDir, 'adult/AdultSettings.tsx'), 'utf8');
  assert.match(src, /示範字大小/);
  assert.match(src, /書寫格大小/);
  assert.match(src, /withDemoSize/);
  assert.match(src, /withGridSize/);
  assert.match(src, /name="demoSize"/);
  assert.match(src, /name="gridSize"/);
});
test('App 傳 demoSize／gridSize；Practice／Battle 用對映，唔直接讀 childSettings', () => {
  const app = stripComments(readFileSync(join(srcDir, 'App.tsx'), 'utf8'));
  assert.match(app, /demoSize=\{demoSize\}/);
  assert.match(app, /gridSize=\{gridSize\}/);
  assert.match(app, /scaleBoardSize/);
  const practice = stripComments(readFileSync(join(srcDir, 'PracticeMode.tsx'), 'utf8'));
  assert.match(practice, /practiceDemoPx\(demoSize\)/);
  assert.doesNotMatch(practice, /childSettings/);
  const battle = stripComments(readFileSync(join(srcDir, 'BattleScreen.tsx'), 'utf8'));
  assert.match(battle, /battleDemoPx\(demoSize/);
  assert.doesNotMatch(battle, /childSettings/);
});

summary();
