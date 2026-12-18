// ==========================================
// 戰鬥出題：洗牌 + boss 較難半邊（OT 2026-10-12 必要設計）
// - 小怪層：洗牌 TIERn_ITEMS（LEVELS[n].items）
// - boss 層：只抽 TIER_BOSS_POOLS[n]
// - 抽完再洗；deck 存入 dungeon 以便重開繼續
// ==========================================
import { LEVELS, BOSS_FLOOR } from './levels';
import { TIER_BOSS_POOLS } from './characters';

export type DeckKind = 'tier' | 'boss';

export interface BattleDeckState {
  deck: string[];
  deckKind: DeckKind;
  itemIdx: number;
}

/** Fisher–Yates；預設 Math.random（測試可注入） */
export function shuffle<T>(items: readonly T[], rand: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const t = a[i]!;
    a[i] = a[j]!;
    a[j] = t;
  }
  return a;
}

export function deckKindForFloor(floor: number): DeckKind {
  return floor === BOSS_FLOOR ? 'boss' : 'tier';
}

export function poolFor(levelIdx: number, kind: DeckKind): string[] {
  if (kind === 'boss') {
    return TIER_BOSS_POOLS[levelIdx] ?? LEVELS[levelIdx]?.items ?? [];
  }
  return LEVELS[levelIdx]?.items ?? [];
}

/** 本關已出過嘅題（舊→新、唔重複）；出新題時移去最尾 */
export function markSeen(used: readonly string[], item: string): string[] {
  if (!item) return [...used];
  return [...used.filter((x) => x !== item), item];
}

/** 未出過嘅（洗牌）排先；已出過嘅按最舊先（LRU）排後 */
export function orderAvoiding(
  pool: readonly string[],
  used: readonly string[],
  rand: () => number = Math.random,
): string[] {
  const usedSet = new Set(used);
  const fresh = shuffle(
    pool.filter((x) => !usedSet.has(x)),
    rand,
  );
  const poolCounts = new Map<string, number>();
  for (const x of pool) poolCounts.set(x, (poolCounts.get(x) ?? 0) + 1);
  const result = [...fresh];
  for (const x of result) poolCounts.set(x, (poolCounts.get(x) ?? 0) - 1);
  for (const x of used) {
    const rem = poolCounts.get(x) ?? 0;
    if (rem > 0) {
      result.push(x);
      poolCounts.set(x, rem - 1);
    }
  }
  for (const x of pool) {
    const rem = poolCounts.get(x) ?? 0;
    if (rem > 0) {
      result.push(x);
      poolCounts.set(x, rem - 1);
    }
  }
  return result;
}

/** 為指定關／層建一副新牌（已洗，避開本關已出題） */
export function newBattleDeck(
  levelIdx: number,
  floor: number,
  rand?: () => number,
  itemIdx = 0,
  used: readonly string[] = [],
): BattleDeckState {
  const deckKind = deckKindForFloor(floor);
  const deck = orderAvoiding(poolFor(levelIdx, deckKind), used, rand);
  const len = deck.length;
  return { deck, deckKind, itemIdx: len === 0 ? 0 : ((itemIdx % len) + len) % len };
}

/** 而家呢題 */
export function currentBattleTarget(deck: string[], itemIdx: number, fallback: string[]): string {
  if (deck.length === 0) return fallback[0] ?? '';
  return deck[itemIdx % deck.length]!;
}

/**
 * 確保 dungeon 有正確種類嘅牌；種類唔對／冇牌 → 重新洗。
 * itemIdx 超出就冚旗再洗（抽完再洗）。
 */
export function ensureDeck(
  levelIdx: number,
  floor: number,
  deck: string[] | undefined,
  deckKind: DeckKind | undefined,
  itemIdx: number,
  rand?: () => number,
  used: readonly string[] = [],
): BattleDeckState {
  const want = deckKindForFloor(floor);
  const pool = poolFor(levelIdx, want);
  const ok =
    deckKind === want &&
    Array.isArray(deck) &&
    deck.length === pool.length &&
    deck.length > 0 &&
    // 牌面必須係呢個 pool 嘅排列（唔計次序）
    [...deck].sort().join('\0') === [...pool].sort().join('\0');

  if (!ok) return newBattleDeck(levelIdx, floor, rand, itemIdx, used);

  let idx = itemIdx;
  let d = deck!;
  if (idx >= d.length) {
    d = orderAvoiding(pool, used, rand);
    idx = 0;
  }
  return { deck: d, deckKind: want, itemIdx: idx };
}

/** 下一題；必要時再洗 */
export function advanceDeck(
  levelIdx: number,
  floor: number,
  deck: string[],
  deckKind: DeckKind,
  itemIdx: number,
  rand?: () => number,
  used: readonly string[] = [],
): BattleDeckState {
  const next = itemIdx + 1;
  return ensureDeck(levelIdx, floor, deck, deckKind, next, rand, used);
}
