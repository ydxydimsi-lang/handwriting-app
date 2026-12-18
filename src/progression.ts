// ==========================================
// 遊戲進度規則 (純函數，無 DOM，可喺 Node 測試)
// 規格：/workspace/game-design/progression-spec.md + 用戶最終決定 (2026-10-05)
//  - 每關 = 3 層小怪 + 1 層 boss
//  - 進度用「通關次數」計：打完成關 (3 小怪 + boss) = 通關 1 次，重玩舊關照計。
//    小怪本身唔加進度。永不扣減。
//  - 進化：通關 4 次第一次、8 次第二次 (每隻精靈各自計，加落出戰精靈)
//  - 印寫練習：完成一組 (5 個唔同嘅字寫得好/不錯) = 通關進度 +¼，每日最多 ½ (兩組)
//  - 內部用「四分一」整數 (quarters) 儲存，避免小數誤差：1 次通關 = 4
//  - 進化畫面只會喺地下城關卡結果畫面 (打低 boss) 出現；戰鬥中途、練習都唔會
//  - 金幣：只由 boss 掉落（九關暫 10×4 + 15…35），永不因寫得差而扣減
//  - 商店：新精靈 100、裝飾 30、攻擊特效 50
// ==========================================
import { BOSS_FLOOR, FLOORS_PER_LEVEL, LEVELS, MINION_HP } from './levels';
import { currentBattleTarget, ensureDeck, markSeen, newBattleDeck, type DeckKind } from './battleDeck';

// ---------- 通關進度 / 進化 ----------
/** 1 次通關 = 4 個四分一 */
export const QUARTERS_PER_CLEAR = 4;
/** 進化門檻 (通關次數)：[第一次, 第二次] */
export const EVOLUTION_CLEARS = [4, 8] as const;
/** 進化門檻 (四分一) */
export const EVOLUTION_QUARTERS = [EVOLUTION_CLEARS[0] * QUARTERS_PER_CLEAR, EVOLUTION_CLEARS[1] * QUARTERS_PER_CLEAR] as const;
export type EvolutionStage = 1 | 2 | 3;

/** 由累積進度 (四分一) 計階段 */
export function evolutionStage(quarters: number): EvolutionStage {
  if (quarters >= EVOLUTION_QUARTERS[1]) return 3;
  if (quarters >= EVOLUTION_QUARTERS[0]) return 2;
  return 1;
}

/** 完整通關次數 (向下取整，畀家長睇) */
export const wholeClears = (quarters: number): number => Math.floor(quarters / QUARTERS_PER_CLEAR);

// ---------- 金幣 ----------
/** Boss 掉落金幣 (index = 關卡 index 0–5) */
// T1a/b/c／認識筆劃各 10；T2–T6 沿用舊檔 15…35（金幣暫未重平衡）
export const BOSS_COINS = [10, 10, 10, 10, 15, 20, 25, 30, 35] as const;

// ---------- 地下城 ----------
export const isBossFloor = (floor: number): boolean => floor === BOSS_FLOOR;

export interface FloorMonster {
  name: string;
  emoji: string;
  maxHp: number;
  isBoss: boolean;
  levelIdx: number;
  floor: number;
}

export function floorMonster(levelIdx: number, floor: number): FloorMonster {
  const level = LEVELS[levelIdx];
  if (isBossFloor(floor)) {
    return { ...level.monster, isBoss: true, levelIdx, floor };
  }
  const m = level.minions[floor];
  return { name: m.name, emoji: m.emoji, maxHp: MINION_HP, isBoss: false, levelIdx, floor };
}

export interface Reward {
  /** 通關進度 (四分一)；小怪 = 0，boss (= 通關) = 4 */
  quarters: number;
  coins: number;
}

export function defeatReward(levelIdx: number, floor: number): Reward {
  return isBossFloor(floor)
    ? { quarters: QUARTERS_PER_CLEAR, coins: BOSS_COINS[levelIdx] ?? 0 }
    : { quarters: 0, coins: 0 };
}

