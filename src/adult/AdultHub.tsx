// ==========================================
// 大人樞紐（I）：設定｜表現摘要｜書寫紀錄
// p1-adult-wire.md §5 — 角色視野：家長隱藏評級；老師只讀
// 學生登入後先揀家長／職業治療師／老師；管理員略過
// ==========================================
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdultRole, LoginRole } from '../shell/localSession';
import {
  ROLE_BLURBS,
  ROLE_LABELS,
  ZONE_ADULT_ROLES,
  canEditSettings,
  canSeeTier,
} from '../shell/localSession';
import { AdultSettings } from './AdultSettings';
import { Records } from './Records';
import { getOrCreateChildId } from '../childSettings';
import { getRecordStore } from '../records/recorder';
import {
  hkEndOfDay,
  hkInputDate,
  hkStartOfDay,
  resolveStoreKind,
  storageNotice,
} from './recordsView';
import {
  summarizeRecords,
  summaryBlurb,
  TIER_LABEL,
  type PerformanceSummary,
  emptySummary,
} from './performanceSummary';
import type { StoredRecord } from '../records/types';

type HubTab = 'summary' | 'settings' | 'records';

export function AdultHub({
  role,
  loginRole = 'student',
  onClose,
  onAdultRoleChosen,
}: {
  /** 已揀之大人視野；學生未揀時為 null */
  role: AdultRole | null;
  loginRole?: LoginRole;
  onClose: () => void;
  /** 學生於專區揀選家長／OT／老師後回寫 session */
  onAdultRoleChosen?: (role: Exclude<AdultRole, 'admin'>) => void;
}) {
  const isAdmin = loginRole === 'admin' || role === 'admin';
  const [picked, setPicked] = useState<AdultRole | null>(() => (isAdmin ? 'admin' : role));
  const [tab, setTab] = useState<HubTab>('summary');

  const activeRole: AdultRole | null = isAdmin ? 'admin' : picked;
  const editable = activeRole ? canEditSettings(activeRole) : false;
  const showPicker = !isAdmin && picked === null;

  const choose = (r: Exclude<AdultRole, 'admin'>) => {
    setPicked(r);
    onAdultRoleChosen?.(r);
  };

  if (showPicker) {
    return (
      <div className="adult-page adult-hub shell-parchment-adult" role="dialog" aria-label="大人專區">
        <div className="adult-head">
          <div>
            <h2>大人專區</h2>
            <p className="adult-role-tag">請選擇身分（本機示範）</p>
          </div>
          <button type="button" className="adult-close" onClick={onClose}>
            關閉
          </button>
        </div>
        <fieldset className="shell-card-stack adult-zone-roles">
          <legend className="visually-hidden">選擇大人身分</legend>
          {ZONE_ADULT_ROLES.map((r) => (
            <button
              key={r}
              type="button"
              className={`shell-role-card role-${r}`}
              onClick={() => choose(r)}
            >
              <span className={`shell-role-dot role-${r}`} aria-hidden="true" />
              <span className="shell-role-text">
                <strong>{ROLE_LABELS[r]}</strong>
                <small>{ROLE_BLURBS[r]}</small>
              </span>
            </button>
          ))}
        </fieldset>
        <p className="adult-note">家長隱藏評級；老師為只讀；職業治療師可完整設定與檢視。</p>
      </div>
    );
  }

  if (!activeRole) {
    return null;
  }

  return (
    <div className="adult-page adult-hub shell-parchment-adult" role="dialog" aria-label="大人專區">
      <div className="adult-head">
        <div>
          <h2>大人專區</h2>
          <p className="adult-role-tag">{ROLE_LABELS[activeRole]}（本機示範）</p>
        </div>
        <button type="button" className="adult-close" onClick={onClose}>
          關閉
        </button>
      </div>

      {!isAdmin && (
        <button
          type="button"
          className="shell-linkish adult-repick"
          onClick={() => setPicked(null)}
        >
          重新選擇身分
        </button>
      )}

      <div className="adult-hub-tabs" role="tablist" aria-label="大人專區分頁">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'summary'}
          className={tab === 'summary' ? 'active' : ''}
          onClick={() => setTab('summary')}
        >
          表現摘要
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'settings'}
          className={tab === 'settings' ? 'active' : ''}
          onClick={() => setTab('settings')}
        >
          設定
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'records'}
          className={tab === 'records' ? 'active' : ''}
          onClick={() => setTab('records')}
        >
          書寫紀錄
        </button>
      </div>

      {tab === 'summary' && (
        <PerformanceSummaryPanel role={activeRole} onOpenRecords={() => setTab('records')} />
      )}
      {tab === 'settings' && (
        <AdultSettings
          onClose={onClose}
          onOpenRecords={() => setTab('records')}
          readOnly={!editable}
          embedded
        />
      )}
      {tab === 'records' && (
        <Records
          onClose={onClose}
          onBack={() => setTab('summary')}
          role={activeRole}
          embedded
        />
      )}
    </div>
  );
}

