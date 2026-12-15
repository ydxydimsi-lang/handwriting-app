import { useState } from 'react';
import { GameImage } from './GameImage';
import { spiritArtKey } from './gameAssets';
import { PROGRESS_TEXT } from './feedback';
import { SPIRITS, SPIRIT_IDS, type SpiritId } from './progression';

/** 開局三選一：水水獺 / 雷雷雀 / 葉葉兔 (先撳揀，再撳確認，避免誤觸) */
export function StarterSelect({ onChoose }: { onChoose: (id: SpiritId) => void }) {
  const [picked, setPicked] = useState<SpiritId | null>(null);
  return (
    <section className="starter-select">
      <h2 className="section-title">{PROGRESS_TEXT.pickStarter}</h2>
      <div className="starter-grid">
        {SPIRIT_IDS.map((id) => {
          const s = SPIRITS[id];
          return (
            <button key={id} className={`starter-card el-${id} ${picked === id ? 'picked' : ''}`} onClick={() => setPicked(id)} aria-pressed={picked === id}>
              <GameImage artKey={spiritArtKey(id, 1)} size={120} alt={s.names[0]} />
              <span className="starter-name">{s.names[0]}</span>
              <span className="starter-el">{s.element}系精靈</span>
              <span className="starter-evo" aria-label="進化">
                <GameImage artKey={spiritArtKey(id, 2)} size={38} alt={s.names[1]} />
                <span>➜</span>
                <GameImage artKey={spiritArtKey(id, 3)} size={44} alt={s.names[2]} />
              </span>
            </button>
          );
        })}
      </div>
      <button className="btn green big" disabled={!picked} onClick={() => picked && onChoose(picked)}>
        {picked ? `確認選擇${SPIRITS[picked].names[0]}` : '請選一隻精靈'}
      </button>
    </section>
  );
}
