import {
  addDays, addMonths, addWeeks, addYears,
  startOfDay, endOfDay, startOfMonth, endOfMonth,
  startOfWeek, endOfWeek, isBefore, isAfter,
  differenceInDays, differenceInCalendarDays,
  parseISO, format, isValid, isToday, isFuture, isPast,
} from 'date-fns';

export function toISODate(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function today(): string {
  return toISODate(new Date());
}

export function parseDateStr(dateStr: string): Date {
  if (dateStr.includes('T')) return parseISO(dateStr);
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year!, month! - 1, day!);
}

export function addDaysToDate(dateStr: string, days: number): string {
  return toISODate(addDays(parseDateStr(dateStr), days));
}

export function addMonthsToDate(dateStr: string, months: number): string {
  return toISODate(addMonths(parseDateStr(dateStr), months));
}

export function calculateEndDate(startDate: string, durationType: string, durationDays: number): string {
  const start = parseDateStr(startDate);
  switch (durationType) {
    case 'daily': return toISODate(addDays(start, durationDays - 1));
    case 'weekly': return toISODate(addWeeks(start, Math.ceil(durationDays / 7)) );
    case 'monthly': return toISODate(addMonths(start, Math.ceil(durationDays / 30)));
    case 'quarterly': return toISODate(addMonths(start, 3));
    case 'half_yearly': return toISODate(addMonths(start, 6));
    case 'yearly': return toISODate(addYears(start, 1));
    default: return toISODate(addDays(start, durationDays - 1));
  }
}

export function daysRemaining(endDateStr: string): number {
  const end = parseDateStr(endDateStr);
  const now = startOfDay(new Date());
  return differenceInCalendarDays(end, now);
}

export function isExpired(endDateStr: string): boolean {
  return daysRemaining(endDateStr) < 0;
}

export function isExpiringSoon(endDateStr: string, days = 7): boolean {
  const remaining = daysRemaining(endDateStr);
  return remaining >= 0 && remaining <= days;
}

export function isActiveMembership(startDate: string, endDate: string): boolean {
  const now = new Date();
  const start = parseDateStr(startDate);
  const end = parseDateStr(endDate);
  return !isAfter(start, now) && !isBefore(end, startOfDay(now));
}

export function dateRangePresets(): Array<{ label: string; start: string; end: string }> {
  const now = new Date();
  return [
    {
      label: 'Today',
      start: toISODate(startOfDay(now)),
      end: toISODate(endOfDay(now)),
    },
    {
      label: 'This Week',
      start: toISODate(startOfWeek(now, { weekStartsOn: 1 })),
      end: toISODate(endOfWeek(now, { weekStartsOn: 1 })),
    },
    {
      label: 'This Month',
      start: toISODate(startOfMonth(now)),
      end: toISODate(endOfMonth(now)),
    },
    {
      label: 'Last 7 Days',
      start: toISODate(addDays(now, -6)),
      end: toISODate(now),
    },
    {
      label: 'Last 30 Days',
      start: toISODate(addDays(now, -29)),
      end: toISODate(now),
    },
    {
      label: 'Last 3 Months',
      start: toISODate(addMonths(now, -3)),
      end: toISODate(now),
    },
  ];
}

export function getDayOfWeek(dateStr: string): string {
  const date = parseDateStr(dateStr);
  return format(date, 'EEEE').toLowerCase();
}

export function getDatesBetween(startStr: string, endStr: string): string[] {
  const start = parseDateStr(startStr);
  const end = parseDateStr(endStr);
  const dates: string[] = [];
  let current = start;
  while (!isAfter(current, end)) {
    dates.push(toISODate(current));
    current = addDays(current, 1);
  }
  return dates;
}

export function timeToMinutes(timeStr: string): number {
  const [hours, minutes] = timeStr.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export { isToday, isFuture, isPast, differenceInDays };
