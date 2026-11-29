// Libraries in this deployment run on Indian Standard Time (UTC+05:30, no DST).
const IST_OFFSET_MIN = 330;
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function istNow(date = new Date()) {
  const d = new Date(date.getTime() + IST_OFFSET_MIN * 60000);
  const iso = d.toISOString();
  return {
    date: iso.slice(0, 10),
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
    weekday: DAYS[d.getUTCDay()]!,
  };
}

export function weekdayOf(isoDate: string) {
  return DAYS[new Date(`${isoDate}T00:00:00Z`).getUTCDay()]!;
}

export function addDays(isoDate: string, days: number) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function toMinutes(t: string | null | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(t ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export const fmtTime = (mins: number) => `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

/**
 * operating_hours JSON accepts either a flat `{ open, close, closed_days? }` or per-day
 * `{ monday: { open, close } | null, ... }`. Returns null when closed that day.
 */
export function hoursFor(operatingHours: any, weekday: string): { open: number; close: number } | null {
  const oh = operatingHours ?? {};
  if (Array.isArray(oh.closed_days) && oh.closed_days.map((d: string) => d.toLowerCase()).includes(weekday)) return null;
  const day = weekday in oh ? oh[weekday] : oh;
  if (day === null || day?.closed) return null;
  const open = toMinutes(day?.open);
  const close = toMinutes(day?.close);
  if (open === null || close === null) return null;
  return { open, close };
}

export function isOpenAt(hours: { open: number; close: number } | null, minutes: number) {
  if (!hours) return false;
  return hours.close > hours.open
    ? minutes >= hours.open && minutes < hours.close
    : minutes >= hours.open || minutes < hours.close; // crosses midnight
}
