// ==========================================
// 字印圖鑑頁（Batch A + playtest：一般燈／好章＋結構篩選）
// ==========================================
import { useMemo, useState } from 'react';
import { LEVELS } from './levels';
import { TargetGlyph } from './TargetGlyph';
import {
  loadSealAlbum,
  sealProgress,
  sealLitState,
  type SealAlbum,
} from './sealAlbum';
import { dateHK } from './dateHK';
import { BATCH_A_TEXT } from './feedback';
import {
  STRUCTURE_FILTERS,
  filterByStructure,
  structureGlobalCount,
  type StructureFilterId,
} from './structureFilter';

const SEAL_COPY = {
  title: '字印圖鑑',
  collected: BATCH_A_TEXT.collected,
  practiced: BATCH_A_TEXT.practiced,
  missing: BATCH_A_TEXT.missing,
  adultProgress: (n: number, total: number) => `已收集 ${n}／${total}`,
  dailyTitle: '今日印章',
  allFilter: '全部',
  structAll: '全部結構',
  back: '返回個人頁',
  levelFilters: '按關卡篩選',
  structFilters: '按結構篩選',
} as const;

export function SealAlbumPage({
  onBack,
  showAdultMeta = false,
}: {
  onBack: () => void;
  /** 大人專區可傳 true 顯示日期／完成度 */
  showAdultMeta?: boolean;
}) {
  const album: SealAlbum = useMemo(() => loadSealAlbum(), []);
  const progress = sealProgress(album);
  const [filter, setFilter] = useState<number | 'all'>('all');
  const [structFilter, setStructFilter] = useState<StructureFilterId | null>(null);
  const today = dateHK();
  const hasDaily = album.dailySeals.includes(today);

  const visibleStructFilters = useMemo(
    () => STRUCTURE_FILTERS.filter((f) => f.id !== 'pin' || structureGlobalCount('pin') > 0),
    [],
  );

  const sections = useMemo(() => {
    const levels = filter === 'all' ? LEVELS : LEVELS.filter((_, i) => i === filter);
    return levels
      .map((lv) => ({
        lv,
        items: filterByStructure(lv.items, structFilter),
      }))
      .filter((s) => s.items.length > 0);
  }, [filter, structFilter]);

  return (
    <div className="shell-screen shell-seals screen-enter" role="main" aria-label={SEAL_COPY.title}>
      <div className="shell-seals-inner">
        <header className="seals-header">
          <button type="button" className="shell-back" onClick={onBack}>
            {SEAL_COPY.back}
          </button>
          <h1 className="seals-title">{SEAL_COPY.title}</h1>
          {showAdultMeta ? (
            <p className="seals-adult-progress">{SEAL_COPY.adultProgress(progress.collected, progress.total)}</p>
          ) : (
            <p className="seals-child-progress" aria-label="收集進度">
              {progress.collected}／{progress.total}
            </p>
          )}
        </header>

        <div className="seals-daily" aria-label={SEAL_COPY.dailyTitle}>
          <span className={`daily-seal-mark${hasDaily ? ' on' : ''}`}>{hasDaily ? '💮' : '○'}</span>
          <span>{SEAL_COPY.dailyTitle}{hasDaily ? ' · 已蓋上' : ' · 完成今日任務後獲得'}</span>
        </div>

        <div className="seals-filters" role="tablist" aria-label={SEAL_COPY.levelFilters}>
          <button
            type="button"
            className={`chip ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            {SEAL_COPY.allFilter}
          </button>
          {LEVELS.map((lv, i) => (
            <button
              key={lv.id}
              type="button"
              className={`chip ${filter === i ? 'active' : ''}`}
              onClick={() => setFilter(i)}
            >
              {lv.name}
            </button>
          ))}
        </div>

        <div className="seals-filters seals-struct-filters" role="tablist" aria-label={SEAL_COPY.structFilters}>
          <button
            type="button"
            className={`chip ${structFilter === null ? 'active' : ''}`}
            onClick={() => setStructFilter(null)}
          >
            {SEAL_COPY.structAll}
          </button>
          {visibleStructFilters.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`chip ${structFilter === f.id ? 'active' : ''}`}
              onClick={() => setStructFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>

        {sections.map(({ lv, items }) => (
          <section key={lv.id} className="seals-section" aria-label={lv.name}>
            <h2 className="seals-section-title">{lv.name}</h2>
            <div className="seals-grid">
              {items.map((target) => {
                const entry = album.byTarget[target];
                const state = sealLitState(entry);
                const label =
                  state === 'good' ? SEAL_COPY.collected : state === 'ok' ? SEAL_COPY.practiced : SEAL_COPY.missing;
                return (
                  <div
                    key={`${lv.id}-${target}`}
                    className={`seal-card seal-${state}`}
                    aria-label={label}
                  >
                    <div className="seal-glyph">
                      <TargetGlyph target={target} size={36} />
                    </div>
                    <span className="seal-stamp" aria-hidden="true">
                      {state === 'good' ? '💮' : state === 'ok' ? '✦' : ''}
                    </span>
                    <span className="seal-status">{label}</span>
                    {showAdultMeta && entry ? (
                      <span className="seal-date">{entry.firstGoodAt ?? entry.firstOkAt}</span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
