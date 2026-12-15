import { SpiritAvatar } from './SpiritAvatar';
import { EvolutionMeterView } from './EvolutionMeter';
import { hasFinalArt } from './gameAssets';
import { CoinIcon } from './UiArt';
import { displayStage, stageName, type SaveData } from './progression';

/** 頂部：出戰精靈 + 進化格仔 + 金幣 (唔顯示分數 / 小數) */
export function StatusBar({ save, infiniteCoins = false }: { save: SaveData; infiniteCoins?: boolean }) {
  if (!save.active) return null;
  const stage = displayStage(save, save.active);
  return (
    <div className="status-bar">
      <SpiritAvatar id={save.active} stage={stage} size={52} equipped={save.equipped} />
      <div className="status-main">
        <div className="status-name">{stageName(save.active, stage)}</div>
        <EvolutionMeterView save={save} id={save.active} compact />
      </div>
      <div className="coins" aria-label={infiniteCoins ? '無限金幣' : '金幣'}>
        {hasFinalArt() ? <CoinIcon size={22} /> : '🪙'} {infiniteCoins ? '∞' : save.coins}
      </div>
    </div>
  );
}
