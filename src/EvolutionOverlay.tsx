import { GameImage } from './GameImage';
import { spiritArtKey } from './gameAssets';
import { PROGRESS_TEXT } from './feedback';
import { SPIRITS, type EvolutionStage, type SpiritId } from './progression';

export function EvolutionOverlay({ id, from, stage, onClose }: { id: SpiritId; from: EvolutionStage; stage: EvolutionStage; onClose: () => void }) {
  const names = SPIRITS[id].names;
  return (
    <div className="overlay evolve-delay" role="dialog" aria-modal="true" aria-label="進化">
      <div className="evolve-card">
        <div className="evolve-title">{PROGRESS_TEXT.evolveTitle}</div>
        <div className="evolve-row">
          <GameImage artKey={spiritArtKey(id, from)} size={110} alt={names[from - 1]} className="evolve-from" />
          <span className="evolve-arrow">➜</span>
          <GameImage artKey={spiritArtKey(id, stage)} size={200} alt={names[stage - 1]} className="evolve-to" />
        </div>
        <div className="evolve-body">{PROGRESS_TEXT.evolveBody(names[from - 1], names[stage - 1])}</div>
        <button className="btn green big" onClick={onClose}>太棒了！</button>
      </div>
    </div>
  );
}
