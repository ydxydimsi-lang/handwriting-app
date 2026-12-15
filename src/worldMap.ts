/** 六島世界地圖：版面／平移／命中規則（設計像素）。座標以已批准 world-map-v6b manifest 為準。 */

export const WORLD_WIDTH = 1836;
export const WORLD_HEIGHT = 720;
export const VIEWPORT_WIDTH = 1280;
export const VIEWPORT_HEIGHT = 720;
export const MAX_PAN = 556;
export const FRAME_COUNT = 30;
export const FRAME_DURATION_MS = 100;
export const ARROW_SIZE = 48;
export const ARROW_INSET = 8;
export const ARROW_LEFT = { x: 8, y: 336 } as const;
export const ARROW_RIGHT = { x: 1224, y: 336 } as const;
/** 拖曳結束與點選島嶼的位移門檻（設計像素；待實機手感微調的建議值） */
export const DRAG_CLICK_SLOP = 10;
export const ART_BASE = '/game-art/final/world-map-v6b';

export type IslandId =
  | 'practice'
  | 'adventure'
  | 'unknown'
  | 'literacy'
  | 'structure'
  | 'radical';

export interface IslandDef {
  id: IslandId;
  displayNameZh: string;
  x: number;
  y: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
  stillSrc: string;
  sheetSrc: string;
  enterable: boolean;
}

function islandFiles(id: IslandId): Pick<IslandDef, 'stillSrc' | 'sheetSrc'> {
  return {
    stillSrc: `${ART_BASE}/islands/${id}/${id}-island.png`,
    sheetSrc: `${ART_BASE}/islands/${id}/${id}-island-sheet.png`,
  };
}

/** 與 manifest 一致的六島資料。唯有冒險島接現有個人頁。 */
export const ISLANDS: readonly IslandDef[] = [
  {
    id: 'practice',
    displayNameZh: '練習島',
    x: 6,
    y: 148,
    width: 383,
    height: 217,
    right: 389,
    bottom: 365,
    enterable: false,
    ...islandFiles('practice'),
  },
  {
    id: 'adventure',
    displayNameZh: '冒險島',
    x: 431,
    y: 299,
    width: 472,
    height: 284,
    right: 903,
    bottom: 583,
    enterable: true,
    ...islandFiles('adventure'),
  },
  {
    id: 'unknown',
    displayNameZh: '未知島',
    x: 820,
    y: 98,
    width: 313,
    height: 174,
    right: 1133,
    bottom: 272,
    enterable: false,
    ...islandFiles('unknown'),
  },
  {
    id: 'literacy',
    displayNameZh: '識字島',
    x: 925,
    y: 252,
    width: 320,
    height: 214,
    right: 1245,
    bottom: 466,
    enterable: false,
    ...islandFiles('literacy'),
  },
  {
    id: 'structure',
    displayNameZh: '結構島',
    x: 1320,
    y: 90,
    width: 400,
    height: 267,
    right: 1720,
    bottom: 357,
    enterable: true,
    ...islandFiles('structure'),
  },
  {
    id: 'radical',
    displayNameZh: '部首島',
    x: 1320,
    y: 390,
    width: 400,
    height: 273,
    right: 1720,
    bottom: 663,
    enterable: false,
    ...islandFiles('radical'),
  },
];

export const ISLAND_BY_ID: Record<IslandId, IslandDef> = Object.fromEntries(
  ISLANDS.map((i) => [i.id, i]),
) as Record<IslandId, IslandDef>;

/** 由後至前：背景之後為未知、練習、識字、結構、冒險、部首。 */
export const DRAW_ORDER_BACK_TO_FRONT: readonly IslandId[] = [
  'unknown',
  'practice',
  'literacy',
  'structure',
  'adventure',
  'radical',
];

export const HIT_ORDER_FRONT_TO_BACK: readonly IslandId[] = [
  ...DRAW_ORDER_BACK_TO_FRONT,
].reverse();

export const BACKGROUND_SRC = `${ART_BASE}/background/sea-sky-panorama-v6b.png`;
export const ARROW_LEFT_SRC = `${ART_BASE}/ui/map-pan-arrow-left@2x.png`;
export const ARROW_RIGHT_SRC = `${ART_BASE}/ui/map-pan-arrow-right@2x.png`;

export const MAP_UI = {
  title: '海島地圖',
  instruction: '左右拖曳查看島嶼。可進入冒險島或結構島。',
  enterAdventure: '進入冒險島',
  enterStructure: '進入結構島',
  preparing: '準備中',
  backToMap: '返回地圖',
} as const;

export function clampPan(pan: number, maxPan = MAX_PAN): number {
  if (!Number.isFinite(pan)) return 0;
  if (pan < 0) return 0;
  if (pan > maxPan) return maxPan;
  return pan;
}

export function pointerDeltaToWorld(cssDx: number, viewportCssWidth: number, visibleWorldWidth = VIEWPORT_WIDTH): number {
  if (!(viewportCssWidth > 0) || !Number.isFinite(cssDx)) return 0;
  return (cssDx / viewportCssWidth) * visibleWorldWidth;
}

