/**
 * 結構島字庫／切縫：全部由 src/data/characterBank.json（v2，自動產生）而嚟。
 * 唯一要人手改嘅資料係 scripts/seams/decomp.json；改完跑 `npm run seams:build`。
 */
import structureGlyphs from '../data/structureGlyphs.json';
import {
  BANK_CHARACTERS,
  BANK_VERSION,
  liveZones,
  type BankCharacter,
  type BankCutZone,
} from '../islands/01-structure-dojo/cutZones';

export const CATALOG_VERSION = `structure-island-bank-${BANK_VERSION}`;

export type StructureKind = 'LR' | 'TB' | 'LMR' | 'TMB' | 'SEMI' | 'ENCLOSED' | 'PIN';
export type StructureZh = '左右' | '上下' | '左中右' | '上中下' | '半包圍' | '全包圍' | '品字';

export interface Pt { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }
export interface CutTask {
  id: string;
  /** 縫線（字格 0–1000），可以係彎線 */
  line: Pt[];
  groups: string[];
  forbidden: Box[];
  allowedBridges: Box[];
  halfWidth: number;
  endpointRadius: number;
  coverage: number;
  maxDeviation: number;
  inRatio: number;
  detour: number;
  tail?: number;
}
export interface PartDef {
  id: string;
  /** 部件名（例如「艹」） */
  label?: string;
  /** 屬於呢個部件嘅筆畫 index（香港筆順） */
  strokeIds?: number[];
  polygon: Pt[];
  hole?: Pt[];
  shift: [number, number];
  outlinePath?: string | null;
  contourIds?: number[] | null;
}
export interface GlyphDef {
  char: string;
  structure: StructureKind;
  structureNameZh: string;
  parts: PartDef[];
  tasks: CutTask[];
  /** 舊字型外框（已停用，保留欄位兼容）；字形改用 strokes */
  path: string;
  contours: string[];
  bounds: number[];
  /** 香港筆畫字形（MMAH 1024 座標，y 向上；畫面 y = 900 - y） */
  strokes?: string[];
  /** 判定用縫（0–1） */
  zones?: BankCutZone[];
  matchMode?: 'all' | 'any-one';
  blocked?: boolean;
  blockReason?: string | null;
  review: string;
  note?: string;
}

export interface WordItem {
  char: string;
  structure: StructureZh;
  cuts: number;
  parts: string[];
  isCore?: boolean;
}

export interface LevelDef {
  id: number;
  name: string;
  kind: 'tutorial' | 'mix';
  title: string;
  rule: string;
  structures: StructureKind[];
}

const TYPE_TO_KIND: Record<BankCharacter['structureType'], StructureKind> = {
  'left-right': 'LR',
  'top-bottom': 'TB',
  'left-center-right': 'LMR',
  'top-center-bottom': 'TMB',
  'semi-enclosing': 'SEMI',
  'full-enclosing': 'ENCLOSED',
  pinzi: 'PIN',
};

const KIND_TO_ZH: Record<StructureKind, StructureZh> = {
  LR: '左右', TB: '上下', LMR: '左中右', TMB: '上中下', SEMI: '半包圍', ENCLOSED: '全包圍', PIN: '品字',
};

const STRUCTURE_NAME: Record<StructureKind, string> = {
  LR: '左右結構',
  TB: '上下結構',
  LMR: '左中右結構',
  TMB: '上中下結構',
  SEMI: '半包圍結構',
  ENCLOSED: '全包圍結構',
  PIN: '品字結構',
};

/** 部件 id：同切開動畫 half-a / half-b / part-c 次序一致 */
const PART_IDS: Record<StructureKind, string[]> = {
  LR: ['L', 'R'], TB: ['T', 'B'], LMR: ['L', 'M', 'R'], TMB: ['T', 'M', 'B'],
  SEMI: ['E', 'I'], ENCLOSED: ['E', 'I'], PIN: ['T', 'BL', 'BR'],
};

