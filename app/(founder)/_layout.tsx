import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { useAuthStore } from '../../src/store/authStore';
import { homeForRole, panelForRole } from '../../src/components/common';

/** Founder panel guard: only super_admin accounts (founder + co-founder). */
export default function FounderLayout() {
  const { session, profile, isInitialized } = useAuthStore();
  if (!isInitialized) return null;
  if (!session) return <Redirect href="/(auth)/login" />;
  const role = profile?.role ?? (session.user as any)?.role;
  if (panelForRole(role) !== 'founder') return <Redirect href={homeForRole(role) as any} />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
