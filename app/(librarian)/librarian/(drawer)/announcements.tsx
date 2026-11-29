import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Page, ActionButton, ListCard, ListRow, SectionTitle, EmptyState, QueryState, StatusPill, fmtDateTime } from '../../../../src/components/common';
import { Product, UI, CardShadow } from '../../../../src/constants/colors';
import { librarianService as svc } from '../../../../src/services/librarian.service';
import { useLibList } from '../../../../src/hooks/useLibrarian';
import { LibrarySwitcher } from '../../../../src/components/librarian/kit';

/** L14: announcement history with delivery status + entry to notifications. */
export default function AnnouncementsScreen() {
  const router = useRouter();
  const q = useLibList('announcements', svc.announcements);
  const items = q.data?.items ?? [];

  return (
    <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
      <LibrarySwitcher />
      <ActionButton label="Create announcement" icon="megaphone-outline" onPress={() => router.push('/librarian/announcement-new' as any)} />
      <ListCard style={{ marginTop: 14 }}>
        <ListRow icon="notifications-outline" title="My notifications" subtitle="Booking requests, payments, complaints, owner announcements"
          onPress={() => router.push('/librarian/notifications' as any)} last />
      </ListCard>

      <SectionTitle title="Announcement history" style={{ marginTop: 22 }} />
      <QueryState query={q} skeletonRows={4}>
        {items.length ? items.map((a: any) => (
          <View key={a.id} style={styles.card}>
            <View style={styles.head}>
              <View style={styles.icon}><Ionicons name="megaphone-outline" size={18} color={Product.blue} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={2}>{a.title}</Text>
                <Text style={styles.meta}>{fmtDateTime(a.starts_at ?? a.created_at)} · {a.target_audience}</Text>
              </View>
              <StatusPill status={a.delivery_status} label={a.delivery_status === 'delivered' ? 'Delivered' : a.delivery_status === 'scheduled' ? 'Scheduled' : 'Expired'} />
            </View>
            <Text style={styles.body} numberOfLines={4}>{a.message}</Text>
            <View style={styles.foot}>
              <Text style={styles.footText}><Ionicons name="paper-plane-outline" size={12} /> {a.delivered_count} delivered · {a.read_count} read</Text>
              {!!a.expires_at && <Text style={styles.footText}>Expires {fmtDateTime(a.expires_at)}</Text>}
            </View>
            {a.created_by_role !== 'librarian' && <Text style={styles.from}>From {a.created_by_name ?? 'the owner'}</Text>}
          </View>
        )) : <EmptyState icon="megaphone-outline" title="No announcements yet" message="Share timings, holidays or rules with your students."
          actionLabel="Create announcement" onAction={() => router.push('/librarian/announcement-new' as any)} />}
      </QueryState>
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 16, marginBottom: 12, ...CardShadow },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 38, height: 38, borderRadius: 12, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '800', color: UI.text },
  meta: { fontSize: 12, color: UI.textMuted, marginTop: 2 },
  body: { fontSize: 14, color: UI.textBody, marginTop: 12, lineHeight: 20 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  footText: { fontSize: 11.5, color: UI.textFaint, fontWeight: '600' },
  from: { fontSize: 11.5, color: Product.blue, fontWeight: '700', marginTop: 6 },
});