// ---------- 精靈 / 商店目錄 ----------
export type SpiritId = 'otter' | 'bird' | 'bunny';
export const SPIRIT_IDS: readonly SpiritId[] = ['otter', 'bird', 'bunny'];
/** 後備預設精靈（水獺）；壞存檔 fallback／ProfileHub 尚未出戰時／admin 解鎖參考 */
export const DEFAULT_STARTER: SpiritId = 'otter';

export interface SpiritInfo {
  id: SpiritId;
  /** 三個階段嘅名 (第一個係 spec 定嘅名) */
  names: [string, string, string];
  element: string;
}

export const SPIRITS: Record<SpiritId, SpiritInfo> = {
  otter: { id: 'otter', names: ['水水獺', '浪浪獺', '海神獺'], element: '水' },
  bird: { id: 'bird', names: ['雷雷雀', '閃電鷹', '雷霆神鳥'], element: '雷' },
  bunny: { id: 'bunny', names: ['葉葉兔', '花花兔', '森林兔王'], element: '葉' },
};

export const spiritName = (id: SpiritId, quarters: number): string => SPIRITS[id].names[evolutionStage(quarters) - 1];

export const SPIRIT_PRICE = 100;
export const DECORATION_PRICE = 30;
export const EFFECT_PRICE = 50;

export type DecorationSlot = 'head' | 'neck' | 'face';
export interface DecorationInfo {
  id: string;
  name: string;
  emoji: string;
  slot: DecorationSlot;
  price: number;
}
export interface EffectInfo {
  id: string;
  name: string;
  emoji: string;
  price: number;
}

export const DECORATIONS: DecorationInfo[] = [
  { id: 'hat-magic', name: '魔術帽', emoji: '🎩', slot: 'head', price: DECORATION_PRICE },
  { id: 'hat-straw', name: '草帽', emoji: '👒', slot: 'head', price: DECORATION_PRICE },
  { id: 'bow-pink', name: '蝴蝶結', emoji: '🎀', slot: 'head', price: DECORATION_PRICE },
  { id: 'scarf-red', name: '頸巾', emoji: '🧣', slot: 'neck', price: DECORATION_PRICE },
  { id: 'bell-gold', name: '小鈴鐺', emoji: '🔔', slot: 'neck', price: DECORATION_PRICE },
  { id: 'glasses-sun', name: '太陽眼鏡', emoji: '🕶️', slot: 'face', price: DECORATION_PRICE },
];

/** 預設攻擊特效 (免費，一開始已擁有) */
export const DEFAULT_EFFECT = 'boom';
export const EFFECTS: EffectInfo[] = [
  { id: DEFAULT_EFFECT, name: '爆爆拳', emoji: '💥', price: 0 },
  { id: 'stars', name: '星星攻擊', emoji: '⭐', price: EFFECT_PRICE },
  { id: 'rainbow', name: '彩虹攻擊', emoji: '🌈', price: EFFECT_PRICE },
  { id: 'snow', name: '雪花攻擊', emoji: '❄️', price: EFFECT_PRICE },
  { id: 'hearts', name: '愛心攻擊', emoji: '💖', price: EFFECT_PRICE },
  { id: 'sparkle', name: '閃閃攻擊', emoji: '✨', price: EFFECT_PRICE },
];

export const findDecoration = (id: string | null | undefined) => DECORATIONS.find((d) => d.id === id);
export const findEffect = (id: string | null | undefined) => EFFECTS.find((e) => e.id === id);

// ---------- 存檔資料 ----------
export const SAVE_VERSION = 3;

export interface SpiritProgress {
  /** 累積通關進度，單位 = 四分一次通關 (整數) */
  quarters: number;
  /** 小朋友已經睇過進化畫面嘅階段 (畫面顯示用呢個；進度可能已經去到更高階段 = 待進化，等關卡結果畫面) */
  shownStage: EvolutionStage;
}

export const newSpirit = (): SpiritProgress => ({ quarters: 0, shownStage: 1 });

/** 印寫練習：一組 = 5 個唔同嘅字；一組 = +1 四分一；每日最多 2 個四分一 (½ 次通關) */
export const PRACTICE_ROUND_SIZE = 5;
export const PRACTICE_QUARTERS_PER_SET = 1;
export const PRACTICE_DAILY_QUARTER_CAP = 2;