const LEVEL_META: Record<number, { title: string; rule: string; structures: StructureKind[] }> = {
  1: { title: '第 1 關：認識左右', rule: '左右結構：垂直一刀切開！', structures: ['LR'] },
  2: { title: '第 2 關：認識上下', rule: '上下結構：水平一刀切開！', structures: ['TB'] },
  3: { title: '第 3 關：練習左右同上下', rule: '混合挑戰：看清楚是左右還是上下！', structures: ['LR', 'TB'] },
  4: { title: '第 4 關：認識左中右', rule: '左中右結構：垂直切兩刀！', structures: ['LMR'] },
  5: { title: '第 5 關：認識上中下', rule: '上中下結構：水平切兩刀！', structures: ['TMB'] },
  6: { title: '第 6 關：練習左中右同上中下', rule: '兩刀混合挑戰：垂直兩刀定水平兩刀？', structures: ['LMR', 'TMB'] },
  7: { title: '第 7 關：認識半包圍', rule: '半包圍結構：沿外框同入面之間嘅白縫全部切開！可以一筆連住切，或者一刀一刀切。', structures: ['SEMI'] },
  8: { title: '第 8 關：認識全包圍', rule: '全包圍結構：上、下、左、右嘅白縫都要切開！可以一筆連住切，或者一刀一刀切。', structures: ['ENCLOSED'] },
  9: { title: '第 9 關：認識品字', rule: '品字結構：兩刀切開三個好朋友！', structures: ['PIN'] },
  10: { title: '第 10 關：練習包圍同品字', rule: '終極道場挑戰：混合半包圍、全包圍與品字！', structures: ['SEMI', 'ENCLOSED', 'PIN'] },
};

function wordOf(c: BankCharacter): WordItem {
  return {
    char: c.char,
    structure: KIND_TO_ZH[TYPE_TO_KIND[c.structureType]],
    cuts: c.cutCount,
    parts: c.parts.map((p) => p.label),
  };
}

/** 教學關（1、2、4、5、7、8、9）放該結構全部字；混合關（3、6、10）由 getLevelQuestions 合併。 */
export const STRUCTURE_LEVELS: Record<number, { title: string; rule: string; words: WordItem[] }> = Object.fromEntries(
  Object.entries(LEVEL_META).map(([id, meta]) => {
    const n = Number(id);
    const mix = n === 3 || n === 6 || n === 10;
    const words = mix
      ? []
      : BANK_CHARACTERS.filter((c) => c.levelIds[0] === n).map(wordOf);
    return [n, { title: meta.title, rule: meta.rule, words }];
  }),
);

const LEVEL_NAMES: Record<number, string> = {
  1: '認識左右', 2: '認識上下', 3: '練習左右與上下', 4: '認識左中右', 5: '認識上中下',
  6: '練習左中右與上中下', 7: '認識半包圍', 8: '認識全包圍', 9: '認識品字', 10: '練習包圍與品字',
};

/** 關卡一覽（UI）；字表見 STRUCTURE_LEVELS */
export const DOJO_LEVELS: LevelDef[] = Object.entries(LEVEL_META).map(([id, meta]) => {
  const n = Number(id);
  return {
    id: n,
    name: LEVEL_NAMES[n]!,
    kind: n === 3 || n === 6 || n === 10 ? 'mix' : 'tutorial',
    title: meta.title,
    rule: meta.rule,
    structures: meta.structures,
  };
});

/** 進階道場：唔再另設字表，直接由字庫按結構抽。 */
export const ADULT_EXTRA_CHARS: readonly string[] = [];
export const ALL_STRUCTURES: StructureKind[] = ['LR', 'TB', 'LMR', 'TMB', 'SEMI', 'ENCLOSED', 'PIN'];

export function structureNameZh(k: StructureKind): string {
  return STRUCTURE_NAME[k];
}

export function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

