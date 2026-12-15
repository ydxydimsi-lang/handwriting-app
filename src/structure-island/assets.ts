/** 結構島道場素材路徑（public/game-art/final/structure-dojo） */
import type { SpiritId } from '../progression';
import type { StructureKind } from './catalog';

export const DOJO_ART = '/game-art/final/structure-dojo';

export const dojoAssets = {
  bg: `${DOJO_ART}/bg-z0.png`,
  bgCompact: `${DOJO_ART}/bg-z0-1280x720.png`,
  scrollBlank: `${DOJO_ART}/scroll-blank.png`,
  splitVLeft: `${DOJO_ART}/scroll-split-v-left.png`,
  splitVRight: `${DOJO_ART}/scroll-split-v-right.png`,
  splitMidV: `${DOJO_ART}/scroll-mid-v.png`,
  splitMidH: `${DOJO_ART}/scroll-mid-h.png`,
  splitHTop: `${DOJO_ART}/scroll-split-h-top.png`,
  splitHBottom: `${DOJO_ART}/scroll-split-h-bottom.png`,
  scrollVLeft: `${DOJO_ART}/scroll-frame-v-left.png`,
  scrollVRight: `${DOJO_ART}/scroll-frame-v-right.png`,
  scrollHTop: `${DOJO_ART}/scroll-frame-h-top.png`,
  scrollHBottom: `${DOJO_ART}/scroll-frame-h-bottom.png`,
  /** 細木牌：角色／怪物名牌（無專用名牌素材） */
  namePlaque: `${DOJO_ART}/ui-progressPlaque.png`,
  /** 右箭掣：ui-btnExtra4 為箭形；ui-btnNext 係金邊木牌 */
  btnArrow: `${DOJO_ART}/ui-btnExtra4.png`,
  fxV: `${DOJO_ART}/fx-slash-v.png`,
  fxH: `${DOJO_ART}/fx-slash-h.png`,
  fxCross: `${DOJO_ART}/fx-slash-cross.png`,
  fxSpark: `${DOJO_ART}/fx-slash-spark.png`,
  titlePlaque: `${DOJO_ART}/ui-titlePlaque.png`,
  hintScroll: `${DOJO_ART}/ui-hintScroll.png`,
  progressPlaque: `${DOJO_ART}/ui-progressPlaque.png`,
  structureBanner: `${DOJO_ART}/ui-structureBanner.png`,
  btnLevels: `${DOJO_ART}/ui-btnLevels.png`,
  levelMapBg: `${DOJO_ART}/level-map-bg.jpg`,
  levelBackBtn: `${DOJO_ART}/level-back-btn.png`,
  levelTitleScroll: `${DOJO_ART}/level-title-scroll.png`,
  levelAdultBtn: `${DOJO_ART}/level-adult-btn.png`,
  levelSignOpen: `${DOJO_ART}/level-sign-open.png`,
  levelSignLocked: `${DOJO_ART}/level-sign-locked.png`,
  btnSettings: `${DOJO_ART}/ui-btnSettings.png`,
  btnPlain: `${DOJO_ART}/ui-btnPlain.png`,
  btnNext: `${DOJO_ART}/ui-btnExtra4.png`, // 右箭形（已核對）
  monsterFan: `${DOJO_ART}/monster-scroll-fan-brush-trim.png`,
  monsterLantern: `${DOJO_ART}/monster-red-lantern-trim.png`,
  monsterBamboo: `${DOJO_ART}/monster-bamboo-samurai-trim.png`,
} as const;

/** 標楷體優先；本機無標楷時瀏覽器會落到 Noto Serif CJK TC（見交付回報） */
export const DOJO_GLYPH_FONT =
  '"KaiTi", "DFKai-SB", "標楷體", "BiauKai", "Noto Serif CJK TC", "Noto Serif TC", serif';

export const SPRITE_SHEETS: Record<SpiritId, string> = {
  otter: `${DOJO_ART}/sprite-otter.png`,
  bunny: `${DOJO_ART}/sprite-bunny.png`,
  bird: `${DOJO_ART}/sprite-bird.png`,
};

export const STATIC_SAMURAI: Record<SpiritId, string> = {
  otter: `${DOJO_ART}/static-otter.png`,
  bunny: `${DOJO_ART}/static-bunny.png`,
  bird: `${DOJO_ART}/static-bird.png`,
};

