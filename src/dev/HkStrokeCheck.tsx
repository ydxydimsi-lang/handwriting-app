// ==========================================
// 香港筆順核實工具 (OT 用，開發用頁面：/hk-stroke-check.html)
// ------------------------------------------
// - 逐字睇「套用香港覆蓋後」嘅筆順動畫 + 編號靜態圖 (起筆圓點 + 方向箭咀)
// - 對照教育局《香港小學學習字詞表》(新分頁開，唔會抓取 / 嵌入 EDB 內容)
// - 撳筆畫重新排次序、反轉方向；標記 已確認 / 有疑問，填縮寫
// - 草稿存喺本機 (localStorage)；「匯出」得到新嘅 src/data/hkStrokeOrder.json，
//   交畀開發者覆蓋原檔，再行 npm test (測試會檢查每個字嘅標記)
// ==========================================
import { useEffect, useMemo, useRef, useState } from 'react';
import HanziWriter from 'hanzi-writer';
import { LEVELS } from '../levels';
import { CUSTOM_GUIDES } from '../shapes';
import { loadBaseCharJson } from '../strokeData';
import {
  HK_STROKE_DATA,
  applyHkOverride,
  bundledGlyph,
  hasHkOverride,
  type CharJson,
  type HkStatus,
  type HkStrokeEntry,
  type HkStrokeFile,
} from '../hkStrokeOrder';

const DRAFT_KEY = 'hk-stroke-check-draft-v1';
const EDB_URL = 'https://www.edbchinese.hk/lexlist_ch/';
const CHARS = [...new Set(LEVELS.flatMap((l) => l.items))].filter((c) => !(c in CUSTOM_GUIDES));
const AUTO_LABEL: Record<HkStrokeEntry['auto'], string> = {
  'edb-same': '自動比對：同 EDB 一致',
  'edb-same-weak': '自動比對：次序一致，字形略有分別',
  'edb-diff': '自動比對：同 EDB 唔同 (已覆蓋)',
  'no-edb': 'EDB 冇呢個字',
};
const STATUS_LABEL: Record<HkStatus, string> = { 'pending-ot': '未確認', verified: '已確認', unsure: '有疑問' };
const STATUS_COLOR: Record<HkStatus, string> = { 'pending-ot': '#94a3b8', verified: '#16a34a', unsure: '#f59e0b' };

type Drafts = Record<string, HkStrokeEntry>;

function loadDrafts(): Drafts {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}') as Drafts;
  } catch {
    return {};
  }
}

/** 本地日期 YYYY-MM-DD (香港時間，唔用 UTC) */
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** 去除空 order / reverse，保持檔案整齊 */
function tidy(e: HkStrokeEntry, n: number): HkStrokeEntry {
  const out: HkStrokeEntry = { ...e };
  if (out.order && out.order.every((v, i) => v === i + 1) && out.order.length === n) delete out.order;
  if (out.reverse && out.reverse.length === 0) delete out.reverse;
  if (out.reverse) out.reverse = [...out.reverse].sort((a, b) => a - b);
  return out;
}

