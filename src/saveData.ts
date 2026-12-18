// ==========================================
// 本機存檔 (localStorage)，有版本號，壞檔 / 缺檔都唔會死機
// ------------------------------------------
// - key: SAVE_KEY，內容 { version, ... } (見 progression.ts SaveData)
// - 讀取時逐個欄位檢查；壞咗嘅欄位用預設值，其餘照保留 (唔會因為一個欄位壞
//   就清晒小朋友嘅通關進度 / 金幣)
// - JSON 完全讀唔到：原文備份去 SAVE_KEY + '.corrupt'，再用新存檔
// - 舊版本：經 MIGRATIONS 逐級升級；比 app 新嘅版本：盡量讀識嘅欄位，
//   原文先備份去 SAVE_KEY + '.backup-v<n>' 先至繼續寫
// - localStorage 用唔到 (私隱模式 / 被封鎖)：改用記憶體，遊戲照玩
// ==========================================
import { LEVELS, FLOORS_PER_LEVEL } from './levels';
import { ensureDeck, type DeckKind } from './battleDeck';
import {
  DECORATIONS,
  DEFAULT_EFFECT,
  EFFECTS,
  PRACTICE_DAILY_QUARTER_CAP,
  QUARTERS_PER_CLEAR,
  PRACTICE_ROUND_SIZE,
  SAVE_VERSION,
  SPIRIT_IDS,
  defaultSave,
  evolutionStage,
  findDecoration,
  newSpirit,
  type EvolutionStage,
  type SaveData,
  type SpiritId,
} from './progression';

export const SAVE_KEY = 'hw-adventure-save';
export const CORRUPT_BACKUP_KEY = `${SAVE_KEY}.corrupt`;

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function memoryStore(): KeyValueStore {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
  };
}

let fallback: KeyValueStore | null = null;
/** 瀏覽器 localStorage；用唔到就退回記憶體 */
export function browserStore(): KeyValueStore {
  try {
    const ls = globalThis.localStorage;
    const probe = `${SAVE_KEY}.probe`;
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return (fallback ??= memoryStore());
  }
}

// ---------- 欄位檢查 ----------
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const nonNegInt = (v: unknown, d: number): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : d;
const intIn = (v: unknown, min: number, max: number, d: number): number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : d;
const isSpiritId = (v: unknown): v is SpiritId => typeof v === 'string' && (SPIRIT_IDS as readonly string[]).includes(v);
const idList = (v: unknown, valid: string[]): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && valid.includes(x)))] : [];

