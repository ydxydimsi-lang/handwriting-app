// ==========================================
// 大人書寫紀錄頁：列表篩選 + 詳情 SVG 重繪 + 刪除
// P1：角色視野（家長隱藏評級；老師只讀）；書面繁中
// ==========================================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getOrCreateChildId } from '../childSettings';
import { OT_CHECK_IDS, OT_CHECK_LABELS, type OtCheckId } from '../otChecks';
import { getRecordStore } from '../records/recorder';
import { RenderRecord } from '../records/renderRecord';
import type { RecordMode, RecordOtResult, StoredRecord, WritingRecord } from '../records/types';
import type { Tier } from '../scoring';
import type { AdultRole } from '../shell/localSession';
import { canSeeTier, isReadOnlyAdult } from '../shell/localSession';
import {
  createLoadGuard,
  formatHkDateTime,
  otImpactLabel,
  hkEndOfDay,
  hkInputDate,
  hkStartOfDay,
  loadFirstPage,
  loadNextPage,
  resolveStoreKind,
  storageNotice,
} from './recordsView';

const TIER_ZH: Record<Tier, string> = { good: '好', okay: '一般', poor: '再練習' };
const MODE_ZH: Record<RecordMode, string> = { practice: '書寫練習', battle: '怪獸大戰' };
const DIFF_ZH = { normal: '普通', hard: '困難' } as const;
const OT_STATUS_ZH = { pass: '通過', fail: '未通過', na: '不適用' } as const;

