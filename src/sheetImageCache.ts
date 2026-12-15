/** Shared decoded sheet images so battle remounts / attack swaps paint without an empty frame. */

const cache = new Map<string, HTMLImageElement>();
const inflight = new Map<string, Promise<HTMLImageElement>>();

export function getCachedSheetImage(src: string): HTMLImageElement | null {
  const img = cache.get(src);
  if (img && img.complete && img.naturalWidth > 0) return img;
  return null;
}

/** Warm (or reuse) a sheet; resolves after decode so drawImage can run synchronously. */
export function warmSheetImage(src: string): Promise<HTMLImageElement> {
  const hit = getCachedSheetImage(src);
  if (hit) return Promise.resolve(hit);
  const pending = inflight.get(src);
  if (pending) return pending;

  const work = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = cache.get(src) ?? new Image();
    cache.set(src, img);
    const finish = () => {
      inflight.delete(src);
      if (img.naturalWidth > 0) resolve(img);
      else reject(new Error(`sheet failed: ${src}`));
    };
    img.onload = () => {
      // Prefer decode() so pixels are GPU-ready before first canvas paint.
      if (typeof img.decode === 'function') {
        img.decode().then(finish, finish);
      } else {
        finish();
      }
    };
    img.onerror = () => {
      inflight.delete(src);
      reject(new Error(`sheet error: ${src}`));
    };
    if (!img.src) img.src = src;
    else if (img.complete && img.naturalWidth > 0) {
      if (typeof img.decode === 'function') {
        img.decode().then(finish, finish);
      } else {
        finish();
      }
    }
  });
  inflight.set(src, work);
  return work;
}
