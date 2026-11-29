export interface ManagerLibrary {
  id: string;
  name: string;
}

export interface ManagerDashboard {
  available_seats: number;
  total_seats: number;
  pending_requests: number;
  present_today: number;
  ending_soon: number;
  ended?: number;
  my_attendance_today?: boolean;
}

export interface JoinRequest {
  id: string;
  full_name: string;
  phone: string | null;
  shift_id: string | null;
  shift_name: string | null;
  shift_start?: string | null;
  shift_end?: string | null;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  created_at: string;
}

export interface SeatStatus {
  id: string;
  seat_number: string;
  status: 'free' | 'taken';
}

export interface ManagerShift {
  id: string;
  name: string;
  start_time: string;
  end_time: string;
  price: number;
  available_seats?: number;
}

export interface ManagedStudent {
  id: string;
  full_name: string;
  phone: string | null;
  seat_id: string | null;
  seat_number: string | null;
  shift_id: string | null;
  shift_name: string | null;
  shift_start?: string | null;
  shift_end?: string | null;
  start_date?: string | null;
  end_date: string | null;
  membership_id?: string | null;
  shift_price?: number | null;
  present_days_30d?: number;
  last_attendance?: string | null;
}

export interface StudentAttendance {
  member_id: string;
  full_name: string;
  seat_number?: string | null;
  shift_name: string | null;
  status: 'present' | 'late' | 'absent' | string;
  check_in_time: string | null;
}

export interface ManagerComplaint {
  id: string;
  full_name: string | null;
  category: string;
  description: string;
  status: string;
  created_at: string;
}

export interface ManagerExpense {
  id: string;
  amount: number;
  category: string;
  note: string | null;
  expense_date: string;
}

export interface ManagerCollection {
  id: string;
  member_name: string | null;
  amount: number;
  method: string;
  note: string | null;
  collected_on: string;
}

export interface ExpiryItem {
  member_id: string;
  full_name: string;
  phone: string | null;
  end_date: string;
  days_left?: number;
  seat_number?: string | null;
  shift_name?: string | null;
}

export interface MembershipExpiry {
  ended: ExpiryItem[];
  ending_soon: ExpiryItem[];
}

export interface DemoVisit {
  id: string;
  full_name: string | null;
  phone: string | null;
  date: string;
  time_slot: string;
  status: string;
}

export interface LibraryQr {
  code: string;
  payload: string;
}

export interface HelpTopic {
  id: string;
  title: string;
}

export interface HelpAnswer {
  answer: { title: string; steps: string[] } | null;
  related: HelpTopic[];
  source: 'kb' | 'ollama';
}