export function Records({
  onClose,
  onBack,
  role = 'ot',
  embedded = false,
}: {
  onClose: () => void;
  onBack?: () => void;
  role?: AdultRole;
  embedded?: boolean;
}) {
  const childId = useMemo(() => getOrCreateChildId(), []);
  const store = useMemo(() => getRecordStore(), []);
  const showTier = canSeeTier(role);
  const readOnly = isReadOnlyAdult(role);
  const [rows, setRows] = useState<StoredRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [dropped, setDropped] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [notice, setNotice] = useState<string | null>(() => storageNotice(store.kind));
  const [dateFrom, setDateFrom] = useState(() => hkInputDate(new Date(Date.now() - 7 * 864e5)));
  const [dateTo, setDateTo] = useState(() => hkInputDate(new Date()));
  const [mode, setMode] = useState<'' | RecordMode>('');
  const [charFilter, setCharFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [ot, setOt] = useState<RecordOtResult | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [replayKey, setReplayKey] = useState(0);

  const query = useMemo(
    () => ({
      childId,
      from: dateFrom ? hkStartOfDay(dateFrom) : undefined,
      to: dateTo ? hkEndOfDay(dateTo) : undefined,
      mode: mode || undefined,
      char: charFilter.trim() || undefined,
    }),
    [childId, dateFrom, dateTo, mode, charFilter],
  );

  useEffect(() => {
    let cancelled = false;
    void resolveStoreKind(store).then((k) => {
      if (!cancelled) setNotice(storageNotice(k));
    });
    return () => {
      cancelled = true;
    };
  }, [store]);

  const loadGuard = useRef(createLoadGuard()).current;

  const reload = useCallback(async () => {
    const seq = loadGuard.begin();
    setLoading(true);
    setErr(null);
    setRows([]);
    setHasMore(false);
    setSelectedId(null);
    try {
      const page = await loadFirstPage(store, query);
      if (!loadGuard.isCurrent(seq)) return;
      setRows(page.rows);
      setHasMore(page.hasMore);
      const u = await store.usage();
      if (!loadGuard.isCurrent(seq)) return;
      setDropped(u.dropped);
    } catch {
      if (!loadGuard.isCurrent(seq)) return;
      setErr('未能讀取紀錄（儲存可能暫時不可用）。');
      setRows([]);
      setHasMore(false);
    } finally {
      if (loadGuard.isCurrent(seq)) setLoading(false);
    }
  }, [store, query, loadGuard]);

  const loadMore = async () => {
    if (loadingMore || loading) return;
    const seq = loadGuard.current();
    setLoadingMore(true);
    try {
      const page = await loadNextPage(store, query, rows);
      if (!loadGuard.isCurrent(seq)) return;
      setRows(page.rows);
      setHasMore(page.hasMore);
    } catch {
      if (!loadGuard.isCurrent(seq)) return;
      setErr('未能讀取更多紀錄。');
    } finally {
      if (loadGuard.isCurrent(seq)) setLoadingMore(false);
    }
  };

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    setReplayKey(0);
  }, [selectedId]);

  const selected: WritingRecord | null = useMemo(() => {
    const hit = rows.find((r) => r.record.id === selectedId);
    return hit?.record ?? null;
  }, [rows, selectedId]);

  useEffect(() => {
    if (!selectedId) {
      setOt(null);
      return;
    }
    let cancelled = false;
    void store.getOtResult(selectedId).then((r) => {
      if (!cancelled) setOt(r);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedId, store]);

  const onDelete = async () => {
    if (!selectedId || deleting || readOnly) return;
    if (!window.confirm('確定刪除此書寫紀錄？刪除後無法復原。')) return;
    setDeleting(true);
    try {
      await store.deleteRecords([selectedId], { propagate: false });
      setSelectedId(null);
      await reload();
    } catch {
      setErr('刪除失敗。');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className={embedded ? 'adult-records-embed' : 'adult-page adult-records'}
      role={embedded ? undefined : 'dialog'}
      aria-label="書寫紀錄"
    >
      {!embedded && (
        <div className="adult-head">
          <h2>書寫紀錄</h2>
          <div className="adult-head-actions">
            {onBack && (
              <button type="button" className="adult-close" onClick={onBack}>
                返回
              </button>
            )}
            <button type="button" className="adult-close" onClick={onClose}>
              關閉
            </button>
          </div>
        </div>
      )}
      {embedded && onBack && (
        <div className="adult-head-actions" style={{ marginBottom: 8 }}>
          <button type="button" className="adult-close" onClick={onBack}>
            返回
          </button>
        </div>
      )}

      <fieldset className="adult-section">
        <legend>篩選</legend>
        <div className="adult-filters">
          <label>
            由
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </label>
          <label>
            至
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </label>
          <label>
            模式
            <select value={mode} onChange={(e) => setMode(e.target.value as '' | RecordMode)}>
              <option value="">全部</option>
              <option value="practice">書寫練習</option>
              <option value="battle">怪獸大戰</option>
            </select>
          </label>
          <label>
            字
            <input
              type="text"
              value={charFilter}
              onChange={(e) => setCharFilter(e.target.value)}
              placeholder="例如 明"
              maxLength={8}
            />
          </label>
          <button type="button" className="adult-reset" onClick={() => void reload()}>
            更新列表
          </button>
        </div>
        {notice && (
          <p className="adult-storage-notice" role="status">
            {notice}
          </p>
        )}
        {dropped > 0 && <p className="adult-note">提示：有 {dropped} 條因儲存空間不足而未寫入。</p>}
        {!showTier && <p className="adult-note">詳細評級由治療師檢視。</p>}
      </fieldset>

      {err && <p className="adult-error">{err}</p>}

      <div className="adult-records-body">
        <div className="adult-records-list" aria-label="紀錄列表">
          {loading ? (
            <p className="adult-note">載入中…</p>
          ) : rows.length === 0 ? (
            <p className="adult-note">沒有符合條件的紀錄。</p>
          ) : (
            <ul>
              {rows.map((s) => {
                const r = s.record;
                const active = r.id === selectedId;
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      className={`adult-record-item ${active ? 'active' : ''}`}
                      onClick={() => setSelectedId(r.id)}
                    >
                      <span className="adult-record-char">
                        {r.char.startsWith('shape:') ? r.char.slice(6) : r.char}
                      </span>
                      <span className="adult-record-meta">
                        {formatHkDateTime(r.createdAt)} · {MODE_ZH[r.mode]}
                        {showTier ? ` · ${TIER_ZH[r.judgement.tier]}` : ''}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {!loading && rows.length > 0 && (
            <div className="adult-records-more">
              <p className="adult-note">已顯示 {rows.length} 條（時間為香港時間）</p>
              {hasMore && (
                <button type="button" className="adult-reset" onClick={() => void loadMore()} disabled={loadingMore}>
                  {loadingMore ? '載入中…' : '載入更多'}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="adult-records-detail" aria-label="紀錄詳情">
          {!selected ? (
            <p className="adult-note">請選擇左側一筆以查看詳情。</p>
          ) : (
            <>
              <div className="adult-record-detail-main">
                <div className="adult-record-preview-col">
                  <div className="adult-record-preview">
                    <RenderRecord record={selected} size={220} showRef={true} replayKey={replayKey} />
                  </div>
                  <button
                    type="button"
                    className="adult-record-replay"
                    onClick={() => setReplayKey((k) => k + 1)}
                  >
                    重播
                  </button>
                </div>
                <aside className="adult-record-target" aria-label="目標字">
                  <span className="adult-record-target-label">目標</span>
                  <span className="adult-record-target-glyph">
                    {selected.char.startsWith('shape:') ? selected.char.slice(6) : selected.char}
                  </span>
                </aside>
              </div>
              <dl className="adult-record-facts">
                <div>
                  <dt>字</dt>
                  <dd>
                    {selected.char.startsWith('shape:') ? selected.char.slice(6) : selected.char}
                  </dd>
                </div>
                <div>
                  <dt>時間</dt>
                  <dd>{formatHkDateTime(selected.createdAt)}（香港時間）</dd>
                </div>
                <div>
                  <dt>模式</dt>
                  <dd>
                    {MODE_ZH[selected.mode]}
                    {typeof selected.floor === 'number' ? `（第 ${selected.floor + 1} 層）` : ''}
                  </dd>
                </div>
                {showTier && (
                  <>
                    <div>
                      <dt>關卡／題號</dt>
                      <dd>
                        第 {selected.levelId} 關 · 第 {selected.itemIdx + 1} 題 · 第 {selected.attemptNo} 次交卷
                      </dd>
                    </div>
                    <div>
                      <dt>難度（書寫當時）</dt>
                      <dd>{DIFF_ZH[selected.difficulty]}</dd>
                    </div>
                    <div>
                      <dt>電腦判斷</dt>
                      <dd className={`tier-${selected.judgement.tier}`}>{TIER_ZH[selected.judgement.tier]}</dd>
                    </div>
                    <div>
                      <dt>筆畫數</dt>
                      <dd>
                        {selected.strokes.length} 筆 · {selected.durationMs} 毫秒
                      </dd>
                    </div>
                  </>
                )}
              </dl>

              {showTier && (
                <fieldset className="adult-section">
                  <legend>書寫檢查結果</legend>
                  {!ot ? (
                    <p className="adult-note">沒有檢查標註（舊紀錄或寫入失敗）。</p>
                  ) : (
                    <ul className="adult-ot-list">
                      <li>
                        字形判斷：<strong>{TIER_ZH[ot.shapeTier]}</strong>
                        {ot.hint ? ` · 提示：${OT_CHECK_LABELS[ot.hint as OtCheckId] ?? ot.hint}` : ''}
                      </li>
                      {OT_CHECK_IDS.map((id) => {
                        const st = ot.checks[id];
                        const on = ot.enabled[id];
                        const impact = otImpactLabel(id, {
                          failed: ot.failed,
                          advisory: ot.advisory,
                          difficulty: selected.difficulty,
                          shapeTier: ot.shapeTier,
                        });
                        return (
                          <li key={id}>
                            {OT_CHECK_LABELS[id]}：{OT_STATUS_ZH[st]}
                            {on ? '（當日已開）' : '（當日已關）'}
                            {impact ? ` ← ${impact}` : ''}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </fieldset>
              )}

              {!showTier && (
                <p className="adult-note">詳細評級由治療師檢視。此處僅顯示字樣與練習時間。</p>
              )}

              <p className="adult-note">紀錄寫入後不可修改內容；選錯兒童只可刪除。</p>
              {!readOnly && (
                <button type="button" className="adult-delete" onClick={() => void onDelete()} disabled={deleting}>
                  {deleting ? '刪除中…' : '刪除此紀錄'}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
