/** 結構島字庫／切縫：用戶 t401u 完整字庫 + 洗牌出題。切縫為候選，未臨床審核。 */
import glyphsJson from './glyphs.json';

export const CATALOG_VERSION = 'structure-island-preview-2026-12-13-t401u';

export type StructureKind = 'LR' | 'TB' | 'LMR' | 'TMB' | 'SEMI' | 'ENCLOSED' | 'PIN';
export type StructureZh = '左右' | '上下' | '左中右' | '上中下' | '半包圍' | '全包圍' | '品字';

export interface Pt { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }
export interface CutTask {
  id: string;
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
  /** 包圍虛線：容許刀路喺線兩頭伸出更長，仍然算沿住縫切。 */
  tail?: number;
}
export interface PartDef {
  id: string;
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
  path: string;
  contours: string[];
  bounds: number[];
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

const ZH_TO_KIND: Record<StructureZh, StructureKind> = {
  左右: 'LR',
  上下: 'TB',
  左中右: 'LMR',
  上中下: 'TMB',
  半包圍: 'SEMI',
  全包圍: 'ENCLOSED',
  品字: 'PIN',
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

export const STRUCTURE_LEVELS: Record<number, { title: string; rule: string; words: WordItem[] }> = {
  1: { title: '第 1 關：認識左右', rule: '左右結構：垂直一刀切開！', words: [
    { char: '林', structure: '左右', cuts: 1, parts: ['木', '木'], isCore: true },
    { char: '好', structure: '左右', cuts: 1, parts: ['女', '子'], isCore: true },
    { char: '你', structure: '左右', cuts: 1, parts: ['亻', '尔'], isCore: true },
    { char: '明', structure: '左右', cuts: 1, parts: ['日', '月'], isCore: true },
    { char: '媽', structure: '左右', cuts: 1, parts: ['女', '馬'] },
    { char: '休', structure: '左右', cuts: 1, parts: ['亻', '木'] },
    { char: '體', structure: '左右', cuts: 1, parts: ['骨', '豊'] },
    { char: '打', structure: '左右', cuts: 1, parts: ['扌', '丁'] },
    { char: '吃', structure: '左右', cuts: 1, parts: ['口', '乞'] },
    { char: '河', structure: '左右', cuts: 1, parts: ['氵', '可'] },
    { char: '他', structure: '左右', cuts: 1, parts: ['亻', '也'] },
    { char: '拍', structure: '左右', cuts: 1, parts: ['扌', '白'] },
  ]},
  2: { title: '第 2 關：認識上下', rule: '上下結構：水平一刀切開！', words: [
    { char: '字', structure: '上下', cuts: 1, parts: ['宀', '子'], isCore: true },
    { char: '家', structure: '上下', cuts: 1, parts: ['宀', '豕'] },
    { char: '安', structure: '上下', cuts: 1, parts: ['宀', '女'] },
    { char: '室', structure: '上下', cuts: 1, parts: ['宀', '至'] },
    { char: '客', structure: '上下', cuts: 1, parts: ['宀', '各'] },
    { char: '守', structure: '上下', cuts: 1, parts: ['宀', '寸'] },
    { char: '完', structure: '上下', cuts: 1, parts: ['宀', '元'] },
    { char: '定', structure: '上下', cuts: 1, parts: ['宀', '疋'] },
    { char: '宇', structure: '上下', cuts: 1, parts: ['宀', '于'] },
    { char: '花', structure: '上下', cuts: 1, parts: ['艹', '化'], isCore: true },
    { char: '草', structure: '上下', cuts: 1, parts: ['艹', '早'] },
    { char: '菜', structure: '上下', cuts: 1, parts: ['艹', '采'] },
    { char: '芽', structure: '上下', cuts: 1, parts: ['艹', '牙'] },
    { char: '苗', structure: '上下', cuts: 1, parts: ['艹', '田'] },
    { char: '英', structure: '上下', cuts: 1, parts: ['艹', '央'] },
    { char: '苦', structure: '上下', cuts: 1, parts: ['艹', '古'] },
    { char: '落', structure: '上下', cuts: 1, parts: ['艹', '洛'] },
    { char: '葉', structure: '上下', cuts: 1, parts: ['艹', '枼'] },
    { char: '笑', structure: '上下', cuts: 1, parts: ['竹', '夭'], isCore: true },
    { char: '筆', structure: '上下', cuts: 1, parts: ['竹', '聿'] },
    { char: '等', structure: '上下', cuts: 1, parts: ['竹', '寺'] },
    { char: '答', structure: '上下', cuts: 1, parts: ['竹', '合'] },
    { char: '笛', structure: '上下', cuts: 1, parts: ['竹', '由'] },
    { char: '筷', structure: '上下', cuts: 1, parts: ['竹', '快'] },
    { char: '箱', structure: '上下', cuts: 1, parts: ['竹', '相'] },
    { char: '雲', structure: '上下', cuts: 1, parts: ['雨', '云'], isCore: true },
    { char: '雪', structure: '上下', cuts: 1, parts: ['雨', '彐'] },
    { char: '雷', structure: '上下', cuts: 1, parts: ['雨', '田'] },
    { char: '電', structure: '上下', cuts: 1, parts: ['雨', '電'] },
    { char: '露', structure: '上下', cuts: 1, parts: ['雨', '路'] },
    { char: '霜', structure: '上下', cuts: 1, parts: ['雨', '相'] },
    { char: '早', structure: '上下', cuts: 1, parts: ['日', '十'], isCore: true },
    { char: '星', structure: '上下', cuts: 1, parts: ['日', '生'] },
    { char: '昌', structure: '上下', cuts: 1, parts: ['日', '日'] },
    { char: '春', structure: '上下', cuts: 1, parts: ['𡗗', '日'] },
    { char: '是', structure: '上下', cuts: 1, parts: ['日', '疋'] },
    { char: '景', structure: '上下', cuts: 1, parts: ['日', '京'] },
    { char: '香', structure: '上下', cuts: 1, parts: ['禾', '日'] },
    { char: '音', structure: '上下', cuts: 1, parts: ['立', '日'] },
    { char: '智', structure: '上下', cuts: 1, parts: ['知', '日'] },
    { char: '思', structure: '上下', cuts: 1, parts: ['田', '心'], isCore: true },
    { char: '忘', structure: '上下', cuts: 1, parts: ['亡', '心'] },
    { char: '念', structure: '上下', cuts: 1, parts: ['今', '心'] },
    { char: '息', structure: '上下', cuts: 1, parts: ['自', '心'] },
    { char: '急', structure: '上下', cuts: 1, parts: ['刍', '心'] },
    { char: '男', structure: '上下', cuts: 1, parts: ['田', '力'] },
    { char: '爸', structure: '上下', cuts: 1, parts: ['父', '巴'] },
    { char: '爺', structure: '上下', cuts: 1, parts: ['父', '耶'] },
    { char: '空', structure: '上下', cuts: 1, parts: ['穴', '工'] },
    { char: '窗', structure: '上下', cuts: 1, parts: ['穴', '囱'] },
    { char: '呂', structure: '上下', cuts: 1, parts: ['口', '口'] },
    { char: '哥', structure: '上下', cuts: 1, parts: ['可', '可'] },
    { char: '多', structure: '上下', cuts: 1, parts: ['夕', '夕'] },
    { char: '炎', structure: '上下', cuts: 1, parts: ['火', '火'] },
  ]},
  3: { title: '第 3 關：練習左右同上下', rule: '混合挑戰：看清楚是左右還是上下！', words: [
    { char: '甜', structure: '左右', cuts: 1, parts: ['舌', '甘'] },
    { char: '唱', structure: '左右', cuts: 1, parts: ['口', '昌'] },
    { char: '跳', structure: '左右', cuts: 1, parts: ['足', '兆'] },
  ]},
  4: { title: '第 4 關：認識左中右', rule: '左中右結構：垂直切兩刀！', words: [
    { char: '班', structure: '左中右', cuts: 2, parts: ['王', '刂', '王'], isCore: true },
    { char: '樹', structure: '左中右', cuts: 2, parts: ['木', '尌', '寸'], isCore: true },
    { char: '謝', structure: '左中右', cuts: 2, parts: ['言', '身', '寸'], isCore: true },
    { char: '街', structure: '左中右', cuts: 2, parts: ['彳', '圭', '亍'] },
    { char: '腳', structure: '左中右', cuts: 2, parts: ['月', '去', '卩'] },
    { char: '做', structure: '左中右', cuts: 2, parts: ['亻', '古', '攵'] },
    { char: '倒', structure: '左中右', cuts: 2, parts: ['亻', '至', '刂'] },
    { char: '湖', structure: '左中右', cuts: 2, parts: ['氵', '古', '月'] },
    { char: '遊', structure: '左中右', cuts: 2, parts: ['辶', '方', '子'] },
    { char: '搬', structure: '左中右', cuts: 2, parts: ['扌', '舟', '殳'] },
    { char: '哪', structure: '左中右', cuts: 2, parts: ['口', '那', '阝'] },
  ]},
  5: { title: '第 5 關：認識上中下', rule: '上中下結構：水平切兩刀！', words: [
    { char: '鼻', structure: '上中下', cuts: 2, parts: ['自', '田', '廾'], isCore: true },
    { char: '愛', structure: '上中下', cuts: 2, parts: ['爫', '心', '夂'], isCore: true },
    { char: '意', structure: '上中下', cuts: 2, parts: ['立', '日', '心'] },
    { char: '藍', structure: '上中下', cuts: 2, parts: ['艹', '監', '皿'] },
    { char: '茶', structure: '上中下', cuts: 2, parts: ['艹', '人', '木'] },
    { char: '藥', structure: '上中下', cuts: 2, parts: ['艹', '樂', '木'] },
    { char: '算', structure: '上中下', cuts: 2, parts: ['竹', '目', '廾'] },
    { char: '高', structure: '上中下', cuts: 2, parts: ['亠', '口', '冋'] },
    { char: '京', structure: '上中下', cuts: 2, parts: ['亠', '口', '小'] },
    { char: '亮', structure: '上中下', cuts: 2, parts: ['亠', '口', '几'] },
  ]},
  6: { title: '第 6 關：練習左中右同上中下', rule: '兩刀混合挑戰：垂直兩刀定水平兩刀？', words: [
    { char: '辨', structure: '左中右', cuts: 2, parts: ['辛', '刂', '辛'] },
    { char: '辦', structure: '左中右', cuts: 2, parts: ['辛', '力', '辛'] },
    { char: '翼', structure: '上中下', cuts: 2, parts: ['羽', '田', '共'] },
    { char: '籃', structure: '上中下', cuts: 2, parts: ['竹', '監', '皿'] },
  ]},
  7: { title: '第 7 關：認識半包圍', rule: '半包圍結構：沿白縫每一邊都要切到！', words: [
    { char: '同', structure: '半包圍', cuts: 1, parts: ['冂', '一口'], isCore: true },
    { char: '問', structure: '半包圍', cuts: 1, parts: ['門', '口'], isCore: true },
    { char: '開', structure: '半包圍', cuts: 1, parts: ['門', '开'], isCore: true },
    { char: '閃', structure: '半包圍', cuts: 1, parts: ['門', '人'] },
    { char: '間', structure: '半包圍', cuts: 1, parts: ['門', '日'] },
    { char: '閉', structure: '半包圍', cuts: 1, parts: ['門', '才'] },
    { char: '閑', structure: '半包圍', cuts: 1, parts: ['門', '木'] },
    { char: '風', structure: '半包圍', cuts: 1, parts: ['几', '虫'] },
    { char: '醫', structure: '半包圍', cuts: 1, parts: ['匚', '矢殳酉'] },
    { char: '區', structure: '半包圍', cuts: 1, parts: ['匚', '品'] },
    { char: '匹', structure: '半包圍', cuts: 1, parts: ['匚', '儿'] },
  ]},
  8: { title: '第 8 關：認識全包圍', rule: '全包圍結構：上、下、左、右都要切到！', words: [
    { char: '回', structure: '全包圍', cuts: 1, parts: ['囗', '口'], isCore: true },
    { char: '園', structure: '全包圍', cuts: 1, parts: ['囗', '袁'], isCore: true },
    { char: '國', structure: '全包圍', cuts: 1, parts: ['囗', '或'], isCore: true },
    { char: '困', structure: '全包圍', cuts: 1, parts: ['囗', '木'] },
    { char: '因', structure: '全包圍', cuts: 1, parts: ['囗', '大'] },
    { char: '圖', structure: '全包圍', cuts: 1, parts: ['囗', '啚'] },
    { char: '團', structure: '全包圍', cuts: 1, parts: ['囗', '專'] },
    { char: '圓', structure: '全包圍', cuts: 1, parts: ['囗', '員'] },
    { char: '圈', structure: '全包圍', cuts: 1, parts: ['囗', '卷'] },
    { char: '圍', structure: '全包圍', cuts: 1, parts: ['囗', '韋'] },
  ]},
  9: { title: '第 9 關：認識品字', rule: '品字結構：兩刀切開三個好朋友！', words: [
    { char: '品', structure: '品字', cuts: 2, parts: ['口', '口', '口'], isCore: true },
    { char: '森', structure: '品字', cuts: 2, parts: ['木', '木', '木'], isCore: true },
    { char: '晶', structure: '品字', cuts: 2, parts: ['日', '日', '日'], isCore: true },
    { char: '眾', structure: '品字', cuts: 2, parts: ['人', '人', '人'] },
    { char: '蟲', structure: '品字', cuts: 2, parts: ['虫', '虫', '虫'] },
    { char: '鑫', structure: '品字', cuts: 2, parts: ['金', '金', '金'] },
    { char: '磊', structure: '品字', cuts: 2, parts: ['石', '石', '石'] },
    { char: '淼', structure: '品字', cuts: 2, parts: ['水', '水', '水'] },
    { char: '焱', structure: '品字', cuts: 2, parts: ['火', '火', '火'] },
    { char: '犇', structure: '品字', cuts: 2, parts: ['牛', '牛', '牛'] },
  ]},
  10: { title: '第 10 關：練習包圍同品字', rule: '終極道場挑戰：混合半包圍、全包圍與品字！', words: [
    { char: '鬧', structure: '半包圍', cuts: 1, parts: ['門', '市'] },
    { char: '聞', structure: '半包圍', cuts: 1, parts: ['門', '耳'] },
    { char: '固', structure: '全包圍', cuts: 1, parts: ['囗', '古'] },
  ]},
};

/** 關卡一覽（UI）；字表見 STRUCTURE_LEVELS */
export const DOJO_LEVELS: LevelDef[] = [
  { id: 1, name: '認識左右', kind: 'tutorial', title: STRUCTURE_LEVELS[1]!.title, rule: STRUCTURE_LEVELS[1]!.rule, structures: ['LR'] },
  { id: 2, name: '認識上下', kind: 'tutorial', title: STRUCTURE_LEVELS[2]!.title, rule: STRUCTURE_LEVELS[2]!.rule, structures: ['TB'] },
  { id: 3, name: '練習左右與上下', kind: 'mix', title: STRUCTURE_LEVELS[3]!.title, rule: STRUCTURE_LEVELS[3]!.rule, structures: ['LR', 'TB'] },
  { id: 4, name: '認識左中右', kind: 'tutorial', title: STRUCTURE_LEVELS[4]!.title, rule: STRUCTURE_LEVELS[4]!.rule, structures: ['LMR'] },
  { id: 5, name: '認識上中下', kind: 'tutorial', title: STRUCTURE_LEVELS[5]!.title, rule: STRUCTURE_LEVELS[5]!.rule, structures: ['TMB'] },
  { id: 6, name: '練習左中右與上中下', kind: 'mix', title: STRUCTURE_LEVELS[6]!.title, rule: STRUCTURE_LEVELS[6]!.rule, structures: ['LMR', 'TMB'] },
  { id: 7, name: '認識半包圍', kind: 'tutorial', title: STRUCTURE_LEVELS[7]!.title, rule: STRUCTURE_LEVELS[7]!.rule, structures: ['SEMI'] },
  { id: 8, name: '認識全包圍', kind: 'tutorial', title: STRUCTURE_LEVELS[8]!.title, rule: STRUCTURE_LEVELS[8]!.rule, structures: ['ENCLOSED'] },
  { id: 9, name: '認識品字', kind: 'tutorial', title: STRUCTURE_LEVELS[9]!.title, rule: STRUCTURE_LEVELS[9]!.rule, structures: ['PIN'] },
  { id: 10, name: '練習包圍與品字', kind: 'mix', title: STRUCTURE_LEVELS[10]!.title, rule: STRUCTURE_LEVELS[10]!.rule, structures: ['SEMI', 'ENCLOSED', 'PIN'] },
];

export const ADULT_EXTRA_CHARS = [...'體休困閑莫草街贏'] as const;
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

/** 第 3 關：抽完後若欠左右或上下，用同池該結構字換入，仍保持隨機。 */
function ensureBothStructures(picked: WordItem[], pool: WordItem[], count: number): WordItem[] {
  const hasLR = picked.some((w) => w.structure === '左右');
  const hasTB = picked.some((w) => w.structure === '上下');
  if (hasLR && hasTB) return picked;
  const out = [...picked];
  const used = new Set(out.map((w) => w.char));
  if (!hasLR) {
    const cand = shuffleArray(pool.filter((w) => w.structure === '左右' && !used.has(w.char)));
    if (cand[0]) {
      const replaceIdx = out.findIndex((w) => w.structure === '上下');
      if (replaceIdx >= 0) out[replaceIdx] = cand[0];
      else if (out.length < count) out.push(cand[0]);
    }
  }
  if (!out.some((w) => w.structure === '上下')) {
    const used2 = new Set(out.map((w) => w.char));
    const cand = shuffleArray(pool.filter((w) => w.structure === '上下' && !used2.has(w.char)));
    if (cand[0]) {
      const replaceIdx = out.findIndex((w) => w.structure === '左右');
      // keep at least one LR if we already fixed LR
      const lrCount = out.filter((w) => w.structure === '左右').length;
      if (replaceIdx >= 0 && lrCount > 1) out[replaceIdx] = cand[0];
      else if (out.length < count) out.push(cand[0]);
      else if (replaceIdx >= 0) out[replaceIdx] = cand[0];
    }
  }
  return shuffleArray(out).slice(0, count);
}

/**
 * t401u 出題：全隨機洗牌抽 count 題；isCore 不影響次序。
 * 第 3／6／10 關合併對應池；第 3 關另保證左右＋上下都有。
 */
export function getLevelQuestions(levelId: number, count = 6): WordItem[] {
  let pool: WordItem[] = [];
  if (levelId === 3) {
    pool = [...STRUCTURE_LEVELS[1]!.words, ...STRUCTURE_LEVELS[2]!.words, ...STRUCTURE_LEVELS[3]!.words];
  } else if (levelId === 6) {
    pool = [...STRUCTURE_LEVELS[4]!.words, ...STRUCTURE_LEVELS[5]!.words, ...STRUCTURE_LEVELS[6]!.words];
  } else if (levelId === 10) {
    pool = [
      ...STRUCTURE_LEVELS[7]!.words,
      ...STRUCTURE_LEVELS[8]!.words,
      ...STRUCTURE_LEVELS[9]!.words,
      ...STRUCTURE_LEVELS[10]!.words,
    ];
  } else {
    pool = [...(STRUCTURE_LEVELS[levelId]?.words ?? [])];
  }
  const uniquePool = Array.from(new Map(pool.map((item) => [item.char, item])).values());
  let picked = shuffleArray(uniquePool).slice(0, Math.min(count, uniquePool.length));
  if (levelId === 3) picked = ensureBothStructures(picked, uniquePool, count);
  return picked;
}

export function getAdultQuestions(
  selected: StructureKind[],
  catalog: Record<string, GlyphDef>,
  count = 8,
): WordItem[] {
  const zhOf: Record<StructureKind, StructureZh> = {
    LR: '左右', TB: '上下', LMR: '左中右', TMB: '上中下', SEMI: '半包圍', ENCLOSED: '全包圍', PIN: '品字',
  };
  const bank: WordItem[] = [];
  for (const lv of Object.values(STRUCTURE_LEVELS)) {
    for (const w of lv.words) {
      if (selected.includes(ZH_TO_KIND[w.structure])) bank.push(w);
    }
  }
  // include adult extras present in catalog
  for (const ch of ADULT_EXTRA_CHARS) {
    const g = catalog[ch];
    if (!g || !selected.includes(g.structure)) continue;
    if (bank.some((b) => b.char === ch)) continue;
    bank.push({
      char: ch,
      structure: zhOf[g.structure],
      cuts: g.tasks.length,
      parts: g.parts.map((p) => p.id),
    });
  }
  const unique = Array.from(new Map(bank.map((i) => [i.char, i])).values());
  return shuffleArray(unique).slice(0, Math.min(count, unique.length));
}

// —— 切縫幾何 ——
const p = (x: number, y: number): Pt => ({ x, y });
const rect = (x: number, y: number, w: number, h: number): Pt[] => [
  p(x, y), p(x + w, y), p(x + w, y + h), p(x, y + h),
];
const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });
const H = (y: number, x1 = 60, x2 = 940): Pt[] => [p(x1, y), p(x2, y)];
const V = (x: number, y1 = 65, y2 = 970): Pt[] => [p(x, y1), p(x, y2)];