export function HkStrokeCheck() {
  const [drafts, setDrafts] = useState<Drafts>(loadDrafts);
  const [filter, setFilter] = useState<'all' | 'override' | 'pending' | 'weak'>('all');
  const [sel, setSel] = useState<string>(CHARS[0]);
  const [initials, setInitials] = useState(() => localStorage.getItem(DRAFT_KEY + ':by') ?? '');

  useEffect(() => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(drafts));
  }, [drafts]);
  useEffect(() => {
    localStorage.setItem(DRAFT_KEY + ':by', initials);
  }, [initials]);

  const file: HkStrokeFile = useMemo(
    () => ({ _meta: HK_STROKE_DATA._meta, chars: { ...HK_STROKE_DATA.chars, ...drafts } }),
    [drafts],
  );
  const entry = (c: string): HkStrokeEntry => file.chars[c] ?? { auto: 'no-edb', status: 'pending-ot' };
  const shown = CHARS.filter((c) => {
    const e = entry(c);
    if (filter === 'override') return hasHkOverride(e);
    if (filter === 'pending') return e.status !== 'verified';
    if (filter === 'weak') return e.auto === 'edb-same-weak' || e.auto === 'no-edb';
    return true;
  });
  const verified = CHARS.filter((c) => entry(c).status === 'verified').length;

  const update = (c: string, patch: Partial<HkStrokeEntry>, n: number) =>
    setDrafts((d) => ({ ...d, [c]: tidy({ ...entry(c), ...patch }, n) }));

  const exportJson = () => {
    const out: HkStrokeFile = { _meta: HK_STROKE_DATA._meta, chars: {} };
    for (const c of CHARS) out.chars[c] = entry(c);
    return JSON.stringify(out, null, 2) + '\n';
  };
  const download = () => {
    const blob = new Blob([exportJson()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'hkStrokeOrder.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div style={{ padding: 16, fontFamily: 'system-ui, sans-serif', maxWidth: 1200, margin: '0 auto' }}>
      <h1 style={{ fontSize: 22 }}>香港筆順核實工具 (OT 用)</h1>
      <p style={{ color: '#475569', fontSize: 14 }}>
        逐字對照教育局《香港小學學習字詞表》筆順示範 (
        <a href={EDB_URL} target="_blank" rel="noreferrer">喺新分頁打開字詞表</a>
        ，搜尋該字)。啱就撳「已確認」；次序唔啱就用「重新排次序」逐筆撳返香港次序。完成後撳「匯出」，
        將檔案交畀開發者覆蓋 <code>src/data/hkStrokeOrder.json</code>，再行 <code>npm test</code>。
        已確認 {verified} / {CHARS.length} 字。
      </p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
        <label>
          你嘅縮寫：
          <input value={initials} onChange={(e) => setInitials(e.target.value)} style={{ width: 80 }} placeholder="例如 OT-CW" />
        </label>
        <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
          <option value="all">全部字</option>
          <option value="override">只睇已覆蓋 (同內地唔同)</option>
          <option value="pending">只睇未確認</option>
          <option value="weak">只睇字形有分別 / EDB 冇</option>
        </select>
        <button onClick={download}>匯出 hkStrokeOrder.json</button>
        <button onClick={() => navigator.clipboard?.writeText(exportJson())}>複製 JSON</button>
        <button
          onClick={() => {
            if (confirm('清除本機所有草稿，返去檔案版本？')) setDrafts({});
          }}
        >
          清除草稿
        </button>
      </div>
      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 44px)', gap: 4, flex: 'none' }}>
          {shown.map((c) => {
            const e = entry(c);
            return (
              <button
                key={c}
                onClick={() => setSel(c)}
                title={`${STATUS_LABEL[e.status]}｜${AUTO_LABEL[e.auto]}`}
                style={{
                  fontSize: 22,
                  height: 44,
                  border: c === sel ? '3px solid #2563eb' : `2px solid ${STATUS_COLOR[e.status]}`,
                  background: hasHkOverride(e) ? '#fef3c7' : drafts[c] ? '#e0f2fe' : '#fff',
                  borderRadius: 6,
                  cursor: 'pointer',
                }}
              >
                {c}
              </button>
            );
          })}
        </div>
        {sel && (
          <CharPanel
            key={sel + JSON.stringify(entry(sel))}
            char={sel}
            file={file}
            entry={entry(sel)}
            edited={!!drafts[sel]}
            initials={initials}
            onUpdate={(patch, n) => update(sel, patch, n)}
            onReset={() => setDrafts((d) => {
              const { [sel]: _drop, ...rest } = d;
              void _drop;
              return rest;
            })}
          />
        )}
      </div>
    </div>
  );
}

interface PanelProps {
  char: string;
  file: HkStrokeFile;
  entry: HkStrokeEntry;
  edited: boolean;
  initials: string;
  onUpdate: (patch: Partial<HkStrokeEntry>, baseStrokeCount: number) => void;
  onReset: () => void;
}

