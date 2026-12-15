// 裝飾錨點設定：每隻精靈 × 每個階段都有齊錨點；每件裝飾都對應有效錨點 (placeholder + final 兩套)
import assert from 'node:assert/strict';
import { test, section, summary } from './harness.ts';
import {
  ANCHOR_TYPES,
  DECOR_PLACEMENT,
  FINAL_SPIRIT_ANCHORS,
  FINAL_TUNING,
  PLACEHOLDER_ANCHORS,
  REQUIRED_ANCHORS,
  STAGE_OVERRIDES,
  anchorsFor,
  placeDecoration,
  type AnchorType,
} from '../src/decorAnchors.ts';
import { FINAL_ANCHORS, FINAL_IDLE, FINAL_SUGGESTED_SPIRIT_ANCHORS } from '../src/generated/finalArt.ts';
import { ART_FILES, IDLE_FRAMES, IDLE_FRAME_MS } from '../src/gameAssets.ts';
import { LEVELS } from '../src/levels.ts';
import { DECORATIONS, EFFECTS, SPIRIT_IDS, type EvolutionStage } from '../src/progression.ts';

const STAGES: EvolutionStage[] = [1, 2, 3];
const SETS = ['placeholder', 'final'] as const;
const finite = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
const isAnchor = (t: string) => (ANCHOR_TYPES as readonly string[]).includes(t);
section('精靈錨點 (placeholder + final)');
test('3 隻精靈 × 3 個階段都有設定', () => {
  for (const set of SETS) {
    const A = anchorsFor(set);
    assert.deepEqual(Object.keys(A).sort(), [...SPIRIT_IDS].sort(), set);
    for (const id of SPIRIT_IDS) assert.deepEqual(Object.keys(A[id]).sort(), ['1', '2', '3'], `${set} ${id}`);
  }
});
test('每個階段都有 headTop / eyes / headSide / neck (suggested scarf-seat 含 bird-1)', () => {
  for (const set of SETS) for (const id of SPIRIT_IDS) for (const st of STAGES) {
    const s = anchorsFor(set)[id][st];
    for (const t of REQUIRED_ANCHORS) assert.ok(s[t], `${set} ${id}-${st} 冇 ${t}`);
    assert.ok(s.neck, `${set} ${id}-${st} 冇 neck`);
  }
});
test('placeholder 4 個基本錨點齊晒', () => {
  for (const id of SPIRIT_IDS) for (const st of STAGES) for (const t of ['headTop', 'eyes', 'neck', 'headSide'] as AnchorType[]) assert.ok(PLACEHOLDER_ANCHORS[id][st][t], `${id}-${st}-${t}`);
});
test('錨點數值合理：x,y 0–100%、scale 0–1、rotate ±90°、scaleX 0–1', () => {
  for (const set of SETS) for (const id of SPIRIT_IDS) for (const st of STAGES) for (const t of ANCHOR_TYPES) {
    const a = anchorsFor(set)[id][st][t];
    if (!a) continue;
    const tag = `${set} ${id}-${st}-${t}`;
    assert.ok(finite(a.x) && a.x >= 0 && a.x <= 100, `${tag} x`);
    assert.ok(finite(a.y) && a.y >= 0 && a.y <= 100, `${tag} y`);
    assert.ok(finite(a.scale) && a.scale > 0 && a.scale <= 1, `${tag} scale`);
    assert.ok(finite(a.rotate) && Math.abs(a.rotate) <= 90, `${tag} rotate`);
    if (a.scaleX !== undefined) assert.ok(a.scaleX > 0 && a.scaleX <= 1, `${tag} scaleX`);
  }
});
test('解剖次序合理：頭頂 ≤ 頭殼頂 < 眼 < 頸', () => {
  for (const set of SETS) for (const id of SPIRIT_IDS) for (const st of STAGES) {
    const s = anchorsFor(set)[id][st];
    const tag = `${set} ${id}-${st}`;
    assert.ok(s.headTop!.y < s.eyes!.y, tag);
    if (s.skullTop) assert.ok(s.headTop!.y <= s.skullTop.y && s.skullTop.y < s.eyes!.y, `${tag} skullTop`);
    if (s.neck) assert.ok(s.eyes!.y < s.neck.y, `${tag} neck`);
  }
});

