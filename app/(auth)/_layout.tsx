import { Redirect, Stack, useGlobalSearchParams } from 'expo-router';
import { useAuthStore } from '../../src/store/authStore';
import { homeForRole } from '../../src/components/common';

export default function AuthLayout() {
  const { session, profile, isInitialized } = useAuthStore();
  const { next } = useGlobalSearchParams<{ next?: string }>();

  if (isInitialized && session) {
    const target = typeof next === 'string' && next.startsWith('/') && !next.startsWith('//')
      ? next
      : homeForRole(profile?.role ?? (session.user as any)?.role);
    return <Redirect href={target as any} />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
