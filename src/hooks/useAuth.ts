import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../store/authStore';
import { useLibraryStore } from '../store/libraryStore';
import { authService, type RegisterPayload } from '../services/auth.service';

/** Logs in and stores the session; the auth layout then redirects by role. */
export function useLogin() {
  const queryClient = useQueryClient();
  const { setSession, setProfile } = useAuthStore();
  return useMutation({
    mutationFn: (credentials: { identifier: string; password: string }) => authService.signIn(credentials),
    onSuccess: (data) => {
      queryClient.clear();
      setSession(data.session);
      setProfile(data.user);
    },
  });
}

/** Creates an owner or student account and signs straight in. */
export function useRegister() {
  const queryClient = useQueryClient();
  const { setSession, setProfile } = useAuthStore();
  return useMutation({
    mutationFn: (payload: RegisterPayload) => authService.register(payload),
    onSuccess: (data) => {
      queryClient.clear();
      setSession(data.session);
      setProfile(data.user);
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  const { reset } = useAuthStore();
  return useMutation({
    mutationFn: () => authService.signOut(),
    onSettled: () => {
      reset();
      useLibraryStore.getState().reset();
      queryClient.clear();
    },
  });
}

export function useCurrentRole() {
  return useAuthStore((s) => s.profile?.role);
}

export function useOrgId(): string | null {
  return useAuthStore((s) => s.profile?.organization_id ?? null);
}
