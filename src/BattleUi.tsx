import { useLayoutEffect, useRef, useState } from 'react';
import { getCachedSheetImage, warmSheetImage } from './sheetImageCache';
import { TargetGlyph } from './TargetGlyph';
import { BossCrown } from './battleHud';
import { BATTLE_FRAME, BATTLE_UI_ART, fitBattleWritingPanel } from './battleUiLayout';

export function useBattleWritingFit() {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(() => fitBattleWritingPanel(0, 0));
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => {
      const { width, height } = node.getBoundingClientRect();
      const next = fitBattleWritingPanel(width, height);
      setFit(old => Math.abs(old.width - next.width) < .05 && Math.abs(old.height - next.height) < .05 ? old : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { ref, fit };
}

/** viewBox drops ONLY the transparent source margins, not any wood or foliage.
 *  Grid uses a clipped <img> (not SVG <image>) so 下一層 board remount always paints parchment+米字. */
export function BattleLayerArt({ layer, grid = false }: { layer: 'parchment' | 'frame' | 'grid'; grid?: boolean }) {
  if (grid) {
    // Source crop: viewBox 1801 304 830 830 within 2752×1536
    const scale = 2752 / 830;
    const src = `${BATTLE_UI_ART}${layer}-layer.png`;
    // Kick decode into shared cache so boardEpoch remount does not flash white 米字.
    if (typeof window !== 'undefined' && !getCachedSheetImage(src)) void warmSheetImage(src);
    return (
      <span className={`battle-layer-art battle-layer-${layer}`} aria-hidden="true">
        <img
          src={src}
          alt=""
          draggable={false}
          decoding="sync"
          style={{
            position: 'absolute',
            left: `${(-1801 / 830) * 100}%`,
            top: `${(-304 / 830) * 100}%`,
            width: `${scale * 100}%`,
            height: `${(1536 / 830) * 100}%`,
            maxWidth: 'none',
            pointerEvents: 'none',
            userSelect: 'none',
          }}
        />
      </span>
    );
  }
  return <svg className={`battle-layer-art battle-layer-${layer}`} viewBox={`${BATTLE_FRAME.x} ${BATTLE_FRAME.y} ${BATTLE_FRAME.width} ${BATTLE_FRAME.height}`} aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid meet">
    <image href={`${BATTLE_UI_ART}${layer}-layer.png`} x="0" y="0" width="2752" height="1536" />
  </svg>;
}

export function BattleDemoCard({ target, size }: { target: string; size: number }) {
  return <div className="big-target char-plaque battle-demo-card" aria-label={`要抄寫的字：${target}`}>
    <img src={`${BATTLE_UI_ART}card-blank.png`} alt="" draggable={false} />
    <div className="big-target-label">請照此字書寫：</div>
    <div className="battle-demo-glyph"><TargetGlyph target={target} size={size} /></div>
  </div>;
}

/** Actual state is supplied by the existing heart rules; these images contain no names or counts. */
export function BattleStatusCard({ kind, name, max, filled, boss = false }: {
  kind: 'hero' | 'monster'; name: string; max: number; filled: number; boss?: boolean;
}) {
  return <div className={`battle-status-card battle-status-${kind}${boss ? ' is-boss' : ''}`} role="group" aria-label={name}>
    <img className="battle-status-plate" src={`${BATTLE_UI_ART}${kind === 'hero' ? 'hero' : 'foe'}-blank.png`} alt="" draggable={false} />
    <div className="battle-status-name">{boss ? <BossCrown /> : null}<span>{name}</span></div>
    <div className="battle-status-hearts" role="status" aria-label={`生命 ${filled} / ${max}`}>
      {Array.from({ length: max }, (_, i) => <img key={i} className="battle-status-heart" data-filled={i < filled} src={`${BATTLE_UI_ART}heart-${kind === 'hero' ? 'hero' : 'foe'}-${i < filled ? 'full' : 'empty'}.png`} alt="" draggable={false} />)}
    </div>
  </div>;
}
