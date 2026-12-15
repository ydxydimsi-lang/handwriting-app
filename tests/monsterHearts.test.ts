// 怪獸生命顯示：由 maxHp 推出心數。預設 60／90 仍係 2 心；180 先係 4 心。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, section, summary } from './harness.ts';
import { DAMAGE, MINION_HP, LEVELS } from '../src/levels.ts';
import { resolveAttack } from '../src/battleRules.ts';
import { monsterHeartCounts, monsterHeartMax } from '../src/monsterHearts.ts';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const DEFAULT_BOSS_HP = 90;
const CLINIC_BOSS_HP = 180;

section('怪獸愛心顯示（由 maxHp 推出；唔用每心 15 血）');
test('DAMAGE 維持 good 90 / okay 45 / poor 0；靜態 LEVELS 首領 HP 仍係 90', () => {
  assert.deepEqual({ ...DAMAGE }, { good: 90, okay: 45, poor: 0 });
  assert.equal(MINION_HP, 60);
  assert.ok(LEVELS.every((l) => l.monster.maxHp === DEFAULT_BOSS_HP));
});
test('預設小怪 60、首領 90 開場都係 2／2', () => {
  assert.equal(monsterHeartMax(MINION_HP), 2);
  assert.equal(monsterHeartMax(DEFAULT_BOSS_HP), 2);
  assert.deepEqual(monsterHeartCounts(MINION_HP, MINION_HP), { max: 2, filled: 2 });
  assert.deepEqual(monsterHeartCounts(DEFAULT_BOSS_HP, DEFAULT_BOSS_HP), { max: 2, filled: 2 });
});
test('課堂加長首領 180 開場係 4／4；小怪仍 2', () => {
  assert.equal(monsterHeartMax(CLINIC_BOSS_HP), 4);
  assert.deepEqual(monsterHeartCounts(CLINIC_BOSS_HP, CLINIC_BOSS_HP), { max: 4, filled: 4 });
  assert.deepEqual(monsterHeartCounts(MINION_HP, MINION_HP), { max: 2, filled: 2 });
});
test('一般清 1 心；好清 2 心', () => {
  const minionOk = resolveAttack(MINION_HP, 'okay');
  const bossOk = resolveAttack(DEFAULT_BOSS_HP, 'okay');
  assert.equal(minionOk.damage, 45);
  assert.equal(bossOk.damage, 45);
  assert.deepEqual(monsterHeartCounts(minionOk.newHp, MINION_HP), { max: 2, filled: 1 });
  assert.deepEqual(monsterHeartCounts(bossOk.newHp, DEFAULT_BOSS_HP), { max: 2, filled: 1 });
  const clinicOk = resolveAttack(CLINIC_BOSS_HP, 'okay');
  const clinicGood = resolveAttack(CLINIC_BOSS_HP, 'good');
  assert.deepEqual(monsterHeartCounts(clinicOk.newHp, CLINIC_BOSS_HP), { max: 4, filled: 3 });
  assert.deepEqual(monsterHeartCounts(clinicGood.newHp, CLINIC_BOSS_HP), { max: 4, filled: 2 });
});
test('預設 90／60：好清空兩心／打倒；180 血要兩下好或四下一般', () => {
  assert.deepEqual(monsterHeartCounts(resolveAttack(MINION_HP, 'good').newHp, MINION_HP), { max: 2, filled: 0 });
  assert.deepEqual(monsterHeartCounts(resolveAttack(DEFAULT_BOSS_HP, 'good').newHp, DEFAULT_BOSS_HP), { max: 2, filled: 0 });
  let hp = CLINIC_BOSS_HP;
  hp = resolveAttack(hp, 'good').newHp;
  assert.deepEqual(monsterHeartCounts(hp, CLINIC_BOSS_HP), { max: 4, filled: 2 });
  hp = resolveAttack(hp, 'good').newHp;
  assert.equal(hp, 0);
  assert.deepEqual(monsterHeartCounts(hp, CLINIC_BOSS_HP), { max: 4, filled: 0 });
  hp = CLINIC_BOSS_HP;
  for (let i = 0; i < 4; i++) {
    const r = resolveAttack(hp, 'okay');
    assert.equal(r.damage, 45);
    hp = r.newHp;
  }
  assert.equal(hp, 0);
  assert.deepEqual(monsterHeartCounts(0, CLINIC_BOSS_HP), { max: 4, filled: 0 });
});
test('差少少唔扣血，心數不變', () => {
  const r = resolveAttack(MINION_HP, 'poor');
  assert.equal(r.damage, 0);
  assert.deepEqual(monsterHeartCounts(r.newHp, MINION_HP), { max: 2, filled: 2 });
  const clinic = resolveAttack(CLINIC_BOSS_HP, 'poor');
  assert.equal(clinic.damage, 0);
  assert.deepEqual(monsterHeartCounts(clinic.newHp, CLINIC_BOSS_HP), { max: 4, filled: 4 });
});
test('BattleMode 用 maxHp 換算，唔畫血條百分／傷害飄字，亦唔用每心 15 血', () => {
  const src = readFileSync(join(srcDir, 'BattleScreen.tsx'), 'utf8');
  const helper = readFileSync(join(srcDir, 'monsterHearts.ts'), 'utf8');
  assert.match(src, /monsterHeartCounts\(hp, monster\.maxHp\)/);
  assert.doesNotMatch(src, /DamageFloater/);
  assert.doesNotMatch(src, /hp-bar-ornate|hpPct|hp-fill/);
  assert.doesNotMatch(src, /🖤/);
  assert.doesNotMatch(src, /clinicBoss|bossForPlay|otChildFlags/);
  assert.doesNotMatch(helper, /HP_PER_HEART|maxHp\s*\/\s*15|\/ 15/);
});

summary();
