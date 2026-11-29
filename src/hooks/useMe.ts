import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { meService, type MeUpdate } from '../services/me.service';
import { useAuthStore } from '../store/authStore';

export const useMe = () => useQuery({ queryKey: ['me'], queryFn: meService.get });

export function useUpdateMe() {
  const qc = useQueryClient();
  const setProfile = useAuthStore((s) => s.setProfile);
  return useMutation({
    mutationFn: (data: MeUpdate) => meService.update(data),
    onSuccess: (profile) => {
      qc.setQueryData(['me'], profile);
      if (profile) setProfile(profile);
    },
  });
}

export const useChangePassword = () =>
  useMutation({ mutationFn: (v: { current: string; next: string }) => meService.changePassword(v.current, v.next) });

export const useSessions = () => useQuery({ queryKey: ['me', 'sessions'], queryFn: meService.sessions });

export function useRevokeSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => meService.revokeSession(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['me', 'sessions'] }),
  });
}

export function useUpdatePrefs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (prefs: Record<string, boolean>) => meService.updatePrefs(prefs),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['me'] }),
  });
}

export const useRequestVerification = () =>
  useMutation({ mutationFn: (channel: 'phone' | 'email') => meService.requestVerification(channel) });

export function useConfirmVerification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { channel: 'phone' | 'email'; code: string }) => meService.confirmVerification(v.channel, v.code),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['me'] }),
  });
}
