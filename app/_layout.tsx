import React, { useEffect } from 'react';
import { Stack, router } from 'expo-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { queryClient } from '../src/lib/queryClient';
import { setUnauthorizedHandler } from '../src/lib/api';
import { useAuthStore } from '../src/store/authStore';
import { useLibraryStore } from '../src/store/libraryStore';
import { useUIStore } from '../src/store/uiStore';
import { authService } from '../src/services/auth.service';
import { ToastContainer } from '../src/components/ui/Toast';

export default function RootLayout() {
  const { setSession, setProfile, setInitialized } = useAuthStore();

  useEffect(() => {
    authService.getMe().then((profile) => {
      if (profile) {
        setSession({ access_token: '', user: profile });
        setProfile(profile);
      }
    }).finally(() => setInitialized(true));

    // Expired or revoked session (e.g. signed out from another device, or deactivated by a founder).
    setUnauthorizedHandler(() => {
      useAuthStore.getState().reset();
      useLibraryStore.getState().reset();
      queryClient.clear();
      useUIStore.getState().addToast({ type: 'info', message: 'Your session ended. Please log in again.' });
      router.replace('/(auth)/login');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false }} />
          <ToastContainer />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
