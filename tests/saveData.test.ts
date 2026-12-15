// 本機存檔：版本、壞檔、缺檔、儲存失敗
import assert from 'node:assert/strict';
import { test, section, summary } from './harness.ts';
import { CORRUPT_BACKUP_KEY, SAVE_KEY, loadSave, memoryStore, migrate, sanitize, writeSave, type KeyValueStore } from '../src/saveData.ts';
import { SAVE_VERSION, applyDefeat, chooseStarter, defaultSave, purchase, type SaveData } from '../src/progression.ts';

function played(): SaveData {
  let s = chooseStarter(defaultSave(), 'bird');
  for (let f = 0; f < 4; f++) s = applyDefeat(s, 1, f, f + 1).save;
  s = { ...s, coins: s.coins + 40 };
  const r = purchase(s, 'decoration', 'glasses-sun');
  return r.save;
}

section('基本讀寫');
test('冇存檔 → 新遊戲預設值', () => {
  const r = loadSave(memoryStore());
  assert.equal(r.status, 'new');
  assert.deepEqual(r.save, defaultSave());
  assert.equal(r.save.version, SAVE_VERSION);
});
test('寫入再讀返 → 完全一樣', () => {
  const store = memoryStore();
  const s = played();
  assert.equal(writeSave(s, store), true);
  const r = loadSave(store);
  assert.equal(r.status, 'ok');
  assert.deepEqual(r.save, s);
  assert.equal(JSON.parse(store.getItem(SAVE_KEY)!).version, SAVE_VERSION);
});
test('存檔內容：經驗值、金幣、裝飾、關卡進度都保存', () => {
  const store = memoryStore();
  writeSave(played(), store);
  const s = loadSave(store).save;
  assert.equal(s.spirits.bird?.quarters, 4); // 通關 1 次
  assert.equal(s.coins, 10 + 40 - 30); // T1b boss 金幣 10
  assert.equal(s.equipped.face, 'glasses-sun');
  assert.deepEqual(s.clearedLevels, [2]); // T1b
});

section('壞檔 / 缺欄位');
test('JSON 壞咗 → 唔死機，用新存檔，原文備份', () => {
  const store = memoryStore();
  store.setItem(SAVE_KEY, '{"version":1, "coins": 5');
  const r = loadSave(store);
  assert.equal(r.status, 'corrupt');
  assert.deepEqual(r.save, defaultSave());
  assert.equal(store.getItem(CORRUPT_BACKUP_KEY), '{"version":1, "coins": 5');
});
test('唔係 object (數字 / null / array / 字串) → corrupt', () => {
  for (const t of ['42', 'null', '[]', '"hello"', 'undefined']) {
    const store = memoryStore();
    store.setItem(SAVE_KEY, t);
    assert.equal(loadSave(store).status, 'corrupt', t);
  }
});
test('部分欄位壞咗 → 只修補壞欄位，保留其他進度', () => {
  const store = memoryStore();
  const good = played();
  store.setItem(SAVE_KEY, JSON.stringify({ ...good, coins: 'lots', stats: null, ownedEffects: 'boom', dungeon: { levelIdx: 99, floor: -1, itemIdx: 3.7 } }));
  const r = loadSave(store);
  assert.equal(r.status, 'repaired');
  assert.equal(r.save.coins, 0);
  assert.equal(r.save.spirits.bird?.quarters, 4); // 通關進度保留
  assert.equal(r.save.equipped.face, 'glasses-sun');
  assert.deepEqual(r.save.ownedEffects, ['boom']);
  assert.equal(r.save.dungeon.levelIdx, 0);
  assert.equal(r.save.dungeon.floor, 0);
  assert.equal(r.save.dungeon.itemIdx, 3);
  assert.ok(Array.isArray(r.save.dungeon.deck) && r.save.dungeon.deck.length > 0);
  assert.ok(r.save.dungeon.deckKind === 'tier' || r.save.dungeon.deckKind === 'boss');
  assert.deepEqual(r.save.stats, { minionsDefeated: 0, bossesDefeated: 0, coinsEarned: 0 });
});
test('負數 / NaN / Infinity / 小數 進度同金幣 → 合法整數', () => {
  const s = sanitize({ starter: 'otter', spirits: { otter: { quarters: -5 }, bird: { quarters: 'x' } }, coins: -10 });
  assert.equal(s.spirits.otter?.quarters, 0);
  assert.equal(s.spirits.bird?.quarters, 0);
  assert.equal(sanitize({ spirits: { otter: { quarters: 6.75 } } }).spirits.otter?.quarters, 6); // 永遠整數
  assert.equal(s.coins, 0);
  assert.equal(sanitize({ coins: Infinity }).coins, 0);
  assert.equal(sanitize({ coins: NaN }).coins, 0);
});
test('未知精靈 / 貨品 id 會被過濾；裝備咗但未擁有 → 除下', () => {
  const s = sanitize({
    starter: 'dragon',
    spirits: { dragon: { quarters: 10 }, otter: { quarters: 3 } },
    active: 'dragon',
    ownedDecorations: ['scarf-red', 'scarf-red', 'cape', 7],
    ownedEffects: ['stars', 'laser'],
    equipped: { head: 'hat-magic', neck: 'scarf-red', face: 'scarf-red', effect: 'laser' },
  });
  assert.equal(s.starter, null);
  assert.deepEqual(Object.keys(s.spirits), ['otter']);
  assert.equal(s.active, 'otter');
  assert.deepEqual(s.ownedDecorations, ['scarf-red']);
  assert.deepEqual(s.ownedEffects, ['boom', 'stars']);
  assert.deepEqual(s.equipped, { head: null, neck: 'scarf-red', face: null, effect: 'boom' });
});
test('揀咗開局精靈但 spirits 唔見咗 → 補返 (經驗值 0)', () => {
  const s = sanitize({ starter: 'bunny', spirits: {} });
  assert.deepEqual(s.spirits, { bunny: { quarters: 0, shownStage: 1 } });
  assert.equal(s.active, 'bunny');
});

