// 本機音效／BGM（playtest）：合成 mp3 於 public/audio；靜音偏好存 localStorage。
// 唔綁 SAVE_VERSION。prefers-reduced-motion → 唔自動播 BGM（SFX 仍跟靜音掣）。
export const AUDIO_MUTE_KEY = 'hw-audio-muted';

export type BgmId = 'menu' | 'battle';
export type SfxId = 'hit' | 'write-good';

const BGM_SRC: Record<BgmId, string> = {
  menu: '/audio/bgm-menu.mp3',
  battle: '/audio/bgm-battle.mp3',
};

const SFX_SRC: Record<SfxId, string> = {
  hit: '/audio/sfx-hit.mp3',
  'write-good': '/audio/sfx-write-good.mp3',
};

function store(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function isAudioMuted(): boolean {
  const s = store();
  if (!s) return false;
  return s.getItem(AUDIO_MUTE_KEY) === '1';
}

export function setAudioMuted(muted: boolean): void {
  const s = store();
  if (!s) return;
  if (muted) s.setItem(AUDIO_MUTE_KEY, '1');
  else s.removeItem(AUDIO_MUTE_KEY);
  if (muted) stopBgm();
}

export function toggleAudioMuted(): boolean {
  const next = !isAudioMuted();
  setAudioMuted(next);
  return next;
}

function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

let bgmEl: HTMLAudioElement | null = null;
let bgmId: BgmId | null = null;
const sfxPool = new Map<SfxId, HTMLAudioElement>();

function ensureBgm(): HTMLAudioElement {
  if (!bgmEl) {
    bgmEl = new Audio();
    bgmEl.loop = true;
    bgmEl.preload = 'auto';
    bgmEl.volume = 0.35;
  }
  return bgmEl;
}

function ensureSfx(id: SfxId): HTMLAudioElement {
  let el = sfxPool.get(id);
  if (!el) {
    el = new Audio(SFX_SRC[id]);
    el.preload = 'auto';
    el.volume = id === 'hit' ? 0.55 : 0.5;
    sfxPool.set(id, el);
  }
  return el;
}

/** 切換／停止 BGM。靜音或 reduced-motion 時唔播。需使用者手勢後瀏覽器先准播。 */
export function setBgm(id: BgmId | null): void {
  if (id === null) {
    stopBgm();
    return;
  }
  if (isAudioMuted() || prefersReducedMotion()) {
    bgmId = id;
    stopBgm(false);
    return;
  }
  const el = ensureBgm();
  el.loop = true; // menu／battle 必須循環；每次 set 再申明，避免換 src 後個別瀏覽器掉 loop
  if (bgmId === id && !el.paused) return;
  bgmId = id;
  el.src = BGM_SRC[id];
  el.loop = true;
  void el.play().catch(() => {
    /* 未有手勢／自動播放被拒：等下次互動 */
  });
}

function stopBgm(clearId = true): void {
  if (clearId) bgmId = null;
  if (!bgmEl) return;
  bgmEl.pause();
  try {
    bgmEl.currentTime = 0;
  } catch {
    /* ignore */
  }
}

/** 靜音解除後，若有記住嘅 BGM 就恢復 */
export function resumeBgmIfAny(): void {
  if (bgmId) setBgm(bgmId);
}

export function playSfx(id: SfxId): void {
  if (isAudioMuted()) return;
  try {
    const el = ensureSfx(id);
    el.currentTime = 0;
    void el.play().catch(() => {});
  } catch {
    /* ignore */
  }
}

/** 依畫面揀 BGM：選關／個人／圖鑑／商店 → menu；戰鬥 → battle；練習 → menu（輕鬆） */
export function bgmForScreen(screen: string): BgmId | null {
  if (screen === 'battle') return 'battle';
  if (screen === 'login' || screen === 'starter') return null;
  return 'menu';
}
