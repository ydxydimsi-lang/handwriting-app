/** 地圖「墨水沼澤」(筆畫書寫 idx4) 橫向用墨水沼澤。泡泡洞窟進階（idx1）唔用呢張圖。 */
export const STAGE_TWO_ART = '/game-art/final/stage2-ink-swamp/';
export const STAGE_TWO_NATIVE = { width: 2752, height: 1536 } as const;
/** 原生企點（跟 L1 鎖定座標；用戶接受此構圖）。 */
export const STAGE_TWO_PLANTS = {
  hero: { x: 470, y: 1001 },
  monster: { x: 1083, y: 527 },
} as const;
/** 角色尺寸跟泡泡洞窟進階（stageOneHeroSize），唔再放大 1.5。 */
/** 地圖「墨水沼澤」／筆畫書寫 — QA L2 路徑 */
export const STAGE_TWO_MAP_SWAMP_IDX = 4;

export function isStageTwoScene(stageIdx: number, layout: string, width: number, height: number) {
  return stageIdx === STAGE_TWO_MAP_SWAMP_IDX && layout === 'landscape' && width > height;
}

export function stageTwoBackground(enabled: boolean, original: string | undefined): string | undefined {
  return enabled ? `${STAGE_TWO_ART}bg-ink-swamp.png` : original;
}

/** 同 CSS cover / bottom；左右界保左半兩企點；太窄唔假稱完整。 */
export function stageTwoProjection(width: number, height: number) {
  const scale = Math.max(width / STAGE_TWO_NATIVE.width, height / STAGE_TWO_NATIVE.height);
  const offsetX = (width - STAGE_TWO_NATIVE.width * scale) / 2;
  const offsetY = height - STAGE_TWO_NATIVE.height * scale;
  const point = (x: number, y: number) => ({ x: offsetX + x * scale, y: offsetY + y * scale });
  const hero = point(STAGE_TWO_PLANTS.hero.x, STAGE_TWO_PLANTS.hero.y);
  const monster = point(STAGE_TWO_PLANTS.monster.x, STAGE_TWO_PLANTS.monster.y);
  const fits =
    width > 0 &&
    height > 0 &&
    hero.x >= 8 &&
    monster.x + 8 <= width / 2;
  return { width, scale, offsetX, offsetY, fits, hero, monster };
}

export function fitStageTwoActorSize(
  size: number,
  point: { x: number; y: number },
  proxy: { x: number; y: number },
  width: number,
) {
  // Cover crop 會將英雄企點推近左緣；唔好用左邊界夾死 ×1.50（否則 ~91px）。
  // 只防止角色大幅跨入右半寫字欄。
  const rightRoom = (width / 2 - 8 - point.x) / Math.max(0.05, 1 - proxy.x);
  return Math.max(1, Math.min(size, rightRoom));
}
