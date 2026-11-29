import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { useAuthStore } from '../../src/store/authStore';

// Student panel guard: only logged-in members get in; everyone else goes back to the role router.
export default function StudentGroupLayout() {
  const { session, profile, isInitialized } = useAuthStore();

  if (!isInitialized) return null;
  if (!session) return <Redirect href="/(auth)/login" />;
  const role = profile?.role ?? (session.user as any)?.role;
  if (role && role !== 'member') return <Redirect href="/" />;

  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
