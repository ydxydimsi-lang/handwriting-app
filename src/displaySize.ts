// ==========================================
// OT 示範字／書寫格大小（ot-split）
// ------------------------------------------
// 兩條獨立設定：demoSize、gridSize，各 細／中／大；預設中。
// 唔跟年齡自動切；困難模式唔改 size（只減描紅／筆順）。
// 評分門檻唔跟 px：scaleBoardSize 只改顯示邊長，judge 用實際格邊長做比例正規化。
// ==========================================

export const DISPLAY_SIZE_IDS = ['sm', 'md', 'lg'] as const;
export type DisplaySize = (typeof DISPLAY_SIZE_IDS)[number];
export const DEFAULT_DISPLAY_SIZE: DisplaySize = 'md';

export const DISPLAY_SIZE_LABELS: Record<DisplaySize, string> = {
  sm: '細',
  md: '中',
  lg: '大',
};

/** 練習／認識筆劃：示範／目標字邊長 (px) */
export const DEMO_SIZE_PRACTICE_PX: Readonly<Record<DisplaySize, number>> = Object.freeze({
  sm: 64,
  md: 96,
  lg: 128,
});

/** 戰鬥上方目標字邊長 (px)；窄屏另有上限以免擠 UI */
export const DEMO_SIZE_BATTLE_PX: Readonly<Record<DisplaySize, number>> = Object.freeze({
  sm: 96,
  md: 128,
  lg: 160,
});

/**
 * 書寫米字格相對「而家」基準嘅倍率。
 * 中 = 1；細偏細一檔；大再大一檔（仍受 keepInView 上下限夾）。
 */
export const GRID_SIZE_SCALE: Readonly<Record<DisplaySize, number>> = Object.freeze({
  sm: 0.82,
  md: 1,
  lg: 1.18,
});

export function isDisplaySize(v: unknown): v is DisplaySize {
  return v === 'sm' || v === 'md' || v === 'lg';
}

export function clampDisplaySize(v: unknown): DisplaySize {
  return isDisplaySize(v) ? v : DEFAULT_DISPLAY_SIZE;
}

/** 練習示範字；認識筆劃跟同一設定（中／大檔即 96／128，細＝64） */
export function practiceDemoPx(size: DisplaySize): number {
  return DEMO_SIZE_PRACTICE_PX[clampDisplaySize(size)];
}

/** 戰鬥上方目標字；窄屏略收以免擠對峙 UI */
export function battleDemoPx(size: DisplaySize, narrow: boolean): number {
  const px = DEMO_SIZE_BATTLE_PX[clampDisplaySize(size)];
  if (!narrow) return px;
  // 窄屏：各大檔收一檔，細維持最小可用
  if (size === 'lg') return DEMO_SIZE_BATTLE_PX.md;
  if (size === 'md') return DEMO_SIZE_BATTLE_PX.sm;
  return 72;
}

/** 將基準格邊長套用 gridSize 倍率（評分用同一結果做 boardSize） */
export function scaleBoardSize(basePx: number, gridSize: DisplaySize): number {
  const scale = GRID_SIZE_SCALE[clampDisplaySize(gridSize)];
  if (scale === 1) return basePx;
  return Math.max(1, Math.round(basePx * scale));
}
