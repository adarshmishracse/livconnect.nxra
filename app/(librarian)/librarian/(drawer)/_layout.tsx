import React from 'react';
import { PanelDrawerLayout, type DrawerGroup } from '../../../../src/components/common';
import { useDashboard, useMyLibraries } from '../../../../src/hooks/useLibrarian';

// Sidebar in the order of the spec (L1–L16).
const LIBRARIAN_TITLES: Record<string, string> = {
  dashboard: 'Dashboard',
  shifts: 'Shift Management',
  students: 'Student Management',
  bookings: 'Booking Requests',
  seats: 'Seat Management',
  memberships: 'Membership Management',
  attendance: 'Attendance Management',
  collect: 'Payment Collection',
  payments: 'Payment History & Receipts',
  revenue: 'Revenue Reports',
  expenses: 'Expense Management',
  complaints: 'Complaint Management',
  announcements: 'Announcements & Notifications',
  profile: 'Librarian Profile',
  settings: 'Settings & Help',
};

export default function LibrarianDrawerLayout() {
  const { current } = useMyLibraries();
  const dash = useDashboard();
  const c = dash.data?.cards ?? {};

  const groups: DrawerGroup[] = [
    {
      title: 'Daily operations',
      items: [
        { label: 'Dashboard', icon: 'grid-outline', href: '/librarian/dashboard' },
        { label: 'Shift Management', icon: 'time-outline', href: '/librarian/shifts' },
        { label: 'Student Management', icon: 'people-outline', href: '/librarian/students' },
        { label: 'Booking Requests', icon: 'bookmark-outline', href: '/librarian/bookings', badge: c.pending_bookings || undefined },
        { label: 'Seat Management', icon: 'apps-outline', href: '/librarian/seats' },
        { label: 'Membership Management', icon: 'card-outline', href: '/librarian/memberships' },
        { label: 'Attendance Management', icon: 'location-outline', href: '/librarian/attendance' },
      ],
    },
    {
      title: 'Payments & expenses',
      items: [
        { label: 'Payment Collection', icon: 'cash-outline', href: '/librarian/collect' },
        { label: 'Payment History & Receipts', icon: 'receipt-outline', href: '/librarian/payments' },
        { label: 'Revenue Reports', icon: 'bar-chart-outline', href: '/librarian/revenue' },
        { label: 'Expense Management', icon: 'wallet-outline', href: '/librarian/expenses' },
      ],
    },
    {
      title: 'Communication',
      items: [
        { label: 'Complaint Management', icon: 'chatbubble-ellipses-outline', href: '/librarian/complaints', badge: c.pending_complaints || undefined },
        { label: 'Announcements & Notifications', icon: 'megaphone-outline', href: '/librarian/announcements' },
      ],
    },
    {
      title: 'Account',
      items: [
        { label: 'Librarian Profile', icon: 'person-circle-outline', href: '/librarian/profile' },
        { label: 'Settings & Help', icon: 'settings-outline', href: '/librarian/settings' },
      ],
    },
  ];

  return (
    <PanelDrawerLayout
      panel="librarian"
      panelTitle={current?.name ? `Librarian · ${current.name}` : 'Librarian Panel'}
      groups={groups}
      titles={LIBRARIAN_TITLES}
    />
  );
}