const TOL = {
  halfWidth: 58,
  endpointRadius: 110,
  coverage: 0.68,
  maxDeviation: 110,
  inRatio: 0.72,
  detour: 1.85,
} as const;

function task(id: string, line: Pt[], groups: string[], forbidden: Box[] = [], bridges: Box[] = []): CutTask {
  return { id, line, groups, forbidden, allowedBridges: bridges, ...TOL };
}
function part(id: string, polygon: Pt[], shift: [number, number], hole?: Pt[]): PartDef {
  return hole ? { id, polygon, hole, shift } : { id, polygon, shift };
}

function LR(ch: string, x: number, line: Pt[] = V(x)) {
  return {
    char: ch, structure: 'LR' as const,
    parts: [
      part('L', [p(0, 0), p(line[0]!.x, 0), ...line, p(line[line.length - 1]!.x, 1000), p(0, 1000)], [-28, 0]),
      part('R', [p(line[0]!.x, 0), ...line, p(line[line.length - 1]!.x, 1000), p(1000, 1000), p(1000, 0)], [28, 0]),
    ],
    tasks: [task('lr', line, ['L', 'R'], [
      box(50, 160, Math.max(0, x - 130), 630),
      box(x + 130, 160, Math.max(0, 900 - x - 130), 630),
    ])],
  };
}
function TB(ch: string, y: number, line: Pt[] = H(y)) {
  return {
    char: ch, structure: 'TB' as const,
    parts: [
      part('T', [p(0, 0), p(1000, 0), p(1000, line[line.length - 1]!.y), ...[...line].reverse(), p(0, line[0]!.y)], [0, -28]),
      part('B', [p(0, line[0]!.y), ...line, p(1000, line[line.length - 1]!.y), p(1000, 1000), p(0, 1000)], [0, 28]),
    ],
    tasks: [task('tb', line, ['T', 'B'], [
      box(160, 85, 680, Math.max(0, y - 200)),
      box(160, y + 125, 680, Math.max(0, 840 - y - 125)),
    ])],
  };
}
function LMR(ch: string, x1: number, x2: number) {
  return {
    char: ch, structure: 'LMR' as const,
    parts: [
      part('L', rect(0, 0, x1, 1000), [-30, 0]),
      part('M', rect(x1, 0, x2 - x1, 1000), [0, 0]),
      part('R', rect(x2, 0, 1000 - x2, 1000), [30, 0]),
    ],
    tasks: [
      task('lm', V(x1), ['L', 'M'], [box(35, 180, Math.max(0, x1 - 120), 600), box(x1 + 100, 180, Math.max(0, x2 - x1 - 160), 600)]),
      task('mr', V(x2), ['M', 'R'], [box(x1 + 50, 180, Math.max(0, x2 - x1 - 140), 600), box(x2 + 100, 180, Math.max(0, 940 - x2 - 100), 600)]),
    ],
  };
}
function TMB(ch: string, y1: number, y2: number, bridges: Box[] = []) {
  return {
    char: ch, structure: 'TMB' as const,
    parts: [
      part('T', rect(0, 0, 1000, y1), [0, -30]),
      part('M', rect(0, y1, 1000, y2 - y1), [0, 0]),
      part('B', rect(0, y2, 1000, 1000 - y2), [0, 30]),
    ],
    tasks: [
      task('tm', H(y1), ['T', 'M'], [box(150, 60, 700, Math.max(0, y1 - 145)), box(150, y1 + 105, 700, Math.max(0, y2 - y1 - 180))], bridges),
      task('mb', H(y2), ['M', 'B'], [box(150, y1 + 65, 700, Math.max(0, y2 - y1 - 145)), box(150, y2 + 105, 700, Math.max(0, 950 - y2 - 105))], bridges),
    ],
  };
}
function enclosed(ch: string, structure: 'SEMI' | 'ENCLOSED', yOrLine: number | Pt[], x1: number, x2: number, inner: [number, number, number, number]) {
  const hole = rect(...inner);
  const route = Array.isArray(yOrLine) ? yOrLine : H(yOrLine as number, x1, x2);
  return {
    char: ch, structure,
    parts: [
      { id: 'E', polygon: rect(0, 0, 1000, 1000), hole, shift: [-18, 0] as [number, number] },
      part('I', hole, [18, 22]),
    ],
    tasks: [task('outer-inner', route, ['E', 'I'], [
      box(inner[0] + 70, inner[1] + 105, Math.max(0, inner[2] - 140), Math.max(0, inner[3] - 170)),
      box(100, 95, 800, 55),
    ])],
  };
}
function PIN(ch: string, y: number, x: number, lowerStart: number) {
  return {
    char: ch, structure: 'PIN' as const,
    parts: [
      part('T', rect(0, 0, 1000, y), [0, -30]),
      part('BL', rect(0, y, x, 1000 - y), [-30, 18]),
      part('BR', rect(x, y, 1000 - x, 1000 - y), [30, 18]),
    ],
    tasks: [
      task('top-bottom', H(y, 80, 920), ['T', 'BL', 'BR'], [
        box(320, 150, 360, Math.max(0, y - 250)),
        box(120, y + 140, 260, Math.max(0, 880 - y - 140)),
        box(620, y + 140, 260, Math.max(0, 880 - y - 140)),
      ]),
      task('bottom-left-right', V(x, lowerStart, 975), ['BL', 'BR'], [
        box(80, lowerStart + 60, Math.max(0, x - 195), Math.max(0, 875 - lowerStart - 60)),
        box(x + 110, lowerStart + 60, Math.max(0, 800 - x), Math.max(0, 875 - lowerStart - 60)),
        box(310, 100, 380, Math.max(0, y - 180)),
      ]),
    ],
  };
}

