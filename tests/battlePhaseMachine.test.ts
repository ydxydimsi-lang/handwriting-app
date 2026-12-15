import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveAttack } from '../src/battleRules';
import { DAMAGE } from '../src/levels';
import { ATTACK_FRAMES, ATTACK_FRAME_MS, FX_SHEET } from '../src/gameAssets';
import { test, section, summary } from './harness';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

section('battle phase machine + modules (L1–L6 shared)');

test('phase union and module files exist', () => {
  const hook = read('src/useBattleState.ts');
  for (const ph of ['DRAWING', 'PARTNER_ATTACK', 'PROJECTILE_FLY', 'MONSTER_HIT', 'MONSTER_DEFEAT', 'STAGE_CLEAR']) {
    assert.match(hook, new RegExp(`'${ph}'`));
  }
  assert.match(hook, /export function useBattleState/);
  assert.match(hook, /resolveAttack/);
  assert.doesNotMatch(hook, /DAMAGE\s*=\s*\{|1\s*heart|每次扣\s*1/);
  assert.match(read('src/SpriteAnimator.tsx'), /drawImage/);
  assert.match(read('src/BattleScreen.tsx'), /useBattleState/);
  assert.match(read('src/HandwritingBoard.tsx'), /export function HandwritingBoard/);
});

test('OT scoring lock: resolveAttack still uses DAMAGE tiers', () => {
  assert.equal(DAMAGE.good, 90);
  assert.equal(DAMAGE.okay, 45);
  assert.equal(DAMAGE.poor, 0);
  const kill = resolveAttack(60, 'good');
  assert.equal(kill.damage, 90);
  assert.equal(kill.newHp, 0);
  assert.equal(kill.defeated, true);
  const chip = resolveAttack(180, 'okay');
  assert.equal(chip.damage, 45);
  assert.equal(chip.newHp, 135);
  assert.equal(chip.defeated, false);
});

test('attack sheet timing aligns with flightTravelMs', () => {
  assert.equal(ATTACK_FRAMES * ATTACK_FRAME_MS, FX_SHEET.flightTravelMs);
});

test('BattleScreen is level-agnostic (L1–L6)', () => {
  const src = read('src/BattleScreen.tsx');
  // Uses LEVELS[stageIdx] / shared goTo — not an L1-only component tree
  assert.match(src, /LEVELS\[stageIdx\]/);
  assert.match(src, /advanceFloor/);
  assert.match(src, /partnerAttacking/);
  assert.match(read('src/BattleMode.tsx'), /BattleScreen as BattleMode/);
});

test('HP applied at MONSTER_HIT not before partner attack', () => {
  const hook = read('src/useBattleState.ts');
  const partner = hook.indexOf("setPhase('PARTNER_ATTACK')");
  const hit = hook.indexOf("setPhase('MONSTER_HIT')");
  const setHp = hook.indexOf('setHp(out.newHp)', hit);
  assert.ok(partner > 0 && hit > partner);
  assert.ok(setHp > hit, 'setHp must follow MONSTER_HIT phase enter');
});

summary();
