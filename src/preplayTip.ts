// ==========================================
// 玩前提示（執筆姿勢／坐姿）：本機「今日不再顯示」+ 大人強制每次顯示
// 規格：/workspace/game-design/preplay-posture-tip.md
// 唔改評分、傷害、字庫、進化、金幣。
// ==========================================
import { hkEndOfDay, hkInputDate } from './adult/recordsView';
import { browserStore, type KeyValueStore } from './saveData';

/** localStorage：隱藏至該香港日子完結（YYYY-MM-DD） */
export const PREPLAY_TIP_HIDE_UNTIL_KEY = 'preplayTipHideUntil';
/** localStorage：大人強制每次都顯示（忽略「今日不再顯示」） */
export const PREPLAY_TIP_FORCE_ALWAYS_KEY = 'preplayTipForceAlwaysShow';

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

/** OT 短標（一排四點；正式書面中文，跟規格） */
export const PREPLAY_TIP_SHORT = '坐姿端正｜三指執筆｜手腕靠桌｜保持距離';

/** OT 完整四條（正式書面中文；必須跟規格，唔好改意思／用字） */
export const PREPLAY_TIP_POINTS: readonly { short: string; body: string }[] = Object.freeze([
  { short: '坐姿端正', body: '坐姿端正：背部輕靠椅背，雙腳平放地面。' },
  { short: '三指執筆', body: '三指執筆：以拇指、食指、中指輕握筆桿（三點握），避免整隻手緊握。' },
  { short: '手腕靠桌', body: '手腕靠桌：手腕輕放桌面，避免懸空書寫。' },
  { short: '保持距離', body: '保持距離：眼睛與螢幕／紙張約保持一隻前臂的距離，頭部勿過度前傾。' },
]);

export function isValidYmd(s: string | null | undefined): s is string {
  return typeof s === 'string' && YMD_RE.test(s);
}

/** 香港今日 YYYY-MM-DD（唔理部機設咩時區） */
export function hkTodayYmd(now: Date = new Date()): string {
  return hkInputDate(now);
}

export function getPreplayTipHideUntil(store: KeyValueStore = browserStore()): string | null {
  try {
    const v = store.getItem(PREPLAY_TIP_HIDE_UNTIL_KEY);
    return isValidYmd(v) ? v : null;
  } catch {
    return null;
  }
}

/** 記到當日 23:59:59.999（Asia/Hong_Kong）前唔再彈 */
export function setPreplayTipHideUntilToday(store: KeyValueStore = browserStore(), now: Date = new Date()): boolean {
  try {
    store.setItem(PREPLAY_TIP_HIDE_UNTIL_KEY, hkTodayYmd(now));
    return true;
  } catch {
    return false;
  }
}

export function clearPreplayTipHideUntil(store: KeyValueStore = browserStore()): void {
  try {
    store.removeItem(PREPLAY_TIP_HIDE_UNTIL_KEY);
  } catch {
    /* ignore */
  }
}

export function getPreplayTipForceAlways(store: KeyValueStore = browserStore()): boolean {
  try {
    return store.getItem(PREPLAY_TIP_FORCE_ALWAYS_KEY) === '1';
  } catch {
    return false;
  }
}

export function setPreplayTipForceAlways(on: boolean, store: KeyValueStore = browserStore()): boolean {
  try {
    if (on) store.setItem(PREPLAY_TIP_FORCE_ALWAYS_KEY, '1');
    else store.removeItem(PREPLAY_TIP_FORCE_ALWAYS_KEY);
    return true;
  } catch {
    return false;
  }
}

/**
 * 是否仍在「今日不再顯示」有效期內。
 * hideUntil = YYYY-MM-DD → 該日香港 23:59:59.999 前都隱藏。
 */
export function isPreplayTipHiddenByDate(hideUntil: string | null, now: Date = new Date()): boolean {
  if (!isValidYmd(hideUntil)) return false;
  return now.getTime() <= hkEndOfDay(hideUntil).getTime();
}

/**
 * 應唔應該彈玩前提示（練習／地下城入口用）。
 * 大人「每次都顯示」優先：忽略日期隱藏。
 */
export function shouldShowPreplayTip(store: KeyValueStore = browserStore(), now: Date = new Date()): boolean {
  if (getPreplayTipForceAlways(store)) return true;
  return !isPreplayTipHiddenByDate(getPreplayTipHideUntil(store), now);
}

/** 主 nav 入練習／地下城先要彈；商店／大人頁／結算唔彈 */
export type PreplayTipMode = 'practice' | 'battle';

export function isPreplayTipMode(mode: string): mode is PreplayTipMode {
  return mode === 'practice' || mode === 'battle';
}
