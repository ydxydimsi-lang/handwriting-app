import { useEffect, useState, type CSSProperties } from 'react';
import type { SpiritId } from '../progression';
import {
  LAYER,
  PARTNER_BUNNY_LEAVES,
  PARTNER_BUTTON,
  PARTNER_CARDS,
  PARTNER_CARD_ORDER,
  PARTNER_FRAME,
  PARTNER_LABEL_CONFIRM,
  PARTNER_LABEL_PLEASE,
  PARTNER_NAME_LAYERS,
  PARTNER_NAMES,
  PARTNER_PORTRAITS,
  PARTNER_RING_OFFSET,
  PARTNER_TITLE,
  PARTNER_TITLE_POS,
  confirmLabel,
  fitPartnerStage,
  partnerHitStyle,
  type PartnerId,
} from './partnerSelect';

function layerStyle(rect: { x: number; y: number; width?: number; height?: number }): CSSProperties {
  return {
    left: rect.x,
    top: rect.y,
    ...(rect.width != null ? { width: rect.width } : {}),
    ...(rect.height != null ? { height: rect.height } : {}),
  };
}

export function PartnerSelect({ onChoose }: { onChoose: (id: SpiritId) => void }) {
  const [picked, setPicked] = useState<PartnerId | null>(null);
  const [stage, setStage] = useState(() =>
    typeof window === 'undefined' ? fitPartnerStage(1280, 720) : fitPartnerStage(window.innerWidth, window.innerHeight),
  );

  useEffect(() => {
    const sync = () => setStage(fitPartnerStage(window.innerWidth, window.innerHeight));
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  return (
    <div className="partner-select-root" role="dialog" aria-modal="true" aria-label={PARTNER_TITLE}>
      <div className="partner-select-stage" style={{ transform: `scale(${stage.scale})` }}>
        <img className="partner-layer" src={LAYER.dim} alt="" width={1280} height={720} draggable={false} style={layerStyle({ x: 0, y: 0, width: 1280, height: 720 })} />
        <img className="partner-layer" src={LAYER.frame} alt="" width={1120} height={661} draggable={false} style={layerStyle(PARTNER_FRAME)} />
        <img className="partner-layer" src={LAYER.title} alt="" draggable={false} style={layerStyle(PARTNER_TITLE_POS)} />
        {picked ? (
          <img
            className="partner-layer"
            src={LAYER.ring}
            alt=""
            draggable={false}
            style={layerStyle({
              x: PARTNER_CARDS[picked].x + PARTNER_RING_OFFSET.x,
              y: PARTNER_CARDS[picked].y + PARTNER_RING_OFFSET.y,
            })}
          />
        ) : null}
        {PARTNER_CARD_ORDER.map((id) => (
          <img key={`card-${id}`} className="partner-layer" src={LAYER.card(id)} alt="" width={247} height={296} draggable={false} style={layerStyle(PARTNER_CARDS[id])} />
        ))}
        {PARTNER_CARD_ORDER.map((id) => (
          <img key={`portrait-${id}`} className="partner-layer" src={LAYER.portrait(id)} alt="" draggable={false} style={layerStyle(PARTNER_PORTRAITS[id])} />
        ))}
        <img className="partner-layer" src={LAYER.leaves} alt="" width={160} height={159} draggable={false} style={layerStyle(PARTNER_BUNNY_LEAVES)} />
        {PARTNER_CARD_ORDER.map((id) => (
          <img key={`name-${id}`} className="partner-layer" src={LAYER.name(id)} alt="" draggable={false} style={layerStyle(PARTNER_NAME_LAYERS[id])} />
        ))}
        <img
          className="partner-layer"
          src={picked ? LAYER.buttonOn : LAYER.buttonOff}
          alt=""
          width={400}
          height={75}
          draggable={false}
          style={layerStyle(PARTNER_BUTTON)}
        />
        {picked ? (
          <img className="partner-layer" src={LAYER.labelConfirm(picked)} alt="" draggable={false} style={layerStyle(PARTNER_LABEL_CONFIRM)} />
        ) : (
          <img className="partner-layer" src={LAYER.labelPlease} alt="" draggable={false} style={layerStyle(PARTNER_LABEL_PLEASE)} />
        )}
        <h1 className="visually-hidden">{PARTNER_TITLE}</h1>
        {PARTNER_CARD_ORDER.map((id) => (
          <button
            key={`hit-${id}`}
            type="button"
            className="partner-hit"
            style={partnerHitStyle(PARTNER_CARDS[id])}
            aria-label={PARTNER_NAMES[id]}
            aria-pressed={picked === id}
            onClick={() => setPicked(id)}
          />
        ))}
        <button
          type="button"
          className="partner-hit partner-confirm"
          style={partnerHitStyle(PARTNER_BUTTON)}
          aria-label={confirmLabel(picked)}
          disabled={!picked}
          onClick={() => picked && onChoose(picked)}
        />
      </div>
    </div>
  );
}
