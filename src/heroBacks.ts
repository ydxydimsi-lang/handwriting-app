import type { SpiritId } from './progression';

/** 只收錄已批准的1×第一階段背面；s2/s3沒有背面，不跨角色/階段後備。 */
export const HERO_BACKS_S1 = {
  otter: { id: 'otter', src: '/game-art/final/hero-backs-s1/otter-s1-back-layer3-v1i.png', width: 303, height: 320,
    foot: { x: 151.5, y: 288 }, sha256: 'f951df17f08c520527164e947fda657c11e90943c6da909ca6e3849def242892' },
  bird: { id: 'bird', src: '/game-art/final/hero-backs-s1/bird-s1-back-layer3-v1b.png', width: 247, height: 320,
    foot: { x: 120, y: 316 }, sha256: 'ddd009d83ec23e338e92d820600ad06162faa98cec8026c3053fe4eed5935c54' },
  bunny: { id: 'bunny', src: '/game-art/final/hero-backs-s1/bunny-s1-back-layer3-v1d.png', width: 320, height: 320,
    foot: { x: 140, y: 315 }, sha256: '27e7ae71ab26b5cf47e45dafddc81d4c659f320af48b50462d15d09dc92d20ad' },
} as const;

export function heroBackFor(id: SpiritId | null, stage: number) {
  if (!id || stage !== 1 || !Object.hasOwn(HERO_BACKS_S1, id)) return null;
  return HERO_BACKS_S1[id];
}
export function heroBackForKey(key: string) {
  const match = /^spirit:(otter|bird|bunny):1$/.exec(key);
  return match ? heroBackFor(match[1] as SpiritId, 1) : null;
}
/** 腳是身體/腳掌接觸點，不是水紋、電光、飛葉或PNG透明外框。水獺沿用已認y288。
 * 鳥腳取兩橙腳支撐線y316；兔取近鏡頭圓腳掌接觸邊y315。均需實機審位。 */
export function heroBackFootAnchor(key: string) {
  const back = heroBackForKey(key);
  return back ? { x: back.foot.x / back.width, y: back.foot.y / back.height } : undefined;
}
/** 維持現有顯示高度意圖，只按原圖比例算闊；第一關水獺保留manifest的303×320等比尺寸。 */
export function battleHeroBackPresentation(key: string, logicalSize: number, firstOtterHeight?: number) {
  const back = heroBackForKey(key);
  if (!back) return null;
  const height = firstOtterHeight ?? logicalSize;
  return { id: back.id, stage: 1 as const, width: height * back.width / back.height, height,
    image: { src: back.src, height } };
}