export interface PracticeProgress {
  /** 今輪已完成 (寫得好 / 不錯) 嘅唔同目標字 */
  roundTargets: string[];
  /** 計數日 YYYY-MM-DD = 至今見過最新嘅本機日期 (只會向前，見 practiceDay)；quartersToday 屬於呢日 */
  date: string;
  /** 當日已由練習攞嘅進度 (四分一) */
  quartersToday: number;
  /** 累計完成組數 */
  setsCompleted: number;
}

export interface SaveData {
  version: typeof SAVE_VERSION;
  /** 開局精靈；null = 尚未揀（登入後顯示 StarterSelect） */
  starter: SpiritId | null;
  /** 而家出戰嘅精靈 */
  active: SpiritId | null;
  /** 已擁有嘅精靈 + 各自通關進度 */
  spirits: Partial<Record<SpiritId, SpiritProgress>>;
  coins: number;
  ownedDecorations: string[];
  ownedEffects: string[];
  equipped: { head: string | null; neck: string | null; face: string | null; effect: string };
  /** 打到邊：關卡 index / 層 (0–2 小怪, 3 boss) / 牌位置；deck = 洗牌題庫（boss 用較難半邊）；used = 本關已出過嘅題 */
  dungeon: { levelIdx: number; floor: number; itemIdx: number; deck: string[]; deckKind: DeckKind; used: string[] };
  /** 打低過 boss 嘅關卡 id */
  clearedLevels: number[];
  stats: { minionsDefeated: number; bossesDefeated: number; coinsEarned: number };
  practice: PracticeProgress;
}

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    starter: null,
    active: null,
    spirits: {},
    coins: 0,
    ownedDecorations: [],
    ownedEffects: [DEFAULT_EFFECT],
    equipped: { head: null, neck: null, face: null, effect: DEFAULT_EFFECT },
    dungeon: {
      levelIdx: 0,
      floor: 0,
      itemIdx: 0,
      // 預設未洗；開打／換層由 moveTo freshDeck 洗牌（測試同 defaultSave 可比對）
      deck: [...(LEVELS[0]?.items ?? [])],
      deckKind: 'tier',
      used: [],
    },
    clearedLevels: [],
    stats: { minionsDefeated: 0, bossesDefeated: 0, coinsEarned: 0 },
    practice: { roundTargets: [], date: '', quartersToday: 0, setsCompleted: 0 },
  };
}

/** 出戰精靈嘅累積進度 (四分一) */
export const activeQuarters = (s: SaveData): number => (s.active ? s.spirits[s.active]?.quarters ?? 0 : 0);

/** 畫面顯示嘅階段 (未睇過進化畫面就仲係舊樣) */
export function displayStage(s: SaveData, id: SpiritId): EvolutionStage {
  const p = s.spirits[id];
  if (!p) return 1;
  return Math.min(p.shownStage, evolutionStage(p.quarters)) as EvolutionStage;
}
export const stageName = (id: SpiritId, stage: EvolutionStage): string => SPIRITS[id].names[stage - 1];

export interface EvolutionMeter {
  /** 4 格 (每格 = 1 次通關)，每格填咗幾多個四分一 (0–4) */
  slots: number[];
  /** 已經最強形態 */
  maxed: boolean;
  /** 已經夠進度，等關卡結果畫面進化 */
  pending: boolean;
  /** 仲要通關幾多次 (向上取整，冇小數) */
  clearsToGo: number;
}

/** 畫面用：距離下一次進化嘅 4 格進度 (以畫面顯示階段計) */
export function evolutionMeter(s: SaveData, id: SpiritId): EvolutionMeter {
  const q = s.spirits[id]?.quarters ?? 0;
  const shown = displayStage(s, id);
  const from = shown === 1 ? 0 : EVOLUTION_QUARTERS[shown - 2];
  const to = shown === 3 ? null : EVOLUTION_QUARTERS[shown - 1];
  if (to === null) return { slots: [4, 4, 4, 4], maxed: true, pending: false, clearsToGo: 0 };
  const span = to - from;
  const filled = Math.max(0, Math.min(span, q - from));
  const n = span / QUARTERS_PER_CLEAR;
  const slots = Array.from({ length: n }, (_, i) => Math.max(0, Math.min(QUARTERS_PER_CLEAR, filled - i * QUARTERS_PER_CLEAR)));
  return { slots, maxed: false, pending: q >= to, clearsToGo: Math.ceil(Math.max(0, to - q) / QUARTERS_PER_CLEAR) };
}

