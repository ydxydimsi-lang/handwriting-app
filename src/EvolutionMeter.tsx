import { PROGRESS_TEXT } from './feedback';
import { hasFinalArt } from './gameAssets';
import { QUARTERS_PER_CLEAR, evolutionMeter, type SaveData, type SpiritId } from './progression';
import { PixelBar, XpIcon } from './UiArt';

/**
 * 距離下一次進化：4 格 (每格 = 1 次通關)。練習進度以四分一填。
 * final 美術：每格係一條 9-slice 像素進度條 + 星星 icon；placeholder：圓形 pizza 格。
 * 畀小朋友睇格仔；畀家長睇「再通關 N 次就進化」(冇小數)。
 */
export function EvolutionMeterView({ save, id, compact = false }: { save: SaveData; id: SpiritId; compact?: boolean }) {
  const m = evolutionMeter(save, id);
  const text = m.maxed ? PROGRESS_TEXT.evoMaxed : m.pending ? PROGRESS_TEXT.evoPending : PROGRESS_TEXT.evoToGo(m.clearsToGo);
  const pixel = hasFinalArt();
  return (
    <div className={`evo-meter ${compact ? 'compact' : ''} ${pixel ? 'pixel' : ''}`} aria-label={text}>
      <div className="evo-slots">
        {pixel && <XpIcon size={compact ? 18 : 24} />}
        {m.slots.map((q, i) =>
          pixel ? (
            <PixelBar key={i} pct={q / QUARTERS_PER_CLEAR} />
          ) : (
            <span
              key={i}
              className={`evo-slot ${q >= QUARTERS_PER_CLEAR ? 'full' : ''}`}
              style={{ background: `conic-gradient(#8b5cf6 ${(q / QUARTERS_PER_CLEAR) * 360}deg, #ede9fe 0deg)` }}
            >
              {q >= QUARTERS_PER_CLEAR ? '⭐' : ''}
            </span>
          ),
        )}
      </div>
      <span className="evo-text">{text}</span>
    </div>
  );
}
