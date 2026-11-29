import { api } from '../lib/api';

// ── Types (shapes follow spec-v3; fields are optional where the backend may omit them) ──
export type Status = 'active' | 'inactive';
export type Point = { label: string; value: number };

export interface DashboardCards {
  total_libraries: number; active_libraries: number; total_floors: number; total_seats: number;
  total_students: number; active_students: number; occupied_seats: number; available_seats: number;
  monthly_collection: number; monthly_expenses: number; pending_fees: number; expiring_memberships: number;
}
export interface LibraryPerf {
  id: string; name: string; total_seats: number; occupied_seats: number; available_seats: number;
  active_students: number; monthly_collection: number; monthly_expenses: number; status: Status;
}
export interface Activity { type: string; title: string; subtitle?: string; at: string }
export interface Alert { type: string; title: string; count?: number; severity?: 'low' | 'medium' | 'high' | 'info' | 'warning' | 'error' }
export interface OwnerDashboard {
  cards: DashboardCards;
  revenue: { daily?: Point[]; weekly?: Point[]; monthly?: Point[]; yearly?: Point[]; by_library?: Point[] };
  libraries: LibraryPerf[];
  recent_activity: Activity[];
  alerts: Alert[];
}

export interface Library {
  id: string; library_code?: string; name: string; description?: string | null; logo_url?: string | null;
  photos?: string[] | null; contact_phone?: string | null; contact_email?: string | null; address?: string | null;
  city?: string | null; state?: string | null; postal_code?: string | null; latitude?: number | null; longitude?: number | null;
  attendance_radius_m?: number | null; opens_at?: string | null; closes_at?: string | null; working_days?: string[] | null;
  facilities?: string[] | null; status?: Status; policies?: string | null;
  total_floors?: number; total_seats?: number; occupied_seats?: number; available_seats?: number;
  active_students?: number; total_students?: number; active_memberships?: number;
  monthly_collection?: number; monthly_expenses?: number;
}
export type LibraryInput = Partial<Omit<Library, 'id'>>;
export interface Holiday { id: string; name: string; holiday_date: string; is_recurring?: boolean }

export interface Floor {
  id: string; library_id: string; name: string; floor_number: number; description?: string | null;
  max_capacity?: number | null; status: Status; total_seats?: number; occupied_seats?: number; available_seats?: number;
}
export type SeatState = 'available' | 'occupied' | 'reserved' | 'maintenance' | 'blocked';
export interface Seat {
  id: string; seat_number: string; category?: string; floor_id?: string; floor_name?: string;
  status: SeatState; base_status?: string; student_name?: string | null; member_id?: string | null;
  shift_name?: string | null; price?: number | null; available_shifts?: string[];
}
export interface SeatHistory { id: string; student_name: string; shift_name?: string; start_date: string; end_date: string; agreed_fee?: number; is_active?: boolean }

export interface Shift {
  id: string; name: string; start_time: string; end_time: string; capacity?: number | null;
  applicable_days?: string[] | null; working_days?: string[] | null; is_active?: boolean; booking_open?: boolean;
  base_fee?: number | null; price?: number | null; assigned_students?: number;
}

export interface Librarian {
  id: string; profile_id?: string; full_name: string; phone: string; email?: string | null; avatar_url?: string | null;
  employee_id?: string | null; library_id?: string | null; library_name?: string | null; joining_date?: string | null;
  is_active: boolean; last_login_at?: string | null;
}
export interface LibrarianDetail extends Librarian {
  stats?: { payments_recorded?: number; collection_handled?: number; expenses_submitted?: number; students_managed?: number; booking_approvals?: number };
  sessions?: { id: string; device?: string | null; created_at: string; last_seen_at?: string | null; revoked_at?: string | null }[];
  recent_activity?: Activity[];
}

export interface StudentRow {
  id: string; student_code?: string | null; full_name: string; avatar_url?: string | null; phone: string; email?: string | null;
  library_name?: string | null; floor_name?: string | null; seat_number?: string | null; shift_name?: string | null;
  membership_status?: string | null; payment_status?: string | null; status?: string | null; account_status?: string | null;
  student_id?: string | null; expiry_date?: string | null; balance?: number | null; profile_id?: string | null;
}
export interface StudentDetail extends StudentRow {
  date_of_birth?: string | null; education?: string | null; school_college?: string | null; course?: string | null;
  emergency_contact_name?: string | null; emergency_contact_phone?: string | null; registration_date?: string | null; created_at?: string | null;
  membership?: { id: string; membership_no?: string; plan_name?: string; start_date: string; end_date: string; agreed_fee?: number; status: string } | null;
  fees?: { total?: number; paid?: number; remaining?: number; status?: string };
  bookings?: any[]; payments?: any[]; attendance?: any[]; complaints?: any[]; memberships?: any[];
}