export const SPRITE_SHEET_W = 2720;
export const SPRITE_SHEET_H = 1530;
export const SPRITE_FRAMES = 6;

/** 非整數格寬：第 i 格來源座標 */
export function spriteFrameSource(frameIndex: number): { sx: number; sy: number; sw: number; sh: number } {
  const i = Math.max(0, Math.min(SPRITE_FRAMES - 1, frameIndex));
  const sx = Math.floor((i * SPRITE_SHEET_W) / SPRITE_FRAMES);
  const sxNext = Math.floor(((i + 1) * SPRITE_SHEET_W) / SPRITE_FRAMES);
  return { sx, sy: 0, sw: sxNext - sx, sh: SPRITE_SHEET_H };
}

/** Frame 1–5 斬擊時長（ms） */
export const SLASH_FRAME_MS = [60, 60, 110, 110, 80] as const;
export const SLASH_HIT_AT_MS = 120; // Frame 3 起點：60+60
export const SLASH_TOTAL_MS = 60 + 60 + 110 + 110 + 80;

export function monsterForLevel(levelId: number): string {
  if (levelId >= 1 && levelId <= 3) return dojoAssets.monsterFan;
  if (levelId >= 4 && levelId <= 6) return dojoAssets.monsterLantern;
  if (levelId >= 7 && levelId <= 10) return dojoAssets.monsterBamboo;
  // 大人進階：竹武士
  return dojoAssets.monsterBamboo;
}

export function monsterLabelForLevel(levelId: number): string {
  if (levelId >= 1 && levelId <= 3) return '卷軸怪';
  if (levelId >= 4 && levelId <= 6) return '提燈妖';
  if (levelId >= 7 && levelId <= 10) return '竹林木樁怪';
  return '竹林木樁怪';
}

export type SplitAxis = 'vertical' | 'horizontal';

/** 半包圍／全包圍／品字：跟最後完成那刀方向 */
export function splitAxisForStructure(
  structure: StructureKind,
  lastTaskLine?: { x: number; y: number }[],
): SplitAxis {
  if (structure === 'LR' || structure === 'LMR') return 'vertical';
  if (structure === 'TB' || structure === 'TMB') return 'horizontal';
  // SEMI / ENCLOSED / PIN
  if (lastTaskLine && lastTaskLine.length >= 2) {
    let dx = 0;
    let dy = 0;
    for (let i = 1; i < lastTaskLine.length; i++) {
      dx += Math.abs(lastTaskLine[i]!.x - lastTaskLine[i - 1]!.x);
      dy += Math.abs(lastTaskLine[i]!.y - lastTaskLine[i - 1]!.y);
    }
    return dy >= dx ? 'vertical' : 'horizontal';
  }
  return 'vertical';
}

export function splitRatioFromLine(line: { x: number; y: number }[], axis: SplitAxis): number {
  if (!line.length) return 0.5;
  if (axis === 'vertical') {
    const avg = line.reduce((s, p) => s + p.x, 0) / line.length;
    return Math.min(0.72, Math.max(0.28, avg / 1000));
  }
  const avg = line.reduce((s, p) => s + p.y, 0) / line.length;
  return Math.min(0.72, Math.max(0.28, avg / 1000));
}

export function fxKindForStructure(structure: StructureKind): 'v' | 'h' | 'cross' {
  if (structure === 'LR' || structure === 'LMR') return 'v';
  if (structure === 'TB' || structure === 'TMB') return 'h';
  return 'cross';
}

/** 預載道場關鍵圖 */
export function preloadDojoImages(): void {
  if (typeof Image === 'undefined') return;
  const urls = [
    dojoAssets.bg,
    dojoAssets.scrollBlank,
    dojoAssets.splitVLeft,
    dojoAssets.splitVRight,
    dojoAssets.splitHTop,
    dojoAssets.splitHBottom,
    dojoAssets.scrollVLeft,
    dojoAssets.scrollVRight,
    dojoAssets.scrollHTop,
    dojoAssets.scrollHBottom,
    dojoAssets.fxV,
    dojoAssets.fxH,
    dojoAssets.fxCross,
    dojoAssets.fxSpark,
    ...Object.values(SPRITE_SHEETS),
  ];
  for (const u of urls) {
    const img = new Image();
    img.src = u;
  }
}