/** 手調／候選切縫：舊字保留；新字按結構給候選縫 */
const TUNED: Record<string, ReturnType<typeof LR> | ReturnType<typeof TB> | ReturnType<typeof LMR> | ReturnType<typeof TMB> | ReturnType<typeof enclosed> | ReturnType<typeof PIN>> = {
  林: LR('林', 475, [p(474, 65), p(474, 430), p(480, 530), p(405, 690), p(375, 840), p(470, 970)]),
  好: LR('好', 446, [p(450, 65), p(448, 430), p(430, 655), p(450, 970)]),
  你: LR('你', 330, [p(390, 65), p(390, 180), p(310, 430), p(310, 970)]),
  明: LR('明', 414, V(414, 85, 970)),
  媽: LR('媽', 407, [p(412, 65), p(407, 450), p(392, 700), p(409, 970)]),
  休: LR('休', 280, V(280)),
  體: LR('體', 390, V(390)),
  打: LR('打', 320, V(320)),
  吃: LR('吃', 380, V(380)),
  河: LR('河', 300, V(300)),
  他: LR('他', 300, V(300)),
  拍: LR('拍', 320, V(320)),
  甜: LR('甜', 480, V(480)),
  唱: LR('唱', 360, V(360)),
  跳: LR('跳', 360, V(360)),
  早: TB('早', 563),
  爸: TB('爸', 477),
  星: TB('星', 430),
  男: TB('男', 515),
  字: TB('字', 320, [p(65, 350), p(220, 315), p(780, 315), p(935, 350)]),
  花: TB('花', 307),
  草: TB('草', 300),
  音: TB('音', 480),
  空: TB('空', 420),
  筆: TB('筆', 380),
  笑: TB('笑', 395),
  雲: TB('雲', 420),
  電: TB('電', 400),
  露: TB('露', 420),
  班: LMR('班', 391, 595),
  樹: LMR('樹', 300, 680),
  謝: LMR('謝', 342, 651),
  街: LMR('街', 296, 662),
  腳: LMR('腳', 280, 700),
  做: LMR('做', 280, 620),
  倒: LMR('倒', 280, 700),
  湖: LMR('湖', 280, 620),
  遊: LMR('遊', 360, 700),
  搬: LMR('搬', 236, 605),
  哪: LMR('哪', 320, 700),
  辨: LMR('辨', 380, 620),
  辦: LMR('辦', 380, 620),
  鼻: TMB('鼻', 458, 735),
  愛: TMB('愛', 307, 685, [box(240, 260, 520, 90)]),
  意: TMB('意', 320, 620),
  藍: TMB('藍', 280, 720),
  茶: TMB('茶', 280, 620),
  藥: TMB('藥', 280, 680),
  算: TMB('算', 300, 700),
  高: TMB('高', 280, 620),
  京: TMB('京', 300, 620),
  亮: TMB('亮', 300, 650),
  翼: TMB('翼', 300, 620),
  籃: TMB('籃', 280, 720),
  同: enclosed('同', 'SEMI', 225, 220, 785, [210, 235, 580, 620]),
  問: enclosed('問', 'SEMI', 509, 300, 720, [285, 520, 445, 355]),
  開: enclosed('開', 'SEMI', 450, 220, 780, [205, 455, 585, 505]),
  閃: enclosed('閃', 'SEMI', 450, 220, 780, [250, 300, 500, 550]),
  間: enclosed('間', 'SEMI', 450, 220, 780, [250, 300, 500, 550]),
  閉: enclosed('閉', 'SEMI', 450, 220, 780, [250, 300, 500, 550]),
  閑: enclosed('閑', 'SEMI', 280, 200, 800, [250, 300, 500, 520]),
  風: enclosed('風', 'SEMI', 280, 200, 800, [280, 320, 440, 500]),
  醫: enclosed('醫', 'SEMI', V(780, 120, 900), 0, 0, [200, 200, 520, 600]),
  區: enclosed('區', 'SEMI', V(780, 120, 900), 0, 0, [220, 220, 500, 560]),
  匹: enclosed('匹', 'SEMI', V(780, 150, 850), 0, 0, [250, 280, 450, 480]),
  鬧: enclosed('鬧', 'SEMI', 450, 220, 780, [250, 300, 500, 550]),
  聞: enclosed('聞', 'SEMI', 450, 220, 780, [250, 300, 500, 550]),
  回: enclosed('回', 'ENCLOSED', 280, 228, 790, [240, 292, 530, 525]),
  園: enclosed('園', 'ENCLOSED', V(814, 220, 835), 0, 0, [185, 180, 630, 675]),
  國: enclosed('國', 'ENCLOSED', V(184, 220, 820), 0, 0, [185, 180, 630, 665]),
  困: enclosed('困', 'ENCLOSED', 300, 200, 800, [220, 310, 560, 520]),
  因: enclosed('因', 'ENCLOSED', 300, 200, 800, [240, 300, 520, 500]),
  圖: enclosed('圖', 'ENCLOSED', 280, 200, 800, [220, 280, 560, 560]),
  團: enclosed('團', 'ENCLOSED', 280, 200, 800, [220, 280, 560, 560]),
  圓: enclosed('圓', 'ENCLOSED', 280, 200, 800, [220, 280, 560, 560]),
  圈: enclosed('圈', 'ENCLOSED', 280, 200, 800, [220, 280, 560, 560]),
  圍: enclosed('圍', 'ENCLOSED', 280, 200, 800, [220, 280, 560, 560]),
  固: enclosed('固', 'ENCLOSED', 300, 200, 800, [240, 300, 520, 500]),
  品: PIN('品', 490, 500, 545),
  森: PIN('森', 470, 498, 525),
  晶: PIN('晶', 490, 496, 530),
  眾: PIN('眾', 420, 500, 480),
  蟲: PIN('蟲', 420, 500, 480),
  鑫: PIN('鑫', 420, 500, 480),
  磊: PIN('磊', 420, 500, 480),
  淼: PIN('淼', 420, 500, 480),
  焱: PIN('焱', 420, 500, 480),
  犇: PIN('犇', 420, 500, 480),
  莫: TMB('莫', 280, 560),
  贏: TMB('贏', 320, 620),
};