section('版本');
test('冇版本號嘅舊存檔 → 逐級 migrate 去最新版，保留資料', () => {
  const store = memoryStore();
  store.setItem(SAVE_KEY, JSON.stringify({ starter: 'otter', spirits: { otter: { xp: 30 } }, coins: 45 }));
  const r = loadSave(store);
  assert.equal(r.status, 'repaired');
  assert.equal(r.save.version, SAVE_VERSION);
  assert.equal(r.save.spirits.otter?.quarters, 20); // floor(30 / 6) = 5 次通關
  assert.equal(r.save.coins, 45);
  assert.equal(migrate({}).version, SAVE_VERSION);
});
test('v1 (經驗值) → v2 (通關進度)：floor(xp/6) 次通關，已進化唔會再彈', () => {
  const v1 = {
    version: 1, starter: 'bird', active: 'bird', coins: 80,
    spirits: { bird: { xp: 25 }, otter: { xp: 50 }, bunny: { xp: 5 } },
    ownedDecorations: ['scarf-red'], ownedEffects: ['boom'], equipped: { head: null, neck: 'scarf-red', face: null, effect: 'boom' },
    dungeon: { levelIdx: 2, floor: 1, itemIdx: 4 }, clearedLevels: [1, 2], stats: { minionsDefeated: 12, bossesDefeated: 4, coinsEarned: 80 },
  };
  const store = memoryStore();
  store.setItem(SAVE_KEY, JSON.stringify(v1));
  const r = loadSave(store);
  assert.equal(r.save.version, SAVE_VERSION);
  assert.deepEqual(r.save.spirits, {
    bird: { quarters: 16, shownStage: 2 }, // 25 xp → 4 次通關 (v1 已經睇過第一次進化)
    otter: { quarters: 32, shownStage: 3 }, // 50 xp → 8 次
    bunny: { quarters: 0, shownStage: 1 }, // 5 xp → 0 次
  });
  assert.deepEqual(r.save.practice, { roundTargets: [], date: '', quartersToday: 0, setsCompleted: 0 });
  assert.equal(r.save.coins, 80);
  assert.equal(r.save.equipped.neck, 'scarf-red');
  // 舊 levelIdx 2（L3）→ 新 5（T3）；cleared [1,2] → [1,2,3,5]
  assert.equal(r.save.dungeon.levelIdx, 5);
  assert.equal(r.save.dungeon.floor, 1);
  assert.equal(r.save.dungeon.itemIdx, 4);
  assert.deepEqual(r.save.clearedLevels, [1, 2, 3, 5]);
  assert.ok(r.save.dungeon.deck.length > 0);
  // 再讀一次唔會再 migrate (冇 double convert)
  writeSave(r.save, store);
  assert.deepEqual(loadSave(store).save.spirits, r.save.spirits);
  assert.equal(loadSave(store).status, 'ok');
});
test('練習進度欄位壞咗 → 修補 (上限唔會超過每日 ½)', () => {
  const s = sanitize({ starter: 'otter', practice: { roundTargets: ['一', '一', 3, '二'], date: 'yesterday', quartersToday: 9, setsCompleted: -1 } });
  assert.deepEqual(s.practice, { roundTargets: ['一', '二'], date: '', quartersToday: 2, setsCompleted: 0 });
});
test('待進化 (shownStage) 會保存，唔會因為讀檔而消失', () => {
  const store = memoryStore();
  const s = { ...sanitize({ starter: 'otter' }), spirits: { otter: { quarters: 17, shownStage: 1 as const } } };
  writeSave(s, store);
  assert.deepEqual(loadSave(store).save.spirits.otter, { quarters: 17, shownStage: 1 });
});
test('比 app 新嘅版本 → 讀識嘅欄位，原文備份', () => {
  const store = memoryStore();
  const raw = JSON.stringify({ ...played(), version: 99, newThing: true });
  store.setItem(SAVE_KEY, raw);
  const r = loadSave(store);
  assert.equal(r.status, 'newer-version');
  assert.equal(r.save.spirits.bird?.quarters, 4);
  assert.equal(store.getItem(`${SAVE_KEY}.backup-v99`), raw);
});

section('儲存空間用唔到');
test('getItem / setItem 拋錯 → 唔死機', () => {
  const broken: KeyValueStore = {
    getItem: () => { throw new Error('SecurityError'); },
    setItem: () => { throw new Error('QuotaExceededError'); },
    removeItem: () => { throw new Error('x'); },
  };
  assert.equal(loadSave(broken).status, 'new');
  assert.equal(writeSave(played(), broken), false);
});
test('writeSave 會先 sanitize (唔會寫入壞資料)', () => {
  const store = memoryStore();
  writeSave({ ...played(), coins: -3 } as SaveData, store);
  assert.equal(JSON.parse(store.getItem(SAVE_KEY)!).coins, 0);
});

summary();
