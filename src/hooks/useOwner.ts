import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ownerService } from '../services/owner.service';

type Q = Record<string, string | number | boolean | undefined | null>;
const clean = (q: Q) => Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== null && v !== ''));

export const ownerKeys = {
  all: ['owner'] as const,
  dashboard: (q: Q) => ['owner', 'dashboard', clean(q)] as const,
  libraries: (q: Q = {}) => ['owner', 'libraries', clean(q)] as const,
  library: (id?: string) => ['owner', 'library', id] as const,
  libraryTab: (id: string, tab: string) => ['owner', 'library', id, tab] as const,
  holidays: (id?: string) => ['owner', 'holidays', id] as const,
  floors: (libraryId?: string) => ['owner', 'floors', libraryId] as const,
  seats: (floorId?: string, shiftId?: string) => ['owner', 'seats', floorId, shiftId] as const,
  seatHistory: (id?: string) => ['owner', 'seat-history', id] as const,
  shifts: (libraryId?: string) => ['owner', 'shifts', libraryId] as const,
  librarians: (q: Q = {}) => ['owner', 'librarians', clean(q)] as const,
  librarian: (id?: string) => ['owner', 'librarian', id] as const,
  students: (q: Q = {}) => ['owner', 'students', clean(q)] as const,
  student: (id?: string) => ['owner', 'student', id] as const,
  plans: (libraryId?: string) => ['owner', 'plans', libraryId] as const,
  pricing: (libraryId?: string) => ['owner', 'pricing', libraryId] as const,
  revenueSummary: (q: Q) => ['owner', 'revenue-summary', clean(q)] as const,
  revenuePayments: (q: Q) => ['owner', 'revenue-payments', clean(q)] as const,
  revenueChart: (q: Q) => ['owner', 'revenue-chart', clean(q)] as const,
  expenseSummary: (q: Q = {}) => ['owner', 'expense-summary', clean(q)] as const,
  expenses: (q: Q = {}) => ['owner', 'expenses', clean(q)] as const,
  expense: (id?: string) => ['owner', 'expense', id] as const,
  report: (type: string, q: Q) => ['owner', 'report', type, clean(q)] as const,
  announcements: ['owner', 'announcements'] as const,
  activity: (q: Q) => ['owner', 'activity', clean(q)] as const,
  settings: ['owner', 'settings'] as const,
};

export const useOwnerDashboard = (q: Q) => useQuery({ queryKey: ownerKeys.dashboard(q), queryFn: () => ownerService.dashboard(clean(q)) });
export const useLibraries = (q: Q = {}) => useQuery({ queryKey: ownerKeys.libraries(q), queryFn: () => ownerService.libraries(clean(q)) });
export const useLibrary = (id?: string) => useQuery({ queryKey: ownerKeys.library(id), queryFn: () => ownerService.library(id!), enabled: !!id });
export const useLibraryTab = (id: string | undefined, tab: 'students' | 'librarians' | 'revenue' | 'expenses' | 'attendance', enabled = true) =>
  useQuery({ queryKey: ownerKeys.libraryTab(id ?? '', tab), queryFn: () => ownerService.libraryTab(id!, tab), enabled: !!id && enabled });
export const useHolidays = (id?: string) => useQuery({ queryKey: ownerKeys.holidays(id), queryFn: () => ownerService.holidays(id!), enabled: !!id });
export const useFloors = (libraryId?: string) => useQuery({ queryKey: ownerKeys.floors(libraryId), queryFn: () => ownerService.floors(libraryId!), enabled: !!libraryId });
export const useFloorSeats = (floorId?: string, shiftId?: string) =>
  useQuery({ queryKey: ownerKeys.seats(floorId, shiftId), queryFn: () => ownerService.floorSeats(floorId!, shiftId), enabled: !!floorId });
export const useSeatHistory = (id?: string) => useQuery({ queryKey: ownerKeys.seatHistory(id), queryFn: () => ownerService.seatHistory(id!), enabled: !!id });
export const useShifts = (libraryId?: string) => useQuery({ queryKey: ownerKeys.shifts(libraryId), queryFn: () => ownerService.shifts(libraryId!), enabled: !!libraryId });
export const useLibrarians = (q: Q = {}) => useQuery({ queryKey: ownerKeys.librarians(q), queryFn: () => ownerService.librarians(clean(q)) });
export const useLibrarian = (id?: string) => useQuery({ queryKey: ownerKeys.librarian(id), queryFn: () => ownerService.librarian(id!), enabled: !!id });
export const useStudents = (q: Q = {}) => useQuery({ queryKey: ownerKeys.students(q), queryFn: () => ownerService.students(clean(q)) });
export const useStudent = (id?: string) => useQuery({ queryKey: ownerKeys.student(id), queryFn: () => ownerService.student(id!), enabled: !!id });
export const usePlans = (libraryId?: string) => useQuery({ queryKey: ownerKeys.plans(libraryId), queryFn: () => ownerService.plans(libraryId!), enabled: !!libraryId });
export const usePricing = (libraryId?: string) => useQuery({ queryKey: ownerKeys.pricing(libraryId), queryFn: () => ownerService.pricing(libraryId) });
export const useRevenueSummary = (q: Q) => useQuery({ queryKey: ownerKeys.revenueSummary(q), queryFn: () => ownerService.revenueSummary(clean(q)) });
export const useRevenuePayments = (q: Q) => useQuery({ queryKey: ownerKeys.revenuePayments(q), queryFn: () => ownerService.revenuePayments(clean(q)) });
export const useRevenueChart = (q: Q) => useQuery({ queryKey: ownerKeys.revenueChart(q), queryFn: () => ownerService.revenueChart(clean(q)) });
export const useExpenseSummary = (q: Q = {}) => useQuery({ queryKey: ownerKeys.expenseSummary(q), queryFn: () => ownerService.expenseSummary(clean(q)) });
export const useExpenses = (q: Q = {}) => useQuery({ queryKey: ownerKeys.expenses(q), queryFn: () => ownerService.expenses(clean(q)) });
export const useExpense = (id?: string) => useQuery({ queryKey: ownerKeys.expense(id), queryFn: () => ownerService.expense(id!), enabled: !!id });
export const useReport = (type: string, q: Q) => useQuery({ queryKey: ownerKeys.report(type, q), queryFn: () => ownerService.report(type, clean(q)), enabled: !!type });
export const useAnnouncements = () => useQuery({ queryKey: ownerKeys.announcements, queryFn: ownerService.announcements });
export const useActivity = (q: Q) => useQuery({ queryKey: ownerKeys.activity(q), queryFn: () => ownerService.activity(clean(q)) });
export const useOwnerSettings = () => useQuery({ queryKey: ownerKeys.settings, queryFn: ownerService.settings });

/** Mutation that refreshes every owner query on success — owner data is small and interlinked. */
export function useOwnerMutation<TVars, TRes = unknown>(fn: (v: TVars) => Promise<TRes>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: ownerKeys.all }) });
}
