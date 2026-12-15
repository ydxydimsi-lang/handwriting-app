// ==========================================
// 筆順 / 標準筆畫資料
// 中文字：hanzi-writer-data (Make Me a Hanzi)，經 jsDelivr CDN 載入並快取
// Level 1 圖形 + 字庫冇嘅 Level 2 筆畫：用 shapes.ts 自訂路徑
// 香港筆順：載入後經 applyHkOverride (src/hkStrokeOrder.ts) → 示範動畫同評分一齊跟香港次序
// ==========================================
import { applyHkOverride, bundledGlyph, type CharJson } from './hkStrokeOrder';
import { mmahToCanvas, type StrokePoints } from './scoring';
import { CUSTOM_GUIDES } from './shapes';

export type { CharJson };

export interface Reference {
  strokes: StrokePoints[];
  orderFree: boolean;
  source: 'hanzi' | 'custom';
}

const CDN = 'https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0';
const cache = new Map<string, Promise<CharJson>>();

export function loadCharJson(char: string): Promise<CharJson> {
  let p = cache.get(char);
  if (!p) {
    const local = bundledGlyph(char);
    p = local
      ? Promise.resolve(applyHkOverride(char, local)) // 香港字形 (AnimCJK) 已內置，唔使上網
      : fetch(`${CDN}/${encodeURIComponent(char)}.json`).then(async (res) => {
          if (!res.ok) throw new Error(`未能載入「${char}」筆順資料`);
          return applyHkOverride(char, (await res.json()) as CharJson);
        });
    p.catch(() => cache.delete(char));
    cache.set(char, p);
  }
  return p;
}

/** 原始 hanzi-writer-data (未套用香港覆蓋)；只畀 OT 核實工具 (src/dev/HkStrokeCheck.tsx) 用 */
export async function loadBaseCharJson(char: string): Promise<CharJson> {
  const res = await fetch(`${CDN}/${encodeURIComponent(char)}.json`);
  if (!res.ok) throw new Error(`未能載入「${char}」筆順資料`);
  return (await res.json()) as CharJson;
}

/** 畀 HanziWriter 用嘅 loader (共用同一個快取) */
export function hanziWriterLoader(
  char: string,
  onLoad: (data: CharJson) => void,
  onError: (err?: unknown) => void,
): void {
  loadCharJson(char).then(onLoad, onError);
}

export const hasCustomGuide = (target: string): boolean => target in CUSTOM_GUIDES;

/** 取得評分用標準筆畫 (已套用香港筆順) */
export async function getReference(target: string): Promise<Reference> {
  const custom = CUSTOM_GUIDES[target];
  if (custom) return { strokes: custom.strokes, orderFree: custom.orderFree, source: 'custom' };
  const json = await loadCharJson(target);
  return { strokes: mmahToCanvas(json.medians), orderFree: false, source: 'hanzi' };
}
