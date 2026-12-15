// ==========================================
// 精靈裝飾位置 (美術設計師可以直接改呢個檔)
// ------------------------------------------
// 錨點 (anchor) 類型：
//   headTop  頭頂 (最高點：鬃毛 / 冠 / 花冠頂)   skullTop 真正頭殼頂 (有鬃毛 / 冠先有)
//   eyes     眼睛中間 (眼鏡)                    neck     頸 / 下巴下面 (頸巾、鈴鐺)
//   headSide 耳仔 / 頭側 (蝴蝶結)
// 每個錨點：x, y = % (0–100) 正方形精靈框；scale = 裝飾闊度 ÷ 框闊；rotate = 度 (正 = 順時針)
//           scaleX (可選) = 橫向壓扁 (3/4 側面用)
//
// 兩套數值：
//   final       裝飾落點優先用 shop/deco-anchors.json suggested_SPIRIT_ANCHORS
//               (npm run art:final → FINAL_SUGGESTED_SPIRIT_ANCHORS)；
//               冇 suggested 先用 anchors.json + FINAL_TUNING 計。
//               角度 / scaleX / dxdy 微調仍可喺 FINAL_TUNING 改。
//   placeholder 舊 placeholder 圖用嘅數值 (PLACEHOLDER_ANCHORS)。
// 用邊套跟 VITE_ART_SET (gameAssets.ts ART_SET)。
//
// 每件裝飾 (DECOR_PLACEMENT)：anchor = 首選錨點；fallback = 首選錨點唔存在時順序試
// (空 array = 收埋唔顯示)；pivot = 裝飾自己對準錨點嘅點；offset = dx/dy/scale/rotate 微調。
// 個別精靈階段嘅特別處理 (STAGE_OVERRIDES)：例如兔仔花冠擋住帽 → 帽畫喺精靈後面。
// 改完：npm run decor:sheet 出比較圖 (screenshots/decor-anchors-sheet.png)。
// ==========================================
import { ART_SET, type ArtSet } from './gameAssets';
import { FINAL_ANCHORS, FINAL_SUGGESTED_SPIRIT_ANCHORS } from './generated/finalArt';
import type { EvolutionStage, SpiritId } from './progression';

export type AnchorType = 'headTop' | 'skullTop' | 'eyes' | 'neck' | 'headSide';
export const ANCHOR_TYPES: readonly AnchorType[] = ['headTop', 'skullTop', 'eyes', 'neck', 'headSide'];
/** 每隻精靈每個階段一定要有嘅錨點 (skullTop 冇就用 headTop；neck 可以標明「冇頸」) */
export const REQUIRED_ANCHORS: readonly AnchorType[] = ['headTop', 'eyes', 'headSide'];

export interface Anchor {
  x: number;
  y: number;
  scale: number;
  rotate: number;
  /** 橫向倍數 (1 = 正常；<1 = 3/4 側面壓扁) */
  scaleX?: number;
}

/** 冇嘅錨點 = 呢個階段冇呢個部位 (例如雷雷雀第 1 階段冇頸) */
export type StageAnchors = Partial<Record<AnchorType, Anchor>>;

const a = (x: number, y: number, scale: number, rotate = 0): Anchor => ({ x, y, scale, rotate });
const STAGES: readonly EvolutionStage[] = [1, 2, 3];
const SPIRITS_LIST: readonly SpiritId[] = ['otter', 'bird', 'bunny'];