/** 將任何 (可能壞咗嘅) object 整理成合法 SaveData */
export function sanitize(raw: unknown): SaveData {
  const d = defaultSave();
  if (!isObj(raw)) return d;

  const spirits: SaveData['spirits'] = {};
  if (isObj(raw.spirits)) {
    for (const id of SPIRIT_IDS) {
      const p = raw.spirits[id];
      if (isObj(p)) {
        const quarters = nonNegInt(p.quarters, 0);
        const max = evolutionStage(quarters);
        // 缺 / 壞 shownStage：當已經睇過 (唔會無端端再彈進化畫面)
        const shownStage = intIn(p.shownStage, 1, 3, max);
        spirits[id] = { quarters, shownStage: Math.min(shownStage, max) as EvolutionStage };
      }
    }
  }
  const starter = isSpiritId(raw.starter) ? raw.starter : null;
  if (starter && !spirits[starter]) spirits[starter] = newSpirit(); // 開局精靈一定擁有
  let active: SpiritId | null = isSpiritId(raw.active) && spirits[raw.active] ? raw.active : null;
  if (!active) active = starter ?? (SPIRIT_IDS.find((id) => spirits[id]) ?? null);

  const ownedDecorations = idList(raw.ownedDecorations, DECORATIONS.map((x) => x.id));
  const ownedEffects = idList(raw.ownedEffects, EFFECTS.map((x) => x.id));
  if (!ownedEffects.includes(DEFAULT_EFFECT)) ownedEffects.unshift(DEFAULT_EFFECT);

  const eq = isObj(raw.equipped) ? raw.equipped : {};
  const slotPick = (slot: 'head' | 'neck' | 'face'): string | null => {
    const v = eq[slot];
    return typeof v === 'string' && ownedDecorations.includes(v) && findDecoration(v)?.slot === slot ? v : null;
  };
  // 'normal' = built-in ink bolt (fx-normal → ink wash); not sold in shop but valid for VFX/tests
  const effect = typeof eq.effect === 'string' && (ownedEffects.includes(eq.effect) || eq.effect === 'normal') ? eq.effect : DEFAULT_EFFECT;

  const dg = isObj(raw.dungeon) ? raw.dungeon : {};
  const levelIdx = intIn(dg.levelIdx, 0, LEVELS.length - 1, 0);
  const floor = intIn(dg.floor, 0, FLOORS_PER_LEVEL - 1, 0);
  const itemIdx = nonNegInt(dg.itemIdx, 0);
  const rawDeck = Array.isArray(dg.deck) ? dg.deck.filter((x): x is string => typeof x === 'string') : undefined;
  const rawKind: DeckKind | undefined = dg.deckKind === 'boss' || dg.deckKind === 'tier' ? dg.deckKind : undefined;
  const used = Array.isArray(dg.used)
    ? [...new Set(dg.used.filter((x): x is string => typeof x === 'string'))].slice(-200)
    : [];
  const built = ensureDeck(levelIdx, floor, rawDeck, rawKind, itemIdx, undefined, used);
  const dungeon = {
    levelIdx,
    floor,
    itemIdx: built.itemIdx,
    deck: built.deck,
    deckKind: built.deckKind,
    used,
  };

  const validLevelIds = LEVELS.map((l) => l.id);
  const clearedLevels = Array.isArray(raw.clearedLevels)
    ? [...new Set(raw.clearedLevels.filter((x): x is number => typeof x === 'number' && validLevelIds.includes(x)))].sort((a, b) => a - b)
    : [];

  const st = isObj(raw.stats) ? raw.stats : {};
  const pr = isObj(raw.practice) ? raw.practice : {};
  const practice = {
    roundTargets: Array.isArray(pr.roundTargets)
      ? [...new Set(pr.roundTargets.filter((x): x is string => typeof x === 'string'))].slice(0, PRACTICE_ROUND_SIZE - 1)
      : [],
    date: typeof pr.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(pr.date) ? pr.date : '',
    quartersToday: Math.min(nonNegInt(pr.quartersToday, 0), PRACTICE_DAILY_QUARTER_CAP),
    setsCompleted: nonNegInt(pr.setsCompleted, 0),
  };
  return {
    version: SAVE_VERSION,
    starter,
    active,
    spirits,
    coins: nonNegInt(raw.coins, 0),
    ownedDecorations,
    ownedEffects,
    equipped: { head: slotPick('head'), neck: slotPick('neck'), face: slotPick('face'), effect },
    dungeon,
    clearedLevels,
    stats: {
      minionsDefeated: nonNegInt(st.minionsDefeated, 0),
      bossesDefeated: nonNegInt(st.bossesDefeated, 0),
      coinsEarned: nonNegInt(st.coinsEarned, 0),
    },
    practice,
  };
}

/**
 * 版本升級：MIGRATIONS[n] 將 version n 升去 n+1。
 * version 0 = 未有版本號嘅舊格式 (例如試玩版)：直接交俾 sanitize 處理。
 * 將來改 schema：SAVE_VERSION + 1，再喺度加一個 migration。
 */
