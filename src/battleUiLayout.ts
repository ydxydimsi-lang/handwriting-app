/** Approved v2 frame stays a single uniformly fitted layer. All units below are source pixels. */
export const BATTLE_UI_ART = '/game-art/final/battle-ui-v2/';
export const BATTLE_FRAME = { x: 1387, y: 116, width: 1342, height: 1403 } as const;
export function fitBattleWritingPanel(width: number, height: number) {
  const scale = Math.max(0, Math.min(width / BATTLE_FRAME.width, height / BATTLE_FRAME.height));
  return { scale, width: BATTLE_FRAME.width * scale, height: BATTLE_FRAME.height * scale,
    maxGrid: Math.max(1, Math.floor(828 * scale)),
    // Left-hand slot starts beyond the left vine's alpha edge (x1498), not a mirror of the frame.
    gridRightX: (1802 - BATTLE_FRAME.x) * scale, gridLeftX: (1502 - BATTLE_FRAME.x) * scale,
    gridY: (305 - BATTLE_FRAME.y) * scale, gridSlot: 828 * scale,
    cardRightX: (2355 - BATTLE_FRAME.x) * scale, cardLeftX: (1501 - BATTLE_FRAME.x) * scale,
    cardY: (569 - BATTLE_FRAME.y) * scale, cardSlotWidth: 260 * scale,
    cardWidth: (731 / 936) * 298 * scale, cardHeight: 298 * scale,
  };
}
