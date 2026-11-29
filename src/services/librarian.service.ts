import { api } from '../lib/api';

export type Lib = { id: string; name: string; city?: string | null; address?: string | null };
type Q = Record<string, any> | undefined;

/** Librarian panel API (spec-v3 L1–L16). Every call is scoped server-side to the caller's assigned libraries. */
export const librarianService = {
  libraries: () => api.get<Lib[]>('/librarian/libraries'),

  // L1
  dashboard: (library_id?: string) => api.get<any>('/librarian/dashboard', { library_id }),
  libraryInfo: (library_id?: string) => api.get<any>('/librarian/library-info', { library_id }),

  // L2 shifts
  shifts: (q?: Q) => api.get<any[]>('/librarian/shifts', q),
  shift: (id: string) => api.get<any>(`/librarian/shifts/${id}`),
  createShift: (body: any) => api.post<any>('/librarian/shifts', body),
  updateShift: (id: string, body: any) => api.patch<any>(`/librarian/shifts/${id}`, body),

  // L3/L4 students
  students: (q?: Q) => api.get<any>('/librarian/students', q),
  student: (id: string) => api.get<any>(`/librarian/students/${id}`),
  addStudent: (body: any) => api.post<any>('/librarian/students', body),
  updateStudent: (id: string, body: any) => api.patch<any>(`/librarian/students/${id}`, body),
  suspendStudent: (id: string) => api.post<any>(`/librarian/students/${id}/suspend`, {}),
  activateStudent: (id: string) => api.post<any>(`/librarian/students/${id}/activate`, {}),

  // L5 bookings
  bookings: (q?: Q) => api.get<any>('/librarian/bookings', q),
  booking: (id: string) => api.get<any>(`/librarian/bookings/${id}`),
  approveBooking: (id: string, body: { seat_id?: string }) => api.post<any>(`/librarian/bookings/${id}/approve`, body),
  rejectBooking: (id: string, reason: string) => api.post<any>(`/librarian/bookings/${id}/reject`, { reason }),

  // L6 seats
  floors: (q?: Q) => api.get<any[]>('/librarian/floors', q),
  floorSeats: (floorId: string, shift_id?: string) => api.get<any>(`/librarian/floors/${floorId}/seats`, { shift_id }),
  seat: (id: string, shift_id?: string) => api.get<any>(`/librarian/seats/${id}`, { shift_id }),
  assignSeat: (id: string, body: { member_id: string; shift_id: string; plan_id: string }) => api.post<any>(`/librarian/seats/${id}/assign`, body),
  releaseSeat: (id: string, membership_id: string) => api.post<any>(`/librarian/seats/${id}/release`, { membership_id }),
  updateSeat: (id: string, body: { status: string }) => api.patch<any>(`/librarian/seats/${id}`, body),

  // L7 memberships
  memberships: (q?: Q) => api.get<any>('/librarian/memberships', q),
  membership: (id: string) => api.get<any>(`/librarian/memberships/${id}`),
  membershipAction: (id: string, action: 'renew' | 'extend' | 'suspend' | 'resume' | 'cancel', body: any = {}) =>
    api.post<any>(`/librarian/memberships/${id}/${action}`, body),
  changeSeat: (membershipId: string, body: { seat_id?: string; shift_id?: string }) =>
    api.post<any>(`/librarian/memberships/${membershipId}/change-seat`, body),
  plans: (q?: Q) => api.get<any[]>('/librarian/plans', q),

  // L8 attendance
  attendance: (q?: Q) => api.get<any>('/librarian/attendance', q),
  manualAttendance: (body: { member_id: string; date: string; time: string; reason: string; shift_id?: string }) =>
    api.post<any>('/librarian/attendance/manual', body),
  correctAttendance: (id: string, body: { check_in_time: string; correction_reason: string }) =>
    api.patch<any>(`/librarian/attendance/${id}`, body),

  // L9/L10 payments
  studentFees: (memberId: string) => api.get<any>(`/librarian/students/${memberId}/fees`),
  expense: (id: string) => api.get<any>(`/librarian/expenses/${id}`),
  paymentLookup:(q: string, library_id?: string) => api.get<any>('/librarian/payments/lookup', { q, library_id }),
  recordPayment: (body: any) => api.post<any>('/librarian/payments', body),
  refund: (id: string, body: { amount: number; reason: string }) => api.post<any>(`/librarian/payments/${id}/refund`, body),
  payments: (q?: Q) => api.get<any>('/librarian/payments', q),
  receipt: (id: string) => api.get<any>(`/payments/${id}/receipt`),

  // L11 revenue
  revenueSummary: (q?: Q) => api.get<any>('/librarian/revenue/summary', q),
  revenueCharts: (q?: Q) => api.get<any>('/librarian/revenue/charts', q),
  revenuePayments: (q?: Q) => api.get<any>('/librarian/revenue/payments', q),

  // L12 expenses
  expenseSummary: (q?: Q) => api.get<any>('/librarian/expenses/summary', q),
  expenses: (q?: Q) => api.get<any>('/librarian/expenses', q),
  createExpense: (body: any) => api.post<any>('/librarian/expenses', body),
  updateExpense: (id: string, body: any) => api.patch<any>(`/librarian/expenses/${id}`, body),

  // L13 complaints
  complaints: (q?: Q) => api.get<any>('/librarian/complaints', q),
  complaint: (id: string) => api.get<any>(`/librarian/complaints/${id}`),
  updateComplaint: (id: string, body: { priority?: string; status?: string }) => api.patch<any>(`/librarian/complaints/${id}`, body),
  respondComplaint: (id: string, body: { message: string; resolution_proof_url?: string }) =>
    api.post<any>(`/librarian/complaints/${id}/responses`, body),
  escalateComplaint: (id: string, note?: string) => api.post<any>(`/librarian/complaints/${id}/escalate`, { note: note || undefined }),

  // L14 announcements
  announcements: (q?: Q) => api.get<any>('/librarian/announcements', q),
  createAnnouncement: (body: any) => api.post<any>('/librarian/announcements', body),
};

/** Normalizes list endpoints that may return either an array or `{ items, ... }`. */
export function itemsOf<T = any>(data: any): T[] {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.rows)) return data.rows;
  return [];
}