export const MIGRATIONS: Record<number, (old: Obj) => Obj> = {
  0: (old) => ({ ...old, version: 1 }),
  // v1 → v2：經驗值 (xp，小怪 +1 / boss +3，一關 6) 改為通關進度 (四分一)。
  //   通關次數 = floor(xp / 6)，唔夠一關嘅零碎經驗值唔計；
  //   v1 進化畫面係即場顯示 (24/48 xp ≈ 4/8 次通關)，所以 shownStage = 新進度嘅階段。
  //   加入印寫練習進度 (practice)。
  1: (old) => {
    const spirits: Obj = {};
    if (isObj(old.spirits)) {
      for (const [id, p] of Object.entries(old.spirits)) {
        const xp = isObj(p) ? nonNegInt(p.xp, 0) : typeof p === 'number' ? nonNegInt(p, 0) : 0;
        const quarters = Math.floor(xp / 6) * QUARTERS_PER_CLEAR;
        spirits[id] = { quarters, shownStage: evolutionStage(quarters) };
      }
    }
    return { ...old, version: 2, spirits, practice: { roundTargets: [], date: '', quartersToday: 0, setsCompleted: 0 } };
  },
  // v2 → v3：六關 → 九關（T1a/b/c + 認識筆劃 + T2–T6）
  //   舊 cleared id 1（形狀）→ 1,2,3；舊 2…6 → 5…9
  //   dungeon.levelIdx：舊 0…5 → 0,4,5,6,7,8
  2: (old) => {
    const OLD_IDX_TO_NEW = [0, 4, 5, 6, 7, 8] as const;
    const mapCleared = (ids: unknown): number[] => {
      if (!Array.isArray(ids)) return [];
      const out = new Set<number>();
      for (const id of ids) {
        if (typeof id !== 'number' || !Number.isInteger(id)) continue;
        if (id === 1) {
          out.add(1);
          out.add(2);
          out.add(3);
        } else if (id >= 2 && id <= 6) {
          out.add(id + 3);
        } else if (id >= 1 && id <= 9) {
          // 已係新 id（理論上唔會喺 v2 出現）
          out.add(id);
        }
      }
      return [...out].sort((a, b) => a - b);
    };
    const dg = isObj(old.dungeon) ? old.dungeon : {};
    const oldIdx = typeof dg.levelIdx === 'number' && Number.isInteger(dg.levelIdx) ? dg.levelIdx : 0;
    const newIdx = oldIdx >= 0 && oldIdx <= 5 ? OLD_IDX_TO_NEW[oldIdx]! : 0;
    return {
      ...old,
      version: 3,
      clearedLevels: mapCleared(old.clearedLevels),
      dungeon: { ...dg, levelIdx: newIdx },
    };
  },

};

export function migrate(raw: Obj): Obj {
  let v = typeof raw.version === 'number' && Number.isInteger(raw.version) && raw.version >= 0 ? raw.version : 0;
  let cur = raw;
  while (v < SAVE_VERSION) {
    const step = MIGRATIONS[v];
    cur = step ? step(cur) : { ...cur, version: v + 1 };
    v += 1;
  }
  return cur;
}

export interface LoadResult {
  save: SaveData;
  status: 'new' | 'ok' | 'repaired' | 'corrupt' | 'newer-version';
}

export function loadSave(store: KeyValueStore = browserStore()): LoadResult {
  let text: string | null;
  try {
    text = store.getItem(SAVE_KEY);
  } catch {
    return { save: defaultSave(), status: 'new' };
  }
  if (text === null || text === '') return { save: defaultSave(), status: 'new' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = undefined;
  }
  if (!isObj(parsed)) {
    try {
      store.setItem(CORRUPT_BACKUP_KEY, text); // 保留原文，方便日後救資料
    } catch { /* ignore */ }
    return { save: defaultSave(), status: 'corrupt' };
  }
  const newer = typeof parsed.version === 'number' && parsed.version > SAVE_VERSION;
  const save = sanitize(newer ? parsed : migrate(parsed));
  if (newer) {
    try {
      store.setItem(`${SAVE_KEY}.backup-v${parsed.version as number}`, text);
    } catch { /* ignore */ }
    return { save, status: 'newer-version' };
  }
  const same = JSON.stringify(save) === JSON.stringify(parsed);
  return { save, status: same ? 'ok' : 'repaired' };
}

/** 寫入存檔；失敗 (例如儲存空間滿) 回傳 false，遊戲照玩 */
export function writeSave(save: SaveData, store: KeyValueStore = browserStore()): boolean {
  try {
    store.setItem(SAVE_KEY, JSON.stringify(sanitize(save)));
    return true;
  } catch {
    return false;
  }
}

export function clearSave(store: KeyValueStore = browserStore()): void {
  try {
    store.removeItem(SAVE_KEY);
  } catch { /* ignore */ }
}
