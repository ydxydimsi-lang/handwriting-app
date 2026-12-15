/** 地圖「岩石峽谷」／合體字 (stageIdx 6) 橫向用用戶定稿 L4 岩石峽谷背景（最新一張，冇中間石級）；唔改 L1 洞穴／L2 墨水沼澤／L3 幽靈古堡／v1g／bg-l4.png／火山。直向保留舊背景。 */
export const STAGE_FOUR_ART = '/game-art/final/stage4-rock-canyon/';
export const STAGE_FOUR_NATIVE = { width: 2752, height: 1536 } as const;
/** 原生企點（跟 L1 鎖定座標；用戶 t356u「接入埋L4」／t358u 最新一張）。 */
export const STAGE_FOUR_PLANTS = {
  hero: { x: 470, y: 1001 },
  monster: { x: 1083, y: 527 },
} as const;
/** 角色尺寸跟泡泡洞窟進階（stageOneHeroSize），唔再放大 1.5。 */
/** 地圖「岩石峽谷」／合體字 */
export const STAGE_FOUR_STAGE_IDX = 6;

export function isStageFourScene(stageIdx: number, layout: string, width: number, height: number) {
  return stageIdx === STAGE_FOUR_STAGE_IDX && layout === 'landscape' && width > height;
}

export function stageFourBackground(enabled: boolean, original: string | undefined): string | undefined {
  return enabled ? `${STAGE_FOUR_ART}bg-rock-canyon.png` : original;
}

/** 同 CSS cover / bottom；左右置中（同 L2／L3）。 */
export function stageFourProjection(width: number, height: number) {
  const scale = Math.max(width / STAGE_FOUR_NATIVE.width, height / STAGE_FOUR_NATIVE.height);
  const offsetX = (width - STAGE_FOUR_NATIVE.width * scale) / 2;
  const offsetY = height - STAGE_FOUR_NATIVE.height * scale;
  const point = (x: number, y: number) => ({ x: offsetX + x * scale, y: offsetY + y * scale });
  const hero = point(STAGE_FOUR_PLANTS.hero.x, STAGE_FOUR_PLANTS.hero.y);
  const monster = point(STAGE_FOUR_PLANTS.monster.x, STAGE_FOUR_PLANTS.monster.y);
  const fits =
    width > 0 &&
    height > 0 &&
    hero.x >= 8 &&
    monster.x + 8 <= width / 2;
  return { width, scale, offsetX, offsetY, fits, hero, monster };
}

export function fitStageFourActorSize(
  size: number,
  point: { x: number; y: number },
  proxy: { x: number; y: number },
  width: number,
) {
  // 同 L2／L3：唔好用左邊界夾死 ×1.50；只防止角色大幅跨入右半寫字欄。
  const rightRoom = (width / 2 - 8 - point.x) / Math.max(0.05, 1 - proxy.x);
  return Math.max(1, Math.min(size, rightRoom));
}
