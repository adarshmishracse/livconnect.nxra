import type { IconName, ToneName } from './kit';

// The 13 owner report types from the spec (O10); `type` is the backend `/owner/reports/:type` id.
export const REPORTS: { type: string; title: string; text: string; icon: IconName; tone: ToneName; group: string }[] = [
  { type: 'library-collection', title: 'Library-wise collection', text: 'Money collected by each branch', icon: 'business-outline', tone: 'success', group: 'Money' },
  { type: 'daily-collection', title: 'Daily collection', text: 'Collection for every day', icon: 'today-outline', tone: 'success', group: 'Money' },
  { type: 'monthly-collection', title: 'Monthly collection', text: 'Collection month by month', icon: 'calendar-outline', tone: 'success', group: 'Money' },
  { type: 'yearly-collection', title: 'Yearly collection', text: 'Collection year by year', icon: 'stats-chart-outline', tone: 'success', group: 'Money' },
  { type: 'expenses', title: 'Expense report', text: 'Expenses by category and status', icon: 'receipt-outline', tone: 'warning', group: 'Money' },
  { type: 'pending-payments', title: 'Pending payments', text: 'Students with outstanding fees', icon: 'hourglass-outline', tone: 'error', group: 'Money' },
  { type: 'student-registrations', title: 'Student registrations', text: 'New students in the period', icon: 'person-add-outline', tone: 'info', group: 'Students' },
  { type: 'active-memberships', title: 'Active memberships', text: 'Memberships running now', icon: 'id-card-outline', tone: 'info', group: 'Students' },
  { type: 'expired-memberships', title: 'Expired memberships', text: 'Memberships that ended', icon: 'alarm-outline', tone: 'neutral', group: 'Students' },
  { type: 'shift-students', title: 'Shift-wise students', text: 'Students in each shift', icon: 'time-outline', tone: 'purple', group: 'Students' },
  { type: 'attendance', title: 'Attendance records', text: 'GPS check-ins and manual entries', icon: 'finger-print-outline', tone: 'info', group: 'Operations' },
  { type: 'seat-occupancy', title: 'Seat occupancy', text: 'Occupied vs available seats', icon: 'grid-outline', tone: 'purple', group: 'Operations' },
  { type: 'librarian-activity', title: 'Librarian activity', text: 'Payments, approvals and expenses by librarian', icon: 'id-card-outline', tone: 'warning', group: 'Operations' },
];
