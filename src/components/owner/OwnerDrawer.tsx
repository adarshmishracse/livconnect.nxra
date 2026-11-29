import React from 'react';
import { PanelDrawerLayout, type DrawerGroup } from '../common';

// Order and grouping follow the owner sidebar in the user's spec (I Dashboard, II All Libraries,
// III Membership Plans & Pricing, IV Settings). Route names are the files in app/(owner)/owner/(drawer).
export const OWNER_GROUPS: DrawerGroup[] = [
  { items: [{ label: 'Dashboard', icon: 'grid-outline', href: '/owner/dashboard' }] },
  {
    title: 'All Libraries',
    items: [
      { label: 'Libraries & Details', icon: 'business-outline', href: '/owner/libraries' },
      { label: 'Floor & Seat Management', icon: 'layers-outline', href: '/owner/floors' },
      { label: 'Librarian Management', icon: 'id-card-outline', href: '/owner/librarians' },
      { label: 'All Students', icon: 'people-outline', href: '/owner/students' },
    ],
  },
  {
    title: 'Membership Plans & Pricing',
    items: [
      { label: 'Plans & Pricing', icon: 'pricetags-outline', href: '/owner/pricing' },
      { label: 'Revenue & Collections', icon: 'wallet-outline', href: '/owner/revenue' },
      { label: 'Expense Management', icon: 'receipt-outline', href: '/owner/expenses' },
      { label: 'Reports & Analytics', icon: 'bar-chart-outline', href: '/owner/reports' },
    ],
  },
  {
    title: 'Settings',
    items: [
      { label: 'Settings', icon: 'settings-outline', href: '/owner/settings' },
      { label: 'Owner Profile', icon: 'person-circle-outline', href: '/owner/profile' },
      { label: 'Help & Support', icon: 'help-buoy-outline', href: '/owner/support' },
      { label: 'Notifications & Announcements', icon: 'megaphone-outline', href: '/owner/announcements' },
      { label: 'Activity Logs', icon: 'time-outline', href: '/owner/activity' },
    ],
  },
];

export const OWNER_TITLES: Record<string, string> = {
  dashboard: 'Dashboard', libraries: 'All Libraries', floors: 'Floor & Seat Management', librarians: 'Librarian Management',
  students: 'All Students', pricing: 'Plans & Pricing', revenue: 'Revenue & Collections', expenses: 'Expense Management',
  reports: 'Reports & Analytics', settings: 'Settings', profile: 'Owner Profile', support: 'Help & Support',
  announcements: 'Notifications & Announcements', activity: 'Activity Logs',
};

export function OwnerDrawerLayout() {
  return <PanelDrawerLayout panel="owner" groups={OWNER_GROUPS} titles={OWNER_TITLES} panelTitle="Owner Panel" />;
}
