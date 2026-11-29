import { api } from '../lib/api';
import type {
  AttendanceEntry, AttendanceHistory, AttendanceStatus, Booking, FloorInfo, LibraryCard, LibraryDetails,
  Membership, MembershipsResponse, Note, PaymentsResponse, Quote, SeatTile, StudentComplaint, StudentDashboard, Todo,
} from '../types/student.types';

export interface LibraryFilters {
  search?: string;
  city?: string;
  shift?: string;
  min_price?: number;
  max_price?: number;
  facility?: string;
  has_seats?: boolean;
  lat?: number;
  lng?: number;
}

export type TodoInput = Partial<Pick<Todo, 'title' | 'description' | 'subject' | 'due_date' | 'priority' | 'reminder_at' | 'is_done'>>;

// The backend uses short display names (library, seat, shift…); screens use explicit *_name fields.
// These mappers are the single place where the two meet.

function toLibraryCard(r: any): LibraryCard {
  return { ...r, photo_url: r.photo_url ?? r.image ?? null };
}

function toLibraryDetails(r: any): LibraryDetails {
  const av = r.availability ?? {};
  const floorRows: any[] = Array.isArray(av.floors) ? av.floors : [];
  const pricing = (r.pricing ?? []).flatMap((row: any) =>
    Array.isArray(row.prices)
      ? row.prices.map((p: any) => ({ shift_id: row.shift_id, shift_name: row.shift, plan_id: p.plan_id, plan_name: p.plan, duration_days: p.duration_days, price: p.price }))
      : [row]);
  const rules: Record<string, string> = {};
  Object.entries(r.membership_rules ?? {}).forEach(([k, v]) => { if (typeof v === 'string' && v.trim()) rules[k] = v; });
  return {
    ...r,
    photo_url: r.photo_url ?? r.image ?? null,
    shifts: r.shifts ?? [],
    contact_phone: r.contact_phone ?? r.contact_number ?? null,
    floors: floorRows.map((f) => ({ id: f.id, name: f.name, floor_number: f.floor_number, total_seats: f.seats ?? f.total_seats ?? null })),
    availability: {
      total_seats: av.total_seats, available_seats: av.available_seats, occupied_seats: av.occupied_seats,
      floors: floorRows.length || undefined, shifts: Array.isArray(av.shifts) ? av.shifts.length : av.shifts,
    },
    pricing,
    membership_rules: rules,
  };
}

function toBooking(r: any): Booking {
  return {
    ...r,
    request_no: r.request_no ?? r.request_id ?? null,
    library_name: r.library_name ?? r.library ?? r.summary?.library ?? null,
    floor_name: r.floor_name ?? r.floor ?? r.summary?.floor ?? null,
    seat_number: r.seat_number ?? r.seat ?? r.summary?.seat ?? null,
    shift_name: r.shift_name ?? r.shift ?? r.summary?.shift ?? null,
    plan_name: r.plan_name ?? r.plan ?? r.summary?.plan ?? null,
    duration_days: r.duration_days ?? r.duration ?? r.summary?.duration_days ?? null,
    price: r.price ?? r.requested_price ?? r.summary?.total_fee ?? r.renewal_price ?? null,
    created_at: r.created_at ?? r.request_date,
    decision_reason: r.decision_reason ?? r.librarian_response ?? null,
    approved_seat_number: r.approved_seat_number ?? r.approved_seat ?? r.approved_allocation?.seat_number ?? null,
    payment: r.payment
      ? { total: r.payment.total_fee ?? r.payment.total, paid: r.payment.amount_paid ?? r.payment.paid, remaining: r.payment.remaining, status: r.payment.payment_status ?? r.payment.status }
      : null,
  };
}

function toMembership(r: any): Membership {
  return {
    ...r,
    membership_no: r.membership_no ?? r.membership_id ?? null,
    library_name: r.library_name ?? r.library ?? null,
    floor_name: r.floor_name ?? r.floor ?? null,
    seat_number: r.seat_number ?? r.seat ?? null,
    shift_name: r.shift_name ?? r.shift ?? null,
    plan_name: r.plan_name ?? r.plan ?? null,
    days_remaining: r.days_remaining ?? r.remaining_days ?? null,
  };
}

function toAttendance(r: any): AttendanceEntry {
  return {
    ...r,
    attendance_date: r.attendance_date ?? r.date,
    library_name: r.library_name ?? r.library ?? null,
    shift_name: r.shift_name ?? r.shift ?? null,
  };
}

