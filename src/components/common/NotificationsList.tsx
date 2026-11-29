import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, FlatList, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone, CardShadow } from '../../constants/colors';
import { useMarkAllRead, useMarkRead, useNotificationsList } from '../../hooks/useNotifications';
import type { AppNotification } from '../../services/notifications.service';
import { EmptyState, ErrorState, FilterChips, SkeletonList, Tap, type IconName, type ToneName } from './primitives';
import { relTime } from './format';

const KIND: Record<string, { icon: IconName; tone: ToneName }> = {
  booking: { icon: 'bookmark-outline', tone: 'info' },
  payment: { icon: 'wallet-outline', tone: 'success' },
  payment_due: { icon: 'alert-circle-outline', tone: 'warning' },
  membership_expiry: { icon: 'time-outline', tone: 'warning' },
  announcement: { icon: 'megaphone-outline', tone: 'purple' },
  complaint: { icon: 'chatbubble-ellipses-outline', tone: 'info' },
  expense: { icon: 'receipt-outline', tone: 'warning' },
  warning: { icon: 'warning-outline', tone: 'error' },
  system: { icon: 'notifications-outline', tone: 'neutral' },
};

function kindOf(n: AppNotification) {
  const k = String(n.data?.kind ?? n.data?.category ?? n.type ?? 'system');
  return KIND[k] ?? (k.includes('pay') ? KIND.payment! : k.includes('book') ? KIND.booking! : KIND.system!);
}

type Filter = 'all' | 'unread';

/** Full notifications screen body (list + All/Unread filter + mark all read). */
export function NotificationsList() {
  const q = useNotificationsList();
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const [filter, setFilter] = useState<Filter>('all');
  const items = useMemo(() => (q.data ?? []).filter((n) => filter === 'all' || !n.is_read), [q.data, filter]);
  const unread = (q.data ?? []).filter((n) => !n.is_read).length;

  return (
    <View style={styles.flex}>
      <View style={styles.top}>
        <FilterChips
          options={[{ label: 'All', value: 'all', count: q.data?.length ?? 0 }, { label: 'Unread', value: 'unread', count: unread }]}
          value={filter} onChange={setFilter}
        />
        {unread > 0 && (
          <Pressable onPress={() => markAll.mutate()} hitSlop={8} disabled={markAll.isPending}>
            <Text style={styles.markAll}>Mark all read</Text>
          </Pressable>
        )}
      </View>
      {q.isLoading ? <View style={{ padding: 16 }}><SkeletonList rows={5} /></View> : q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n) => n.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => q.refetch()} tintColor={Product.blueBright} />}
          ListEmptyComponent={<EmptyState icon="notifications-off-outline" title={filter === 'unread' ? 'All caught up' : 'No notifications yet'} message="Updates about bookings, payments and announcements appear here." />}
          renderItem={({ item }) => {
            const k = kindOf(item);
            const t = Tone[k.tone];
            return (
              <Tap
                onPress={() => !item.is_read && markRead.mutate(item.id)}
                style={[styles.card, !item.is_read && styles.unreadCard]}
              >
                <View style={[styles.icon, { backgroundColor: t.bg }]}><Ionicons name={k.icon} size={18} color={t.fg} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={styles.titleRow}>
                    <Text style={[styles.title, !item.is_read && { fontWeight: '800' }]} numberOfLines={1}>{item.title}</Text>
                    <Text style={styles.time}>{relTime(item.created_at)}</Text>
                  </View>
                  <Text style={styles.body} numberOfLines={3}>{item.body}</Text>
                </View>
                {!item.is_read && <View style={styles.dot} />}
              </Tap>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Product.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6, gap: 10 },
  markAll: { fontSize: 13, fontWeight: '700', color: Product.blue },
  list: { padding: 16, paddingTop: 8, gap: 10, flexGrow: 1 },
  card: { flexDirection: 'row', gap: 12, backgroundColor: '#fff', borderRadius: 16, padding: 14, ...CardShadow },
  unreadCard: { borderLeftWidth: 3, borderLeftColor: Product.blueBright },
  icon: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 14.5, fontWeight: '700', color: UI.text },
  time: { fontSize: 11, color: UI.textFaint },
  body: { fontSize: 13, color: UI.textMuted, marginTop: 3, lineHeight: 18 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Product.blueBright, marginTop: 6 },
});
