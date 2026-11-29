export function inr(n: number | string | null | undefined, compact = false): string {
  const v = Number(n ?? 0) || 0;
  const sign = v < 0 ? '−' : '';
  const a = Math.abs(v);
  if (compact && a >= 10000000) return `${sign}₹${(a / 10000000).toFixed(1)}Cr`;
  if (compact && a >= 100000) return `${sign}₹${(a / 100000).toFixed(a >= 1000000 ? 0 : 1)}L`;
  if (compact && a >= 1000) return `${sign}₹${(a / 1000).toFixed(a >= 10000 ? 0 : 1)}k`;
  return `${sign}₹${a.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

export function num(n: number | string | null | undefined): string {
  return (Number(n ?? 0) || 0).toLocaleString('en-IN');
}

function toDate(d: string | Date): Date {
  if (d instanceof Date) return d;
  return new Date(d.length === 10 ? `${d}T00:00:00` : d);
}

export function fmtDate(d?: string | Date | null, withYear = false): string {
  if (!d) return '—';
  const date = toDate(d);
  if (Number.isNaN(date.getTime())) return String(d);
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
}

/** "06:00:00" -> "6:00 AM" */
export function fmtTime(t?: string | null): string {
  if (!t) return '—';
  const [h, m] = t.slice(0, 5).split(':').map(Number);
  if (h === undefined || Number.isNaN(h)) return t;
  return `${((h + 11) % 12) + 1}:${String(m ?? 0).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

/** Timestamp -> "9:41 AM" */
export function fmtClock(ts?: string | null): string {
  if (!ts) return '—';
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return fmtTime(ts);
  return date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

export function fmtDateTime(ts?: string | null): string {
  if (!ts) return '—';
  return `${fmtDate(ts, true)} · ${fmtClock(ts)}`;
}

export function relTime(ts?: string | null): string {
  if (!ts) return '';
  const diff = Date.now() - new Date(ts).getTime();
  if (Number.isNaN(diff)) return '';
  const min = Math.round(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d ago`;
  return fmtDate(ts);
}

export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayISO = () => isoDate(new Date());
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export function addDays(iso: string, days: number): string {
  const d = toDate(iso);
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

export function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export function initials(name?: string | null): string {
  return (name ?? '?').split(/\s+/).filter(Boolean).map((p) => p[0]).join('').slice(0, 2).toUpperCase() || '?';
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong';
}

export function titleCase(s?: string | null): string {
  if (!s) return '';
  return s.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
