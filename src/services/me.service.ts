import { api } from '../lib/api';
import type { Profile } from '../types/auth.types';

export interface MeProfile extends Profile {
  student_code?: string | null;
  education?: string | null;
  school_college?: string | null;
  course?: string | null;
  phone_verified?: boolean;
  email_verified?: boolean;
  notification_prefs?: Record<string, boolean>;
  organization_name?: string | null;
}

export interface SessionInfo {
  id: string;
  device: string | null;
  ip: string | null;
  created_at: string;
  last_seen_at: string | null;
  current?: boolean;
}

export type MeUpdate = Partial<Pick<MeProfile,
  'full_name' | 'email' | 'avatar_url' | 'education' | 'school_college' | 'course' |
  'emergency_contact_name' | 'emergency_contact_phone' | 'date_of_birth'>>;

export const meService = {
  get: () => api.get<MeProfile>('/me'),
  update: (data: MeUpdate) => api.patch<MeProfile>('/me', data),
  changePassword: (current_password: string, new_password: string) =>
    api.post('/me/password', { current_password, new_password }),
  sessions: () => api.get<SessionInfo[]>('/me/sessions'),
  revokeSession: (id: string) => api.delete(`/me/sessions/${id}`),
  updatePrefs: (prefs: Record<string, boolean>) => api.patch<MeProfile>('/me/notification-prefs', prefs),
  requestVerification: (channel: 'phone' | 'email') =>
    api.post<{ sent: boolean; dev_code?: string }>('/me/verify/request', { channel }),
  confirmVerification: (channel: 'phone' | 'email', code: string) =>
    api.post<{ verified: boolean }>('/me/verify/confirm', { channel, code }),
};
