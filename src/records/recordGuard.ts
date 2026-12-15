// ==========================================
// 寫字紀錄嘅「保險」(round 5)：
//  - itemKey()：一題嘅身份 (模式 / 關 / 層 / 題號 / 字)；交卷嗰刻記低，寫紀錄前再比對，
//    轉咗題 (或者 token 作廢) 就唔寫舊題嘅紀錄。
//  - safeRecord()：紀錄自己 try/catch，拋錯都唔會影響評分、扣血、轉題。
// 純邏輯，可喺 Node 測試。
// ==========================================
import type { RecordMode } from './types';

export interface ItemIdentity {
  mode: RecordMode;
  levelId: number;
  floor?: number;
  itemIdx: number;
  char: string;
}

export function itemKey(it: ItemIdentity): string {
  return `${it.mode}|${it.levelId}|${it.floor ?? '-'}|${it.itemIdx}|${it.char}`;
}

/** token 仲有效 + 而家顯示緊嘅題目同交卷嗰陣一樣 → 先寫紀錄 */
export function isSameAttempt(tokenCurrent: boolean, startKey: string, currentKey: string): boolean {
  return tokenCurrent && startKey === currentKey;
}

/** 行紀錄 (fire-and-forget)；任何同步錯誤吞咗，返回 false。遊戲流程永遠唔受影響 */
export function safeRecord(fn: () => unknown): boolean {
  try {
    const r = fn();
    if (r && typeof (r as Promise<unknown>).then === 'function') (r as Promise<unknown>).then(undefined, () => {});
    return true;
  } catch {
    return false;
  }
}
