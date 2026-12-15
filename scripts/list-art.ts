// 列出設計師要交嘅所有圖片檔名：npm run art:list
// (有 ← 嘅係 app 檔名 ← final/ 資料夾入面嘅來源；idle = art:final 自動砌)
import { ART_FILES } from '../src/gameAssets.ts';
for (const [key, e] of Object.entries(ART_FILES)) {
  const from = e.build === 'idle' ? ` ← ${e.source} (+ ${e.native})` : e.source ? ` ← ${e.source}` : '';
  console.log(`${e.file.padEnd(24)} ${key.padEnd(22)} ${e.note}${from}`);
}