function CharPanel({ char, file, entry, edited, initials, onUpdate, onReset }: PanelProps) {
  const [base, setBase] = useState<CharJson | null>(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'view' | 'order' | 'reverse'>('view');
  const [clicked, setClicked] = useState<number[]>([]);
  const [note, setNote] = useState(entry.note ?? '');
  const writerDiv = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let alive = true;
    const local = bundledGlyph(char, file);
    (local ? Promise.resolve(local) : loadBaseCharJson(char)).then(
      (j) => alive && setBase(j),
      (e: Error) => alive && setError(e.message),
    );
    return () => {
      alive = false;
    };
  }, [char, file]);

  // glyph 字：base 已經係 AnimCJK；applyHkOverride 會再按 glyph 揀返同一份
  const hk = useMemo(() => (base ? applyHkOverride(char, base, file) : null), [base, char, file]);
  const baseCount = (bundledGlyph(char, file) ?? base)?.medians.length ?? 0;
  const currentOrder = entry.order ?? Array.from({ length: baseCount }, (_, i) => i + 1);

  useEffect(() => {
    const div = writerDiv.current;
    if (!div || !hk) return;
    div.innerHTML = '';
    const w = HanziWriter.create(div, char, {
      width: 260,
      height: 260,
      padding: 10,
      showOutline: true,
      showCharacter: false,
      strokeAnimationSpeed: 1,
      delayBetweenStrokes: 500,
      charDataLoader: (_c, onLoad) => onLoad(hk),
    });
    (div as HTMLDivElement & { writer?: HanziWriter }).writer = w;
    return () => {
      div.innerHTML = '';
    };
  }, [hk, char]);

  const play = () => (writerDiv.current as (HTMLDivElement & { writer?: HanziWriter }) | null)?.writer?.animateCharacter();

  const clickStroke = (displayIdx: number) => {
    if (mode === 'reverse') {
      const b = currentOrder[displayIdx];
      const rev = new Set(entry.reverse ?? []);
      if (rev.has(b)) rev.delete(b);
      else rev.add(b);
      onUpdate({ reverse: [...rev], status: 'pending-ot' }, baseCount);
      return;
    }
    if (mode !== 'order' || clicked.includes(displayIdx)) return;
    const next = [...clicked, displayIdx];
    if (next.length === currentOrder.length) {
      onUpdate({ order: next.map((d) => currentOrder[d]), status: 'pending-ot' }, baseCount);
      setClicked([]);
      setMode('view');
    } else setClicked(next);
  };

  const mark = (status: HkStatus) => {
    if (status === 'verified' && !initials.trim()) {
      alert('請先喺上面填你嘅縮寫');
      return;
    }
    onUpdate(
      status === 'verified'
        ? { status, verifiedBy: initials.trim(), date: today(), note: note || undefined }
        : { status, verifiedBy: undefined, date: undefined, note: note || undefined },
      baseCount,
    );
  };

  return (
    <div style={{ flex: 1, border: '1px solid #cbd5e1', borderRadius: 8, padding: 12 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 40 }}>{char}</span>
        <span>{hk ? `${hk.medians.length} 筆` : ''}</span>
        <span style={{ color: STATUS_COLOR[entry.status], fontWeight: 700 }}>{STATUS_LABEL[entry.status]}</span>
        {entry.verifiedBy && <span>({entry.verifiedBy} {entry.date})</span>}
        <span style={{ color: '#475569' }}>{AUTO_LABEL[entry.auto]}</span>
        {entry.glyph && <span>字形：AnimCJK 繁體</span>}
        {edited && <span style={{ color: '#0284c7' }}>● 有未匯出草稿</span>}
        <button onClick={() => navigator.clipboard?.writeText(char)}>複製「{char}」</button>
        <a href={EDB_URL} target="_blank" rel="noreferrer">開 EDB 字詞表</a>
      </div>
      {error && <p style={{ color: '#dc2626' }}>{error}</p>}
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 8 }}>
        <div>
          <div ref={writerDiv} style={{ width: 260, height: 260, border: '1px solid #e2e8f0' }} />
          <button onClick={play} style={{ marginTop: 6 }}>▶ 播放筆順 (香港)</button>
        </div>
        {hk && <NumberedGlyph json={hk} mode={mode} clicked={clicked} onClick={clickStroke} />}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
        <button onClick={() => { setMode(mode === 'order' ? 'view' : 'order'); setClicked([]); }}>
          {mode === 'order' ? `取消排次序 (已撳 ${clicked.length}/${currentOrder.length})` : '重新排次序 (逐筆撳)'}
        </button>
        <button onClick={() => setMode(mode === 'reverse' ? 'view' : 'reverse')}>
          {mode === 'reverse' ? '完成反轉方向' : '反轉某筆方向 (撳該筆)'}
        </button>
        {edited && <button onClick={onReset}>還原呢個字 (棄草稿)</button>}
      </div>
      <div style={{ marginTop: 8 }}>
        <div style={{ color: '#475569', fontSize: 13 }}>
          次序 (基礎字形筆號)：{entry.order ? entry.order.join(',') : '不變'}；反轉：{entry.reverse?.join(',') || '無'}
        </div>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} style={{ width: '100%', marginTop: 4 }} placeholder="備註 (例如：同 EDB 一致；或者邊筆有疑問)" />
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <button onClick={() => mark('verified')} style={{ background: '#dcfce7' }}>✓ 已確認 (同 EDB 一致)</button>
          <button onClick={() => mark('unsure')} style={{ background: '#fef3c7' }}>? 有疑問</button>
          <button onClick={() => mark('pending-ot')}>改返未確認</button>
        </div>
      </div>
    </div>
  );
}

const COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'];

/** 編號靜態圖：每筆一種顏色、起筆圓點 + 編號、中線箭咀顯示方向 */
function NumberedGlyph({ json, mode, clicked, onClick }: { json: CharJson; mode: string; clicked: number[]; onClick: (i: number) => void }) {
  return (
    <svg viewBox="0 0 1024 1024" width={360} height={360} style={{ border: '1px solid #e2e8f0', cursor: mode === 'view' ? 'default' : 'pointer' }}>
      <defs>
        <marker id="hk-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#0f172a" />
        </marker>
      </defs>
      <g transform="translate(0, 900) scale(1, -1)">
        {json.strokes.map((d, i) => (
          <path
            key={i}
            d={d}
            fill={mode === 'order' && clicked.includes(i) ? '#cbd5e1' : COLORS[i % COLORS.length]}
            opacity={0.75}
            onClick={() => onClick(i)}
          />
        ))}
        {json.medians.map((m, i) => (
          <polyline key={i} points={m.map(([x, y]) => `${x},${y}`).join(' ')} fill="none" stroke="#0f172a" strokeWidth={6} markerEnd="url(#hk-arrow)" pointerEvents="none" />
        ))}
      </g>
      {json.medians.map((m, i) => {
        const [x, y] = m[0];
        const label = mode === 'order' && clicked.includes(i) ? `${clicked.indexOf(i) + 1}✓` : `${i + 1}`;
        return (
          <g key={i} pointerEvents="none">
            <circle cx={x} cy={900 - y} r={30} fill="#0f172a" />
            <text x={x} y={900 - y + 14} fontSize={40} textAnchor="middle" fill="#fff">{label}</text>
          </g>
        );
      })}
    </svg>
  );
}
