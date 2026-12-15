// ==========================================
// 玩家生命（愛心）：寫得未達標扣 1 心；歸零＝本場挑戰結束
// 預設 3；大人可設 5。唔改字形評分門檻／怪獸傷害口徑。
// ==========================================
import { PLAYER_HEARTS_DEFAULT, PLAYER_HEARTS_OPTIONS, type PlayerHeartsMax } from './levels';
import type { Tier } from './scoring';

export { PLAYER_HEARTS_DEFAULT, PLAYER_HEARTS_OPTIONS, type PlayerHeartsMax };

export function clampHeartsMax(v: unknown): PlayerHeartsMax {
  return v === 5 ? 5 : PLAYER_HEARTS_DEFAULT;
}

export interface HeartState {
  max: PlayerHeartsMax;
  current: number;
}

export function fullHearts(max: PlayerHeartsMax = PLAYER_HEARTS_DEFAULT): HeartState {
  return { max, current: max };
}

/** 寫得未達標（poor）扣 1 心；好／一般唔扣 */
export function heartsAfterTier(state: HeartState, tier: Tier): HeartState {
  if (tier !== 'poor') return state;
  return { ...state, current: Math.max(0, state.current - 1) };
}

export function isOutOfHearts(state: HeartState): boolean {
  return state.current <= 0;
}
