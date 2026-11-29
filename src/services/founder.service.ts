import { api } from '../lib/api';

export interface FounderDashboard {
  counts: {
    organizations: number; owners: number; libraries: number; active_libraries: number; librarians: number; students: number;
    active_memberships: number; deactivated_accounts: number; open_support: number;
  };
  collections: { month: number; all_time: number };
  growth: { month: string; owners: number; students: number; librarians: number }[];
  recent_signups: { id: string; full_name: string; role: string; phone?: string; organization_name?: string | null; created_at: string }[];
}

/** Role filter groups understood by GET /founder/users. */
export type FounderRoleGroup = 'founder' | 'owner' | 'librarian' | 'student';

export interface FounderUser {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  role: string;
  is_active: boolean;
  avatar_url?: string | null;
  organization_id?: string | null;
  organization_name?: string | null;
  last_login_at?: string | null;
  created_at: string;
  deleted_at?: string | null;
}

export interface FounderUserDetail extends FounderUser {
  student_code?: string | null;
  organization_status?: string | null;
  libraries: { id: string; name: string; city?: string | null; status?: string }[];
  memberships: { membership_no: string; library_name: string; start_date: string; end_date: string; status: string }[];
  sessions: { id: string; device: string | null; ip: string | null; created_at: string; last_seen_at: string | null; revoked_at: string | null }[];
  recent_activity: { action: string; resource_type: string | null; created_at: string }[];
}

export interface FounderOrg {
  id: string;
  name: string;
  status: string;
  is_active: boolean;
  owners: { id: string; full_name: string; phone: string | null }[] | null;
  libraries: number;
  students: number;
  librarians: number;
  collections_month: number;
  created_at: string;
}

export interface FounderLibrary {
  id: string;
  name: string;
  city?: string | null;
  address?: string | null;
  organization_name?: string | null;
  status: string;
  total_seats?: number;
  students?: number;
  active_students?: number;
  created_at?: string;
}

export interface ActivityLog {
  id: string;
  user_name?: string | null;
  user_id?: string | null;
  role?: string | null;
  action: string;
  resource_type?: string | null;
  resource_id?: string | null;
  library_name?: string | null;
  organization_name?: string | null;
  old_values?: Record<string, any> | null;
  new_values?: Record<string, any> | null;
  created_at: string;
}

export interface FounderSupport {
  id: string;
  ticket_no?: string;
  type: string;
  subject: string;
  message: string;
  status: 'open' | 'closed';
  response?: string | null;
  full_name?: string | null;
  role?: string | null;
  phone?: string | null;
  organization_name?: string | null;
  responded_by_name?: string | null;
  created_at: string;
}

export type AnnouncementAudience = 'everyone' | 'owners' | 'librarians' | 'students';

export interface FounderAnnouncement {
  id: string;
  title: string;
  message: string;
  audience: string;
  created_at: string;
  recipients?: number;
}

function unwrap<T>(v: any): T[] {
  return Array.isArray(v) ? v : Array.isArray(v?.items) ? v.items : Array.isArray(v?.rows) ? v.rows : [];
}

export const founderService = {
  dashboard: () => api.get<FounderDashboard>('/founder/dashboard'),
  users: async (params: { role?: FounderRoleGroup; search?: string; status?: 'active' | 'inactive' | 'deleted' }) =>
    (await api.getPaginated<FounderUser>('/founder/users', { ...params, limit: 100 })).data,
  user: (id: string) => api.get<FounderUserDetail>(`/founder/users/${id}`),
  setUserActive: (id: string, is_active: boolean) => api.patch(`/founder/users/${id}`, { is_active }),
  deleteUser: (id: string) => api.delete(`/founder/users/${id}`),
  resetPassword: (id: string, new_password: string) => api.post(`/founder/users/${id}/reset-password`, { new_password }),
  organizations: async () => unwrap<FounderOrg>(await api.get('/founder/organizations')),
  setOrgActive: (id: string, is_active: boolean) => api.patch(`/founder/organizations/${id}`, { is_active }),
  libraries: async () => unwrap<FounderLibrary>(await api.get('/founder/libraries')),
  setLibraryStatus: (id: string, status: 'active' | 'inactive') => api.patch(`/founder/libraries/${id}`, { status }),
  activity: async (params: { search?: string; role?: FounderRoleGroup }) =>
    (await api.getPaginated<ActivityLog>('/founder/activity', { ...params, limit: 100 })).data,
  support: async () => unwrap<FounderSupport>(await api.get('/founder/support')),
  updateSupport: (id: string, data: { status?: 'open' | 'closed'; response?: string }) => api.patch(`/founder/support/${id}`, data),
  announcements: async () => unwrap<FounderAnnouncement>(await api.get('/founder/announcements')),
  announce: (data: { title: string; message: string; audience: AnnouncementAudience }) =>
    api.post<FounderAnnouncement>('/founder/announcements', data),
};