function toComplaint(r: any): StudentComplaint {
  return {
    ...r,
    ticket_no: r.ticket_no ?? r.ticket_id ?? null,
    created_at: r.created_at ?? r.date ?? r.submission_time ?? r.submitted_at,
    latest_response: r.latest_response ?? r.librarian_response ?? null,
    resolution_proof_url: r.resolution_proof_url ?? r.resolution?.proof_url ?? null,
  };
}

export const studentService = {
  dashboard: () => api.get<StudentDashboard>('/student/dashboard'),

  libraries: async (f: LibraryFilters) => (await api.get<any[]>('/student/libraries', f as Record<string, any>)).map(toLibraryCard),
  library: async (id: string) => toLibraryDetails(await api.get<any>(`/student/libraries/${id}`)),
  floors: (libraryId: string) => api.get<FloorInfo[]>(`/student/libraries/${libraryId}/floors`),
  seats: (floorId: string, shiftId: string, planId?: string) =>
    api.get<SeatTile[]>(`/student/floors/${floorId}/seats`, { shift_id: shiftId, plan_id: planId }),
  quote: async (seatId: string, shiftId: string, planId: string, renewal = false): Promise<Quote> => {
    const q = await api.get<any>('/student/quote', { seat_id: seatId, shift_id: shiftId, plan_id: planId, renewal: renewal || undefined });
    return { ...q, price: q.price ?? q.total_fee, plan_name: q.plan_name ?? q.plan };
  },

  createBooking: async (b: { library_id: string; floor_id: string; seat_id: string; shift_id: string; plan_id: string; remarks?: string }) =>
    toBooking(await api.post<any>('/student/bookings', b)),
  bookings: async () => (await api.get<any[]>('/student/bookings')).map(toBooking),
  booking: async (id: string) => toBooking(await api.get<any>(`/student/bookings/${id}`)),
  cancelBooking: (id: string) => api.post<Booking>(`/student/bookings/${id}/cancel`, {}),

  memberships: async (): Promise<MembershipsResponse> => {
    const r = await api.get<any>('/student/memberships');
    const renewals: Booking[] = (r.renewal_requests ?? []).map((x: any) => toBooking({ ...x, kind: 'renewal' }));
    const current = r.current ? toMembership(r.current) : null;
    if (current) current.renewal_request = renewals.find((x) => x.membership_id === current.id) ?? null;
    return { current, history: (r.history ?? []).map(toMembership).filter((h: Membership) => h.id !== current?.id) };
  },
  requestRenewal: (membershipId: string, planId: string) =>
    api.post<Booking>(`/student/memberships/${membershipId}/renewal`, { plan_id: planId }),

  attendanceStatus: async (): Promise<AttendanceStatus> => {
    const r = await api.get<any>('/student/attendance/status');
    return { ...r, library_name: r.library_name ?? r.library ?? null, shift_name: r.shift_name ?? r.shift ?? null, today: r.today ?? null };
  },
  checkIn: async (latitude: number, longitude: number, accuracy: number | null) =>
    toAttendance(await api.post<any>('/student/attendance/check-in', { latitude, longitude, accuracy })),
  attendanceHistory: async (month: string): Promise<AttendanceHistory> => {
    const r = await api.get<any>('/student/attendance/history', { month });
    return { items: (r.items ?? r.records ?? []).map(toAttendance), calendar: r.calendar };
  },

  payments: async (): Promise<PaymentsResponse> => {
    const r = await api.get<any>('/student/payments');
    return {
      summary: r.summary ?? {},
      items: (r.items ?? r.payments ?? []).map((p: any) => ({ ...p, payment_date: p.payment_date ?? p.date, status: p.status ?? p.payment_status })),
    };
  },

  todos: async (): Promise<Todo[]> => {
    const r = await api.get<any>('/student/todos');
    return Array.isArray(r) ? r : r.items ?? [];
  },
  addTodo: (t: TodoInput) => api.post<Todo>('/student/todos', t),
  updateTodo: (id: string, t: TodoInput) => api.patch<Todo>(`/student/todos/${id}`, t),
  deleteTodo: (id: string) => api.delete<void>(`/student/todos/${id}`),

  notes: () => api.get<Note[]>('/student/notes'),
  addNote: (n: { title: string; body?: string }) => api.post<Note>('/student/notes', n),
  updateNote: (id: string, n: { title?: string; body?: string }) => api.patch<Note>(`/student/notes/${id}`, n),
  deleteNote: (id: string) => api.delete<void>(`/student/notes/${id}`),

  complaints: async () => (await api.get<any[]>('/student/complaints')).map(toComplaint),
  complaint: async (id: string) => toComplaint(await api.get<any>(`/student/complaints/${id}`)),
  addComplaint: (c: { category: string; title: string; description: string; photos?: string[] }) =>
    api.post<StudentComplaint>('/student/complaints', c),
};
