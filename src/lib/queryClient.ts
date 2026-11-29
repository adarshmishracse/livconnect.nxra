import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2,     // 2 minutes
      gcTime: 1000 * 60 * 10,       // 10 minutes
      retry: 2,
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
      refetchOnWindowFocus: false,
      refetchOnMount: true,
    },
    mutations: {
      retry: 0,
    },
  },
});

export const QueryKeys = {
  profile: ['profile'],
  organization: ['organization'],
  libraries: ['libraries'],
  library: (id: string) => ['library', id],
  branches: (libraryId?: string) => ['branches', libraryId],
  branch: (id: string) => ['branch', id],
  shifts: (branchId?: string) => ['shifts', branchId],
  shift: (id: string) => ['shift', id],
  shiftOccupancy: (shiftId: string, date?: string) => ['shift-occupancy', shiftId, date],
  branchShiftSummary: (branchId: string, date?: string) => ['branch-shifts', branchId, date],
  seats: (branchId?: string) => ['seats', branchId],
  seat: (id: string) => ['seat', id],
  seatAllocations: (seatId?: string) => ['seat-allocations', seatId],
  members: (filters?: object) => ['members', filters],
  member: (id: string) => ['member', id],
  memberMemberships: (memberId: string) => ['member-memberships', memberId],
  memberships: (filters?: object) => ['memberships', filters],
  membership: (id: string) => ['membership', id],
  membershipPlans: ['membership-plans'],
  attendanceToday: (branchId?: string) => ['attendance-today', branchId],
  attendanceMember: (memberId: string) => ['attendance-member', memberId],
  attendanceReport: (filters?: object) => ['attendance-report', filters],
  payments: (filters?: object) => ['payments', filters],
  dashboardStats: (orgId?: string, branchId?: string) => ['dashboard-stats', orgId, branchId],
  revenueReport: (filters?: object) => ['revenue-report', filters],
  staff: {
    list: (branchId?: string) => ['staff', branchId],
    detail: (id: string) => ['staff', id],
  },
  notifications: {
    all: (userId: string) => ['notifications', userId],
    unread: (userId: string) => ['notifications-unread', userId],
  },
};
