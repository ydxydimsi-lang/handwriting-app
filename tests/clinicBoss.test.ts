// 今次地下城首領選擇：bossForPlay fail-closed、權限、下關重設。唔改 DAMAGE。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, section, summary } from './harness.ts';
import { DAMAGE, MINION_HP, LEVELS } from '../src/levels.ts';
import { resolveAttack } from '../src/battleRules.ts';
import { monsterHeartCounts } from '../src/monsterHearts.ts';
import { memoryStore } from '../src/saveData.ts';
import {
  BOSS_TAKES_MORE_WRITES_HINT,
  BOSS_TAKES_MORE_WRITES_LABEL,
  DEFAULT_BOSS_OPTION_LABEL,
  OT_CHILD_FLAGS_PREFIX,
  bossForPlay,
  canSeeOrSetLongerBossPick,
  clearCurrentDungeonRun,
  getCurrentDungeonRun,
  otChildFlagsKey,
  startDungeonRunFromPick,
  type CurrentDungeonRun,
} from '../src/clinicBoss.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (rel: string) => readFileSync(join(root, 'src', rel), 'utf8');

const longerRun = (role: CurrentDungeonRun['pickedByRole'], flag = true): CurrentDungeonRun => ({
  childId: 'child-1',
  bossTakesMoreWrites: flag,
  pickedByRole: role,
  startedAt: '2026-11-13T05:00:00.000Z',
});

