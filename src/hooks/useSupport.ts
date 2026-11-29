import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supportService, type SupportType } from '../services/support.service';

export const useMySupport = () => useQuery({ queryKey: ['support', 'mine'], queryFn: supportService.mine });

export function useCreateSupport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { type: SupportType; subject: string; message: string }) => supportService.create(v),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['support', 'mine'] }),
  });
}

export const useHelpTopicsList = () =>
  useQuery({ queryKey: ['help', 'topics'], queryFn: supportService.helpTopics, staleTime: 10 * 60 * 1000 });

export const useAsk = () => useMutation({ mutationFn: (q: string) => supportService.ask(q) });
