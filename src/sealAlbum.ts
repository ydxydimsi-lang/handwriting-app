// ==========================================
// 字／形印章圖鑑（Batch A｜hw-seal-album-v1）
// 首次「一般」淡燈；首次「好」彩色章；唔改 RecordStore／評分
// ==========================================
import { browserStore, type KeyValueStore } from './saveData';
import { getOrCreateChildId } from './childSettings';
import { dateTimeHK } from './dateHK';
import { LEVELS } from './levels';

export const SEAL_ALBUM_KEY = 'hw-seal-album-v1';

export type SealSource = 'practice' | 'battle' | 'drill';

/** missing = 尚未收集；ok = 一般著燈；good = 好章 */
export type SealLitState = 'missing' | 'ok' | 'good';

export interface SealEntry {
  /** 首次「一般」 */
  firstOkAt?: string;
  /** 首次「好」 */
  firstGoodAt?: string;
  source?: SealSource;
}

export interface SealAlbum {
  childId: string;
  byTarget: Record<string, SealEntry>;
  /** 完成每日任務嘅日期列表（YYYY-MM-DD HK） */
  dailySeals: string[];
}

export function emptyAlbum(childId: string): SealAlbum {
  return { childId, byTarget: {}, dailySeals: [] };
}

function readEntry(v: unknown): SealEntry | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const firstOkAt = typeof o.firstOkAt === 'string' ? o.firstOkAt : undefined;
  const firstGoodAt = typeof o.firstGoodAt === 'string' ? o.firstGoodAt : undefined;
  if (!firstOkAt && !firstGoodAt) return null;
  const source = o.source;
  const src: SealSource | undefined =
    source === 'practice' || source === 'battle' || source === 'drill' ? source : undefined;
  return { firstOkAt, firstGoodAt, source: src };
}

export function loadSealAlbum(store: KeyValueStore = browserStore(), childId?: string): SealAlbum {
  const id = childId ?? getOrCreateChildId(store);
  let text: string | null = null;
  try {
    text = store.getItem(SEAL_ALBUM_KEY);
  } catch {
    return emptyAlbum(id);
  }
  if (!text) return emptyAlbum(id);
  try {
    const raw = JSON.parse(text) as Partial<SealAlbum>;
    if (!raw || typeof raw !== 'object') return emptyAlbum(id);
    const byTarget: Record<string, SealEntry> = {};
    if (raw.byTarget && typeof raw.byTarget === 'object') {
      for (const [k, v] of Object.entries(raw.byTarget)) {
        const e = readEntry(v);
        if (e) byTarget[k] = e;
      }
    }
    const dailySeals = Array.isArray(raw.dailySeals)
      ? [...new Set(raw.dailySeals.filter((x): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)))]
      : [];
    return { childId: typeof raw.childId === 'string' ? raw.childId : id, byTarget, dailySeals };
  } catch {
    return emptyAlbum(id);
  }
}

export function writeSealAlbum(album: SealAlbum, store: KeyValueStore = browserStore()): boolean {
  try {
    store.setItem(SEAL_ALBUM_KEY, JSON.stringify(album));
    return true;
  } catch {
    return false;
  }
}

export interface StampResult {
  album: SealAlbum;
  /** 今次係首次著燈／蓋章 */
  isNew: boolean;
}

/** 某 target 首次「一般」→ 淡燈（idempotent；已有好章亦唔再寫） */
export function stampFirstOk(
  target: string,
  source: SealSource,
  store: KeyValueStore = browserStore(),
  now: Date = new Date(),
  childId?: string,
): StampResult {
  const album = loadSealAlbum(store, childId);
  const ex = album.byTarget[target];
  if (ex?.firstOkAt || ex?.firstGoodAt) return { album, isNew: false };
  const next: SealAlbum = {
    ...album,
    byTarget: {
      ...album.byTarget,
      [target]: { firstOkAt: dateTimeHK(now), source },
    },
  };
  writeSealAlbum(next, store);
  return { album: next, isNew: true };
}

/** 某 target 首次「好」→ 蓋章（idempotent；保留既有 firstOkAt） */
export function stampFirstGood(
  target: string,
  source: SealSource,
  store: KeyValueStore = browserStore(),
  now: Date = new Date(),
  childId?: string,
): StampResult {
  const album = loadSealAlbum(store, childId);
  const ex = album.byTarget[target];
  if (ex?.firstGoodAt) return { album, isNew: false };
  const next: SealAlbum = {
    ...album,
    byTarget: {
      ...album.byTarget,
      [target]: {
        firstOkAt: ex?.firstOkAt,
        firstGoodAt: dateTimeHK(now),
        source: ex?.source ?? source,
      },
    },
  };
  writeSealAlbum(next, store);
  return { album: next, isNew: true };
}

/** 蓋今日印章（全任務完成）；同日唔重複 */
export function stampDailySeal(
  dateHKStr: string,
  store: KeyValueStore = browserStore(),
  childId?: string,
): { album: SealAlbum; isNew: boolean } {
  const album = loadSealAlbum(store, childId);
  if (album.dailySeals.includes(dateHKStr)) return { album, isNew: false };
  const next: SealAlbum = { ...album, dailySeals: [...album.dailySeals, dateHKStr] };
  writeSealAlbum(next, store);
  return { album: next, isNew: true };
}

/** 課程全部可收集 target（去重保序） */
export function allSealTargets(): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const lv of LEVELS) {
    for (const t of lv.items) {
      if (!seen.has(t)) {
        seen.add(t);
        out.push(t);
      }
    }
  }
  return out;
}

export function sealLitState(entry: SealEntry | undefined): SealLitState {
  if (!entry) return 'missing';
  if (entry.firstGoodAt) return 'good';
  if (entry.firstOkAt) return 'ok';
  return 'missing';
}

/** 已收集＝有好章 */
export function sealProgress(album: SealAlbum): { collected: number; total: number } {
  const total = allSealTargets().length;
  let collected = 0;
  for (const t of allSealTargets()) if (album.byTarget[t]?.firstGoodAt) collected += 1;
  return { collected, total };
}

export function isSealed(album: SealAlbum, target: string): boolean {
  return !!album.byTarget[target]?.firstGoodAt;
}

export function isLit(album: SealAlbum, target: string): boolean {
  const e = album.byTarget[target];
  return !!(e?.firstOkAt || e?.firstGoodAt);
}
