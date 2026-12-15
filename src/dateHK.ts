/** Asia/Hong_Kong 日界輔助（每日任務／印章用） */
const HK_TZ = 'Asia/Hong_Kong';

/** 回傳 YYYY-MM-DD（香港時區） */
export function dateHK(now: Date = new Date()): string {
  // en-CA → YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: HK_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** 香港本地日時分字串（大人圖鑑用） */
export function dateTimeHK(now: Date = new Date()): string {
  const d = dateHK(now);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: HK_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const hh = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${d} ${hh}:${mm}`;
}
