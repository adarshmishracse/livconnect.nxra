import { api } from '../lib/api';

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  type?: string | null;
  data?: Record<string, any> | null;
  is_read: boolean;
  created_at: string;
}

function unwrap<T>(v: any): T[] {
  return Array.isArray(v) ? v : Array.isArray(v?.items) ? v.items : [];
}

export const notificationsService = {
  list: async (unread?: boolean) => unwrap<AppNotification>(await api.get('/notifications', unread ? { unread: true } : undefined)),
  unreadCount: async () => {
    const r = await api.get<any>('/notifications/unread-count');
    return typeof r === 'number' ? r : Number(r?.count ?? r?.unread ?? 0);
  },
  markRead: (id: string) => api.patch(`/notifications/${id}/read`, {}),
  markAllRead: () => api.patch('/notifications/read-all', {}),
};
