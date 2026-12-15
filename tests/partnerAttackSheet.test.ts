import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ATTACK_FRAMES, ATTACK_FRAME_MS, attackArtKey, attackFor, ART_FILES, ART_SET, FX_SHEET } from '../src/gameAssets';
import { test, section, summary } from './harness';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const finalDir = join(root, 'public/game-art/final');
const readSrc = (rel: string) => readFileSync(join(root, rel), 'utf8');

section('partner s1 attack sheets registered');

test('attack constants: 5 frames × 84ms (= flightTravelMs)', () => {
  assert.equal(ATTACK_FRAMES, 5);
  assert.equal(ATTACK_FRAME_MS, 84);
  assert.equal(ATTACK_FRAMES * ATTACK_FRAME_MS, FX_SHEET.flightTravelMs);
});

for (const id of ['otter', 'bunny', 'bird'] as const) {
  test(`${id}-1 attack asset registered + file present`, () => {
    const key = attackArtKey(id, 1);
    assert.equal(key, `attack:spirit:${id}:1`);
    const entry = ART_FILES[key];
    assert.ok(entry, `missing ART_FILES[${key}]`);
    assert.equal(entry.file, `${id}-1-attack-sheet.png`);
    const file = join(finalDir, entry.file);
    assert.ok(existsSync(file), `missing ${file}`);
  });

  test(`${id} s2/s3 have no attack sheet entry`, () => {
    assert.equal(ART_FILES[attackArtKey(id, 2)], undefined);
    assert.equal(ART_FILES[attackArtKey(id, 3)], undefined);
  });
}

test('attackFor is gated on ART_SET=final and stage 1', () => {
  const src = readSrc('src/gameAssets.ts');
  assert.match(src, /export function attackFor\([\s\S]*?ART_SET !== 'final'[\s\S]*?stage !== 1/);
  // tsx 無 Vite .env → 通常係 placeholder；build／preview 用 .env final 先會非 null
  if (ART_SET === 'final') {
    for (const id of ['otter', 'bunny', 'bird'] as const) {
      const info = attackFor(id, 1);
      assert.ok(info, id);
      assert.equal(info!.frames, 5);
      assert.equal(info!.frameMs, 84);
      assert.match(info!.url, new RegExp(`${id}-1-attack-sheet\\.png$`));
      assert.equal(attackFor(id, 2), null);
    }
  } else {
    assert.equal(attackFor('otter', 1), null);
  }
});

section('wiring guards');

test('BattleScreen drives partner attack via phase (attacking={partnerAttacking})', () => {
  const src = readSrc('src/BattleScreen.tsx');
  assert.match(src, /attacking=\{partnerAttacking\}/);
  assert.match(src, /useBattleState/);
  assert.match(src, /SpriteAnimator|onAttackComplete/);
  // All dungeon levels share BattleScreen (no L1-only attack fork)
  assert.doesNotMatch(src, /onlyL1|levelIdx\s*===\s*0\s*&&\s*partnerAttack/);
});


test('attack path uses shared decoded sheet cache + keeps underlay until first frame', () => {
  const avatar = readSrc('src/SpiritAvatar.tsx');
  const anim = readSrc('src/SpriteAnimator.tsx');
  const cache = readSrc('src/sheetImageCache.ts');
  assert.match(cache, /warmSheetImage/);
  assert.match(anim, /getCachedSheetImage|warmSheetImage/);
  assert.match(avatar, /warmSheetImage/);
  assert.match(avatar, /onFirstFrame|attackFramePainted/);
  assert.match(readSrc('src/SpriteSheet.tsx'), /paintReady|warmSheetImage/);
});

test('SpiritAvatar plays attack via SpriteAnimator canvas without scaleX(-1)', () => {
  const src = readSrc('src/SpiritAvatar.tsx');
  assert.match(src, /attackFor/);
  assert.match(src, /attacking/);
  assert.match(src, /SpriteAnimator/);
  assert.doesNotMatch(src, /scaleX\(\s*-1\s*\)/);
  assert.match(src, /data-hero-attack/);
  const anim = readSrc('src/SpriteAnimator.tsx');
  assert.match(anim, /drawImage/);
  assert.match(anim, /imageSmoothingEnabled\s*=\s*false/);
  assert.doesNotMatch(anim, /backgroundPosition\s*:/);
  assert.doesNotMatch(anim, /scaleX\(\s*-1\s*\)/);
});

test('scoring thresholds untouched by this pass', () => {
  assert.doesNotMatch(readSrc('src/scoring.ts'), /attack-sheet|ATTACK_FRAME/);
});

test('built dist wires attack-sheet registration template', () => {
  for (const id of ['otter', 'bunny', 'bird'] as const) {
    assert.ok(existsSync(join(finalDir, `${id}-1-attack-sheet.png`)), id);
  }
  const assets = join(root, 'dist/assets');
  assert.ok(existsSync(assets), 'dist/assets missing — run build first');
  const jsFile = readdirSync(assets).find((f) => /^index-.*\.js$/.test(f));
  assert.ok(jsFile, 'no index-*.js in dist');
  const js = readFileSync(join(assets, jsFile!), 'utf8');
  assert.match(js, /attack:spirit:\$\{[^}]+\}:1/);
  assert.match(js, /-1-attack-sheet\.png/);
  assert.match(js, /attack-sheet/);
  assert.match(js, /PARTNER_ATTACK|partnerAttacking/);
  assert.match(js, /data-hero-attack/);
});

summary();
