import { formatCurrency, formatDate, formatPhone, formatTime, formatTimeRange, formatDuration, formatDurationDays, getInitials } from '../utils/formatters';

describe('formatters', () => {
  describe('formatCurrency', () => {
    it('formats INR correctly (contains commas for thousands)', () => {
      const result = formatCurrency(1500);
      expect(result).toContain('1,500');
    });
    it('formats zero', () => {
      const result = formatCurrency(0);
      expect(result).toContain('0');
    });
    it('formats large amount', () => {
      const result = formatCurrency(100000);
      expect(result).toContain('1,00,000');
    });
    it('does not throw for decimals', () => {
      expect(() => formatCurrency(1500.5)).not.toThrow();
    });
  });

  describe('formatDate', () => {
    it('formats a date string', () => {
      const result = formatDate('2024-01-15');
      expect(result).toBeTruthy();
      expect(typeof result).toBe('string');
      expect(result).toContain('2024');
    });
    it('returns dash for null', () => {
      expect(formatDate(null as any)).toBe('-');
    });
    it('returns dash for undefined', () => {
      expect(formatDate(undefined as any)).toBe('-');
    });
    it('returns dash for invalid date string', () => {
      expect(formatDate('not-a-date')).toBe('-');
    });
  });

  describe('formatPhone', () => {
    it('formats 10-digit number', () => {
      const result = formatPhone('9876543210');
      expect(result).toContain('9876543210'.slice(0, 5));
    });
    it('returns dash for null', () => {
      expect(formatPhone(null)).toBe('-');
    });
    it('returns dash for empty', () => {
      expect(formatPhone('')).toBe('-');
    });
    it('formats +91 prefix number', () => {
      const result = formatPhone('919876543210');
      expect(result).toContain('+91');
    });
  });

  describe('formatTime', () => {
    it('formats 08:00 as AM', () => {
      expect(formatTime('08:00')).toContain('AM');
    });
    it('formats 20:00 as PM', () => {
      expect(formatTime('20:00')).toContain('PM');
    });
    it('returns dash for null', () => {
      expect(formatTime(null)).toBe('-');
    });
  });

  describe('formatTimeRange', () => {
    it('combines start and end', () => {
      const result = formatTimeRange('08:00', '20:00');
      expect(result).toContain('–');
    });
  });

  describe('formatDuration', () => {
    it('formats minutes only', () => {
      expect(formatDuration(45)).toBe('45m');
    });
    it('formats hours only', () => {
      expect(formatDuration(120)).toBe('2h');
    });
    it('formats hours and minutes', () => {
      expect(formatDuration(90)).toBe('1h 30m');
    });
  });

  describe('formatDurationDays', () => {
    it('shows day for 1', () => {
      expect(formatDurationDays(1)).toBe('1 Day');
    });
    it('shows month for 30', () => {
      expect(formatDurationDays(30)).toBe('1 Month');
    });
    it('shows year for 365', () => {
      expect(formatDurationDays(365)).toBe('1 Year');
    });
    it('shows week for 7', () => {
      expect(formatDurationDays(7)).toBe('1 Week');
    });
  });

  describe('getInitials', () => {
    it('extracts initials from full name', () => {
      expect(getInitials('Rahul Sharma')).toBe('RS');
    });
    it('handles single name', () => {
      expect(getInitials('Rahul')).toBe('R');
    });
    it('uppercases initials', () => {
      expect(getInitials('rahul sharma')).toBe('RS');
    });
  });
});
