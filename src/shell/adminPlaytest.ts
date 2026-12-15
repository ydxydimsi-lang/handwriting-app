// ==========================================
// 管理員本機試玩：全解鎖＋無限金幣（唔接雲）
// ==========================================
import { LEVELS } from '../levels';
import {
  DECORATIONS,
  DEFAULT_EFFECT,
  EFFECTS,
  EVOLUTION_QUARTERS,
  SPIRIT_IDS,
  type SaveData,
  type SpiritId,
  type SpiritProgress,
} from '../progression';

/** 管理員金幣上限（顯示可改為 ∞；購買後會補回） */
export const ADMIN_COIN_BALANCE = 999_999;

/** 補回金幣至管理員餘額（購買／花費後呼叫） */
export function topUpAdminCoins(s: SaveData): SaveData {
  if (s.coins === ADMIN_COIN_BALANCE) return s;
  return { ...s, coins: ADMIN_COIN_BALANCE };
}

/**
 * 進入管理員時套用試玩解鎖：
 * 無限金幣、擁有全部精靈（滿進化進度）、裝飾、特效，並標記全部關卡已通關。
 * 唔改評分／HP／筆順規則。
 */
export function applyAdminPlaytestUnlock(s: SaveData): SaveData {
  const spirits: SaveData['spirits'] = { ...s.spirits };
  const maxQ = EVOLUTION_QUARTERS[1];
  for (const id of SPIRIT_IDS) {
    const prev: SpiritProgress | undefined = spirits[id];
    spirits[id] = {
      quarters: Math.max(prev?.quarters ?? 0, maxQ),
      shownStage: 3,
    };
  }
  // 保留未揀 starter（null）→ App 顯示三選一；已揀則維持
  const starter: SpiritId | null = s.starter;
  const active: SpiritId | null =
    s.active && spirits[s.active] ? s.active : starter;
  const ownedDecorations = [...new Set([...s.ownedDecorations, ...DECORATIONS.map((d) => d.id)])];
  const ownedEffects = [
    ...new Set([DEFAULT_EFFECT, ...s.ownedEffects, ...EFFECTS.map((e) => e.id)]),
  ];
  const clearedLevels = [
    ...new Set([...s.clearedLevels, ...LEVELS.map((l) => l.id)]),
  ].sort((a, b) => a - b);

  return {
    ...s,
    starter,
    active,
    spirits,
    coins: ADMIN_COIN_BALANCE,
    ownedDecorations,
    ownedEffects,
    clearedLevels,
  };
}

/** 畫面顯示用：管理員顯示無限 */
export function formatCoinsDisplay(coins: number, infinite: boolean): string {
  return infinite ? '∞' : String(coins);
}
