import { Platform } from 'react-native';
import { api, setToken, clearToken } from '../lib/api';
import type { Profile } from '../types/auth.types';

export type AccountType = 'owner' | 'student';

export interface RegisterPayload {
  account_type: AccountType;
  full_name: string;
  phone: string;
  email?: string;
  password: string;
  business_name?: string;
  date_of_birth?: string;
  education?: string;
  school_college?: string;
  course?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  avatar_url?: string;
}

const device = () => `LivConnect ${Platform.OS === 'web' ? 'Web' : Platform.OS === 'ios' ? 'iPhone' : 'Android'}`;

async function startSession(data: { token: string; user: Profile }) {
  await setToken(data.token);
  return { session: { access_token: data.token, user: data.user }, user: data.user };
}

export const authService = {
  async signIn({ identifier, password }: { identifier: string; password: string }) {
    const data = await api.post<{ token: string; user: Profile }>('/auth/login', { identifier, password, device: device() });
    return startSession(data);
  },

  async register(payload: RegisterPayload) {
    const body = Object.fromEntries(Object.entries(payload).filter(([, v]) => v !== undefined && v !== ''));
    const data = await api.post<{ token: string; user: Profile }>('/auth/register', body);
    return startSession(data);
  },

  async signOut() {
    try { await api.post('/auth/logout'); } catch { /* session may already be gone */ }
    await clearToken();
  },

  /** Current user, or null when not logged in / session expired. */
  async getMe(): Promise<Profile | null> {
    try {
      return await api.get<Profile>('/me');
    } catch {
      try { return await api.get<Profile>('/auth/me'); } catch { return null; }
    }
  },
};
