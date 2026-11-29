// Stored as the bare 10-digit Indian mobile number so "+91 98765-43210" and "9876543210" match.
export function normalizeMobile(raw: string): string | null {
  const digits = String(raw ?? '').replace(/\D/g, '');
  const local = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(local) ? local : null;
}
