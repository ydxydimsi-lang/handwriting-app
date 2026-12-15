/** 泡泡洞窟三關（基礎 idx0、進階 idx1、組合 idx2）共用原生洞穴。直向不改。 */
export const STAGE_ONE_ART = '/game-art/final/stage1-cave-v4/';
export const STAGE_ONE_NATIVE = { width: 2752, height: 1536 } as const;
export const STAGE_ONE_OTTER = { x: 248, y: 714, width: 303, height: 320, footX: 151.5, footY: 288 } as const;
export const STAGE_ONE_SLIME = { x: 988, y: 358, width: 205, height: 173 } as const;
/** 泡泡洞窟基礎／進階／組合橫向用原生洞穴 ledge；避免跌入 CSS 水窪。 */
export function isStageOneScene(stageIdx: number, layout: string, width: number, height: number) {
  return (stageIdx === 0 || stageIdx === 1 || stageIdx === 2) && layout === 'landscape' && width > height;
}
/** 三關主角同一高度：跟洞穴水獺原圖（1024×768 cover 時 160），唔好基礎關再用 132。 */
export function stageOneHeroSize(scale: number, floor: number) {
  const height = STAGE_ONE_OTTER.height * scale;
  return floor === 3 ? height * (148 / 132) : height;
}
export function usesStageOneOtter(heroKey: string) { return heroKey === 'spirit:otter:1'; }
export function usesStageOneSlime(floor: number) { return floor === 0; }
/** 與 CSS cover 相同等比縮放；只平移背景，避免4:3時center裁掉英雄。
 * 左右界同時保護兩隻已認角色；太窄不能兩者保全時不假稱支援。 */
export function stageOneProjection(width: number, height: number) {
  const scale = Math.max(width / STAGE_ONE_NATIVE.width, height / STAGE_ONE_NATIVE.height);
  const minX = 8 - STAGE_ONE_OTTER.x * scale;
  const maxX = width / 2 - 8 - (STAGE_ONE_SLIME.x + STAGE_ONE_SLIME.width) * scale;
  const fits = width > 0 && height > 0 && minX <= maxX;
  const offsetX = Math.min(maxX, Math.max(minX, (width - STAGE_ONE_NATIVE.width * scale) / 2));
  const offsetY = height - STAGE_ONE_NATIVE.height * scale;
  const point = (x: number, y: number) => ({ x: offsetX + x * scale, y: offsetY + y * scale });
  return { width, scale, offsetX, offsetY, fits,
    hero: point(STAGE_ONE_OTTER.x + STAGE_ONE_OTTER.footX, STAGE_ONE_OTTER.y + STAGE_ONE_OTTER.footY),
    monster: point(STAGE_ONE_SLIME.x + STAGE_ONE_SLIME.width / 2, STAGE_ONE_SLIME.y + 169),
  };
}
export function stageOneBackground(enabled: boolean, original: string | undefined) {
  return enabled ? `${STAGE_ONE_ART}bg-cave.png` : original;
}

/** 不改角色身份；只在本關原尺寸會跨出左戰場時縮至可見範圍，比例不變。 */
export function fitStageOneActorSize(size: number, point: { x: number; y: number }, proxy: { x: number; y: number }, width: number) {
  return Math.max(1, Math.min(size, (point.x - 8) / proxy.x, (width / 2 - 8 - point.x) / (1 - proxy.x)));
}