/** 混合關：抽完後若欠某個結構，用同池該結構字換入，仍保持隨機。 */
function ensureEveryStructure(picked: WordItem[], pool: WordItem[], count: number): WordItem[] {
  const out = [...picked];
  const kinds = Array.from(new Set(pool.map((w) => w.structure)));
  for (const kind of kinds) {
    if (out.some((w) => w.structure === kind)) continue;
    const used = new Set(out.map((w) => w.char));
    const cand = shuffleArray(pool.filter((w) => w.structure === kind && !used.has(w.char)))[0];
    if (!cand) continue;
    const counts = new Map<string, number>();
    for (const w of out) counts.set(w.structure, (counts.get(w.structure) ?? 0) + 1);
    const replaceIdx = out.findIndex((w) => (counts.get(w.structure) ?? 0) > 1);
    if (out.length < count) out.push(cand);
    else if (replaceIdx >= 0) out[replaceIdx] = cand;
  }
  return shuffleArray(out).slice(0, count);
}

/**
 * 出題：全隨機洗牌抽 count 題。
 * 第 3／6／10 關合併對應結構池，並保證每種結構最少一題。
 */
export function getLevelQuestions(levelId: number, count = 6): WordItem[] {
  const meta = LEVEL_META[levelId];
  const pool = meta
    ? BANK_CHARACTERS.filter((c) => meta.structures.includes(TYPE_TO_KIND[c.structureType])).map(wordOf)
    : [];
  const uniquePool = Array.from(new Map(pool.map((item) => [item.char, item])).values());
  let picked = shuffleArray(uniquePool).slice(0, Math.min(count, uniquePool.length));
  if (meta && meta.structures.length > 1) picked = ensureEveryStructure(picked, uniquePool, Math.min(count, uniquePool.length));
  return picked;
}

export function getAdultQuestions(
  selected: StructureKind[],
  catalog: Record<string, GlyphDef>,
  count = 8,
): WordItem[] {
  const bank = BANK_CHARACTERS.filter((c) => selected.includes(TYPE_TO_KIND[c.structureType]) && catalog[c.char]).map(wordOf);
  return shuffleArray(bank).slice(0, Math.min(count, bank.length));
}

const GLYPHS = (structureGlyphs as unknown as { chars: Record<string, string[]> }).chars;

/** 字庫縫 → 舊 CutTask 介面（提示線、刀光位置沿用）。 */
function taskFromZone(z: BankCutZone, groups: string[]): CutTask {
  return {
    id: z.id,
    line: z.path.map(([x, y]) => ({ x: x * 1000, y: y * 1000 })),
    groups,
    forbidden: [],
    allowedBridges: [],
    halfWidth: Math.round(z.tolerance * 1000),
    endpointRadius: 110,
    coverage: 0.68,
    maxDeviation: 110,
    inRatio: 0.72,
    detour: 1.85,
  };
}

export function glyphFromBank(c: BankCharacter): GlyphDef {
  const structure = TYPE_TO_KIND[c.structureType];
  const ids = PART_IDS[structure];
  const strokes = GLYPHS[c.char];
  if (!strokes) throw new Error(`structureGlyphs.json 冇「${c.char}」：請跑 npm run seams:build`);
  const zones = c.cutZones;
  return {
    char: c.char,
    structure,
    structureNameZh: STRUCTURE_NAME[structure],
    parts: c.parts.map((p, i) => ({ id: ids[i] ?? `P${i}`, label: p.label, strokeIds: p.strokes, polygon: [], shift: [0, 0] })),
    tasks: liveZones(c.char).map((z) => taskFromZone(z, ids)),
    path: '',
    contours: [],
    bounds: [0, 0, 1000, 1000],
    strokes,
    zones,
    matchMode: c.matchMode,
    blocked: false,
    blockReason: null,
    review: `auto-stroke ${BANK_VERSION}`,
  };
}

export function buildCatalog(): Record<string, GlyphDef> {
  const out: Record<string, GlyphDef> = {};
  for (const c of BANK_CHARACTERS) out[c.char] = glyphFromBank(c);
  return out;
}

export function buildAdultLevel(selected: StructureKind[], catalog: Record<string, GlyphDef>, count = 8): LevelDef & { chars: string[] } {
  const qs = getAdultQuestions(selected, catalog, count);
  return {
    id: 100,
    name: '進階道場',
    kind: 'mix',
    title: '進階道場',
    rule: '大人自訂結構混合',
    structures: selected,
    chars: qs.map((q) => q.char),
  };
}
