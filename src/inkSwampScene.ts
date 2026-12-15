import proxies from './data/inkSwampFootProxies.json';
/** 第五關獨立橫向場景；不改共用 artId。直向原圖主台會被cover裁掉，暫保留原背景。 */
export const INK_SWAMP_STAGE_IDX = 4;
export const INK_SWAMP_SRC = '/game-art/final/user-backgrounds/ink-swamp-battle-user-v1.jpg';
export const INK_SWAMP_NATIVE = { width: 1888, height: 1056 } as const;
/** 原圖實際可站台面內點（原生像素），不是樁前壁或橢圓最低邊。 */
export const INK_SWAMP_SURFACES = { hero: { x: 350, y: 670 }, monster: { x: 720, y: 365 } } as const;
export const INK_SWAMP_PLATFORMS = {
  hero: { x: INK_SWAMP_SURFACES.hero.x / INK_SWAMP_NATIVE.width, y: INK_SWAMP_SURFACES.hero.y / INK_SWAMP_NATIVE.height },
  monster: { x: INK_SWAMP_SURFACES.monster.x / INK_SWAMP_NATIVE.width, y: INK_SWAMP_SURFACES.monster.y / INK_SWAMP_NATIVE.height },
} as const;
/** 原sprite邏輯框（不含8px pad）內人工辨識的接觸點；不是整圖alpha下沿。
 * 黃雀是兩隻棕腳的共同底邊：x40..55與84..99, y164..167；腳底接觸邊y168。
 * 黑蟲是前中央腳掌x92..103,y190..191的接觸邊y192。
 * 兩者四格腳區像素不動；頭部bob不是腳部位移，切勿反向補償頭部bob。 */
export const INK_SWAMP_CONTACTS = {
  'spirit:bird:1': { size: 172, x: 70, frameY: [168, 168, 168, 168] },
  'monster:1:0': { size: 196, x: 98, frameY: [192, 192, 192, 192] },
} as const;
export function inkSwampFootAnchor(key: string) {
  const contact = INK_SWAMP_CONTACTS[key as keyof typeof INK_SWAMP_CONTACTS];
  if (contact) return { x: contact.x / contact.size, y: contact.frameY[0] / contact.size };
  // 其他角色沿用現有proxy，不假稱其解剖腳位已實機審核。
  return (proxies as Record<string, { x: number; y: number }>)[key];
}
export function isInkSwampScene(stageIdx: number, layout: string, width: number, height: number): boolean {
  // idx4 橫向：BattleScreen 以 stageTwo（新 native BG＋×1.50）優先；本旗仍畀工具／舊直向路徑辨識第五關。
  return stageIdx === INK_SWAMP_STAGE_IDX && layout === 'landscape' && width > height;
}
export function inkSwampBackground(enabled: boolean, original: string | undefined): string | undefined {
  return enabled ? INK_SWAMP_SRC : original;
}
/** 同CSS cover / center bottom。輸出相對整個section；未裁切原圖或改其像素。 */
export function inkSwampPlatformPoints(width: number, height: number) {
  const scale = Math.max(width / INK_SWAMP_NATIVE.width, height / INK_SWAMP_NATIVE.height);
  const offsetX = (width - INK_SWAMP_NATIVE.width * scale) / 2;
  const offsetY = height - INK_SWAMP_NATIVE.height * scale;
  const point = ({ x, y }: { x: number; y: number }) => ({
    x: offsetX + INK_SWAMP_NATIVE.width * x * scale,
    y: offsetY + INK_SWAMP_NATIVE.height * y * scale,
  });
  return { hero: point(INK_SWAMP_PLATFORMS.hero), monster: point(INK_SWAMP_PLATFORMS.monster) };
}
export function landingOffset(
  target: { x: number; y: number },
  section: { left: number; top: number },
  field: { left: number; top: number },
  actor: { left: number; top: number },
  sprite: { left: number; top: number; width: number; height: number },
  proxy: { x: number; y: number },
) {
  return {
    left: section.left + target.x - field.left - (sprite.left - actor.left + sprite.width * proxy.x),
    top: section.top + target.y - field.top - (sprite.top - actor.top + sprite.height * proxy.y),
  };
}