/** placeholder 圖 (public/game-art/placeholder/<spirit>-<stage>.png) 嘅數值 */
export const PLACEHOLDER_ANCHORS: Record<SpiritId, Record<EvolutionStage, StageAnchors>> = {
  otter: {
    1: { headTop: a(48, 8, 0.42), eyes: a(48, 33, 0.52), neck: a(47, 54, 0.5), headSide: a(80, 12, 0.24, 20) },
    2: { headTop: a(46, 4, 0.26), eyes: a(45, 18, 0.24), neck: a(45, 33, 0.3), headSide: a(57, 7, 0.14, 20) },
    3: { headTop: a(39, 9, 0.22, -6), eyes: a(40, 20, 0.2, -4), neck: a(40, 36, 0.24), headSide: a(51, 11, 0.12, 20) },
  },
  bird: {
    1: { headTop: a(43, 18, 0.38, -4), eyes: a(44, 46, 0.48), neck: a(44, 62, 0.48), headSide: a(24, 24, 0.22, -20) },
    2: { headTop: a(47, 12, 0.18), eyes: a(48, 26, 0.17), neck: a(48, 36, 0.2), headSide: a(55, 14, 0.11, 20) },
    3: { headTop: a(50, 13, 0.16, 6), eyes: a(51, 23, 0.15, 6), neck: a(51, 35, 0.18), headSide: a(57, 16, 0.1, 20) },
  },
  bunny: {
    1: { headTop: a(47, 24, 0.36), eyes: a(48, 50, 0.5), neck: a(49, 67, 0.5), headSide: a(67, 25, 0.22, 20) },
    2: { headTop: a(45, 28, 0.2), eyes: a(42, 45, 0.17), neck: a(45, 53, 0.22), headSide: a(39, 22, 0.12, -20) },
    3: { headTop: a(41, 20, 0.18), eyes: a(40, 33, 0.16), neck: a(41, 42, 0.2), headSide: a(31, 18, 0.11, -20) },
  },
};

/** final 圖嘅大細 / 角度微調 (位置喺 anchors.json)。null = 呢個部位唔存在。 */
export interface AnchorTuning {
  /** 裝飾闊度 ÷ 框闊；headTop / skullTop / eyes / neck 唔寫就由頭闊 / 眼距 / 頸闊 (anchors.json) 自動計 */
  scale?: number;
  rotate?: number;
  dx?: number;
  dy?: number;
  scaleX?: number;
}
type TuningTable = Record<SpiritId, Record<EvolutionStage, Partial<Record<AnchorType, AnchorTuning | null>>>>;

export const FINAL_TUNING: TuningTable = {
  otter: {
    1: { eyes: {}, neck: {}, headSide: { rotate: 20 } },
    2: { eyes: {}, neck: {}, headSide: { rotate: 20 } },
    3: { eyes: {}, neck: {}, headSide: { rotate: 20 } },
  },
  bird: {
    // suggested_SPIRIT_ANCHORS 已有 hat-seat / scarf-seat；呢度淨係微調 (scaleX / dx)。
    // 第 1 階段以前標「冇頸」；v3 deco-anchors 已畀 neck (scarf-seat) → 頸巾 / 鈴鐺用頸。
    1: { eyes: {}, neck: {}, headSide: { rotate: 20 } },
    // 第 2 / 3 階段 3/4 側面，淨係見到一隻眼 → 眼鏡壓扁、向鳥嘴方向 (左) 移 (scale 用 suggested)
    2: { eyes: { scaleX: 0.75, dx: -2 }, neck: {}, headSide: { rotate: 20 } },
    3: { eyes: { scaleX: 0.75, dx: -1.5 }, neck: {}, headSide: { rotate: 20 } },
  },
  bunny: {
    1: { eyes: {}, neck: {}, headSide: { rotate: 20 } },
    2: { eyes: {}, neck: {}, headSide: { rotate: 20 } },
    3: { eyes: {}, neck: {}, headSide: { rotate: 20 } },
  },
};

/** 眼鏡闊度 = 眼距 × EYE_SPAN_TO_WIDTH；頸巾框闊 = 頸闊 × NECK_TO_WIDTH；帽框闊 = 頭闊 × HEAD_TO_WIDTH
 *  (設計師 shop/deco-anchors.json：頸巾卷闊 = 1.15 × 頸闊，卷佔圖 87.5% → 1.314；帽簷 = 0.85 × 頭闊，簷佔圖 84.4% → ≈1.0) */
export const EYE_SPAN_TO_WIDTH = 2.0;
export const NECK_TO_WIDTH = 1.314;
export const HEAD_TO_WIDTH = 1.0;