type RangeKey = '7' | '30' | 'custom';

function PerformanceSummaryPanel({
  role,
  onOpenRecords,
}: {
  role: AdultRole;
  onOpenRecords: () => void;
}) {
  const childId = useMemo(() => getOrCreateChildId(), []);
  const store = useMemo(() => getRecordStore(), []);
  const [range, setRange] = useState<RangeKey>('7');
  const [dateFrom, setDateFrom] = useState(() => hkInputDate(new Date(Date.now() - 7 * 864e5)));
  const [dateTo, setDateTo] = useState(() => hkInputDate(new Date()));
  const [summary, setSummary] = useState<PerformanceSummary>(() => emptySummary());
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const showTier = canSeeTier(role);

  useEffect(() => {
    let cancelled = false;
    void resolveStoreKind(store).then((k) => {
      if (!cancelled) setNotice(storageNotice(k));
    });
    return () => {
      cancelled = true;
    };
  }, [store]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      let from = dateFrom;
      let to = dateTo;
      if (range === '7') {
        from = hkInputDate(new Date(Date.now() - 7 * 864e5));
        to = hkInputDate(new Date());
      } else if (range === '30') {
        from = hkInputDate(new Date(Date.now() - 30 * 864e5));
        to = hkInputDate(new Date());
      }
      const rows: StoredRecord[] = await store.list({
        childId,
        from: from ? hkStartOfDay(from) : undefined,
        to: to ? hkEndOfDay(to) : undefined,
        limit: 500,
      });
      setSummary(summarizeRecords(rows));
      if (range !== 'custom') {
        setDateFrom(from);
        setDateTo(to);
      }
    } catch {
      setSummary(emptySummary());
    } finally {
      setLoading(false);
    }
  }, [store, childId, range, dateFrom, dateTo]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="adult-summary">
      <fieldset className="adult-section">
        <legend>期間</legend>
        <div className="adult-range-row">
          {(
            [
              ['7', '近 7 日'],
              ['30', '近 30 日'],
              ['custom', '自訂'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={`adult-chip${range === k ? ' active' : ''}`}
              onClick={() => setRange(k)}
            >
              {label}
            </button>
          ))}
        </div>
        {range === 'custom' && (
          <div className="adult-filters" style={{ marginTop: 8 }}>
            <label>
              由
              <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </label>
            <label>
              至
              <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </label>
            <button type="button" className="adult-reset" onClick={() => void load()}>
              更新
            </button>
          </div>
        )}
      </fieldset>

      {notice && (
        <p className="adult-storage-notice" role="status">
          {notice}
        </p>
      )}

      {loading ? (
        <p className="adult-note">載入中…</p>
      ) : summary.totalWrites === 0 ? (
        <p className="adult-note">尚無書寫紀錄。</p>
      ) : (
        <>
          <p className="adult-summary-blurb">{summaryBlurb(role, summary)}</p>

          <fieldset className="adult-section">
            <legend>練習量</legend>
            <ul className="adult-stat-list">
              <li>書寫練習：{summary.practiceCount} 次</li>
              <li>冒險書寫：{summary.battleCount} 次</li>
              <li>書寫總字次：{summary.totalWrites}</li>
            </ul>
          </fieldset>

          <fieldset className="adult-section">
            <legend>{showTier ? '評級分布' : '完成情況'}</legend>
            {showTier ? (
              <ul className="adult-stat-list">
                <li>
                  {TIER_LABEL.good}：{summary.tierCounts.good}
                </li>
                <li>
                  {TIER_LABEL.okay}：{summary.tierCounts.okay}
                </li>
                <li>
                  {TIER_LABEL.poor}：{summary.tierCounts.poor}
                </li>
              </ul>
            ) : (
              <>
                <p className="adult-note">已完成書寫次數：{summary.totalWrites}</p>
                <p className="adult-note">詳細評級由治療師檢視。</p>
              </>
            )}
          </fieldset>

          <fieldset className="adult-section">
            <legend>常練字</legend>
            {summary.topChars.length === 0 ? (
              <p className="adult-note">尚無資料。</p>
            ) : (
              <ul className="adult-char-chips">
                {summary.topChars.map((c) => (
                  <li key={c.char}>
                    <span className="adult-char-chip">
                      {c.char}
                      <small>×{c.count}</small>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>

          <fieldset className="adult-section">
            <legend>{showTier ? '需關注' : '建議與治療師一起看的字'}</legend>
            {summary.needsAttention.length === 0 ? (
              <p className="adult-note">目前沒有特別項目。</p>
            ) : (
              <ul className="adult-char-chips">
                {summary.needsAttention.map((c) => (
                  <li key={c.char}>
                    <span className="adult-char-chip soft">
                      {c.char}
                      {showTier && <small>×{c.count}</small>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>
        </>
      )}

      <button type="button" className="adult-reset" style={{ marginTop: 12 }} onClick={onOpenRecords}>
        查看書寫紀錄
      </button>
    </div>
  );
}