export interface Plan { id: string; library_id: string; name: string; duration_days: number; base_fee: number; is_active?: boolean }
export interface PricingRule {
  id: string; library_id: string; library_name?: string; floor_id?: string | null; floor_name?: string | null;
  seat_id?: string | null; seat_number?: string | null; seat_category?: string | null; shift_id?: string | null; shift_name?: string | null;
  plan_id: string; plan_name?: string; duration_days?: number; price: number; discount_pct?: number; promo_label?: string | null;
  is_renewal?: boolean; effective_from?: string; effective_to?: string | null; status: Status;
}
export type PricingInput = Partial<Omit<PricingRule, 'id'>>;

export interface RevenueSummary {
  today?: number; week?: number; month?: number; year?: number; outstanding?: number;
  partial_count?: number; partial_amount?: number; refunded?: number;
  confirmed_fees?: number; collected?: number; refunds?: number;
}
export interface PaymentRow {
  id: string; receipt_number?: string; student_name?: string; library_name?: string; membership?: string | null;
  payment_date?: string; amount: number; payment_method?: string; recorded_by?: string | null; transaction_type?: string;
}

export interface ExpenseSummary { submitted?: number; pending?: number; approved?: number; rejected?: number; paid?: number; [k: string]: any }
export interface Expense {
  id: string; expense_no?: string; library_id?: string; library_name?: string; title?: string; category: string; amount: number;
  expense_date?: string; created_at?: string; submitted_by?: string | null; submitted_by_name?: string | null;
  status: 'pending' | 'approved' | 'rejected'; payment_status?: 'unpaid' | 'paid'; description?: string | null;
  bill_url?: string | null; remarks?: string | null; owner_remarks?: string | null; decided_at?: string | null; paid_at?: string | null;
}

export interface ReportData { columns: { key: string; label: string }[]; rows: Record<string, any>[]; totals?: Record<string, any>; chart?: Point[] }

export interface Announcement {
  id: string; title: string; message: string; library_ids?: string[] | null; audience: 'students' | 'librarians' | 'both';
  student_profile_ids?: string[] | null; starts_at?: string; expires_at?: string | null; created_at: string;
  delivered?: number; read?: number; status?: string; library_names?: string[];
}
export interface ActivityLog {
  id: string; user_name?: string | null; role?: string | null; action: string; resource_type?: string | null; resource_id?: string | null;
  library_name?: string | null; created_at: string; old_values?: Record<string, any> | null; new_values?: Record<string, any> | null;
}

export interface OwnerSettings {
  name?: string; logo_url?: string | null;
  settings?: {
    currency?: string; timezone?: string; app_name?: string; logo_url?: string | null;
    business_phone?: string; business_email?: string; business_address?: string;
    rules?: { membership?: string; renewal?: string; cancellation?: string; payment_adjustment?: string };
    attendance?: { gps_verification?: boolean; default_radius_m?: number; checkin_window_minutes?: number; allow_manual?: boolean };
    security?: { min_password_length?: number; session_days?: number };
  };
}

type Q = Record<string, string | number | boolean | undefined | null>;
const normExpense = (e: any): Expense => ({
  ...e, created_at: e.created_at ?? e.submission_date, decided_at: e.decided_at ?? e.approval_date,
  submitted_by_name: e.submitted_by_name ?? e.submitted_by, category: String(e.category ?? 'other').toLowerCase(),
});
const list = <T>(v: any): T[] => (Array.isArray(v) ? v : Array.isArray(v?.items) ? v.items : Array.isArray(v?.rows) ? v.rows : []);

