import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { studentService, type LibraryFilters, type TodoInput } from '../services/student.service';

const k = {
  dashboard: ['student', 'dashboard'] as const,
  libraries: (f: LibraryFilters) => ['student', 'libraries', f] as const,
  library: (id: string) => ['student', 'library', id] as const,
  floors: (id: string) => ['student', 'floors', id] as const,
  seats: (floorId: string, shiftId: string, planId?: string) => ['student', 'seats', floorId, shiftId, planId] as const,
  quote: (seatId: string, shiftId: string, planId: string, renewal: boolean) => ['student', 'quote', seatId, shiftId, planId, renewal] as const,
  bookings: ['student', 'bookings'] as const,
  booking: (id: string) => ['student', 'booking', id] as const,
  memberships: ['student', 'memberships'] as const,
  attendanceStatus: ['student', 'attendance-status'] as const,
  attendanceHistory: (month: string) => ['student', 'attendance-history', month] as const,
  payments: ['student', 'payments'] as const,
  todos: ['student', 'todos'] as const,
  notes: ['student', 'notes'] as const,
  complaints: ['student', 'complaints'] as const,
  complaint: (id: string) => ['student', 'complaint', id] as const,
};

export const useStudentDashboard = () => useQuery({ queryKey: k.dashboard, queryFn: studentService.dashboard });

export const useLibraries = (f: LibraryFilters) =>
  useQuery({ queryKey: k.libraries(f), queryFn: () => studentService.libraries(f), placeholderData: (prev) => prev });
export const useLibrary = (id?: string) =>
  useQuery({ queryKey: k.library(id ?? ''), queryFn: () => studentService.library(id!), enabled: !!id });
export const useFloors = (libraryId?: string) =>
  useQuery({ queryKey: k.floors(libraryId ?? ''), queryFn: () => studentService.floors(libraryId!), enabled: !!libraryId });
export const useSeats = (floorId?: string, shiftId?: string, planId?: string) =>
  useQuery({
    queryKey: k.seats(floorId ?? '', shiftId ?? '', planId),
    queryFn: () => studentService.seats(floorId!, shiftId!, planId),
    enabled: !!floorId && !!shiftId,
  });
export const useQuote = (seatId?: string, shiftId?: string, planId?: string, renewal = false) =>
  useQuery({
    queryKey: k.quote(seatId ?? '', shiftId ?? '', planId ?? '', renewal),
    queryFn: () => studentService.quote(seatId!, shiftId!, planId!, renewal),
    enabled: !!seatId && !!shiftId && !!planId,
  });

export const useBookings = () => useQuery({ queryKey: k.bookings, queryFn: studentService.bookings });
export const useBooking = (id?: string) =>
  useQuery({ queryKey: k.booking(id ?? ''), queryFn: () => studentService.booking(id!), enabled: !!id });

export const useMemberships = () => useQuery({ queryKey: k.memberships, queryFn: studentService.memberships });
export const useAttendanceStatus = () => useQuery({ queryKey: k.attendanceStatus, queryFn: studentService.attendanceStatus });
export const useAttendanceHistory = (month: string) =>
  useQuery({ queryKey: k.attendanceHistory(month), queryFn: () => studentService.attendanceHistory(month) });
export const usePayments = () => useQuery({ queryKey: k.payments, queryFn: studentService.payments });
export const useTodos = () => useQuery({ queryKey: k.todos, queryFn: studentService.todos });
export const useNotes = () => useQuery({ queryKey: k.notes, queryFn: studentService.notes });
export const useComplaints = () => useQuery({ queryKey: k.complaints, queryFn: studentService.complaints });
export const useComplaint = (id?: string) =>
  useQuery({ queryKey: k.complaint(id ?? ''), queryFn: () => studentService.complaint(id!), enabled: !!id });

/** Mutation that refreshes the given student queries afterwards. */
function useStudentMutation<TVars, TRes>(fn: (v: TVars) => Promise<TRes>, invalidate: readonly (readonly string[])[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => { invalidate.forEach((key) => qc.invalidateQueries({ queryKey: key as string[] })); },
  });
}

export const useCreateBooking = () =>
  useStudentMutation(studentService.createBooking, [k.bookings, k.dashboard, ['student', 'seats']]);
export const useCancelBooking = () =>
  useStudentMutation((id: string) => studentService.cancelBooking(id), [k.bookings, k.dashboard, ['student', 'booking']]);
export const useRequestRenewal = () =>
  useStudentMutation((v: { membershipId: string; planId: string }) => studentService.requestRenewal(v.membershipId, v.planId), [k.memberships, k.bookings]);
export const useCheckIn = () =>
  useStudentMutation(
    (v: { latitude: number; longitude: number; accuracy: number | null }) => studentService.checkIn(v.latitude, v.longitude, v.accuracy),
    [k.attendanceStatus, k.dashboard, ['student', 'attendance-history']],
  );

export const useAddTodo = () => useStudentMutation((t: TodoInput) => studentService.addTodo(t), [k.todos, k.dashboard]);
export const useUpdateTodo = () =>
  useStudentMutation((v: { id: string; patch: TodoInput }) => studentService.updateTodo(v.id, v.patch), [k.todos, k.dashboard]);
export const useDeleteTodo = () => useStudentMutation((id: string) => studentService.deleteTodo(id), [k.todos, k.dashboard]);

export const useAddNote = () => useStudentMutation((n: { title: string; body?: string }) => studentService.addNote(n), [k.notes]);
export const useUpdateNote = () =>
  useStudentMutation((v: { id: string; title?: string; body?: string }) => studentService.updateNote(v.id, v), [k.notes]);
export const useDeleteNote = () => useStudentMutation((id: string) => studentService.deleteNote(id), [k.notes]);

export const useAddComplaint = () =>
  useStudentMutation(
    (c: { category: string; title: string; description: string; photos?: string[] }) => studentService.addComplaint(c),
    [k.complaints],
  );
