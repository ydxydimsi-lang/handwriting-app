import type { SaveData } from '../../progression';
import { StructureDojo } from '../../structure-island';
import { otConfig, type BankCharacter } from './cutZones';

export type StructureDojoPluginProps = {
  save: SaveData;
  onBackToMap: () => void;
  character?: BankCharacter['char'];
  otConfig?: typeof otConfig;
  onHitMonster?: () => void;
  onPlayerHurt?: () => void;
  onStageClear?: () => void;
};

/** 結構島插件。關卡流程仍由道場負責，外層只收戰鬥回呼。 */
export function StructureDojoPlugin({
  save,
  onBackToMap,
  character,
  otConfig: grading = otConfig,
  onHitMonster,
  onPlayerHurt,
  onStageClear,
}: StructureDojoPluginProps) {
  return (
    <div className="structure-dojo-plugin" data-focus-char={character ?? ''} style={{ display: 'contents' }}>
      <StructureDojo
        save={save}
        onBackToMap={onBackToMap}
        slashTolerance={grading.slashTolerance}
        onHitMonster={onHitMonster}
        onPlayerHurt={onPlayerHurt}
        onStageClear={onStageClear}
      />
    </div>
  );
}
