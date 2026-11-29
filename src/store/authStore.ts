import { create } from 'zustand';
import type { Profile, UserRole } from '../types/auth.types';
import { ROLE_PERMISSIONS, type Permission } from '../constants/roles';

interface JwtSession {
  access_token: string;
  user: Profile;
}

interface AuthState {
  session: JwtSession | null;
  user: Profile | null;
  profile: Profile | null;
  isLoading: boolean;
  isInitialized: boolean;
  setSession: (session: JwtSession | null) => void;
  setProfile: (profile: Profile | null) => void;
  setLoading: (loading: boolean) => void;
  setInitialized: (initialized: boolean) => void;
  reset: () => void;
  hasRole: (roles: UserRole[]) => boolean;
  can: (permission: Permission) => boolean;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  user: null,
  profile: null,
  isLoading: false,
  isInitialized: false,

  setSession: (session) => set({ session, user: session?.user ?? null }),
  setProfile: (profile) => set({ profile }),
  setLoading: (isLoading) => set({ isLoading }),
  setInitialized: (isInitialized) => set({ isInitialized }),

  reset: () => set({ session: null, user: null, profile: null }),

  hasRole: (roles) => {
    const { profile } = get();
    return profile ? roles.includes(profile.role as UserRole) : false;
  },

  can: (permission) => {
    const { profile } = get();
    if (!profile) return false;
    return ROLE_PERMISSIONS[profile.role]?.includes(permission) ?? false;
  },
}));
