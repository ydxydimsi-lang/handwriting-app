/** Web Fullscreen API helpers（含 webkit 前綴；唔支援時回 false） */

export function getFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

export function isFullscreenActive(): boolean {
  return getFullscreenElement() != null;
}

export function canUseFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as HTMLElement & {
    requestFullscreen?: () => Promise<void>;
    webkitRequestFullscreen?: () => void;
  };
  return typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function';
}

/** 進入／離開全螢幕；目標預設 documentElement（整個網頁／PWA 殼） */
export async function toggleFullscreen(root?: HTMLElement | null): Promise<boolean> {
  if (!canUseFullscreen()) return false;
  const target = root ?? document.documentElement;
  try {
    if (isFullscreenActive()) {
      const doc = document as Document & { webkitExitFullscreen?: () => void };
      if (typeof document.exitFullscreen === 'function') await document.exitFullscreen();
      else if (typeof doc.webkitExitFullscreen === 'function') doc.webkitExitFullscreen();
      return false;
    }
    const el = target as HTMLElement & {
      requestFullscreen?: () => Promise<void>;
      webkitRequestFullscreen?: () => void;
    };
    if (typeof el.requestFullscreen === 'function') await el.requestFullscreen();
    else if (typeof el.webkitRequestFullscreen === 'function') el.webkitRequestFullscreen();
    return true;
  } catch {
    return isFullscreenActive();
  }
}

export function subscribeFullscreenChange(cb: () => void): () => void {
  if (typeof document === 'undefined') return () => {};
  document.addEventListener('fullscreenchange', cb);
  document.addEventListener('webkitfullscreenchange', cb);
  return () => {
    document.removeEventListener('fullscreenchange', cb);
    document.removeEventListener('webkitfullscreenchange', cb);
  };
}
