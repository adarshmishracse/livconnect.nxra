// Shapes of the V3 student API (spec-v3 S2–S13). Optional fields keep screens tolerant of partial data.

export type Named = string | { id?: string; name?: string | null; seat_number?: string | null } | null | undefined;

export interface StudentDashboard {
  profile: { name?: string; full_name?: string; photo?: string | null; avatar_url?: string | null; student_code?: string | null };
  membership: {
    id?: string;
    library?: Named;
    library_id?: string;
    floor?: Named;
    seat?: Named;
    shift?: Named;
    shift_start?: string | null;
    shift_end?: string | null;
    status?: string;
    expiry_date?: string | null;
    payment_status?: string | null;
    remaining_fees?: number | null;
  } | null;
  today_attendance?: { status?: string; check_in_time?: string | null; verification?: string | null; eligible?: boolean } | null;
  todos?: { today_pending?: number; completed?: number; upcoming?: Todo[] } | null;
  notifications?: StudentNotification[];
}

export interface LibraryCard {
  id: string;
  name: string;
  logo_url?: string | null;
  photo_url?: string | null;
  photos?: string[] | null;
  city?: string | null;
  address?: string | null;
  opens_at?: string | null;
  closes_at?: string | null;
  available_seats?: number | null;
  shifts?: { id: string; name: string; start_time?: string; end_time?: string }[] | string[] | null;
  starting_price?: number | null;
  facilities?: string[] | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  distance_km?: number | null;
}

export interface Plan { id: string; name: string; duration_days: number; base_fee?: number | null }
export interface ShiftInfo { id: string; name: string; start_time?: string | null; end_time?: string | null; available_seats?: number | null; booking_open?: boolean }

export type MapPin = Pick<LibraryCard, 'id' | 'name' | 'latitude' | 'longitude' | 'address' | 'city'>;

export interface LibraryDetails extends Omit<LibraryCard, 'shifts'> {
  description?: string | null;
  contact_phone?: string | null;
  contact_email?: string | null;
  working_days?: string[] | null;
  holidays?: { id?: string; name?: string | null; holiday_date?: string; date?: string }[] | null;
  rules?: string | null;
  policies?: string | null;
  availability?: { total_seats?: number; available_seats?: number; occupied_seats?: number; floors?: number; shifts?: number } | null;
  floors?: FloorInfo[] | null;
  shifts?: ShiftInfo[] | null;
  plans?: Plan[] | null;
  pricing?: { shift_id: string; shift_name?: string; plan_id: string; plan_name?: string; duration_days?: number; price: number }[] | null;
  membership_rules?: Record<string, string | null | undefined> | null;
}

export interface FloorInfo { id: string; name: string; floor_number?: number | null; total_seats?: number | null; available_seats?: number | null; status?: string }

export interface SeatTile {
  id: string;
  seat_number: string;
  category?: string | null;
  status: 'available' | 'occupied' | 'reserved' | 'maintenance' | 'blocked' | string;
  price?: number | null;
  row_number?: number | null;
  column_number?: number | null;
}

export interface Quote { price: number; base_price?: number; discount_pct?: number; promo_label?: string | null; duration_days?: number; plan_name?: string }

export interface Booking {
  id: string;
  request_no?: string | null;
  kind?: 'new' | 'renewal';
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'expired' | string;
  library_id?: string;
  library_name?: string | null;
  floor_name?: string | null;
  seat_number?: string | null;
  shift_name?: string | null;
  shift_start?: string | null;
  shift_end?: string | null;
  plan_name?: string | null;
  duration_days?: number | null;
  price?: number | null;
  approved_price?: number | null;
  approved_seat_number?: string | null;
  remarks?: string | null;
  decision_reason?: string | null;
  decided_at?: string | null;
  created_at?: string;
  membership_id?: string | null;
  payment?: { total?: number; paid?: number; remaining?: number; status?: string } | null;
}

export interface Membership {
  id: string;
  membership_no?: string | null;
  library_name?: string | null;
  library_id?: string;
  floor_name?: string | null;
  seat_id?: string | null;
  seat_number?: string | null;
  shift_id?: string | null;
  shift_name?: string | null;
  shift_start?: string | null;
  shift_end?: string | null;
  plan_id?: string | null;
  plan_name?: string | null;
  duration_days?: number | null;
  start_date?: string;
  end_date?: string;
  expiry_date?: string;
  days_remaining?: number | null;
  status?: string;
  total_fee?: number | null;
  amount_paid?: number | null;
  remaining?: number | null;
  payment_status?: string | null;
  renewal_request?: Booking | null;
}

export interface MembershipsResponse { current: Membership | null; history: Membership[] }

export interface AttendanceStatus {
  library?: Named;
  library_name?: string | null;
  shift?: Named;
  shift_name?: string | null;
  shift_start?: string | null;
  shift_end?: string | null;
  membership_status?: string | null;
  eligible?: boolean;
  reason?: string | null;
  radius_m?: number | null;
  today?: AttendanceEntry | null;
}

export interface AttendanceEntry {
  id?: string;
  attendance_date?: string;
  date?: string;
  library_name?: string | null;
  shift_name?: string | null;
  check_in_time?: string | null;
  status?: string;
  verification?: string | null;
  distance_m?: number | null;
  accuracy_m?: number | null;
  failure_reason?: string | null;
  message?: string;
}

export interface AttendanceHistory {
  items: AttendanceEntry[];
  calendar?: { date: string; status: 'present' | 'absent' | 'holiday' | string }[];
}

export interface PaymentsResponse {
  summary: { total_fee?: number; total_paid?: number; remaining?: number; last_payment_date?: string | null };
  items: PaymentItem[];
}

export interface PaymentItem {
  id: string;
  receipt_number?: string | null;
  payment_date?: string;
  amount: number;
  payment_method?: string | null;
  status?: string | null;
  transaction_type?: string | null;
}

export interface Todo {
  id: string;
  title: string;
  description?: string | null;
  subject?: string | null;
  due_date?: string | null;
  priority?: 'low' | 'medium' | 'high' | string | null;
  reminder_at?: string | null;
  is_done: boolean;
  created_at?: string;
}

export interface Note { id: string; title: string; body?: string | null; updated_at?: string; created_at?: string }

export interface StudentComplaint {
  id: string;
  ticket_no?: string | null;
  category: string;
  title?: string | null;
  description: string;
  photos?: string[] | null;
  priority?: string | null;
  status: string;
  created_at: string;
  latest_response?: string | null;
  responses?: { id: string; message: string; author_role?: string; author_name?: string; created_at: string }[];
  resolution_proof_url?: string | null;
}

export interface StudentNotification {
  id: string;
  title: string;
  body?: string;
  message?: string;
  type?: string;
  is_read: boolean;
  created_at: string;
}
