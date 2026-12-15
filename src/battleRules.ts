// ==========================================
// 戰鬥規則 (純函數，可喺 Node 測試)
// 由 BattleMode.tsx 抽出嚟：
//  - 寫得好 -DAMAGE.good（≥ 最大怪 HP → 一擊殺）、一般 -DAMAGE.okay（= ceil(BOSS_HP/2) → 兩擊殺）、差少少 0 (唔扣血、唔跳題)
//  - 每次攻擊後都自動清空格仔
//  - 打中 (good/okay) 而怪獸未倒先去下一題
// ==========================================
import { DAMAGE } from './levels';
import type { Tier } from './scoring';

/** 打中之後幾耐清格 / 轉題 (ms) — 沿用原本 1100ms */
export const AUTO_CLEAR_DELAY_MS = 1100;

/**
 * 攻擊 / 檢查之後幾時清格 (測試報告 r3 第 2 項)：
 *  - 差少少 (poor)：即刻清格、即刻解鎖。之前等 1.1 秒先清，小朋友喺呢段時間開始寫嘅新筆畫
 *    會俾延遲清格清走，又唔會評分。即刻清 = 之後寫嘅筆畫一定保留、交得到。
 *  - 打中：照舊等 AUTO_CLEAR_DELAY_MS (睇打中動畫) 先清格轉題，期間格仔鎖住。
 */
export function clearPlan(tier: Tier): { clearNow: boolean; delayMs: number } {
  return tier === 'poor' ? { clearNow: true, delayMs: 0 } : { clearNow: false, delayMs: AUTO_CLEAR_DELAY_MS };
}

export interface AttackOutcome {
  damage: number;
  newHp: number;
  defeated: boolean;
  /** 打中而怪獸未倒 → 下一題；差少少 → 留喺同一題再寫 */
  advanceItem: boolean;
  /** 永遠 true：每次攻擊後都清空格仔 */
  clearBoard: true;
}

export function resolveAttack(hp: number, tier: Tier): AttackOutcome {
  const damage = DAMAGE[tier];
  const newHp = Math.max(0, hp - damage);
  return {
    damage,
    newHp,
    defeated: newHp <= 0,
    advanceItem: tier !== 'poor' && newHp > 0,
    clearBoard: true,
  };
}
