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

/** 為指定關／層建一副新牌（已洗） */
export function newBattleDeck(levelIdx: number, floor: number, rand?: () => number, itemIdx = 0): BattleDeckState {
  const deckKind = deckKindForFloor(floor);
  const deck = shuffle(poolFor(levelIdx, deckKind), rand);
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

  if (!ok) return newBattleDeck(levelIdx, floor, rand, itemIdx);

  let idx = itemIdx;
  let d = deck!;
  if (idx >= d.length) {
    d = shuffle(pool, rand);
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
): BattleDeckState {
  const next = itemIdx + 1;
  return ensureDeck(levelIdx, floor, deck, deckKind, next, rand);
}
