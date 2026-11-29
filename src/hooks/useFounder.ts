import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { founderService, type AnnouncementAudience, type FounderRoleGroup } from '../services/founder.service';

const K = ['founder'] as const;

export const useFounderDashboard = () => useQuery({ queryKey: [...K, 'dashboard'], queryFn: founderService.dashboard });
export const useFounderUsers = (p: { role?: FounderRoleGroup; search?: string; status?: 'active' | 'inactive' | 'deleted' }) =>
  useQuery({ queryKey: [...K, 'users', p], queryFn: () => founderService.users(p) });
export const useFounderUser = (id?: string) =>
  useQuery({ queryKey: [...K, 'user', id], queryFn: () => founderService.user(id!), enabled: !!id });
export const useFounderOrgs = () => useQuery({ queryKey: [...K, 'orgs'], queryFn: founderService.organizations });
export const useFounderLibraries = () => useQuery({ queryKey: [...K, 'libraries'], queryFn: founderService.libraries });
export const useFounderActivity = (p: { search?: string; role?: FounderRoleGroup }) =>
  useQuery({ queryKey: [...K, 'activity', p], queryFn: () => founderService.activity(p) });
export const useFounderSupport = () => useQuery({ queryKey: [...K, 'support'], queryFn: founderService.support });
export const useFounderAnnouncements = () => useQuery({ queryKey: [...K, 'announcements'], queryFn: founderService.announcements });

function useFounderMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: K }) });
}

export const useSetUserActive = () => useFounderMutation((v: { id: string; active: boolean }) => founderService.setUserActive(v.id, v.active));
export const useDeleteUser = () => useFounderMutation((id: string) => founderService.deleteUser(id));
export const useResetUserPassword = () => useFounderMutation((v: { id: string; password: string }) => founderService.resetPassword(v.id, v.password));
export const useSetOrgActive = () => useFounderMutation((v: { id: string; active: boolean }) => founderService.setOrgActive(v.id, v.active));
export const useSetLibraryStatus = () => useFounderMutation((v: { id: string; status: 'active' | 'inactive' }) => founderService.setLibraryStatus(v.id, v.status));
export const useUpdateSupport = () => useFounderMutation((v: { id: string; status?: 'open' | 'closed'; response?: string }) => founderService.updateSupport(v.id, v));
export const useFounderAnnounce = () => useFounderMutation((v: { title: string; message: string; audience: AnnouncementAudience }) => founderService.announce(v));
