/** 功能頁返回來源只存在本次記憶體；不觸碰遊戲存檔／進度。 */
export type UtilityOrigin = 'map' | 'profile';
export type MapUtility = 'shop' | 'seals';
export function utilityBackScreen(origin: UtilityOrigin): UtilityOrigin {
  return origin === 'map' ? 'map' : 'profile';
}
