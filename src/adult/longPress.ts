// ==========================================
// 大人閘：長撳 3 秒先入到大人設定頁 (小朋友隨手撳唔會入)。
// 純計時邏輯 (可喺 Node 用假時鐘測試)；AdultGate.tsx 只係接 pointer 事件。
// ==========================================
export const ADULT_GATE_HOLD_MS = 3000;

export interface TimerApi {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export const browserTimers: TimerApi = {
  set: (fn, ms) => window.setTimeout(fn, ms),
  clear: (h) => window.clearTimeout(h as number),
};

export interface LongPress {
  /** 手指 / 滑鼠撳落 */
  start(): void;
  /** 放手 / 移走 / 取消：未夠鐘就唔開 */
  cancel(): void;
  isHolding(): boolean;
}

/** 撳住夠 holdMs 先 call onUnlock (只一次)；中途放手 = 重新計 */
export function createLongPress(onUnlock: () => void, timers: TimerApi = browserTimers, holdMs: number = ADULT_GATE_HOLD_MS): LongPress {
  let handle: unknown = null;
  return {
    start() {
      if (handle !== null) timers.clear(handle);
      handle = timers.set(() => {
        handle = null;
        onUnlock();
      }, holdMs);
    },
    cancel() {
      if (handle !== null) timers.clear(handle);
      handle = null;
    },
    isHolding: () => handle !== null,
  };
}

// ------------------------------------------
// 防誤入 (round 5)：長撳期間以下情況即刻取消，要放手再重新撳：
//  - 手指 / 滑鼠移動超過 MOVE_CANCEL_PX，或者離開個掣
//  - 有第二隻手指 / 第二個 pointer 掂到畫面 (任何位置)
//  - 接觸面積太大 (手掌)：PointerEvent width / height > PALM_CONTACT_PX
// 純邏輯 (冇 DOM)，AdultGate.tsx 將 pointer 事件餵入嚟。
// ------------------------------------------
export const MOVE_CANCEL_PX = 10;
export const PALM_CONTACT_PX = 40;

export interface PointerSample {
  pointerId: number;
  x: number;
  y: number;
  /** PointerEvent.width / height (CSS px)；唔支援嘅瀏覽器係 1 或 undefined */
  width?: number;
  height?: number;
  pointerType?: string;
  isPrimary?: boolean;
}

/** 接觸面積大過手指 → 當係手掌 (滑鼠永遠唔係) */
export function isPalmContact(p: PointerSample, limit: number = PALM_CONTACT_PX): boolean {
  if (p.pointerType === 'mouse') return false;
  const w = Number.isFinite(p.width) ? (p.width as number) : 0;
  const h = Number.isFinite(p.height) ? (p.height as number) : 0;
  return Math.max(w, h) > limit;
}

export type CancelReason = 'release' | 'moved' | 'left' | 'multi-touch' | 'palm';

export interface GuardedLongPress {
  /** window 層：畫面任何位置有 pointer 撳落 (包括個掣本身) */
  anyPointerDown(p: PointerSample): void;
  /** window 層：任何 pointer 放手 / 取消 */
  anyPointerUp(pointerId: number): void;
  /** 個掣撳落；返回 true = 開始計時 */
  buttonDown(p: PointerSample): boolean;
  /** 個掣上嘅 pointer 移動；inside = 仲喺個掣範圍內 */
  buttonMove(p: PointerSample, inside: boolean): void;
  /** 個掣放手 / pointerleave / pointercancel */
  buttonEnd(reason?: CancelReason): void;
  /** 視窗失焦 / visibilitychange：取消計時；有手指仲喺畫面就封鎖至全部放手 */
  reset(): void;
  isHolding(): boolean;
  lastCancelReason(): CancelReason | null;
}

export function createGuardedLongPress(
  onUnlock: () => void,
  timers: TimerApi = browserTimers,
  opts: { holdMs?: number; moveCancelPx?: number; palmPx?: number; onCancel?: (r: CancelReason) => void } = {},
): GuardedLongPress {
  const holdMs = opts.holdMs ?? ADULT_GATE_HOLD_MS;
  const movePx = opts.moveCancelPx ?? MOVE_CANCEL_PX;
  const palmPx = opts.palmPx ?? PALM_CONTACT_PX;
  const active = new Set<number>();
  let tracked: { id: number; x: number; y: number } | null = null;
  let lastReason: CancelReason | null = null;
  /** blur / visibilitychange 之後：要全部手指都放手先可以再開始計時 */
  let blockedUntilEmpty = false;
  const lp = createLongPress(() => {
    tracked = null;
    onUnlock();
  }, timers, holdMs);

  const cancel = (reason: CancelReason) => {
    const wasHolding = lp.isHolding();
    lp.cancel();
    tracked = null;
    lastReason = reason;
    if (wasHolding) opts.onCancel?.(reason);
  };

  return {
    anyPointerDown(p) {
      // 觸控 isPrimary = 畫面上冇其他手指 → 清走可能漏咗 pointerup 嘅舊 id
      // （blocked 期間唔清：blur 後第二隻手指唔可以靠 isPrimary 偷開閘）
      if (p.isPrimary && p.pointerType !== 'mouse' && !blockedUntilEmpty) active.clear();
      active.add(p.pointerId);
      if (tracked && p.pointerId !== tracked.id) cancel('multi-touch');
      else if (tracked && isPalmContact(p, palmPx)) cancel('palm');
    },
    anyPointerUp(pointerId) {
      active.delete(pointerId);
      if (tracked && tracked.id === pointerId) cancel('release');
      if (active.size === 0) blockedUntilEmpty = false;
    },
    buttonDown(p) {
      active.add(p.pointerId);
      if (blockedUntilEmpty) {
        lastReason = 'multi-touch';
        return false;
      }
      if (tracked) {
        if (p.pointerId !== tracked.id) cancel('multi-touch');
        return false;
      }
      for (const id of active) {
        if (id !== p.pointerId) {
          lastReason = 'multi-touch';
          return false;
        }
      }
      if (isPalmContact(p, palmPx)) {
        lastReason = 'palm';
        return false;
      }
      tracked = { id: p.pointerId, x: p.x, y: p.y };
      lastReason = null;
      lp.start();
      return true;
    },
    buttonMove(p, inside) {
      if (!tracked || p.pointerId !== tracked.id) return;
      if (!inside) return cancel('left');
      if (isPalmContact(p, palmPx)) return cancel('palm');
      if (Math.hypot(p.x - tracked.x, p.y - tracked.y) > movePx) cancel('moved');
    },
    buttonEnd(reason = 'release') {
      if (tracked) cancel(reason);
    },
    reset() {
      // 只取消計時；唔清 active（手指可能仲撳住）。有手指喺畫面 → 封鎖至全部放手。
      if (tracked) cancel('release');
      else lp.cancel();
      blockedUntilEmpty = active.size > 0;
    },
    isHolding: () => lp.isHolding(),
    lastCancelReason: () => lastReason,
  };
}
