import React from 'react';
import { PanelDrawerLayout, type DrawerGroup } from '../../../../src/components/common';
import { useFounderSupport } from '../../../../src/hooks/useFounder';

const TITLES = {
  dashboard: 'Dashboard',
  users: 'All Accounts',
  businesses: 'Businesses',
  libraries: 'Libraries',
  activity: 'Activity Logs',
  support: 'Support Requests',
  announcements: 'Announcements',
  profile: 'Profile & Settings',
};

export default function FounderDrawerLayout() {
  const support = useFounderSupport();
  const openTickets = (support.data ?? []).filter((s) => s.status === 'open').length;
  const groups: DrawerGroup[] = [
    { items: [{ label: 'Dashboard', icon: 'grid-outline', href: '/founder/dashboard' }] },
    {
      title: 'Platform',
      items: [
        { label: 'All Accounts', icon: 'people-outline', href: '/founder/users' },
        { label: 'Businesses', icon: 'briefcase-outline', href: '/founder/businesses' },
        { label: 'Libraries', icon: 'library-outline', href: '/founder/libraries' },
      ],
    },
    {
      title: 'Oversight',
      items: [
        { label: 'Activity Logs', icon: 'pulse-outline', href: '/founder/activity' },
        { label: 'Support Requests', icon: 'help-buoy-outline', href: '/founder/support', badge: openTickets },
        { label: 'Announcements', icon: 'megaphone-outline', href: '/founder/announcements' },
      ],
    },
    { title: 'Account', items: [{ label: 'Profile & Settings', icon: 'person-circle-outline', href: '/founder/profile' }] },
  ];
  return <PanelDrawerLayout panel="founder" groups={groups} titles={TITLES} />;
}
