// ==========================================
// 攻擊 / 檢查「閘」(純邏輯，可喺 Node 測試)
// 防止同一個筆跡被交兩次 (例如平板 double-tap 攻擊掣：兩下 click 喺同一個 render
// 入面，`busy` state 未更新)、亦防止舊嘅自動清格 timer 喺轉題 / 轉關之後先觸發。
//   begin()      → 開始一次攻擊，攞 token；已經有一次進行緊就回傳 null (唔理第二下)
//   isCurrent(t) → 呢個 token 仲係咪有效 (await / timer 之後要再問)
//   end(t)       → 只有有效 token 先可以完結 (舊 timer 唔會解鎖新嘅一次)
//   cancel()     → 轉題 / 轉關 / 離開畫面：之前所有 token 作廢
// ==========================================
export interface AttackGate {
  begin(): number | null;
  isCurrent(token: number): boolean;
  end(token: number): void;
  cancel(): void;
  readonly busy: boolean;
}

export function createAttackGate(): AttackGate {
  let active: number | null = null;
  let gen = 0;
  return {
    begin() {
      if (active !== null) return null;
      active = ++gen;
      return active;
    },
    isCurrent: (t) => active === t,
    end(t) {
      if (active === t) active = null;
    },
    cancel() {
      active = null;
      gen++;
    },
    get busy() {
      return active !== null;
    },
  };
}
