/** 地圖「幽靈古堡」／獨體字 (stageIdx 5) 橫向用用戶定稿 L3 古堡背景；唔改 L1 洞穴／L2 墨水沼澤／v1g／bg-l3.png／火山。直向保留舊背景。 */
export const STAGE_THREE_ART = '/game-art/final/stage3-haunted-castle/';
export const STAGE_THREE_NATIVE = { width: 2752, height: 1536 } as const;
/** 原生企點（跟 L1 鎖定座標；用戶 t352u「OK接入」）。 */
export const STAGE_THREE_PLANTS = {
  hero: { x: 470, y: 1001 },
  monster: { x: 1083, y: 527 },
} as const;
/** 角色尺寸跟泡泡洞窟進階（stageOneHeroSize），唔再放大 1.5。 */
/** 地圖「幽靈古堡」／獨體字 */
export const STAGE_THREE_STAGE_IDX = 5;

export function isStageThreeScene(stageIdx: number, layout: string, width: number, height: number) {
  return stageIdx === STAGE_THREE_STAGE_IDX && layout === 'landscape' && width > height;
}

export function stageThreeBackground(enabled: boolean, original: string | undefined): string | undefined {
  return enabled ? `${STAGE_THREE_ART}bg-haunted-castle.png` : original;
}

/** 同 CSS cover / bottom；左右置中（同 L2）。 */
export function stageThreeProjection(width: number, height: number) {
  const scale = Math.max(width / STAGE_THREE_NATIVE.width, height / STAGE_THREE_NATIVE.height);
  const offsetX = (width - STAGE_THREE_NATIVE.width * scale) / 2;
  const offsetY = height - STAGE_THREE_NATIVE.height * scale;
  const point = (x: number, y: number) => ({ x: offsetX + x * scale, y: offsetY + y * scale });
  const hero = point(STAGE_THREE_PLANTS.hero.x, STAGE_THREE_PLANTS.hero.y);
  const monster = point(STAGE_THREE_PLANTS.monster.x, STAGE_THREE_PLANTS.monster.y);
  const fits =
    width > 0 &&
    height > 0 &&
    hero.x >= 8 &&
    monster.x + 8 <= width / 2;
  return { width, scale, offsetX, offsetY, fits, hero, monster };
}

export function fitStageThreeActorSize(
  size: number,
  point: { x: number; y: number },
  proxy: { x: number; y: number },
  width: number,
) {
  // 同 L2：唔好用左邊界夾死 ×1.50；只防止角色大幅跨入右半寫字欄。
  const rightRoom = (width / 2 - 8 - point.x) / Math.max(0.05, 1 - proxy.x);
  return Math.max(1, Math.min(size, rightRoom));
}