// ---------- 動作 (全部回傳新 object，唔改舊嘅) ----------

export function chooseStarter(s: SaveData, id: SpiritId): SaveData {
  if (s.starter) return s; // 只可以揀一次
  return { ...s, starter: id, active: id, spirits: { ...s.spirits, [id]: s.spirits[id] ?? newSpirit() } };
}

/** 後備：壞存檔／缺 starter 時自動水獺（正常 UX 由 StarterSelect 處理，唔喺登入自動套用） */
export function ensureDefaultStarter(s: SaveData): SaveData {
  if (s.starter) return s;
  return chooseStarter(s, DEFAULT_STARTER);
}

export interface DefeatResult {
  save: SaveData;
  reward: Reward;
  /** 有進化 (要顯示進化畫面) 就係新階段，否則 null */
  evolvedTo: EvolutionStage | null;
  /** 進化前畫面顯示緊嘅階段 */
  evolvedFrom: EvolutionStage | null;
  /** 打低咗 boss = 呢關完成 */
  levelCleared: boolean;
}

/**
 * 打低一隻怪獸 (小怪或 boss)。小怪：只移去下一層，唔加進度。
 * Boss = 通關：出戰精靈 +4 (1 次通關) 同金幣；進化 (包括練習累積落嚟嘅) 只喺呢度出現。
 */
export function applyDefeat(s: SaveData, levelIdx: number, floor: number, _nextItemIdx: number): DefeatResult {
  const reward = defeatReward(levelIdx, floor);
  const boss = isBossFloor(floor);
  let spirits = s.spirits;
  let evolvedTo: EvolutionStage | null = null;
  let evolvedFrom: EvolutionStage | null = null;
  if (s.active && boss) {
    const prev = s.spirits[s.active] ?? newSpirit();
    const after = prev.quarters + reward.quarters; // 只會加，永不扣減
    const target = evolutionStage(after);
    let shownStage = prev.shownStage;
    if (target > shownStage) {
      evolvedFrom = shownStage;
      evolvedTo = target;
      shownStage = target;
    }
    spirits = { ...s.spirits, [s.active]: { quarters: after, shownStage } };
  }
  const levelId = LEVELS[levelIdx].id;
  const clearedLevels = boss && !s.clearedLevels.includes(levelId) ? [...s.clearedLevels, levelId].sort((x, y) => x - y) : s.clearedLevels;
  const nextFloor = boss ? 0 : Math.min(floor + 1, FLOORS_PER_LEVEL - 1);
  // 換層／通關 = 新一場戰鬥 → 重新洗牌（boss 層用 TIER_BOSS_POOLS），小怪換層避開本關已出題
  const prevUsed = boss ? [] : s.dungeon.used ?? [];
  const built = newBattleDeck(levelIdx, nextFloor, undefined, 0, prevUsed);
  const dungeon = {
    levelIdx,
    floor: nextFloor,
    itemIdx: 0,
    deck: built.deck,
    deckKind: built.deckKind,
    used: boss ? [] : markSeen(prevUsed, built.deck[0] ?? ''),
  };
  return {
    save: {
      ...s,
      spirits,
      coins: s.coins + reward.coins,
      clearedLevels,
      dungeon,
      stats: {
        minionsDefeated: s.stats.minionsDefeated + (boss ? 0 : 1),
        bossesDefeated: s.stats.bossesDefeated + (boss ? 1 : 0),
        coinsEarned: s.stats.coinsEarned + reward.coins,
      },
    },
    reward,
    evolvedTo,
    evolvedFrom,
    levelCleared: boss,
  };
}

/**
 * 移動地下城位置。
 * - freshDeck（預設：換關／換層／itemIdx===0）→ 重新洗牌；boss 層抽較難半邊。
 * - 同一層繼續（打中跳題）→ 沿用 deck，itemIdx 前進，抽完再洗。
 */
