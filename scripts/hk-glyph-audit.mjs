/**
 * 比較 LEVEL3–6 全部 183 字：左邊＝而家用緊嘅字形（套用 hkStrokeOrder 後），右邊＝AnimCJK zhHant。
 * 輸出：game-design/hk-glyph-audit/index.html，並可用 screenshot flag 截圖。
 * 用法：npx tsx scripts/hk-glyph-audit.mjs [--shot=C:/.../hk-glyph-audit.png]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { LEVEL3_CHARS, LEVEL4_CHARS, LEVEL5_CHARS, LEVEL6_CHARS } from '../src/characters.ts';
import { applyHkOverride, bundledGlyph } from '../src/hkStrokeOrder.ts';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = dirname(require.resolve('hanzi-writer-data/package.json'));
const zhPath = 'C:/Users/User/.gemini/antigravity/brain/151870cc-0c32-4a13-8b4c-f5518b4f434c/scratch/animcjk/graphicsZhHant.txt';
const outDir = join(root, 'game-design', 'hk-glyph-audit');

const allChars = Array.from(new Set([...LEVEL3_CHARS, ...LEVEL4_CHARS, ...LEVEL5_CHARS, ...LEVEL6_CHARS]));

const zhMap = new Map();
for (const line of readFileSync(zhPath, 'utf8').split(/\r?\n/)) {
  if (!line.trim()) continue;
  const o = JSON.parse(line);
  zhMap.set(o.character, { strokes: o.strokes, medians: o.medians });
}

function currentGlyph(c) {
  const b = bundledGlyph(c);
  if (b) return { json: applyHkOverride(c, b), src: 'animcjk' };
  const f = join(dataDir, `${c}.json`);
  if (!existsSync(f)) return { json: null, src: 'missing' };
  return { json: applyHkOverride(c, JSON.parse(readFileSync(f, 'utf8'))), src: 'mmah' };
}

function svgOf(json) {
  if (!json) return '<div class="miss">缺</div>';
  return `<svg viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="#fffdf6" stroke="#ddd" stroke-width="8"/><g transform="translate(0,900) scale(1,-1)">${json.strokes.map((d) => `<path d="${d}" fill="#1a1a1a"/>`).join('')}</g></svg>`;
}

const cards = allChars
  .map((c) => {
    const cur = currentGlyph(c);
    const zh = zhMap.get(c) ?? null;
    const diff = cur.json && zh && cur.json.strokes.length !== zh.strokes.length;
    return `<div class="card${diff ? ' diff' : ''}">
  <div class="hd"><b>${c}</b> <span>${cur.src} ${cur.json?.strokes.length ?? '?'}畫 / zhHant ${zh?.strokes.length ?? '缺'}畫</span></div>
  <div class="pair">
    <figure>${svgOf(cur.json)}<figcaption>現用 (${cur.json?.strokes.length ?? '?'})</figcaption></figure>
    <figure>${svgOf(zh)}<figcaption>zhHant (${zh?.strokes.length ?? '缺'})</figcaption></figure>
  </div>
</div>`;
  })
  .join('\n');

mkdirSync(outDir, { recursive: true });
const htmlPath = join(outDir, 'index.html');
writeFileSync(
  htmlPath,
  `<!doctype html><meta charset="utf-8"><title>冒險島字形核對（${allChars.length} 字）</title>
<style>
body{font-family:"Microsoft JhengHei",sans-serif;background:#f4efe4;margin:12px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(175px,1fr));gap:8px}
.card{background:#fff;border:2px solid #cbd5e1;border-radius:6px;padding:6px}
.card.diff{border-color:#dc2626;background:#fff5f5}
.hd{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:4px;font-size:11px;color:#475569}
.hd b{font-size:20px;color:#0f172a}
.pair{display:flex;gap:4px}figure{margin:0;flex:1}figcaption{font-size:10px;color:#64748b;text-align:center}
svg{width:100%;display:block}
.miss{aspect-ratio:1/1;display:flex;align-items:center;justify-content:center;background:#fee2e2;color:#b91c1c;font-size:12px}
</style>
<h1>冒險島 LEVEL3–6 字形核對（共 ${allChars.length} 字）</h1>
<div class="grid">${cards}</div>`,
);
console.log('wrote', htmlPath);

const shotArg = process.argv.find((a) => a.startsWith('--shot='))?.slice(7);
if (shotArg) {
  const exe = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].find((p) => p && existsSync(p));
  const browser = await chromium.launch({ executablePath: exe });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.goto(pathToFileURL(htmlPath).href);
  await page.screenshot({ path: shotArg, fullPage: true });
  await browser.close();
  console.log('saved', shotArg);
}
