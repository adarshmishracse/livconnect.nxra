import {
  isOvernightShift,
  getShiftDurationMinutes,
  shiftsOverlap,
  formatShiftTime,
  getShiftDuration,
  validateShiftTimes,
  formatShiftDays,
} from '../utils/shiftUtils';

describe('shiftUtils', () => {
  describe('isOvernightShift', () => {
    it('returns false for daytime shift', () => {
      expect(isOvernightShift('08:00', '20:00')).toBe(false);
    });
    it('returns true for overnight shift', () => {
      expect(isOvernightShift('22:00', '06:00')).toBe(true);
    });
    it('returns false for morning to noon', () => {
      expect(isOvernightShift('06:00', '12:00')).toBe(false);
    });
    it('returns true for late night to morning', () => {
      expect(isOvernightShift('23:00', '05:00')).toBe(true);
    });
  });

  describe('getShiftDurationMinutes', () => {
    it('calculates 4-hour day shift', () => {
      expect(getShiftDurationMinutes('08:00', '12:00')).toBe(240);
    });
    it('calculates 8-hour overnight shift (22:00-06:00)', () => {
      expect(getShiftDurationMinutes('22:00', '06:00')).toBe(480);
    });
    it('calculates 12-hour day shift', () => {
      expect(getShiftDurationMinutes('08:00', '20:00')).toBe(720);
    });
    it('calculates 3-hour evening shift', () => {
      expect(getShiftDurationMinutes('18:00', '21:00')).toBe(180);
    });
  });

  describe('shiftsOverlap', () => {
    it('detects overlapping shifts', () => {
      expect(shiftsOverlap('08:00', '12:00', '10:00', '14:00')).toBe(true);
    });
    it('detects adjacent shifts as non-overlapping', () => {
      expect(shiftsOverlap('08:00', '12:00', '12:00', '16:00')).toBe(false);
    });
    it('detects contained shift overlap', () => {
      expect(shiftsOverlap('08:00', '20:00', '10:00', '14:00')).toBe(true);
    });
    it('detects non-overlapping shifts (no gap)', () => {
      expect(shiftsOverlap('06:00', '10:00', '14:00', '18:00')).toBe(false);
    });
    it('detects four-shift library — no overlap', () => {
      const shifts = [
        ['06:00', '10:00'],
        ['10:00', '14:00'],
        ['14:00', '18:00'],
        ['18:00', '22:00'],
      ] as const;
      for (let i = 0; i < shifts.length; i++) {
        for (let j = i + 1; j < shifts.length; j++) {
          expect(
            shiftsOverlap(shifts[i]![0], shifts[i]![1], shifts[j]![0], shifts[j]![1])
          ).toBe(false);
        }
      }
    });
  });

  describe('formatShiftTime', () => {
    it('formats 08:00 as 8:00 AM', () => {
      expect(formatShiftTime('08:00')).toBe('8:00 AM');
    });
    it('formats 20:00 as 8:00 PM', () => {
      expect(formatShiftTime('20:00')).toBe('8:00 PM');
    });
    it('formats 00:00 as 12:00 AM', () => {
      expect(formatShiftTime('00:00')).toBe('12:00 AM');
    });
    it('formats 12:00 as 12:00 PM', () => {
      expect(formatShiftTime('12:00')).toBe('12:00 PM');
    });
  });

  describe('validateShiftTimes', () => {
    it('accepts valid day shift', () => {
      const result = validateShiftTimes('08:00', '20:00');
      expect(result.valid).toBe(true);
      expect(result.isOvernight).toBe(false);
    });
    it('accepts overnight shift', () => {
      const result = validateShiftTimes('22:00', '06:00');
      expect(result.valid).toBe(true);
      expect(result.isOvernight).toBe(true);
    });
    it('rejects same start/end times', () => {
      const result = validateShiftTimes('08:00', '08:00');
      expect(result.valid).toBe(false);
    });
    it('rejects shift shorter than 30 minutes', () => {
      const result = validateShiftTimes('08:00', '08:15');
      expect(result.valid).toBe(false);
    });
  });

  describe('formatShiftDays', () => {
    it('shows All Days for all 7 days', () => {
      expect(formatShiftDays(['monday','tuesday','wednesday','thursday','friday','saturday','sunday'] as any)).toBe('All Days');
    });
    it('shows Weekdays for Mon-Fri', () => {
      expect(formatShiftDays(['monday','tuesday','wednesday','thursday','friday'] as any)).toBe('Weekdays');
    });
    it('shows Weekends for Sat-Sun', () => {
      expect(formatShiftDays(['saturday','sunday'] as any)).toBe('Weekends');
    });
  });
});
