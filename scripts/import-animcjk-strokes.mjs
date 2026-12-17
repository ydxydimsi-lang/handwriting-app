/**
 * 從 AnimCJK graphicsZhHant.txt 匯入 28 個筆畫關楷書筆畫及港式 16 畫「龜」：
 * - 更新 src/data/animcjkZhHant.json（保持 2 格縮排）
 * - 更新 src/data/hkStrokeOrder.json（28 個筆畫 entry + 龜）
 * 用法：node scripts/import-animcjk-strokes.mjs [graphicsZhHant.txt 路徑]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const defaultSrc =
  'C:/Users/User/.gemini/antigravity/brain/151870cc-0c32-4a13-8b4c-f5518b4f434c/scratch/animcjk/graphicsZhHant.txt';
const srcPath = process.argv[2] ?? defaultSrc;

const DIRECT_STROKES = [
  ...'一丨丿丶㇀㇗亅㇖㇇㇙㇄㇛㇜㇓㇁㇂㇃乚㇆㇍㇉㇈㇌㇡',
];
const ALIAS_STROKES = {
  '乀': '㇏',
  'ㄱ': '㇕',
};
const NEED = new Set([
  ...DIRECT_STROKES,
  ...Object.values(ALIAS_STROKES),
  '禾',
  '之',
  '走',
  '龜',
]);

const db = new Map();
for (const line of readFileSync(srcPath, 'utf8').split(/\r?\n/)) {
  if (!line.trim()) continue;
  const obj = JSON.parse(line);
  if (NEED.has(obj.character)) db.set(obj.character, { strokes: obj.strokes, medians: obj.medians });
}

function shiftStrokePath(d, dx, dy) {
  let out = '';
  let lastIdx = 0;
  let parity = 0;
  for (const m of d.matchAll(/-?\d+(?:\.\d+)?/g)) {
    out += d.slice(lastIdx, m.index);
    const val = parseFloat(m[0]);
    const shifted = Math.round(val + (parity % 2 === 0 ? dx : dy));
    out += String(shifted);
    parity++;
    lastIdx = m.index + m[0].length;
  }
  out += d.slice(lastIdx);
  if (parity % 2 !== 0) throw new Error(`Path coordinate parity mismatch: ${d.slice(0, 60)}`);
  return out;
}

function centerSingleStroke(stroke, median) {
  const xs = median.map((p) => p[0]);
  const ys = median.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const dx = Math.round(512 - cx);
  const dy = Math.round(388 - cy);
  return {
    strokes: [shiftStrokePath(stroke, dx, dy)],
    medians: [median.map(([x, y]) => [Math.round(x + dx), Math.round(y + dy)])],
  };
}

const animPath = join(root, 'src', 'data', 'animcjkZhHant.json');
const anim = JSON.parse(readFileSync(animPath, 'utf8'));
const hkPath = join(root, 'src', 'data', 'hkStrokeOrder.json');
const hk = JSON.parse(readFileSync(hkPath, 'utf8'));

for (const key of DIRECT_STROKES) {
  const entry = db.get(key);
  if (!entry) throw new Error(`AnimCJK missing stroke: ${key}`);
  if (entry.strokes.length !== 1) throw new Error(`Expected 1 stroke for ${key}, got ${entry.strokes.length}`);
  anim.chars[key] = entry;
  hk.chars[key] = {
    auto: 'edb-diff',
    glyph: 'animcjk-zhHant',
    status: 'pending-ot',
    note: '筆畫關：改用 AnimCJK 繁體楷書筆畫（港式），待 OT 核實。',
  };
}

for (const [key, srcKey] of Object.entries(ALIAS_STROKES)) {
  const entry = db.get(srcKey);
  if (!entry) throw new Error(`AnimCJK missing alias source: ${srcKey}`);
  if (entry.strokes.length !== 1) throw new Error(`Expected 1 stroke for ${srcKey}, got ${entry.strokes.length}`);
  anim.chars[key] = entry;
  hk.chars[key] = {
    auto: 'edb-diff',
    glyph: 'animcjk-zhHant',
    status: 'pending-ot',
    note: `筆畫關：改用 AnimCJK 繁體楷書筆畫（對應「${srcKey}」），待 OT 核實。`,
  };
}

const he = db.get('禾');
if (!he) throw new Error('AnimCJK missing 禾');
anim.chars['stroke:pingpie'] = centerSingleStroke(he.strokes[0], he.medians[0]);
hk.chars['stroke:pingpie'] = {
  auto: 'edb-diff',
  glyph: 'animcjk-zhHant',
  status: 'pending-ot',
  note: '筆畫關：平撇取自 AnimCJK 繁體「禾」第 1 筆並置中，待 OT 核實。',
};

const zhi = db.get('之') ?? db.get('走');
const zhiChar = db.has('之') ? '之' : '走';
if (!zhi) throw new Error('AnimCJK missing 之 and 走');
const lastIdx = zhi.strokes.length - 1;
anim.chars['stroke:pingna'] = centerSingleStroke(zhi.strokes[lastIdx], zhi.medians[lastIdx]);
hk.chars['stroke:pingna'] = {
  auto: 'edb-diff',
  glyph: 'animcjk-zhHant',
  status: 'pending-ot',
  note: `筆畫關：平捺取自 AnimCJK 繁體「${zhiChar}」末筆並置中，待 OT 核實。`,
};

const gui = db.get('龜');
if (!gui || gui.strokes.length !== 16) throw new Error(`Expected 16 strokes for 龜, got ${gui?.strokes.length}`);
anim.chars['龜'] = gui;
hk.chars['龜'] = {
  auto: 'edb-diff',
  glyph: 'animcjk-zhHant',
  status: 'pending-ot',
  note: '香港／台灣標準為 16 畫（MMAH 為 18 畫），改用 AnimCJK 繁體字形，待 OT 核實筆順。',
};

anim._meta.chars = Object.keys(anim.chars).join(' ');
writeFileSync(animPath, JSON.stringify(anim, null, 2) + '\n', 'utf8');
writeFileSync(hkPath, JSON.stringify(hk, null, 2) + '\n', 'utf8');

console.log('Imported 28 strokes + 龜 (16 strokes). Total animcjk chars:', Object.keys(anim.chars).length);
