import { api } from '../lib/api';
import type { HelpAnswer, HelpTopic } from '../types/manager.types';

export const helpService = {
  topics: () => api.get<HelpTopic[]>('/help/topics'),
  ask: (question: string) => api.post<HelpAnswer>('/help/ask', { question }),
};
