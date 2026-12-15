// 合體結構篩選（playtest FILTER ONLY）
import assert from 'node:assert/strict';
import { test, section, summary } from './harness.ts';
import { LEVEL3_CHARS, LEVEL4_CHARS, LEVEL5_CHARS, LEVEL6_CHARS } from '../src/characters.ts';
import {
  STRUCTURE_FILTERS,
  filterByStructure,
  structureOf,
  structureGlobalCount,
  normalizeStructure,
} from '../src/structureFilter.ts';

section('結構粗分類');
test('九個 filter id（含 pin／special）', () => {
  assert.deepEqual(
    STRUCTURE_FILTERS.map((f) => f.id),
    ['solo', 'lr', 'tb', 'lcr', 'tmb', 'semi', 'full', 'pin', 'special'],
  );
});
test('normalize：半包圍變體 → semi；品字 → pin', () => {
  assert.equal(normalizeStructure('半包圍（左下包）+ 多部件'), 'semi');
  assert.equal(normalizeStructure('品字'), 'pin');
  assert.equal(normalizeStructure('線條／形狀'), null);
  assert.equal(normalizeStructure('上中下'), 'tmb');
  assert.equal(normalizeStructure('上下'), 'tb');
  assert.equal(normalizeStructure('左中右'), 'lcr');
  assert.equal(normalizeStructure('左右'), 'lr');
  assert.equal(normalizeStructure('特殊'), 'special');
});
test('T3 Phase A 全屬獨體；含午玉…西', () => {
  assert.equal(LEVEL3_CHARS.length, 61);
  for (const c of '午玉止白自由甲申不五六了也文方立用母虫西') {
    assert.ok(LEVEL3_CHARS.includes(c), c);
    assert.equal(structureOf(c), 'solo', c);
  }
});
test('篩選左右只留左右（含多部件）', () => {
  const all = [...LEVEL4_CHARS, ...LEVEL5_CHARS, ...LEVEL6_CHARS];
  const lr = filterByStructure(all, 'lr');
  assert.ok(lr.length > 0);
  assert.ok(lr.every((t) => structureOf(t) === 'lr'));
  assert.ok(lr.includes('明') || lr.includes('好') || lr.includes('打'));
});
test('品字全庫 0 → chip 可隱藏', () => {
  assert.equal(structureGlobalCount('pin'), 0);
});

test('OT 2026-10-26 結構重分類斷言', () => {
  assert.equal(structureOf('時'), 'lr');
  assert.equal(structureOf('題'), 'lr');
  assert.equal(structureOf('夏'), 'tb');
  assert.equal(structureOf('真'), 'tb');
  assert.equal(structureOf('葉'), 'tb');
  assert.equal(structureOf('實'), 'tb');
  assert.equal(structureOf('藥'), 'tb');
  assert.equal(structureOf('寶'), 'tb');
  assert.equal(structureOf('贏'), 'special');
  assert.equal(structureOf('畫'), 'tmb');
  assert.equal(structureOf('愛'), 'tmb');
  assert.equal(structureOf('班'), 'lcr');
  assert.equal(structureOf('樹'), 'lcr');
  assert.equal(structureOf('謝'), 'lcr');
});
test('特殊桶含贏；上中下只剩畫愛', () => {
  assert.ok(structureGlobalCount('special') >= 1);
  assert.equal(structureOf('贏'), 'special');
  assert.equal(normalizeStructure('特殊'), 'special');
  // 上中下粗類僅保留經典三層例
  assert.equal(structureGlobalCount('tmb'), 2);
});

summary();