/** 向右拖曳減少 pan（畫面跟著指標）。 */
export function applyPointerPan(pan: number, cssDx: number, viewportCssWidth: number, visibleWorldWidth = VIEWPORT_WIDTH, maxPan = MAX_PAN): number {
  return clampPan(pan - pointerDeltaToWorld(cssDx, viewportCssWidth, visibleWorldWidth), maxPan);
}

/** 水平滾輪／觸控板：deltaX（像素）增加 pan，與一般 overflow 捲動相同。 */
export function applyWheelDeltaX(
  pan: number,
  deltaX: number,
  viewportCssWidth: number,
  deltaMode = 0,
  visibleWorldWidth = VIEWPORT_WIDTH,
  maxPan = MAX_PAN,
): number {
  const px = wheelDeltaToCssPx(deltaX, deltaMode, viewportCssWidth);
  return clampPan(pan + pointerDeltaToWorld(px, viewportCssWidth, visibleWorldWidth), maxPan);
}

/** 將 wheel delta 轉成 CSS 像素。deltaMode 1（行）／2（頁）為建議換算，待實測。 */
export function wheelDeltaToCssPx(delta: number, deltaMode: number, viewportCssWidth: number): number {
  if (deltaMode === 1) return delta * 16;
  if (deltaMode === 2) return delta * viewportCssWidth;
  return delta;
}

/** 只在水平意向時截取事件；垂直滾輪不呼叫 preventDefault。 */
export function shouldCaptureWheel(deltaX: number, deltaY: number): boolean {
  if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY)) return false;
  return Math.abs(deltaX) > Math.abs(deltaY) && deltaX !== 0;
}

export function cssToWorld(
  cssX: number,
  cssY: number,
  pan: number,
  viewportCssWidth: number,
  viewportCssHeight: number,
  visibleWorldWidth = VIEWPORT_WIDTH,
  maxPan = MAX_PAN,
): { x: number; y: number } {
  const x =
    viewportCssWidth > 0 ? clampPan(pan, maxPan) + (cssX / viewportCssWidth) * visibleWorldWidth : clampPan(pan, maxPan);
  const y = viewportCssHeight > 0 ? (cssY / viewportCssHeight) * VIEWPORT_HEIGHT : 0;
  return { x, y };
}

export function pointInIsland(worldX: number, worldY: number, island: IslandDef): boolean {
  return worldX >= island.x && worldX < island.right && worldY >= island.y && worldY < island.bottom;
}

/** 由前至後命中最上層島。 */
export function hitIsland(worldX: number, worldY: number): IslandDef | null {
  for (const id of HIT_ORDER_FRONT_TO_BACK) {
    const island = ISLAND_BY_ID[id];
    if (pointInIsland(worldX, worldY, island)) return island;
  }
  return null;
}

export function showLeftArrow(pan: number, maxPan = MAX_PAN): boolean {
  return clampPan(pan, maxPan) > 0;
}

export function showRightArrow(pan: number, maxPan = MAX_PAN): boolean {
  return clampPan(pan, maxPan) < maxPan;
}

export function isClickNotDrag(totalDesignDx: number, totalDesignDy: number, slop = DRAG_CLICK_SLOP): boolean {
  return Math.hypot(totalDesignDx, totalDesignDy) <= slop;
}

export function fitUniformScale(
  cssWidth: number,
  cssHeight: number,
): { scale: number; width: number; height: number } {
  if (!(cssWidth > 0) || !(cssHeight > 0)) {
    return { scale: 0, width: 0, height: 0 };
  }
  const scale = Math.min(cssWidth / VIEWPORT_WIDTH, cssHeight / VIEWPORT_HEIGHT);
  return {
    scale,
    width: VIEWPORT_WIDTH * scale,
    height: VIEWPORT_HEIGHT * scale,
  };
}

export const PREPARING_LABEL = MAP_UI.preparing;

/** 高度填滿，保留720px世界全高。極寬裝置最多顯示整幅世界，寧留左右空位也不補海／拉伸／裁上下。 */
export function fitHeightViewport(cssWidth: number, cssHeight: number) {
  if (!(cssWidth > 0) || !(cssHeight > 0)) {
    return { scale: 0, width: 0, height: 0, visibleWorldWidth: WORLD_WIDTH, maxPan: 0 };
  }
  const scale = cssHeight / WORLD_HEIGHT;
  const visibleWorldWidth = Math.min(WORLD_WIDTH, cssWidth / scale);
  return {
    scale,
    width: visibleWorldWidth * scale,
    height: cssHeight,
    visibleWorldWidth,
    maxPan: Math.max(0, WORLD_WIDTH - visibleWorldWidth),
  };
}

export function mapArrowPositions(visibleWorldWidth: number) {
  return { left: { x: ARROW_INSET, y: (WORLD_HEIGHT - ARROW_SIZE) / 2 },
    right: { x: visibleWorldWidth - ARROW_INSET - ARROW_SIZE, y: (WORLD_HEIGHT - ARROW_SIZE) / 2 } };
}
