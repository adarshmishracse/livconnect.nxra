import { api } from '../lib/api';

export type SupportType = 'technical' | 'feedback' | 'contact_owner' | 'contact_librarian';

export interface SupportRequest {
  id: string;
  ticket_no?: string;
  type: SupportType;
  subject: string;
  message: string;
  status: 'open' | 'closed';
  response?: string | null;
  created_at: string;
}

export interface HelpTopic { id: string; title: string }
export interface HelpAnswer {
  answer: { title: string; steps: string[] } | null;
  related: HelpTopic[];
  source?: string;
}

function unwrap<T>(v: any): T[] {
  return Array.isArray(v) ? v : Array.isArray(v?.items) ? v.items : [];
}

export const supportService = {
  create: (data: { type: SupportType; subject: string; message: string }) => api.post<SupportRequest>('/support', data),
  mine: async () => unwrap<SupportRequest>(await api.get('/support/mine')),
  helpTopics: async () => unwrap<HelpTopic>(await api.get('/help/topics')),
  ask: (question: string) => api.post<HelpAnswer>('/help/ask', { question }),
};

export const SUPPORT_URL = 'https://nxra.in/contact';