section('final 錨點來源 = suggested_SPIRIT_ANCHORS');
test('generated/finalArt.ts 有齊 9 張精靈圖嘅錨點 (anchors.json + suggested)', () => {
  for (const id of SPIRIT_IDS) for (const st of STAGES) {
    const src = FINAL_ANCHORS[`${id}-${st}`];
    assert.ok(src, `${id}-${st}`);
    for (const t of ['headTop', 'eyes', 'neck', 'headSide'] as const) assert.ok(src[t], `${id}-${st} anchors.json 冇 ${t}`);
    const sug = FINAL_SUGGESTED_SPIRIT_ANCHORS[`${id}-${st}`];
    assert.ok(sug, `suggested ${id}-${st}`);
    for (const t of ['headTop', 'eyes', 'neck', 'headSide'] as const) assert.ok(sug[t], `suggested ${id}-${st} 冇 ${t}`);
  }
});
test('final 裝飾錨點 = suggested + FINAL_TUNING dx/dy/rotate/scaleX (帽 seat = headTop，唔再要 skullTop)', () => {
  for (const id of SPIRIT_IDS) for (const st of STAGES) {
    assert.equal(FINAL_SPIRIT_ANCHORS[id][st].skullTop, undefined, `${id}-${st} skullTop`);
    for (const t of ['headTop', 'eyes', 'neck', 'headSide'] as const) {
      const a = FINAL_SPIRIT_ANCHORS[id][st][t];
      const sug = FINAL_SUGGESTED_SPIRIT_ANCHORS[`${id}-${st}`][t]!;
      const tn = FINAL_TUNING[id][st][t];
      assert.ok(a, `${id}-${st}-${t}`);
      assert.equal(a!.x, sug.x + (tn?.dx ?? 0), `${id}-${st}-${t} x`);
      assert.equal(a!.y, sug.y + (tn?.dy ?? 0), `${id}-${st}-${t} y`);
      assert.equal(a!.scale, tn?.scale ?? sug.scale, `${id}-${st}-${t} scale`);
      assert.equal(a!.rotate, sug.rotate + (tn?.rotate ?? 0), `${id}-${st}-${t} rotate`);
      if (tn?.scaleX) assert.equal(a!.scaleX, tn.scaleX, `${id}-${st}-${t} scaleX`);
    }
  }
});
test('DECOR_PLACEMENT offsets 跟 deco-anchors app_offsets_assumed', () => {
  assert.equal(DECOR_PLACEMENT['hat-straw'].offset?.scale, 1.15);
  assert.equal(DECOR_PLACEMENT['bell-gold'].offset?.scale, 0.5);
  assert.equal(DECOR_PLACEMENT['bell-gold'].offset?.dy, 1);
});

