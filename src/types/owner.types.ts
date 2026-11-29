export interface OwnerLibrarySummary {
  id: string;
  name: string;
  students: number;
  seats_total: number;
  seats_occupied: number;
  occupancy_pct: number;
  earnings_month: number;
  expenses_month: number;
}

export interface TopStudent {
  member_id: string;
  name: string;
  library_name: string;
  present_days: number;
  attendance_pct: number;
}

export interface OwnerDashboard {
  earnings_month: number;
  earnings_total: number;
  expenses_month: number;
  students: number;
  seats_total: number;
  seats_occupied: number;
  libraries: OwnerLibrarySummary[];
  top_students: TopStudent[];
}

export interface OwnerLibrary {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
  opens_at: string | null;
  closes_at: string | null;
  latitude: number | null;
  longitude: number | null;
  attendance_radius_m: number | null;
  seats_total?: number;
  students?: number;
}

export type LibraryInput = Partial<Pick<OwnerLibrary,
  'name' | 'address' | 'city' | 'opens_at' | 'closes_at' | 'latitude' | 'longitude' | 'attendance_radius_m'>>;

export interface OwnerSeat {
  id: string;
  seat_number: string;
  is_allocated?: boolean;
}

export interface OwnerShift {
  id: string;
  name: string;
  start_time: string;
  end_time: string;
  price: number;
  capacity: number | null;
  is_active: boolean;
}

export type ShiftInput = Partial<Pick<OwnerShift, 'name' | 'start_time' | 'end_time' | 'price' | 'capacity' | 'is_active'>>;

export interface Librarian {
  id: string;
  profile_id: string | null;
  full_name: string;
  phone: string | null;
  library_id: string | null;
  library_name: string | null;
  is_active: boolean;
}

export interface LibrarianAttendance {
  profile_id: string;
  full_name: string;
  library_name: string | null;
  present: boolean;
  check_in_time: string | null;
}

export interface MoneyExpense {
  id: string;
  library_id: string;
  library_name: string | null;
  amount: number;
  category: string;
  note: string | null;
  expense_date: string;
  created_by_name?: string | null;
}

export interface MoneyCollection {
  id: string;
  library_name: string | null;
  member_name: string | null;
  amount: number;
  method: string;
  note: string | null;
  collected_on: string;
}