function buildFinalAnchors(): Record<SpiritId, Record<EvolutionStage, StageAnchors>> {
  const out = {} as Record<SpiritId, Record<EvolutionStage, StageAnchors>>;
  for (const id of SPIRITS_LIST) {
    out[id] = {} as Record<EvolutionStage, StageAnchors>;
    for (const st of STAGES) {
      const tune = FINAL_TUNING[id][st];
      const res: StageAnchors = {};
      const sug = FINAL_SUGGESTED_SPIRIT_ANCHORS[`${id}-${st}`];
      if (sug) {
        // suggested = hat-seat (headTop) / scarf-seat (neck) / eyes / headSide；唔用 skullTop（帽 seat 已計入 headTop）
        for (const t of ['headTop', 'eyes', 'neck', 'headSide'] as const) {
          const pos = sug[t];
          const tn = tune[t];
          if (!pos || tn === null) continue;
          res[t] = {
            x: pos.x + (tn?.dx ?? 0),
            y: pos.y + (tn?.dy ?? 0),
            scale: tn?.scale ?? pos.scale,
            rotate: pos.rotate + (tn?.rotate ?? 0),
            ...(tn?.scaleX ? { scaleX: tn.scaleX } : {}),
          };
        }
      } else {
        const src = FINAL_ANCHORS[`${id}-${st}`];
        if (src) {
          for (const t of ANCHOR_TYPES) {
            const pos = src[t];
            const tn = tune[t];
            if (!pos || tn === null) continue;
            let scale = tn?.scale;
            if (scale === undefined && t === 'eyes' && src.eyeLeft && src.eyeRight) scale = ((src.eyeRight.x - src.eyeLeft.x) * EYE_SPAN_TO_WIDTH) / 100;
            if (scale === undefined && t === 'neck' && src.neckWidth) scale = (src.neckWidth * NECK_TO_WIDTH) / 100;
            if (scale === undefined && (t === 'headTop' || t === 'skullTop')) scale = tune.headTop?.scale ?? (src.headWidth ? (src.headWidth * HEAD_TO_WIDTH) / 100 : undefined);
            if (scale === undefined) continue;
            res[t] = { x: pos.x + (tn?.dx ?? 0), y: pos.y + (tn?.dy ?? 0), scale, rotate: tn?.rotate ?? 0, ...(tn?.scaleX ? { scaleX: tn.scaleX } : {}) };
          }
        }
      }
      out[id][st] = res;
    }
  }
  return out;
}

export const FINAL_SPIRIT_ANCHORS = buildFinalAnchors();

export const anchorsFor = (set: ArtSet): Record<SpiritId, Record<EvolutionStage, StageAnchors>> => (set === 'final' ? FINAL_SPIRIT_ANCHORS : PLACEHOLDER_ANCHORS);
/** 而家用緊嘅一套 (跟 VITE_ART_SET) */
export const SPIRIT_ANCHORS = anchorsFor(ART_SET);

export interface DecorOffset {
  dx?: number;
  dy?: number;
  /** 倍數 (1 = 用錨點 scale) */
  scale?: number;
  rotate?: number;
}

export interface DecorPlacement {
  anchor: AnchorType;
  /** 首選錨點唔存在時順序試；[] = 收埋 (預設 []) */
  fallback?: AnchorType[];
  /** 裝飾自己對準錨點嘅點 (% 裝飾框)；預設中心 50,50 */
  pivot?: { x: number; y: number };
  offset?: DecorOffset;
  /** 同類裝飾一齊做 STAGE_OVERRIDES */
  group?: 'hat';
}

/** 每件裝飾用邊個錨點 (key = progression.ts DECORATIONS 嘅 id) */
export const DECOR_PLACEMENT: Record<string, DecorPlacement> = {
  // 帽戴喺真正頭殼頂 (skullTop)；冇鬃毛 / 冠嘅階段就用 headTop
  'hat-magic': { anchor: 'skullTop', fallback: ['headTop'], pivot: { x: 50, y: 85 }, group: 'hat' },
  'hat-straw': { anchor: 'skullTop', fallback: ['headTop'], pivot: { x: 50, y: 78 }, offset: { scale: 1.15 }, group: 'hat' },
  'bow-pink': { anchor: 'headSide', pivot: { x: 50, y: 50 } },
  // 冇頸 (雷雷雀第 1 階段)：頸巾收埋
  'scarf-red': { anchor: 'neck', fallback: [], pivot: { x: 50, y: 40 } },
  // 冇頸：鈴鐺改掛喺頭側
  'bell-gold': { anchor: 'neck', fallback: ['headSide'], pivot: { x: 50, y: 15 }, offset: { scale: 0.5, dy: 1 } },
  'glasses-sun': { anchor: 'eyes', pivot: { x: 50, y: 50 } },
};