export function moveTo(
  s: SaveData,
  levelIdx: number,
  floor = 0,
  itemIdx = 0,
  opts?: { freshDeck?: boolean },
): SaveData {
  const sameFloor = s.dungeon.levelIdx === levelIdx && s.dungeon.floor === floor;
  const fresh = !sameFloor || (opts?.freshDeck ?? itemIdx === 0);
  const resetRun = fresh && floor === 0;
  const baseUsed = resetRun ? [] : s.dungeon.used ?? [];
  const built = fresh
    ? newBattleDeck(levelIdx, floor, undefined, 0, baseUsed)
    : ensureDeck(levelIdx, floor, s.dungeon.deck, s.dungeon.deckKind, itemIdx, undefined, baseUsed);
  const idx = fresh ? 0 : built.itemIdx;
  return {
    ...s,
    dungeon: {
      levelIdx,
      floor,
      itemIdx: idx,
      deck: built.deck,
      deckKind: built.deckKind,
      used: markSeen(baseUsed, currentBattleTarget(built.deck, idx, [])),
    },
  };
}

export type ShopKind = 'spirit' | 'decoration' | 'effect';
export type PurchaseFail = 'unknown-item' | 'already-owned' | 'not-enough-coins';
export type PurchaseResult = { ok: true; save: SaveData } | { ok: false; reason: PurchaseFail; save: SaveData };

export function priceOf(kind: ShopKind, id: string): number | null {
  if (kind === 'spirit') return (SPIRIT_IDS as readonly string[]).includes(id) ? SPIRIT_PRICE : null;
  if (kind === 'decoration') return findDecoration(id)?.price ?? null;
  return findEffect(id)?.price ?? null;
}

export function isOwned(s: SaveData, kind: ShopKind, id: string): boolean {
  if (kind === 'spirit') return id in s.spirits;
  if (kind === 'decoration') return s.ownedDecorations.includes(id);
  return s.ownedEffects.includes(id);
}

/** 買嘢：金幣夠先買得；買咗即刻自動裝備 / 出戰 */
export function purchase(s: SaveData, kind: ShopKind, id: string): PurchaseResult {
  const price = priceOf(kind, id);
  if (price === null) return { ok: false, reason: 'unknown-item', save: s };
  if (isOwned(s, kind, id)) return { ok: false, reason: 'already-owned', save: s };
  if (s.coins < price) return { ok: false, reason: 'not-enough-coins', save: s };
  const coins = s.coins - price;
  if (kind === 'spirit') {
    const sid = id as SpiritId;
    return { ok: true, save: { ...s, coins, spirits: { ...s.spirits, [sid]: newSpirit() } } };
  }
  if (kind === 'decoration') {
    const d = findDecoration(id)!;
    return { ok: true, save: { ...s, coins, ownedDecorations: [...s.ownedDecorations, id], equipped: { ...s.equipped, [d.slot]: id } } };
  }
  return { ok: true, save: { ...s, coins, ownedEffects: [...s.ownedEffects, id], equipped: { ...s.equipped, effect: id } } };
}

export function setActiveSpirit(s: SaveData, id: SpiritId): SaveData {
  return id in s.spirits ? { ...s, active: id } : s;
}

/** 戴上 / 除下裝飾 (再撳一次已戴緊嘅 = 除下) */
export function toggleDecoration(s: SaveData, id: string): SaveData {
  const d = findDecoration(id);
  if (!d || !s.ownedDecorations.includes(id)) return s;
  const cur = s.equipped[d.slot];
  return { ...s, equipped: { ...s.equipped, [d.slot]: cur === id ? null : id } };
}

export function equipEffect(s: SaveData, id: string): SaveData {
  if (id !== 'normal' && !s.ownedEffects.includes(id)) return s;
  return { ...s, equipped: { ...s.equipped, effect: id } };
}

// ---------- 印寫練習進度 ----------

