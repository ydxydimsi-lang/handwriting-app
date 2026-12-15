import { fitEntryStage, entryHitStyle } from './entryScreen';
import type { SpiritId } from '../progression';

/** Locked partner-select-v1b layout. Units are native 1280×720 pixels. */
export const PARTNER_ART = '/game-art/work/partner-select-v1b/';
export const PARTNER_TITLE = '請選擇你的冒險伙伴';
/** Left-to-right official order; not SPIRIT_IDS (otter, bird, bunny). */
export const PARTNER_CARD_ORDER = ['otter', 'bunny', 'bird'] as const;
export type PartnerId = (typeof PARTNER_CARD_ORDER)[number];

export const PARTNER_NAMES: Record<PartnerId, string> = {
  otter: '水水獺',
  bunny: '葉葉兔',
  bird: '雷雷雀',
};

export const PARTNER_CARDS: Record<PartnerId, { x: number; y: number; width: number; height: number }> = {
  otter: { x: 241, y: 203, width: 247, height: 296 },
  bunny: { x: 516, y: 203, width: 247, height: 296 },
  bird: { x: 791, y: 203, width: 247, height: 296 },
};
export const PARTNER_PORTRAITS: Record<PartnerId, { x: number; y: number; width: number; height: number }> = {
  otter: { x: 289, y: 264, width: 152, height: 158 },
  bunny: { x: 579, y: 264, width: 122, height: 158 },
  bird: { x: 844, y: 264, width: 141, height: 158 },
};
export const PARTNER_NAME_LAYERS: Record<PartnerId, { x: number; y: number; width: number; height: number }> = {
  otter: { x: 307, y: 433, width: 116, height: 50 },
  bunny: { x: 582, y: 433, width: 116, height: 50 },
  bird: { x: 857, y: 432, width: 116, height: 50 },
};
export const PARTNER_FRAME = { x: 80, y: 30, width: 1120, height: 661 } as const;
export const PARTNER_TITLE_POS = { x: 333, y: 114 } as const;
export const PARTNER_BUTTON = { x: 440, y: 511, width: 400, height: 75 } as const;
export const PARTNER_LABEL_PLEASE = { x: 576, y: 521 } as const;
export const PARTNER_LABEL_CONFIRM = { x: 502, y: 521 } as const;
export const PARTNER_RING_OFFSET = { x: -9, y: -9 } as const;
export const PARTNER_BUNNY_LEAVES = { x: 554, y: 247, width: 160, height: 159 } as const;

export const LAYER = {
  dim: `${PARTNER_ART}layers/dim/dim-veil.png`,
  frame: `${PARTNER_ART}layers/frame/popup-frame.png`,
  title: `${PARTNER_ART}layers/title/title-glyphs.png`,
  ring: `${PARTNER_ART}layers/glow/card-selected-ring.png`,
  leaves: `${PARTNER_ART}layers/fx/bunny-leaves.png`,
  buttonOff: `${PARTNER_ART}layers/button/button-disabled.png`,
  buttonOn: `${PARTNER_ART}layers/button/button-enabled.png`,
  labelPlease: `${PARTNER_ART}layers/button/label-please-choose.png`,
  card: (id: PartnerId) => `${PARTNER_ART}layers/cards/card-${id}.png`,
  portrait: (id: PartnerId) => `${PARTNER_ART}layers/portraits/${id}.png`,
  name: (id: PartnerId) => `${PARTNER_ART}layers/names/name-${id}.png`,
  labelConfirm: (id: PartnerId) => `${PARTNER_ART}layers/button/label-confirm-${id}.png`,
};

export const confirmLabel = (id: PartnerId | null) => (id ? `確定選擇${PARTNER_NAMES[id]}` : '請選擇');

export const fitPartnerStage = fitEntryStage;
export const partnerHitStyle = entryHitStyle;

export function isPartnerId(id: SpiritId | null): id is PartnerId {
  return id === 'otter' || id === 'bunny' || id === 'bird';
}
