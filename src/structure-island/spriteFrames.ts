/**
 * t422u DEBUG 1：精靈表切片。
 * 1. 白底（R>245 && G>245 && B>245）轉透明；已透明像素不動。
 * 2. 搵 6 個動作：垂直投影有 6 段就用投影；刀伸入隔籬格令投影黐埋時，用 8 鄰域連通塊（按水平中心排序）。
 * 3. 每格只留最大主角色連通塊；面積 < 主體 15% 嘅孤立碎點清走。
 *    同主體相連、由隔籬格伸入邊界嘅幼條：只清「邊界窄、向內變闊」嘅幼條，唔刪角色自己嘅劍、尾、頭帶。
 * 4. 輸出每格緊湊邊界同腳底中心，畀畫面按可見高度 170px、腳底中心錨點繪製。
 */
export interface SpriteFrame {
  canvas: HTMLCanvasElement;
  /** 緊湊邊界（相對 canvas） */
  bounds: { x: number; y: number; w: number; h: number };
  /** 腳底中心 x（相對 canvas） */
  footX: number;
  /** 腳底 y（相對 canvas，含） */
  footY: number;
}

const cache = new Map<string, SpriteFrame[]>();

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  if (typeof OffscreenCanvas !== 'undefined') {
    // OffscreenCanvas 轉返 HTMLCanvasElement 方便 drawImage；用普通 canvas 亦可離屏
  }
  const c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c;
}

interface Comp {
  id: number;
  area: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function label8(mask: Uint8Array, w: number, h: number): { labels: Int32Array; comps: Comp[] } {
  const labels = new Int32Array(w * h).fill(-1);
  const comps: Comp[] = [];
  const stack: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || labels[i] !== -1) continue;
    const id = comps.length;
    const comp: Comp = { id, area: 0, minX: w, maxX: -1, minY: h, maxY: -1 };
    labels[i] = id;
    stack.push(i);
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % w;
      const y = (p - x) / w;
      comp.area++;
      if (x < comp.minX) comp.minX = x;
      if (x > comp.maxX) comp.maxX = x;
      if (y < comp.minY) comp.minY = y;
      if (y > comp.maxY) comp.maxY = y;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w || (dx === 0 && dy === 0)) continue;
          const q = ny * w + nx;
          if (mask[q] && labels[q] === -1) {
            labels[q] = id;
            stack.push(q);
          }
        }
      }
    }
    comps.push(comp);
  }
  return { labels, comps };
}

