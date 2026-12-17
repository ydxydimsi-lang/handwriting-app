/**
 * 用法：npx tsx scripts/seams/audit.ts [decomp.json] [--only=英智高京算]
 * 輸出：game-design/seam-audit/seams.generated.json（自動切縫）＋ audit.html（目測核對頁）
 *
 * 新增字只需要喺 decomp.json 加一行（字、結構、部件），再跑呢個腳本：
 *   status = ok     → 可以入遊戲
 *   status = review → 有錯（部件筆畫數唔夾、部件次序錯、縫隙黏連……），要人手睇 audit.html 改好先用
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyHkOverride, bundledGlyph, getHkEntry, type CharJson } from '../../src/hkStrokeOrder.ts';
import { analyze, type AnalyzeResult, type PartSpec, type Structure } from './autoSeam.ts';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dataDir = dirname(require.resolve('hanzi-writer-data/package.json'));
const outDir = join(root, 'game-design', 'seam-audit');

const argPath = process.argv.slice(2).find((a) => !a.startsWith('--'));
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const decompPath = argPath ?? join(root, 'scripts', 'seams', 'decomp.json');

type DecompEntry = { char: string; structure: Structure; parts: (string | PartSpec)[] };
const decomp = JSON.parse(readFileSync(decompPath, 'utf8')) as { chars: DecompEntry[] };

function loadGlyph(c: string): CharJson | null {
  const f = join(dataDir, `${c}.json`);
  const base = existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as CharJson) : bundledGlyph(c);
  return base ? applyHkOverride(c, base) : null;
}
const standalone = (label: string) => loadGlyph(label)?.strokes.length ?? null;

// 舊資料（遊戲而家用緊嘅字型 + 字庫座標），用嚟對照
const bank = JSON.parse(readFileSync(join(root, 'src', 'data', 'characterBank.json'), 'utf8')) as {
  characters: { char: string; structureType: string; parts: string[]; cutZones: { id: string; axis: string; position: number; start: number; end: number }[] }[];
};
const oldGlyphs = JSON.parse(readFileSync(join(root, 'src', 'structure-island', 'glyphs.json'), 'utf8')) as Record<string, { path: string }>;

const results: (AnalyzeResult & { glyphSource: string; old?: (typeof bank.characters)[number] })[] = [];
for (const e of decomp.chars) {
  if (only && !only.includes(e.char)) continue;
  const glyph = loadGlyph(e.char);
  if (!glyph) {
    console.error(`✖ ${e.char}：hanzi-writer-data 冇呢個字`);
    continue;
  }
  const parts = e.parts.map((p) => (typeof p === 'string' ? { label: p } : p));
  const r = analyze({ char: e.char, structure: e.structure, parts, glyph, standalone });
  const hk = getHkEntry(e.char);
  if (/[艹辶]/u.test(parts.map((p) => p.label).join('')) && hk?.glyph !== 'animcjk-zhHant') {
    r.issues.push({ level: 'warn', msg: '含「艹／辶」但未換香港字形（AnimCJK 繁體）：草頭應為 4 畫兩個「十」' });
  }
  results.push({ ...r, glyphSource: hk?.glyph ?? 'mmah', old: bank.characters.find((b) => b.char === e.char) });
}

mkdirSync(outDir, { recursive: true });
writeFileSync(
  join(outDir, 'seams.generated.json'),
  JSON.stringify(
    {
      generatedBy: 'scripts/seams/audit.ts',
      coordinateSpace: '0-1 (y 向下)，字形 = hanzi-writer-data + hkStrokeOrder 覆寫',
      characters: results.map(({ old: _old, ...r }) => r),
    },
    null,
    1,
  ),
);

// ───────── 終端摘要 ─────────
let bad = 0;
for (const r of results) {
  const tag = r.status === 'ok' ? '✔' : '✖';
  if (r.status !== 'ok') bad++;
  const seams = r.seams.filter((s) => !s.disabled).map((s) => `${s.id}@${s.position.toFixed(3)}${s.bend > 0.12 ? '(彎)' : ''}`).join(' ');
  const drift = (r.old?.cutZones ?? [])
    .map((z) => {
      const s = r.seams.find((q) => q.id === z.id);
      return s && Math.abs(s.position - z.position) > 0.04 ? `${z.id} 舊${z.position.toFixed(2)}→新${s.position.toFixed(2)}` : '';
    })
    .filter(Boolean)
    .join('，');
  console.log(`${tag} ${r.char} ${r.structure} ${r.parts.map((p) => `${p.label}${p.strokes.length}`).join('+')}=${r.strokeCount} | ${seams}${drift ? ` | 舊位偏差：${drift}` : ''}`);
  for (const i of r.issues) console.log(`    ${i.level === 'error' ? '錯' : '注意'}：${i.msg}`);
}
console.log(`\n共 ${results.length} 字；需人手處理 ${bad} 字。輸出：${outDir}`);
// 當閘口用：有 review 字就 exit 1，唔俾未核對嘅字入遊戲
if (bad) process.exitCode = 1;

// ───────── --write：產生遊戲用字庫（只有全部通過先寫） ─────────
if (process.argv.includes('--write')) {
  if (bad || only) {
    console.error('✖ 有字未通過（或用咗 --only），唔會寫入遊戲字庫。');
  } else {
    const TYPE: Record<Structure, string> = {
      LR: 'left-right', TB: 'top-bottom', LMR: 'left-center-right', TMB: 'top-center-bottom',
      SEMI: 'semi-enclosing', FULL: 'full-enclosing', PIN: 'pinzi',
    };
    const LEVELS: Record<Structure, number[]> = { LR: [1, 3], TB: [2, 3], LMR: [4, 6], TMB: [5, 6], SEMI: [7, 10], FULL: [8, 10], PIN: [9, 10] };
    const enclosure = (s: Structure) => s === 'SEMI' || s === 'FULL';
    const characters = results.map((r) => {
      const live = r.seams.filter((s) => !s.disabled);
      return {
        char: r.char,
        structureType: TYPE[r.structure],
        matchMode: enclosure(r.structure) ? 'any-one' : 'all',
        cutCount: enclosure(r.structure) ? 1 : live.length,
        strokeCount: r.strokeCount,
        parts: r.parts,
        levelIds: LEVELS[r.structure],
        seamSource: 'auto-stroke',
        requiresAllZones: !enclosure(r.structure),
        cutZones: r.seams.map((s) => ({
          id: s.id,
          axis: s.orient === 'h' ? 'horizontal' : 'vertical',
          position: s.position,
          start: s.start,
          end: s.end,
          tolerance: 0.09,
          clearance: s.medianClearance,
          path: s.path,
          ...(s.disabled ? { disabled: true } : {}),
        })),
      };
    });
    const stamp = new Date().toISOString().slice(0, 10);
    writeFileSync(
      join(root, 'src', 'data', 'characterBank.json'),
      JSON.stringify(
        {
          version: '2.0.0',
          generatedBy: 'npm run seams:build（scripts/seams/audit.ts --write）— 唔好手改，改 scripts/seams/decomp.json',
          generatedAt: stamp,
          coordinateSpace: '0-1',
          glyphSource: 'src/data/structureGlyphs.json（hanzi-writer-data + hkStrokeOrder 香港覆寫）',
          characters,
        },
        null,
        1,
      ) + '\n',
    );
    const glyphs: Record<string, string[]> = {};
    for (const r of results) glyphs[r.char] = loadGlyph(r.char)!.strokes;
    writeFileSync(
      join(root, 'src', 'data', 'structureGlyphs.json'),
      JSON.stringify({
        _meta: {
          source: 'hanzi-writer-data（Make Me a Hanzi，Arphic Public License）＋ AnimCJK 繁體（src/data/ANIMCJK-LICENSE.md），按 hkStrokeOrder.json 套用香港筆順／字形',
          coordinate: 'MMAH 1024 em，y 向上；畫面座標 = (x, 900 - y)',
          generatedAt: stamp,
        },
        chars: glyphs,
      }) + '\n',
    );
    console.log(`✔ 已寫入 src/data/characterBank.json（${characters.length} 字）＋ structureGlyphs.json`);
  }
}

// ───────── 目測核對頁 ─────────
const COLORS = ['#d9480f', '#1c7ed6', '#2b8a3e'];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function oldPanel(r: (typeof results)[number]): string {
  const g = oldGlyphs[r.char];
  if (!g) return '<div class="none">遊戲字型冇呢個字</div>';
  const zones = (r.old?.cutZones ?? [])
    .map((z) =>
      z.axis === 'vertical'
        ? `<line x1="${z.position * 1000}" x2="${z.position * 1000}" y1="${z.start * 1000}" y2="${z.end * 1000}"/>`
        : `<line y1="${z.position * 1000}" y2="${z.position * 1000}" x1="${z.start * 1000}" x2="${z.end * 1000}"/>`,
    )
    .join('');
  return `<svg viewBox="0 0 1000 1000"><rect width="1000" height="1000" class="bg"/><path d="${g.path}" fill="#222"/><g class="old">${zones}</g></svg>`;
}
function newPanel(r: (typeof results)[number]): string {
  const glyph = loadGlyph(r.char)!;
  const strokes = r.parts
    .flatMap((p, pi) => p.strokes.map((i) => `<path d="${glyph.strokes[i]}" fill="${COLORS[pi % 3]}"/>`))
    .join('');
  const seams = r.seams
    .map((s) => `<polyline class="${s.disabled ? 'off' : 'seam'}" points="${s.path.map(([x, y]) => `${x * 1024},${y * 1024}`).join(' ')}"/>`)
    .join('');
  return `<svg viewBox="0 0 1024 1024"><rect width="1024" height="1024" class="bg"/><g transform="matrix(1,0,0,-1,0,900)">${strokes}</g>${seams}</svg>`;
}
const cards = results
  .map(
    (r) => `<div class="card ${r.status}">
  <h3>${r.char} <small>${r.structure}｜${r.parts.map((p, i) => `<b style="color:${COLORS[i % 3]}">${esc(p.label)}</b>${p.strokes.length}`).join('＋')}＝${r.strokeCount}畫</small></h3>
  <div class="pair"><figure>${oldPanel(r)}<figcaption>舊：遊戲字型＋字庫座標</figcaption></figure><figure>${newPanel(r)}<figcaption>新：香港筆畫＋自動縫</figcaption></figure></div>
  <ul>${r.issues.map((i) => `<li class="${i.level}">${esc(i.msg)}</li>`).join('')}</ul>
</div>`,
  )
  .join('\n');
writeFileSync(
  join(outDir, 'audit.html'),
  `<!doctype html><meta charset="utf-8"><title>結構島切縫核對</title>
<style>
body{font-family:"Microsoft JhengHei","PingFang HK",sans-serif;background:#f4efe4;margin:16px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:12px}
.card{background:#fff;border:3px solid #2b8a3e;border-radius:8px;padding:8px}
.card.review{border-color:#e03131}
h3{margin:0 0 6px;font-size:28px}h3 small{font-size:13px;font-weight:normal}
.pair{display:flex;gap:6px}figure{margin:0;flex:1}figcaption{font-size:11px;color:#666;text-align:center}
svg{width:100%;display:block}.bg{fill:#fffdf6;stroke:#ccc;stroke-width:6}
.old line{stroke:#e03131;stroke-width:14;stroke-dasharray:40 20;opacity:.85}
.seam{fill:none;stroke:#7048e8;stroke-width:16;stroke-linejoin:round;opacity:.9}
.off{fill:none;stroke:#999;stroke-width:10;stroke-dasharray:16 16}
ul{margin:4px 0 0;padding-left:18px;font-size:12px}.error{color:#c92a2a;font-weight:bold}.warn{color:#9c6b00}
</style>
<h1>結構島切縫核對（${results.length} 字，需處理 ${bad} 字）</h1>
<p>紅虛線＝舊字庫座標；紫線＝按筆畫歸屬自動計算嘅等距縫；灰虛線＝內外黏埋已停用嘅邊。部件顏色：<b style="color:${COLORS[0]}">第一部件</b>／<b style="color:${COLORS[1]}">第二</b>／<b style="color:${COLORS[2]}">第三</b>。</p>
<div class="grid">${cards}</div>`,
);
