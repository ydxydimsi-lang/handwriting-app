/** Locked entry-screen-v1f layout. Units are native 1280×720 pixels unless noted. */
export const ENTRY_ART = '/game-art/work/entry-screen-v1f/';
export const ENTRY_SIZE = { width: 1280, height: 720 } as const;
export const ENTRY_TITLE = '小手寫字大冒險';
export const ENTRY_WELCOME = '選擇身分，開始冒險';
export const SPLASH_ART = `${ENTRY_ART}composites/splash-1280x720.png`;
export const LOGIN_ART = `${ENTRY_ART}composites/login-choice-1280x720.png`;
export const SPLASH_SHA256 = 'de107271b1155c7121bbafa5efb427876dab62209967fbf0411f69647ad9c61e';
export const LOGIN_SHA256 = '453a0aefba69a73a6e10b654365ccb9d78da0ac920327b86d98f77534ce26cb1';

/** Official display rectangle (inclusive ends 314–576 × 336–603). */
export const STUDENT_CARD_DISPLAY = { x: 314, y: 336, width: 263, height: 268 } as const;
/** Opaque ink of the fitted student card; right/bottom are exclusive. */
export const STUDENT_CARD_INK = { x: 315, y: 337, x2: 576, y2: 603 } as const;
export const PARENT_CARD_DISPLAY = { x: 698, y: 336, width: 267, height: 268 } as const;
export const PARENT_CARD_INK = { x: 699, y: 337, x2: 964, y2: 603 } as const;
export const LABEL_STUDENT = { x: 388, y: 610 } as const;
export const LABEL_PARENT = { x: 774, y: 610 } as const;

export const SPLASH_HOLD_MS = 1800;

export function fitEntryStage(viewWidth: number, viewHeight: number) {
  const scale = Math.max(0, Math.min(viewWidth / ENTRY_SIZE.width, viewHeight / ENTRY_SIZE.height));
  return {
    scale,
    width: ENTRY_SIZE.width * scale,
    height: ENTRY_SIZE.height * scale,
  };
}

export function entryHitStyle(rect: { x: number; y: number; width: number; height: number }) {
  return { left: rect.x, top: rect.y, width: rect.width, height: rect.height };
}