section('裝飾 → 錨點');
test('每件商店裝飾都有 placement，錨點 / fallback 類型有效', () => {
  for (const d of DECORATIONS) {
    const p = DECOR_PLACEMENT[d.id];
    assert.ok(p, `${d.id} 冇 placement`);
    assert.ok(isAnchor(p.anchor), `${d.id} anchor ${p.anchor}`);
    for (const f of p.fallback ?? []) assert.ok(isAnchor(f), `${d.id} fallback ${f}`);
  }
  for (const k of Object.keys(DECOR_PLACEMENT)) assert.ok(DECORATIONS.some((d) => d.id === k), `多咗 ${k}`);
});
test('裝飾類型對應：帽 → 頭殼頂 (後備頭頂)、眼鏡 → 眼、頸巾 / 鈴鐺 → 頸、蝴蝶結 → 頭側', () => {
  for (const h of ['hat-magic', 'hat-straw']) {
    assert.equal(DECOR_PLACEMENT[h].anchor, 'skullTop');
    assert.deepEqual(DECOR_PLACEMENT[h].fallback, ['headTop']);
  }
  assert.equal(DECOR_PLACEMENT['glasses-sun'].anchor, 'eyes');
  assert.equal(DECOR_PLACEMENT['scarf-red'].anchor, 'neck');
  assert.equal(DECOR_PLACEMENT['bell-gold'].anchor, 'neck');
  assert.equal(DECOR_PLACEMENT['bow-pink'].anchor, 'headSide');
});
test('offset / pivot / STAGE_OVERRIDES 數值有效', () => {
  for (const [id, p] of Object.entries(DECOR_PLACEMENT)) {
    const o = p.offset ?? {};
    for (const v of [o.dx, o.dy, o.rotate]) if (v !== undefined) assert.ok(finite(v), id);
    if (o.scale !== undefined) assert.ok(finite(o.scale) && o.scale > 0, id);
    if (p.pivot) assert.ok(p.pivot.x >= 0 && p.pivot.x <= 100 && p.pivot.y >= 0 && p.pivot.y <= 100, id);
  }
  const keys = new Set([...Object.keys(DECOR_PLACEMENT), 'hat']);
  for (const [k, m] of Object.entries(STAGE_OVERRIDES)) {
    const [id, st] = k.split('-');
    assert.ok((SPIRIT_IDS as readonly string[]).includes(id) && ['1', '2', '3'].includes(st), k);
    for (const [d, ov] of Object.entries(m)) {
      assert.ok(keys.has(d), `${k} ${d}`);
      if (ov.scale !== undefined) assert.ok(ov.scale > 0, `${k} ${d}`);
    }
  }
});
test('placeDecoration：每個組合都計到位置，並套用 offset', () => {
  for (const set of SETS) for (const id of SPIRIT_IDS) for (const st of STAGES) for (const d of DECORATIONS) {
    const r = placeDecoration(id, st, d.id, set);
    const tag = `${set} ${id}-${st}-${d.id}`;
    assert.ok(r, tag);
    assert.ok(isAnchor(r.anchor), tag);
    const p = DECOR_PLACEMENT[d.id];
    assert.ok([p.anchor, ...(p.fallback ?? [])].includes(r.anchor), `${tag} 用咗唔喺清單嘅錨點`);
    const anc = anchorsFor(set)[id][st][r.anchor]!;
    const o = p.offset ?? {};
    const ov = set === 'final' ? { ...(p.group ? STAGE_OVERRIDES[`${id}-${st}`]?.[p.group] : {}), ...STAGE_OVERRIDES[`${id}-${st}`]?.[d.id] } : {};
    assert.equal(r.x, anc.x + (o.dx ?? 0) + (ov.dx ?? 0), tag);
    assert.equal(r.y, anc.y + (o.dy ?? 0) + (ov.dy ?? 0), tag);
    assert.equal(r.width, anc.scale * (o.scale ?? 1) * (ov.scale ?? 1), tag);
    assert.equal(r.rotate, anc.rotate + (o.rotate ?? 0) + (ov.rotate ?? 0), tag);
  }
  assert.equal(placeDecoration('otter', 1, 'no-such-deco'), null);
});
test('suggested 落點：帽用 headTop (hat-seat)；鈴鐺/頸巾用 neck；葉葉兔 3 帽喺後面；側面眼鏡壓扁', () => {
  assert.equal(placeDecoration('bird', 1, 'bell-gold', 'final')?.anchor, 'neck');
  assert.equal(placeDecoration('bird', 1, 'scarf-red', 'final')?.anchor, 'neck');
  assert.equal(placeDecoration('otter', 3, 'hat-magic', 'final')?.anchor, 'headTop');
  assert.equal(placeDecoration('otter', 1, 'hat-magic', 'final')?.anchor, 'headTop');
  assert.equal(placeDecoration('bunny', 3, 'hat-straw', 'final')?.layer, 'behind');
  assert.ok((placeDecoration('bird', 2, 'glasses-sun', 'final')?.scaleX ?? 1) < 1, '單眼側面眼鏡要壓扁');
});

