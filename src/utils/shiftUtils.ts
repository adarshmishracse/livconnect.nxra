import type { ShiftDay, ShiftTemplate } from '../types/shift.types';
import { timeToMinutes, getDayOfWeek } from './dateUtils';

export function isShiftActive(shift: ShiftTemplate, dateStr: string): boolean {
  if (!shift.is_active) return false;
  const dayOfWeek = getDayOfWeek(dateStr) as ShiftDay;
  return shift.applicable_days.includes(dayOfWeek);
}

export function getShiftDuration(startTime: string, endTime: string, isOvernight: boolean): number {
  const startMins = timeToMinutes(startTime);
  const endMins = timeToMinutes(endTime);
  if (isOvernight || endMins <= startMins) {
    return 24 * 60 - startMins + endMins;
  }
  return endMins - startMins;
}

export function doShiftsOverlap(
  shift1Start: string,
  shift1End: string,
  shift1Overnight: boolean,
  shift2Start: string,
  shift2End: string,
  shift2Overnight: boolean,
): boolean {
  let s1Start = timeToMinutes(shift1Start);
  let s1End = timeToMinutes(shift1End);
  let s2Start = timeToMinutes(shift2Start);
  let s2End = timeToMinutes(shift2End);

  if (shift1Overnight) s1End += 24 * 60;
  if (shift2Overnight) s2End += 24 * 60;

  return s1Start < s2End && s1End > s2Start;
}

export function getShiftsForDay(shifts: ShiftTemplate[], dayOfWeek: ShiftDay): ShiftTemplate[] {
  return shifts
    .filter((s) => s.is_active && s.applicable_days.includes(dayOfWeek))
    .sort((a, b) => a.display_order - b.display_order || timeToMinutes(a.start_time) - timeToMinutes(b.start_time));
}

export function getActiveShiftForNow(shifts: ShiftTemplate[]): ShiftTemplate | null {
  const now = new Date();
  const dayOfWeek = now.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase() as ShiftDay;
  const currentMins = now.getHours() * 60 + now.getMinutes();

  const todayShifts = getShiftsForDay(shifts, dayOfWeek);

  for (const shift of todayShifts) {
    const startMins = timeToMinutes(shift.start_time);
    const endMins = timeToMinutes(shift.end_time);

    if (shift.is_overnight) {
      if (currentMins >= startMins || currentMins < endMins) return shift;
    } else {
      if (currentMins >= startMins && currentMins < endMins) return shift;
    }
  }
  return null;
}

export function getNextShift(shifts: ShiftTemplate[]): ShiftTemplate | null {
  const now = new Date();
  const dayOfWeek = now.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase() as ShiftDay;
  const currentMins = now.getHours() * 60 + now.getMinutes();

  const todayShifts = getShiftsForDay(shifts, dayOfWeek);

  for (const shift of todayShifts) {
    const startMins = timeToMinutes(shift.start_time);
    if (startMins > currentMins) return shift;
  }
  return null;
}

export function sortShiftsByTime(shifts: ShiftTemplate[]): ShiftTemplate[] {
  return [...shifts].sort((a, b) => {
    const orderDiff = a.display_order - b.display_order;
    if (orderDiff !== 0) return orderDiff;
    return timeToMinutes(a.start_time) - timeToMinutes(b.start_time);
  });
}

// --- Test-compatible named aliases ---

/** Returns true if end is before start (crosses midnight). */
export function isOvernightShift(startTime: string, endTime: string): boolean {
  const startMins = timeToMinutes(startTime);
  const endMins = timeToMinutes(endTime);
  return endMins < startMins;
}

/** Duration in minutes, handling overnight shifts. */
export function getShiftDurationMinutes(startTime: string, endTime: string): number {
  const isOvernight = isOvernightShift(startTime, endTime);
  return getShiftDuration(startTime, endTime, isOvernight);
}

/**
 * Returns true if two shifts share any time.
 * Adjacent shifts (one ends when the other starts) are NOT overlapping.
 */
export function shiftsOverlap(
  s1Start: string,
  s1End: string,
  s2Start: string,
  s2End: string,
): boolean {
  return doShiftsOverlap(
    s1Start, s1End, isOvernightShift(s1Start, s1End),
    s2Start, s2End, isOvernightShift(s2Start, s2End),
  );
}

/** Format a HH:mm or HH:mm:ss string as "h:mm AM/PM". */
export function formatShiftTime(timeStr: string): string {
  const parts = timeStr.split(':');
  const hours = parseInt(parts[0] ?? '0', 10);
  const minutes = parts[1] ?? '00';
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  return `${displayHours}:${minutes} ${ampm}`;
}

export function getOccupancyColor(percentage: number): string {
  if (percentage >= 90) return '#ef4444';
  if (percentage >= 70) return '#f59e0b';
  if (percentage >= 50) return '#3b82f6';
  return '#22c55e';
}

export function formatShiftDays(days: ShiftDay[]): string {
  const ALL_DAYS: ShiftDay[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  if (days.length === 7) return 'All Days';
  if (days.length === 5 && !days.includes('saturday') && !days.includes('sunday')) return 'Weekdays';
  if (days.length === 2 && days.includes('saturday') && days.includes('sunday')) return 'Weekends';

  const SHORT_DAYS: Record<ShiftDay, string> = {
    monday: 'Mon', tuesday: 'Tue', wednesday: 'Wed',
    thursday: 'Thu', friday: 'Fri', saturday: 'Sat', sunday: 'Sun',
  };
  return days.map((d) => SHORT_DAYS[d]).join(', ');
}

export function validateShiftTimes(
  startTime: string,
  endTime: string,
): { valid: boolean; isOvernight: boolean; error?: string } {
  const startMins = timeToMinutes(startTime);
  const endMins = timeToMinutes(endTime);

  if (startMins === endMins) {
    return { valid: false, isOvernight: false, error: 'Start and end times cannot be the same' };
  }

  const isOvernight = endMins < startMins;
  const duration = isOvernight ? 24 * 60 - startMins + endMins : endMins - startMins;

  if (duration < 30) {
    return { valid: false, isOvernight, error: 'Shift must be at least 30 minutes' };
  }
  if (duration > 23 * 60) {
    return { valid: false, isOvernight, error: 'Shift cannot exceed 23 hours' };
  }

  return { valid: true, isOvernight };
}
