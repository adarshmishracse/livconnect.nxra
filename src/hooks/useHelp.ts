import { useMutation, useQuery } from '@tanstack/react-query';
import { helpService } from '../services/help.service';

export const useHelpTopics = () =>
  useQuery({ queryKey: ['help', 'topics'], queryFn: helpService.topics, staleTime: 10 * 60 * 1000 });

export const useAskHelp = () => useMutation({ mutationFn: helpService.ask });