/** 本機日期 YYYY-MM-DD (跟裝置時區) */
export function localDateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export interface PracticeResult {
  save: SaveData;
  /** 呢個字今組已經計咗 (冇新進度) */
  alreadyCounted: boolean;
  /** 今組已完成幾多個字 (0 = 啱啱完成一組) */
  setProgress: number;
  setCompleted: boolean;
  /** 今次加咗幾多進度 (四分一) */
  quartersGained: number;
  /** 完成咗一組但今日練習進度已經儲滿 */
  capReached: boolean;
}

/**
 * 練習每日上限用嘅「計數日」(單調、唔會倒退)：
 *   date = 至今見過最新嘅本機日期 (high-water mark)。
 *   - 今日 > date → 新一日，計數由 0 開始。
 *   - 今日 ≤ date (同一日 / 時鐘被調返轉頭) → 仍然當係 date 嗰日，沿用已攞嘅進度；
 *     **唔會** 將 date 改細，所以「調後 → 調返今日」唔會再開新一日。
 * 結果：無論點樣調時鐘，練習總進度永遠 ≤ ½ ×「計數日」行過嘅日數 —
 * 即係最多只係「預支」咗未來嘅日子，真實日子去到嗰日就唔會再有。
 * (代價：如果部機曾經被調去好遠嘅將來，要等真實日期追返先再有練習進度；
 *  通關進度不受影響。)
 */
export function practiceDay(p: Pick<PracticeProgress, 'date' | 'quartersToday'>, now: Date): { date: string; quartersToday: number; newDay: boolean } {
  const today = localDateKey(now);
  // 冇日期 / 壞咗嘅日期 (唔係 YYYY-MM-DD) → 當新一日；否則字串比較 = 日期比較
  if (!p.date || !/^\d{4}-\d{2}-\d{2}$/.test(p.date) || today > p.date) return { date: today, quartersToday: 0, newDay: true };
  const q = Number.isFinite(p.quartersToday) ? Math.min(PRACTICE_DAILY_QUARTER_CAP, Math.max(0, p.quartersToday)) : PRACTICE_DAILY_QUARTER_CAP;
  return { date: p.date, quartersToday: q, newDay: false };
}

/** 今日 (計數日) 已經由練習攞咗幾多個四分一 — 畀畫面顯示 */
export function practiceQuartersToday(s: SaveData, now: Date): number {
  return practiceDay(s.practice, now).quartersToday;
}

/**
 * 印寫練習寫得好 / 不錯一次。同一組入面同一個字只計一次；
 * 夠 PRACTICE_ROUND_SIZE 個唔同嘅字 = 完成一組 → +¼ 通關進度 (每日最多 ½)。
 * 練習永遠唔會顯示進化 (shownStage 唔變)，留待下一次關卡結果畫面。
 * 時鐘處理見 practiceDay (單調計數日，調時鐘攞唔到額外進度)。
 */
export function recordPracticeSuccess(s: SaveData, target: string, now: Date): PracticeResult {
  const day = practiceDay(s.practice, now);
  const date = day.date;
  let quartersToday = day.quartersToday;
  const already = s.practice.roundTargets.includes(target);
  let roundTargets = already ? s.practice.roundTargets : [...s.practice.roundTargets, target];
  let setsCompleted = s.practice.setsCompleted;
  let spirits = s.spirits;
  let setCompleted = false;
  let quartersGained = 0;
  let capReached = false;
  if (roundTargets.length >= PRACTICE_ROUND_SIZE) {
    setCompleted = true;
    roundTargets = [];
    setsCompleted += 1;
    if (quartersToday < PRACTICE_DAILY_QUARTER_CAP && s.active) {
      const prev = s.spirits[s.active] ?? newSpirit();
      quartersGained = Math.min(PRACTICE_QUARTERS_PER_SET, PRACTICE_DAILY_QUARTER_CAP - quartersToday);
      quartersToday += quartersGained;
      spirits = { ...s.spirits, [s.active]: { quarters: prev.quarters + quartersGained, shownStage: prev.shownStage } };
    } else {
      capReached = true;
    }
  }
  return {
    save: { ...s, spirits, practice: { roundTargets, date, quartersToday, setsCompleted } },
    alreadyCounted: already,
    setProgress: roundTargets.length,
    setCompleted,
    quartersGained,
    capReached,
  };
}