export function extractSpriteFrames(img: HTMLImageElement, frameCount = 6): SpriteFrame[] {
  const key = img.src;
  const hit = cache.get(key);
  if (hit) return hit;
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const src = makeCanvas(W, H);
  const sctx = src.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(img, 0, 0);
  const image = sctx.getImageData(0, 0, W, H);
  const d = image.data;
  // 白底圖先挖走近白。透明底（兔仔眼睛、牙、劍上高光）唔好挖，否則身上會穿洞。
  let borderN = 0;
  let borderWhite = 0;
  const seeBorder = (x: number, y: number) => {
    borderN++;
    const i = (y * W + x) * 4;
    if (d[i + 3]! > 0 && d[i]! > 245 && d[i + 1]! > 245 && d[i + 2]! > 245) borderWhite++;
  };
  for (let x = 0; x < W; x++) {
    seeBorder(x, 0);
    seeBorder(x, H - 1);
  }
  for (let y = 1; y < H - 1; y++) {
    seeBorder(0, y);
    seeBorder(W - 1, y);
  }
  if (borderWhite > borderN * 0.35) {
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3]! > 0 && d[i]! > 245 && d[i + 1]! > 245 && d[i + 2]! > 245) d[i + 3] = 0;
    }
  }
  const fg = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) fg[i] = d[i * 4 + 3]! > 20 ? 1 : 0;

  // 2. 垂直投影
  const col = new Int32Array(W);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (fg[y * W + x]) col[x]!++;
  const runs: [number, number][] = [];
  let start = -1;
  for (let x = 0; x <= W; x++) {
    const on = x < W && col[x]! > 0;
    if (on && start < 0) start = x;
    if (!on && start >= 0) {
      if (x - start > 20) runs.push([start, x - 1]);
      start = -1;
    }
  }

  const { labels, comps } = label8(fg, W, H);
  const mains = [...comps].sort((a, b) => b.area - a.area).slice(0, frameCount);
  mains.sort((a, b) => (a.minX + a.maxX) - (b.minX + b.maxX));

  // 每格水平範圍
  const cells: { x0: number; x1: number; main: number }[] = [];
  if (runs.length === frameCount && mains.length === frameCount) {
    runs.forEach(([a, b], i) => cells.push({ x0: a, x1: b, main: mains[i]!.id }));
  } else {
    mains.forEach((m, i) => {
      const prev = mains[i - 1];
      const next = mains[i + 1];
      const x0 = prev ? Math.floor((prev.maxX + m.minX) / 2) + 1 : 0;
      const x1 = next ? Math.floor((m.maxX + next.minX) / 2) : W - 1;
      cells.push({ x0: Math.max(0, Math.min(x0, m.minX)), x1: Math.min(W - 1, Math.max(x1, m.maxX)), main: m.id });
    });
  }

  const keep = new Uint8Array(W * H);
  const frames: SpriteFrame[] = [];
  cells.forEach((cell, ci) => {
    const main = comps[cell.main]!;
    // 3. 格內連通塊
    const cellMask = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      for (let x = cell.x0; x <= cell.x1; x++) {
        const p = y * W + x;
        if (fg[p]) cellMask[p] = 1;
      }
    }
    const local = label8(cellMask, W, H);
    let big = -1;
    local.comps.forEach((c) => {
      if (big < 0 || c.area > local.comps[big]!.area) big = c.id;
    });
    if (big < 0) return;
    const bigArea = local.comps[big]!.area;
    const mine = new Uint8Array(W * H);
    for (let p = 0; p < W * H; p++) {
      if (local.labels[p] === big) mine[p] = 1;
      else if (local.labels[p]! >= 0 && local.comps[local.labels[p]!]!.area >= bigArea * 0.15 && labels[p] === main.id) mine[p] = 1;
    }
    // 相連幼條：由左右邊界向內，逐欄量度主體喺該欄嘅高度；邊界窄而入面闊 → 隔籬伸入
    const lb = local.comps[big]!;
    const stripLimit = Math.max(6, Math.round((lb.maxX - lb.minX) * 0.06));
    for (const side of ['left', 'right'] as const) {
      const heights: number[] = [];
      for (let k = 0; k <= stripLimit + 6; k++) {
        const x = side === 'left' ? lb.minX + k : lb.maxX - k;
        let cnt = 0;
        for (let y = 0; y < H; y++) if (mine[y * W + x]) cnt++;
        heights.push(cnt);
      }
      const inner = Math.max(...heights.slice(stripLimit, stripLimit + 6));
      let cut = 0;
      for (let k = 0; k < stripLimit; k++) {
        if (heights[k]! <= 14 && heights[k]! < inner * 0.2) cut = k + 1;
        else break;
      }
      // 只有成條都窄先算幼條
      if (cut > 0 && heights[0]! <= 14) {
        for (let k = 0; k < cut; k++) {
          const x = side === 'left' ? lb.minX + k : lb.maxX - k;
          for (let y = 0; y < H; y++) mine[y * W + x] = 0;
        }
      }
    }
    // 緊湊邊界
    let minX = W, maxX = -1, minY = H, maxY = -1;
    for (let y = 0; y < H; y++) {
      for (let x = cell.x0; x <= cell.x1; x++) {
        if (!mine[y * W + x]) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (maxX < 0) return;
    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    const c = makeCanvas(w, h);
    const cctx = c.getContext('2d')!;
    const out = cctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y + minY) * W + (x + minX);
        if (!mine[p]) continue;
        keep[p] = 1;
        const si = p * 4;
        const di = (y * w + x) * 4;
        out.data[di] = d[si]!;
        out.data[di + 1] = d[si + 1]!;
        out.data[di + 2] = d[si + 2]!;
        out.data[di + 3] = d[si + 3]!;
      }
    }
    cctx.putImageData(out, 0, 0);
    // 腳底中心：最底 6% 高度內像素嘅水平中心
    const band = Math.max(4, Math.round(h * 0.06));
    let sx = 0, n = 0;
    for (let y = h - band; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (out.data[(y * w + x) * 4 + 3]! > 20) {
          sx += x;
          n++;
        }
      }
    }
    frames.push({
      canvas: c,
      bounds: { x: 0, y: 0, w, h },
      footX: n ? sx / n : w / 2,
      footY: h - 1,
    });
    void ci;
  });
  cache.set(key, frames);
  return frames;
}