section('商店美術檔');
test('6 裝飾 + 6 特效 (+ sheet + flight) + hit/normal/hurt/overlay + hurt monsters 都喺 ART_FILES', () => {
  for (const d of DECORATIONS) assert.ok(ART_FILES[`deco:${d.id}`], d.id);
  for (const e of EFFECTS) {
    assert.ok(ART_FILES[`fx:${e.id}`], e.id);
    assert.ok(ART_FILES[`fx-sheet:${e.id}`], `sheet ${e.id}`);
    assert.ok(ART_FILES[`fx-flight:${e.id}`], `flight ${e.id}`);
    assert.ok(ART_FILES[`fx-flight-sheet:${e.id}`], `flight-sheet ${e.id}`);
  }
  for (const id of ['normal', 'hit', 'hurt-flash', 'hurt-overlay']) {
    assert.ok(ART_FILES[`fx:${id}`], id);
    assert.ok(ART_FILES[`fx-sheet:${id}`], `sheet ${id}`);
  }
  for (const hid of ['l1-minion1', 'l1-boss', 'l3-minion1']) {
    assert.ok(ART_FILES[`hurt:${hid}`], hid);
    assert.ok(ART_FILES[`hurt-sheet:${hid}`], `hurt-sheet ${hid}`);
  }
});
test('fxFlightFor / fxImpactFor / fxHurtFor helpers 存在於 gameAssets', async () => {
  const ga = await import('../src/gameAssets.ts');
  assert.equal(typeof ga.fxFlightFor, 'function');
  assert.equal(typeof ga.fxImpactFor, 'function');
  assert.equal(typeof ga.fxHitSheet, 'function');
  assert.equal(typeof ga.fxHurtFlashSheet, 'function');
  assert.equal(typeof ga.fxHurtOverlaySheet, 'function');
  assert.equal(typeof ga.fxHurtFor, 'function');
  assert.equal(ga.FX_SHEET.flightSize.w / ga.FX_SHEET.flightSize.h, 2);
  assert.ok(ga.FX_SHEET.flightSize.w >= 144, 'flight bolt large enough for phone');
  assert.ok(ga.FX_SHEET.impactSize >= 120, 'impact burst large enough for kids');
  assert.equal(ga.FX_SHEET.hurtFrames, 6);
  assert.equal(ga.FX_SHEET.hurtFlashFrames, 4);
  assert.equal(ga.FX_SHEET.flightTravelMs, 420);
  // normal → ink wash (no impact sheet); shop id → themed sheet key exists
  assert.equal(ga.fxImpactFor('normal'), null);
  assert.ok(ga.HURT_MONSTER_IDS['0:0'] === 'l1-minion1');
  assert.ok(ga.HURT_MONSTER_IDS['5:0'] === 'l3-minion1');
});

section('final 待機動畫資料');

test('每隻精靈 / 怪獸都有 idle 清單項目 + 動畫資料 (4 格 × 180ms)', () => {
  const keys = Object.keys(ART_FILES).filter((k) => /^(spirit|monster):/.test(k));
  assert.equal(keys.length, 9 + LEVELS.length * 4);
  for (const k of keys) {
    assert.ok(ART_FILES[`idle:${k}`], `idle:${k}`);
    // 九關共用 artId 1–6：monster 必須經 artId 對應（唔可用 levelIdx 直讀 FINAL_IDLE）
    let m = FINAL_IDLE[k];
    const mm = /^monster:(\d+):(\d+)$/.exec(k);
    if (mm) {
      const lv = LEVELS[Number(mm[1])];
      assert.ok(lv, `LEVELS ${mm[1]}`);
      m = FINAL_IDLE[`monster:${lv.artId - 1}:${mm[2]}`];
      assert.ok(m?.file.startsWith(`l${lv.artId}-`), `${k} → art l${lv.artId}, got ${m?.file}`);
    }
    assert.ok(m, `FINAL_IDLE ${k}`);
    assert.equal(m.frames, IDLE_FRAMES);
    assert.equal(m.frameMs, IDLE_FRAME_MS);
    assert.equal(m.bob.length, IDLE_FRAMES);
    assert.ok(m.pad >= 0 && m.size > 0, k);
  }
});


test('T3／T1b monster idle 經 artId 對應，唔會播錯主題（紫騎士 vs 蝙蝠）', () => {
  // levelIdx 5 = T3 artId 3 → l3；若誤用 levelIdx 直讀 FINAL_IDLE 會變成 l6 紫騎士
  const t3 = FINAL_IDLE[`monster:${LEVELS[5].artId - 1}:1`];
  assert.ok(t3);
  assert.match(t3.file, /^l3-minion2-idle/);
  assert.notEqual(FINAL_IDLE['monster:5:1']?.file, t3.file); // 舊六關索引同九關 levelIdx 撞車
  const t1b = FINAL_IDLE[`monster:${LEVELS[1].artId - 1}:0`];
  assert.ok(t1b);
  assert.match(t1b.file, /^l1-minion1-idle/);
});

summary();
