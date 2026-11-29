import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { useAuthStore } from '../../src/store/authStore';

const LIBRARIAN_ROLES = ['librarian', 'branch_manager', 'staff'];

// Librarian Panel (L1–L16): only librarian accounts; everyone else goes back to the role router.
export default function LibrarianLayout() {
  const { session, profile, isInitialized } = useAuthStore();
  if (!isInitialized) return null;
  if (!session) return <Redirect href="/(auth)/login" />;
  const role = profile?.role ?? (session.user as any)?.role;
  if (!LIBRARIAN_ROLES.includes(role)) return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
