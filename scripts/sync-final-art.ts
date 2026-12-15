// 將設計師嘅最終透明底圖複製 / 轉換入 app：
//   npm run art:final                      (預設由 /workspace/game-art/final)
//   npm run art:final -- /path/to/final    (自訂來源)
// 1. 按 src/gameAssets.ts ART_FILES 複製圖 (有 source 就由子資料夾攞，例如 ui/coin@4x.png)
// 2. build = 'idle'：由 native idle sheet 砌成同 app 正方形圖對齊嘅待機動畫 sheet
// 3. 讀 anchors.json → src/generated/finalArt.ts (FINAL_ANCHORS + FINAL_IDLE)
// 4. 核對 MANIFEST.md / ui/manifest.json，列出未交 / 尺寸唔啱 / 多出嘅檔案
// 複製完喺 .env 加 VITE_ART_SET=final 再 build。
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ART_FILES, IDLE_FRAMES, IDLE_FRAME_MS, UI_ART } from '../src/gameAssets.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = process.argv[2] ?? '/workspace/game-art/final';
const dest = join(root, 'public', 'game-art', 'final');
const gen = join(root, 'src', 'generated');

if (!existsSync(src)) {
  console.error(`搵唔到 ${src}`);
  process.exit(1);
}
mkdirSync(dest, { recursive: true });
mkdirSync(gen, { recursive: true });

let copied = 0;
const missing: [string, string][] = [];
const used = new Set<string>();
const idleJobs: { key: string; file: string; source: string; native: string; app: string }[] = [];
for (const [key, e] of Object.entries(ART_FILES)) {
  const from = e.source ?? e.file;
  if (e.build === 'idle') {
    const app = ART_FILES[key.replace(/^idle:/, '')].file;
    idleJobs.push({ key: key.replace(/^idle:/, ''), file: e.file, source: from, native: e.native ?? '', app });
    used.add(from).add(e.native ?? '');
    continue;
  }
  used.add(from);
  if (existsSync(join(src, from))) {
    copyFileSync(join(src, from), join(dest, e.file));
    copied++;
  } else missing.push([from, e.note]);
}

const anchorKeys = Object.keys(ART_FILES)
  .filter((k) => k.startsWith('spirit:'))
  .map((k) => ART_FILES[k].file.replace(/\.png$/, ''));
const job = {
  src,
  dest,
  gen,
  frames: IDLE_FRAMES,
  frameMs: IDLE_FRAME_MS,
  idle: idleJobs,
  anchorKeys,
  uiExpect: { coinFrames: UI_ART.coinSpin.frames, coinMs: UI_ART.coinSpin.frameMs, frameSlice: UI_ART.barFrameSlice, fillRight: UI_ART.barFillSliceRight },
};
const out = execFileSync('python3', [join(root, 'scripts', 'build-final-art.py')], { input: JSON.stringify(job), encoding: 'utf8' });
const r = JSON.parse(out) as Record<string, (string | { key: string; need: string[] })[]>;

console.log(`已複製 ${copied} 個檔案、砌咗 ${r.idleBuilt.length} 個待機動畫 sheet → ${dest}`);
console.log(`錨點 / 動畫資料 → src/generated/finalArt.ts`);
if (missing.length) {
  console.log(`\n未交 (會自動用 placeholder / emoji)：`);
  for (const [f, note] of missing) console.log(`  ${f.padEnd(28)} ${note}`);
}
if (r.idleMissing.length) {
  console.log(`\n待機動畫缺檔 (會顯示靜態圖)：`);
  for (const m of r.idleMissing) if (typeof m !== 'string') console.log(`  ${m.key}: ${m.need.join(', ')}`);
}
const lists: [string, string][] = [
  ['manifestMissing', 'MANIFEST 有列但搵唔到'],
  ['manifestSizeMismatch', '尺寸同 MANIFEST 唔同'],
  ['uiMismatch', 'ui/manifest.json 同 app 設定唔同'],
  ['alignWarnings', '對齊警告'],
  ['anchorsProblems', 'anchors.json 問題'],
];
for (const [k, label] of lists) if (r[k].length) console.log(`\n${label}：\n  ${r[k].join('\n  ')}`);
// 頂層多出嘅檔案 (子資料夾嘅 native / @4x / 單格圖係設計師工作檔，唔算)
const known = new Set(['MANIFEST.md', 'anchors.json', 'starters', 'monsters', 'ui', 'shop']);
const extra = readdirSync(src).filter((f) => !known.has(f) && !used.has(f));
if (extra.length) console.log(`\n清單冇用到 (檔名打錯？)：\n  ${extra.join('\n  ')}`);
console.log(`\n下一步：echo VITE_ART_SET=final > .env && npm run build`);