section('bossForPlay：只有今次獲准大人明確揀較難先 180／4');
test('DAMAGE、MINION_HP、靜態首領 90 不變', () => {
  assert.deepEqual({ ...DAMAGE }, { good: 90, okay: 45, poor: 0 });
  assert.equal(MINION_HP, 60);
  assert.ok(LEVELS.every((l) => l.monster.maxHp === 90));
});
test('缺、略過、無效、未揀 → 90／2', () => {
  assert.deepEqual(bossForPlay(null), { hearts: 2, hp: 90 });
  assert.deepEqual(bossForPlay(undefined), { hearts: 2, hp: 90 });
  assert.deepEqual(bossForPlay(longerRun('ot', false)), { hearts: 2, hp: 90 });
  assert.deepEqual(bossForPlay(longerRun(null, false)), { hearts: 2, hp: 90 });
  assert.deepEqual(bossForPlay({ childId: 'x', bossTakesMoreWrites: true, pickedByRole: null, startedAt: 't' }), { hearts: 2, hp: 90 });
  assert.deepEqual(bossForPlay({ childId: 'x', bossTakesMoreWrites: true, pickedByRole: 'student' as CurrentDungeonRun['pickedByRole'], startedAt: 't' }), { hearts: 2, hp: 90 });
  assert.deepEqual(bossForPlay({} as CurrentDungeonRun), { hearts: 2, hp: 90 });
});
test('獲准大人明確揀較難 → 180／4；老師／家長／admin 同樣可以', () => {
  for (const role of ['ot', 'teacher', 'parent', 'admin'] as const) {
    assert.deepEqual(bossForPlay(longerRun(role, true)), { hearts: 4, hp: 180 }, role);
  }
});
test('pickedByRole 唔啱或缺失，即使旗標 true 都 fail-closed', () => {
  assert.deepEqual(bossForPlay(longerRun(null, true)), { hearts: 2, hp: 90 });
  assert.equal(bossForPlay(startDungeonRunFromPick({ childId: 'c', adultRole: null, bossTakesMoreWrites: true })).hp, 90);
  assert.equal(startDungeonRunFromPick({ childId: 'c', adultRole: null, bossTakesMoreWrites: true }).bossTakesMoreWrites, false);
});
test('舊 hw-ot-child-flags 同舊 therapy context 唔再生效', () => {
  const store = memoryStore();
  store.setItem(otChildFlagsKey('child-1'), JSON.stringify({ bossTakesMoreWrites: true }));
  store.setItem('hw-adventure-save', '{"dungeon":{}}');
  store.setItem('hw-child-settings:child-1', '{"difficulty":"hard"}');
  clearCurrentDungeonRun();
  assert.equal(getCurrentDungeonRun(), null);
  assert.deepEqual(bossForPlay(getCurrentDungeonRun()), { hearts: 2, hp: 90 });
  // 唯一入口唔讀舊鍵
  const clinic = src('clinicBoss.ts');
  assert.match(clinic, /已作廢|已停用/);
  assert.doesNotMatch(clinic, /playContext\.kind === 'therapy'/);
  assert.doesNotMatch(clinic, /store\.setItem\(otChildFlagsKey/);
  assert.equal(store.getItem(otChildFlagsKey('child-1')) !== null, true);
  assert.ok(OT_CHILD_FLAGS_PREFIX.startsWith('hw-ot-child-flags'));
});
test('小怪永遠 60／2；180 首領一般清 1、好清 2；兩下好或四下一般打倒', () => {
  assert.deepEqual(monsterHeartCounts(MINION_HP, MINION_HP), { max: 2, filled: 2 });
  const { hp } = bossForPlay(longerRun('ot', true));
  assert.equal(hp, 180);
  assert.deepEqual(monsterHeartCounts(hp, hp), { max: 4, filled: 4 });
  assert.deepEqual(monsterHeartCounts(resolveAttack(hp, 'okay').newHp, hp), { max: 4, filled: 3 });
  assert.deepEqual(monsterHeartCounts(resolveAttack(hp, 'good').newHp, hp), { max: 4, filled: 2 });
  assert.equal(resolveAttack(resolveAttack(180, 'good').newHp, 'good').newHp, 0);
  let cur = 180;
  for (let i = 0; i < 4; i++) cur = resolveAttack(cur, 'okay').newHp;
  assert.equal(cur, 0);
  assert.equal(resolveAttack(180, 'poor').damage, 0);
  assert.deepEqual(monsterHeartCounts(180, 180), { max: 4, filled: 4 });
});

section('權限：小朋友隔離；獲准大人可睇可揀');
test('canSeeOrSetLongerBossPick 只對 ot／teacher／parent／admin 為 true', () => {
  for (const role of ['ot', 'teacher', 'parent', 'admin'] as const) {
    assert.equal(canSeeOrSetLongerBossPick(role), true, role);
  }
  assert.equal(canSeeOrSetLongerBossPick(null), false);
  assert.equal(canSeeOrSetLongerBossPick(undefined), false);
});
test('小朋友畫面唔出現選擇；練習模式唔出', () => {
  const app = src('App.tsx');
  assert.match(app, /canSeeOrSetLongerBossPick\(session\.adultRole\)/);
  assert.match(app, /LongerBossPick/);
  assert.match(app, /stagePlayMode\(levelIdx\)[\s\S]*practice[\s\S]*beginBattle|mode === 'practice'/);
  for (const f of ['PracticeMode.tsx', 'shell/ProfileHub.tsx', 'shell/LoginScreen.tsx', 'BattleMode.tsx']) {
    const s = src(f);
    assert.doesNotMatch(s, /LongerBossPick/);
    assert.doesNotMatch(s, /BOSS_TAKES_MORE_WRITES_HINT/);
  }
  const pick = src('LongerBossPick.tsx');
  assert.match(pick, /BOSS_TAKES_MORE_WRITES_LABEL/);
  assert.match(pick, /DEFAULT_BOSS_OPTION_LABEL/);
});

section('今次 run 只放記憶體，下關重設');
test('start／clear 唔寫入會持久嘅存檔；下一關未再揀就 90／2', () => {
  const store = memoryStore();
  store.setItem('hw-adventure-save', '{"probe":1}');
  store.setItem('hw-child-settings:child-1', '{"probe":1}');
  clearCurrentDungeonRun();
  const run = startDungeonRunFromPick({ childId: 'child-1', adultRole: 'parent', bossTakesMoreWrites: true });
  assert.deepEqual(bossForPlay(run), { hearts: 4, hp: 180 });
  assert.equal(getCurrentDungeonRun()?.bossTakesMoreWrites, true);
  assert.equal(store.getItem('hw-adventure-save'), '{"probe":1}');
  assert.equal(store.getItem('hw-child-settings:child-1'), '{"probe":1}');
  assert.equal(store.getItem(otChildFlagsKey('child-1')), null);
  clearCurrentDungeonRun();
  assert.equal(getCurrentDungeonRun(), null);
  assert.deepEqual(bossForPlay(getCurrentDungeonRun()), { hearts: 2, hp: 90 });
});
test('App 返回／登出／下一關會清 run，並且再出選擇時預設不是較難', () => {
  const app = src('App.tsx');
  assert.match(app, /clearCurrentDungeonRun\(\)/);
  assert.match(app, /onRequestNewDungeon=\{requestNewDungeon\}/);
  assert.match(app, /bossMaxHp=\{bossMaxHp\}/);
  assert.match(src('BattleScreen.tsx'), /onRequestNewDungeon\?\.\(stageIdx \+ 1\)|onRequestNewDungeon\(stageIdx \+ 1\)/);
  const pick = src('LongerBossPick.tsx');
  assert.match(pick, /useState\(false\)/);
  assert.match(app, /beginBattle\(next, false\)/);
});

section('文案同大人設定清理');
test('名稱同大人提示正確；標籤唔寫心數／血量／錯字', () => {
  assert.equal(BOSS_TAKES_MORE_WRITES_LABEL, '首領要多寫幾次先打倒');
  assert.equal(DEFAULT_BOSS_OPTION_LABEL, '預設');
  assert.equal(
    BOSS_TAKES_MORE_WRITES_HINT,
    '較適合已經寫得穩、唔易攰、生命唔易扣完的小朋友；短課、年幼、需要較多支援／OPRS 初期建議維持關閉。',
  );
  for (const f of ['LongerBossPick.tsx', 'clinicBoss.ts', 'App.tsx', 'adult/AdultSettings.tsx', 'BattleMode.tsx']) {
    const s = src(f);
    assert.doesNotMatch(s, /領袋|唔易提|唔易擘|4 心|180 血/);
  }
});
test('大人設定頁已移走只限 OT 嘅持久開關；唔再寫 hw-ot-child-flags', () => {
  const settings = src('adult/AdultSettings.tsx');
  assert.doesNotMatch(settings, /bossTakesMoreWrites|clinicBoss|canSeeBossTakesMoreWrites|hw-ot-child-flags/);
  assert.doesNotMatch(src('childSettings.ts'), /bossTakesMoreWrites/);
  assert.doesNotMatch(src('BattleMode.tsx'), /childSettings|clinicBoss|bossForPlay/);
  assert.match(src('App.tsx'), /bossForPlay\(run\)/);
});

summary();