// tune from prototype
(TUNED['班'] as ReturnType<typeof LMR>).tasks[0]!.line = [p(400, 65), p(400, 570), p(375, 735), p(310, 900), p(310, 970)];
(TUNED['街'] as ReturnType<typeof LMR>).tasks[0]!.line = [p(296, 65), p(296, 520), p(272, 770), p(270, 940), p(296, 970)];
(TUNED['謝'] as ReturnType<typeof LMR>).tasks[0]!.line = [p(342, 65), p(342, 540), p(326, 880), p(326, 970)];
(TUNED['早'] as ReturnType<typeof TB>).tasks[0]!.allowedBridges = [box(460, 520, 85, 100)];
(TUNED['林'] as ReturnType<typeof LR>).tasks[0]!.forbidden = [box(120, 160, 220, 600), box(650, 160, 220, 600)];

const ownership: Record<string, number[][]> = {
  林: [[0], [1]], 好: [[0, 1], [2]], 你: [[0], [1, 2, 3, 4]], 明: [[0, 1, 2], [3, 4, 5]],
  字: [[0], [1]], 男: [[0, 1, 2, 3, 4], [5]], 爸: [[0, 1, 2], [3, 4, 5]],
  媽: [[0, 1], [2, 3, 4, 5, 6, 7, 8, 9]], 笑: [[1, 2], [0]], 花: [[0], [1, 2]],
  班: [[0], [1, 2], [3]], 街: [[0, 1], [2, 3], [4, 5]], 謝: [[0, 1, 2, 3, 4], [7, 8, 9, 10], [5, 6]],
  鼻: [[0, 1, 2, 3], [4, 5, 6, 7, 8], [9]],
  同: [[0], [1, 2, 3]], 問: [[0, 1, 2, 3, 4, 5], [6, 7]], 開: [[0, 1, 2, 3, 4, 5], [6, 7]],
  回: [[0, 1], [2, 3]], 國: [[0, 1], [2, 3, 4, 5, 6]], 園: [[0, 1], [2, 3, 4, 5]],
  品: [[0, 1], [2, 3], [4, 5]], 森: [[0], [1], [2]], 晶: [[0, 1, 2], [3, 4, 5], [6, 7, 8]],
};

