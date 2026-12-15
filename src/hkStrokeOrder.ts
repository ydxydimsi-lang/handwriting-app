// ==========================================
// 香港筆順覆蓋 (HK stroke-order override)
// ------------------------------------------
// hanzi-writer-data (Make Me a Hanzi) 大致跟內地筆順。教育局《香港小學學習字詞表》
// 有啲字筆順 / 筆數 / 運筆方向唔同 → 喺 src/data/hkStrokeOrder.json 記錄「次序事實」，
// 喺載入字形之後套用。示範動畫 (hanziWriterLoader) 同評分標準 (getReference)
// 都經 strokeData.ts 嘅 loadCharJson → 兩邊一定一致。
// 注意：只記錄筆畫次序 / 方向，冇複製任何 EDB 圖形或動畫。
// ==========================================
import hkData from './data/hkStrokeOrder.json';
import animcjkData from './data/animcjkZhHant.json';

export interface CharJson {
  strokes: string[];
  medians: number[][][];
  radStrokes?: number[];
}

/** 自動比對 (內部工具 vs EDB 動畫) 結果 */
export type HkAutoCheck = 'edb-same' | 'edb-same-weak' | 'edb-diff' | 'no-edb';
/** OT 核實狀態 */
export type HkStatus = 'pending-ot' | 'verified' | 'unsure';
export type HkGlyphSource = 'animcjk-zhHant';

export interface HkStrokeEntry {
  auto: HkAutoCheck;
  /** 香港第 k 筆 = 基礎字形第 order[k-1] 筆 (1-based)；冇 = 次序不變 */
  order?: number[];
  /** 要反轉方向嘅基礎字形筆號 (1-based，以基礎字形計，唔係重排後) */
  reverse?: number[];
  /** 改用其他字形 (筆數唔同嘅字) */
  glyph?: HkGlyphSource;
  status: HkStatus;
  verifiedBy?: string;
  date?: string;
  note?: string;
}

export interface HkStrokeFile {
  _meta: Record<string, string>;
  chars: Record<string, HkStrokeEntry>;
}

export const HK_STROKE_DATA = hkData as HkStrokeFile;
const ANIMCJK = (animcjkData as { chars: Record<string, CharJson> }).chars;

export function getHkEntry(char: string, data: HkStrokeFile = HK_STROKE_DATA): HkStrokeEntry | undefined {
  return data.chars[char];
}

/** 有冇真正改動字形 / 次序 / 方向 */
export function hasHkOverride(entry: HkStrokeEntry | undefined): boolean {
  return !!entry && (!!entry.glyph || !!entry.order || (entry.reverse?.length ?? 0) > 0);
}

/** 需要用本地內置字形 (唔使上網) 嘅字 */
export function bundledGlyph(char: string, data: HkStrokeFile = HK_STROKE_DATA): CharJson | undefined {
  const e = getHkEntry(char, data);
  if (e?.glyph === 'animcjk-zhHant') return ANIMCJK[char];
  return undefined;
}

/** 檢查 entry 喺某基礎字形上係咪合法；回傳錯誤訊息 (空 = OK) */
export function validateHkEntry(entry: HkStrokeEntry, baseStrokeCount: number): string[] {
  const errs: string[] = [];
  if (entry.order) {
    const sorted = [...entry.order].sort((a, b) => a - b);
    if (sorted.length !== baseStrokeCount || sorted.some((v, i) => v !== i + 1)) {
      errs.push(`order 唔係 1..${baseStrokeCount} 嘅排列`);
    }
  }
  for (const r of entry.reverse ?? []) {
    if (!Number.isInteger(r) || r < 1 || r > baseStrokeCount) errs.push(`reverse ${r} 超出範圍 1..${baseStrokeCount}`);
  }
  if (entry.status === 'verified' && (!entry.verifiedBy || !entry.date)) errs.push('verified 需要 verifiedBy + date');
  return errs;
}

/**
 * 將香港筆順覆蓋套用到字形資料 (純函數，唔改原物件)。
 * 次序：(1) 換字形 (glyph) → (2) 按基礎筆號反轉 median → (3) 重排。
 */
export function applyHkOverride(char: string, json: CharJson, data: HkStrokeFile = HK_STROKE_DATA): CharJson {
  const entry = getHkEntry(char, data);
  if (!hasHkOverride(entry)) return json;
  const base = (entry!.glyph === 'animcjk-zhHant' && ANIMCJK[char]) || json;
  const n = base.medians.length;
  const errs = validateHkEntry(entry!, n);
  if (errs.length) {
    // 資料錯就唔好亂改，照用原本字形 (測試會捉到)
    console.warn(`hkStrokeOrder「${char}」：${errs.join('；')}`);
    return json;
  }
  const rev = new Set(entry!.reverse ?? []);
  const medians = base.medians.map((m, i) => (rev.has(i + 1) ? [...m].reverse().map((p) => [...p]) : m.map((p) => [...p])));
  const order = entry!.order ?? base.medians.map((_, i) => i + 1);
  const out: CharJson = {
    strokes: order.map((k) => base.strokes[k - 1]),
    medians: order.map((k) => medians[k - 1]),
  };
  if (base.radStrokes) {
    out.radStrokes = base.radStrokes.map((r) => order.indexOf(r + 1)).filter((i) => i >= 0).sort((a, b) => a - b);
  }
  return out;
}
