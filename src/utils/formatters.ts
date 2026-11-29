import { format, formatDistanceToNow, isValid, parseISO } from 'date-fns';

export function formatCurrency(amount: number, currency = 'INR'): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-IN').format(value);
}

export function formatDate(dateStr: string | Date | null | undefined, fmt = 'dd MMM yyyy'): string {
  if (!dateStr) return '-';
  const date = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr;
  if (!isValid(date)) return '-';
  return format(date, fmt);
}

export function formatDateTime(dateStr: string | Date | null | undefined): string {
  return formatDate(dateStr, 'dd MMM yyyy, hh:mm a');
}

export function formatTime(timeStr: string | null | undefined): string {
  if (!timeStr) return '-';
  // timeStr could be "HH:mm:ss" or "HH:mm"
  const parts = timeStr.split(':');
  const hours = parseInt(parts[0] ?? '0', 10);
  const minutes = parts[1] ?? '00';
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  return `${displayHours}:${minutes} ${ampm}`;
}

export function formatTimeRange(start: string, end: string): string {
  return `${formatTime(start)} – ${formatTime(end)}`;
}

export function formatRelativeTime(dateStr: string | Date | null | undefined): string {
  if (!dateStr) return '-';
  const date = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr;
  if (!isValid(date)) return '-';
  return formatDistanceToNow(date, { addSuffix: true });
}

export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return '-';
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.length === 10) {
    return `${cleaned.slice(0, 5)} ${cleaned.slice(5)}`;
  }
  if (cleaned.length === 12 && cleaned.startsWith('91')) {
    return `+91 ${cleaned.slice(2, 7)} ${cleaned.slice(7)}`;
  }
  return phone;
}

export function formatMembershipStatus(status: string): string {
  const labels: Record<string, string> = {
    active: 'Active',
    pending: 'Pending',
    expired: 'Expired',
    cancelled: 'Cancelled',
    paused: 'Paused',
  };
  return labels[status] ?? status;
}

export function formatMemberStatus(status: string): string {
  const labels: Record<string, string> = {
    active: 'Active',
    inactive: 'Inactive',
    suspended: 'Suspended',
    expired: 'Expired',
  };
  return labels[status] ?? status;
}

export function formatPaymentMethod(method: string): string {
  const labels: Record<string, string> = {
    cash: 'Cash',
    online: 'Online',
    card: 'Card',
    upi: 'UPI',
    bank_transfer: 'Bank Transfer',
  };
  return labels[method] ?? method;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

export function formatDurationDays(days: number): string {
  if (days === 1) return '1 Day';
  if (days < 7) return `${days} Days`;
  if (days === 7) return '1 Week';
  if (days < 30) return `${Math.round(days / 7)} Weeks`;
  if (days === 30) return '1 Month';
  if (days < 365) return `${Math.round(days / 30)} Months`;
  if (days === 365) return '1 Year';
  return `${Math.round(days / 365)} Years`;
}

export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}...`;
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() ?? '')
    .join('');
}

export function formatPercentage(value: number, decimals = 1): string {
  return `${value.toFixed(decimals)}%`;
}