export const ownerService = {
  dashboard: (q: Q) => api.get<OwnerDashboard>('/owner/dashboard', q),

  libraries: async (q: Q = {}) => list<Library>(await api.get('/owner/libraries', q)),
  library: (id: string) => api.get<Library>(`/owner/libraries/${id}`),
  createLibrary: (d: LibraryInput) => api.post<Library>('/owner/libraries', d),
  updateLibrary: (id: string, d: LibraryInput) => api.patch<Library>(`/owner/libraries/${id}`, d),
  setLibraryStatus: (id: string, status: Status) => api.patch<Library>(`/owner/libraries/${id}/status`, { status }),
  libraryTab: async (id: string, tab: 'students' | 'librarians' | 'revenue' | 'expenses' | 'attendance') =>
    api.get<any>(`/owner/libraries/${id}/${tab}`),
  holidays: async (id: string) => list<any>(await api.get(`/owner/libraries/${id}/holidays`)).map(h => ({ ...h, holiday_date: h.holiday_date ?? h.date }) as Holiday),
  addHoliday: (id: string, d: { name: string; holiday_date: string; is_recurring?: boolean }) =>
    api.post<Holiday>(`/owner/libraries/${id}/holidays`, { name: d.name, date: d.holiday_date, is_recurring: d.is_recurring ?? false }),
  deleteHoliday: (libraryId: string, holidayId: string) => api.delete<void>(`/owner/libraries/${libraryId}/holidays/${holidayId}`),

  floors: async (libraryId: string) => list<Floor>(await api.get(`/owner/libraries/${libraryId}/floors`)),
  createFloor: (libraryId: string, d: Partial<Floor>) => api.post<Floor>(`/owner/libraries/${libraryId}/floors`, d),
  updateFloor: (id: string, d: Partial<Floor>) => api.patch<Floor>(`/owner/floors/${id}`, d),
  deleteFloor: (id: string) => api.delete<void>(`/owner/floors/${id}`),
  /** Seat layout for one shift; the backend picks the first active shift when none is given and reports which one. */
  floorSeats: async (floorId: string, shiftId?: string): Promise<{ seats: Seat[]; shiftId: string | null }> => {
    const v: any = await api.get(`/owner/floors/${floorId}/seats`, { shift_id: shiftId });
    const seats = list<any>(v?.seats ?? v).map(s => ({
      ...s, student_name: s.student_name ?? s.assigned_student?.name ?? null, member_id: s.member_id ?? s.assigned_student?.member_id ?? null,
      base_status: s.base_status ?? s.seat_status,
    })) as Seat[];
    return { seats, shiftId: v?.shift_id ?? shiftId ?? null };
  },
  addSeats: (floorId: string, d: { start_number?: number; end_number?: number; count?: number; prefix?: string; category?: string; status?: string; seat_number?: string }) =>
    api.post<Seat[]>(`/owner/floors/${floorId}/seats`, d),
  updateSeat: (id: string, d: { seat_number?: string; category?: string; status?: string }) => api.patch<Seat>(`/owner/seats/${id}`, d),
  seatHistory: async (id: string) => list<SeatHistory>(await api.get(`/owner/seats/${id}/history`)),

  shifts: async (libraryId: string) => list<Shift>(await api.get(`/owner/libraries/${libraryId}/shifts`)),
  createShift: (libraryId: string, d: Partial<Shift>) => api.post<Shift>(`/owner/libraries/${libraryId}/shifts`, d),
  updateShift: (id: string, d: Partial<Shift>) => api.patch<Shift>(`/owner/shifts/${id}`, d),

  librarians: async (q: Q = {}) => list<Librarian>(await api.get('/owner/librarians', q)),
  librarian: async (id: string): Promise<LibrarianDetail> => {
    const v: any = await api.get(`/owner/librarians/${id}`);
    const st = v?.stats ?? {};
    return {
      ...v,
      stats: { ...st, collection_handled: st.collection_handled ?? st.total_collection },
      sessions: (v?.sessions ?? v?.login_activity ?? []).map((x: any, i: number) => ({ id: x.id ?? String(i), ...x })),
      recent_activity: (v?.recent_activity ?? []).map((a: any) => ({
        type: a.type ?? a.resource_type ?? '', title: a.title ?? String(a.action ?? '').replace(/[._]/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
        subtitle: a.subtitle ?? (a.resource_type ? String(a.resource_type).replace(/_/g, ' ') : undefined), at: a.at ?? a.created_at,
      })),
    };
  },
  createLibrarian: (d: Record<string, any>) => api.post<Librarian>('/owner/librarians', d),
  updateLibrarian: (id: string, d: Record<string, any>) => api.patch<Librarian>(`/owner/librarians/${id}`, d),
  resetLibrarianPassword: (id: string, new_password: string) => api.post<void>(`/owner/librarians/${id}/reset-password`, { new_password }),

  students: async (q: Q = {}) => list<StudentRow>(await api.get('/owner/students', q)),
  student: async (id: string): Promise<StudentDetail> => {
    const v: any = await api.get(`/owner/students/${id}`);
    const history = (k: string) => v?.[`${k}_history`] ?? v?.[`${k}s`] ?? [];
    return {
      ...v,
      status: v?.status ?? v?.account_status,
      membership: v?.membership ?? (v?.membership_id ? {
        id: v.membership_id, membership_no: v.membership_no, plan_name: v.plan_name, start_date: v.start_date ?? v.membership_start,
        end_date: v.expiry_date ?? v.end_date, agreed_fee: v.agreed_fee ?? v.total_due, status: v.membership_status,
      } : null),
      fees: v?.fees ?? { total: v?.total_due, paid: v?.paid, remaining: v?.balance, status: v?.payment_status },
      memberships: history('membership'), bookings: history('booking'),
      payments: history('payment').map((p: any) => ({ ...p, payment_method: p.payment_method ?? p.method })),
      attendance: history('attendance').map((a: any) => ({ ...a, attendance_date: a.attendance_date ?? a.date })),
      complaints: history('complaint'),
    };
  },
  updateStudent: (id: string, d: Record<string, any>) => api.patch<StudentDetail>(`/owner/students/${id}`, d),

  plans: async (libraryId: string) => list<Plan>(await api.get(`/owner/libraries/${libraryId}/plans`)),
  createPlan: (libraryId: string, d: Partial<Plan>) => api.post<Plan>(`/owner/libraries/${libraryId}/plans`, d),
  updatePlan: (id: string, d: Partial<Plan>) => api.patch<Plan>(`/owner/plans/${id}`, d),
  pricing: async (libraryId?: string) => list<PricingRule>(await api.get('/owner/pricing', { library_id: libraryId })),
  createPricing: (d: PricingInput) => api.post<PricingRule>('/owner/pricing', d),
  updatePricing: (id: string, d: PricingInput) => api.patch<PricingRule>(`/owner/pricing/${id}`, d),
  quote: (q: Q) => api.get<{ price: number; base_price?: number; discount_pct?: number; rule_id?: string | null; source?: string }>('/owner/pricing/quote', q),

  revenueSummary: async (q: Q): Promise<RevenueSummary> => {
    const v: any = await api.get('/owner/revenue/summary', q);
    const d = v?.distinctions ?? {};
    return {
      today: v?.today, week: v?.week, month: v?.month, year: v?.year, outstanding: v?.outstanding,
      partial_count: v?.partial_payments?.count ?? v?.partial_count, partial_amount: v?.partial_payments?.amount ?? v?.partial_amount,
      refunded: v?.refunded, confirmed_fees: d.confirmed_fees ?? v?.confirmed_fees, collected: d.collected ?? v?.collected,
      refunds: d.refunds ?? v?.refunds,
    };
  },
  revenuePayments: async (q: Q) => list<PaymentRow>(await api.get('/owner/revenue/payments', q)),
  revenueChart: async (q: Q) => {
    const v: any = await api.get('/owner/revenue/charts', q);
    return list<Point>(v?.series ?? v?.points ?? v?.data ?? v).map((p: any) => ({ label: String(p.label ?? p.key ?? ''), value: Number(p.value ?? p.total ?? 0) }));
  },

  /** Flattens `{ pending: { count, amount } }` into `{ pending_count, pending_amount }`. */
  expenseSummary: async (q: Q = {}): Promise<ExpenseSummary> => {
    const v: any = await api.get('/owner/expenses/summary', q);
    const out: ExpenseSummary = {};
    for (const [k, val] of Object.entries(v ?? {})) {
      if (val && typeof val === 'object') { out[`${k}_count`] = (val as any).count ?? 0; out[`${k}_amount`] = (val as any).amount ?? 0; }
      else out[k] = val;
    }
    return out;
  },
  expenses: async (q: Q = {}) => list<any>(await api.get('/owner/expenses', q)).map(normExpense),
  expense: async (id: string) => normExpense(await api.get<any>(`/owner/expenses/${id}`)),
  approveExpense: (id: string, remarks?: string) => api.post<Expense>(`/owner/expenses/${id}/approve`, { remarks }),
  rejectExpense: (id: string, remarks: string) => api.post<Expense>(`/owner/expenses/${id}/reject`, { remarks }),
  markExpensePaid: (id: string) => api.post<Expense>(`/owner/expenses/${id}/mark-paid`, {}),
  expenseRemarks: (id: string, remarks: string) => api.patch<Expense>(`/owner/expenses/${id}/remarks`, { remarks }),

  report: (type: string, q: Q) => api.get<ReportData>(`/owner/reports/${type}`, { ...q, format: 'json' }),

  announcements: async () => list<any>(await api.get('/owner/announcements')).map(a => ({
    ...a, delivered: a.delivered ?? a.recipients, read: a.read ?? a.read_count, status: a.status ?? a.delivery_status,
  }) as Announcement),
  createAnnouncement: (d: Record<string, any>) => api.post<Announcement>('/owner/announcements', d),

  activity: async (q: Q) => list<ActivityLog>(await api.get('/owner/activity', q)),

  // Backend keeps settings flat ({ business_name, logo_url, currency, rules, … }); screens use { name, logo_url, settings }.
  settings: async (): Promise<OwnerSettings> => {
    const { organization_id: _o, business_name, logo_url, ...rest }: any = await api.get('/owner/settings');
    return { name: business_name, logo_url, settings: rest };
  },
  updateSettings: (d: OwnerSettings) => {
    const { logo_url: _l, ...settings } = d.settings ?? {};
    return api.patch<OwnerSettings>('/owner/settings', { ...settings, business_name: d.name, logo_url: d.logo_url ?? null });
  },
};