type GlyphOutline = {
  char: string; path: string; contours: string[]; bounds: number[];
};
const outlines = glyphsJson as Record<string, GlyphOutline>;

function defaultSpecForWord(w: WordItem) {
  const kind = ZH_TO_KIND[w.structure];
  switch (kind) {
    case 'LR': return LR(w.char, 450);
    case 'TB': return TB(w.char, 480);
    case 'LMR': return LMR(w.char, 330, 670);
    case 'TMB': return TMB(w.char, 320, 680);
    case 'SEMI': return enclosed(w.char, 'SEMI', 400, 220, 780, [250, 300, 500, 500]);
    case 'ENCLOSED': return enclosed(w.char, 'ENCLOSED', 300, 200, 800, [240, 300, 520, 500]);
    case 'PIN': return PIN(w.char, 450, 500, 500);
  }
}

export function buildCatalog(): Record<string, GlyphDef> {
  const out: Record<string, GlyphDef> = {};
  const words: WordItem[] = [];
  for (const lv of Object.values(STRUCTURE_LEVELS)) words.push(...lv.words);
  for (const ch of ADULT_EXTRA_CHARS) {
    if (!words.some((w) => w.char === ch)) {
      const tuned = TUNED[ch];
      if (tuned) {
        words.push({
          char: ch,
          structure: ({ LR: '左右', TB: '上下', LMR: '左中右', TMB: '上中下', SEMI: '半包圍', ENCLOSED: '全包圍', PIN: '品字' } as const)[tuned.structure],
          cuts: tuned.tasks.length,
          parts: tuned.parts.map((p) => p.id),
        });
      }
    }
  }
  const unique = Array.from(new Map(words.map((w) => [w.char, w])).values());
  for (const w of unique) {
    const g = outlines[w.char];
    if (!g) throw new Error(`Missing glyph outline: ${w.char}`);
    const spec = TUNED[w.char] ?? defaultSpecForWord(w);
    const groups = ownership[w.char];
    const parts = spec.parts.map((pt, i) => ({
      ...pt,
      outlinePath: groups ? groups[i]!.map((j) => g.contours[j]!).join('') : null,
      contourIds: groups?.[i] ?? null,
    }));
    out[w.char] = {
      char: w.char,
      structure: spec.structure,
      structureNameZh: STRUCTURE_NAME[spec.structure],
      parts,
      tasks: spec.tasks,
      path: g.path,
      contours: g.contours,
      bounds: g.bounds,
      blocked: false,
      blockReason: null,
      review: 'UNREVIEWED_PROTOTYPE_ONLY',
    };
  }
  // ensure every STRUCTURE_LEVELS char exists
  for (const w of unique) {
    if (!out[w.char]) throw new Error(`Catalog missing ${w.char}`);
  }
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