export interface StageOverride extends DecorOffset {
  /** 'behind' = 畫喺精靈後面 (例如帽喺花冠後面) */
  layer?: 'behind';
  /** true = 呢個階段唔顯示 */
  hide?: boolean;
}

/** final 圖個別精靈階段嘅特別處理；key = `${spirit}-${stage}`，入面 key = 裝飾 id 或者 group */
export const STAGE_OVERRIDES: Record<string, Record<string, StageOverride>> = {
  // 葉葉兔第 2 階段頭頂右邊有朵粉紅花：帽向左移 + 側少少，唔好成朵花遮晒
  // 葉葉兔第 3 階段有花冠 + 耳仔：帽畫喺精靈後面，花冠喺前面
  // (帽升高少少 + 大啲，等帽頂喺兩隻耳中間、花冠後面露出嚟)
  'bunny-3': { hat: { layer: 'behind', dy: -5, scale: 1.3 }, 'bell-gold': { scale: 1.5 } },
  // 冇頸 → 鈴鐺掛頭側，頭側錨點細，放大啲
  'bird-1': { 'bell-gold': { scale: 1.6 } },
  // 幼頸：鈴鐺放大啲先睇到
  'bird-2': { 'bell-gold': { scale: 1.8 } },
  'bird-3': { 'bell-gold': { scale: 2 } },
  'otter-3': { 'bell-gold': { scale: 1.5 } },
  'bunny-2': { hat: { dx: -7, dy: 2, rotate: -14 }, 'bell-gold': { scale: 1.3 } },
};

export interface ResolvedPlacement {
  /** 實際用咗邊個錨點 (可能係 fallback) */
  anchor: AnchorType;
  /** 錨點位置 (% 精靈框) */
  x: number;
  y: number;
  /** 裝飾闊度 (精靈框闊度嘅比例) */
  width: number;
  rotate: number;
  scaleX: number;
  pivotX: number;
  pivotY: number;
  layer: 'front' | 'behind';
}

/** 計出某件裝飾喺某隻精靈某個階段嘅最終位置；冇設定 / 冇合適錨點就 null (唔顯示) */
export function placeDecoration(spirit: SpiritId, stage: EvolutionStage, decoId: string, set: ArtSet = ART_SET): ResolvedPlacement | null {
  const p = DECOR_PLACEMENT[decoId];
  const anchors = anchorsFor(set)[spirit]?.[stage];
  if (!p || !anchors) return null;
  const ov: StageOverride =
    set === 'final' ? { ...(p.group ? STAGE_OVERRIDES[`${spirit}-${stage}`]?.[p.group] : undefined), ...STAGE_OVERRIDES[`${spirit}-${stage}`]?.[decoId] } : {};
  if (ov.hide) return null;
  const type = [p.anchor, ...(p.fallback ?? [])].find((t) => anchors[t]);
  if (!type) return null;
  const anc = anchors[type]!;
  const o = p.offset ?? {};
  return {
    anchor: type,
    x: anc.x + (o.dx ?? 0) + (ov.dx ?? 0),
    y: anc.y + (o.dy ?? 0) + (ov.dy ?? 0),
    width: anc.scale * (o.scale ?? 1) * (ov.scale ?? 1),
    rotate: anc.rotate + (o.rotate ?? 0) + (ov.rotate ?? 0),
    scaleX: anc.scaleX ?? 1,
    pivotX: p.pivot?.x ?? 50,
    pivotY: p.pivot?.y ?? 50,
    layer: ov.layer ?? 'front',
  };
}
