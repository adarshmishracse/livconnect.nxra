import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Page, AskBar, KpiGrid, KpiTile, SectionCard, ListCard, ListRow, ProgressBar, EmptyState, QueryState, PressScale,
  greeting, inr, fmtTime, fmtClock, relTime, type IconName,
} from '../../../../src/components/common';
import { Product, Tone, UI } from '../../../../src/constants/colors';
import { useAuthStore } from '../../../../src/store/authStore';
import { useDashboard } from '../../../../src/hooks/useLibrarian';
import { KpiSpacer, LibrarySwitcher } from '../../../../src/components/librarian/kit';

const QUICK: { label: string; icon: IconName; href: string; tone: keyof typeof Tone }[] = [
  { label: 'Add student', icon: 'person-add-outline', href: '/librarian/student-add', tone: 'info' },
  { label: 'Approve booking', icon: 'checkmark-done-outline', href: '/librarian/bookings', tone: 'success' },
  { label: 'Record payment', icon: 'cash-outline', href: '/librarian/collect', tone: 'success' },
  { label: 'Manual attendance', icon: 'location-outline', href: '/librarian/attendance-manual', tone: 'purple' },
  { label: 'Submit expense', icon: 'wallet-outline', href: '/librarian/expense-edit', tone: 'warning' },
  { label: 'Resolve complaint', icon: 'chatbubble-ellipses-outline', href: '/librarian/complaints', tone: 'error' },
];

const ACTIVITY_ICON: Record<string, IconName> = {
  registration: 'person-add-outline', booking_request: 'bookmark-outline', renewal_request: 'refresh-outline',
  booking_approved: 'checkmark-circle-outline', renewal_approved: 'checkmark-circle-outline', payment: 'cash-outline',
  complaint: 'chatbubble-ellipses-outline',
};

export default function LibrarianDashboard() {
  const router = useRouter();
  const name = useAuthStore((s) => s.profile?.full_name ?? 'Librarian');
  const q = useDashboard();
  const d = q.data;
  const c = d?.cards ?? {};
  const go = (href: string) => router.push(href as any);

  return (
    <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
      <AskBar href="/librarian/help" placeholder="Ask LivConnect: How do I approve a booking?" />

      <View style={styles.hello}>
        <Text style={styles.greet}>{greeting()},</Text>
        <Text style={styles.name}>{name.split(' ')[0]}</Text>
        {!!d?.library?.name && <Text style={styles.lib}><Ionicons name="business-outline" size={13} color={UI.textMuted} /> {d.library.name}</Text>}
      </View>
      <LibrarySwitcher />

      <QueryState query={q} skeletonRows={6}>
        <KpiGrid>
          <KpiTile label="Total students" value={c.total_students ?? 0} icon="people-outline" tone="info" onPress={() => go('/librarian/students')} />
          <KpiTile label="Active students" value={c.active_students ?? 0} icon="person-outline" tone="success" onPress={() => go('/librarian/memberships')} />
          <KpiTile label="Total seats" value={c.total_seats ?? 0} icon="apps-outline" tone="info" onPress={() => go('/librarian/seats')} />
          <KpiTile label="Occupied seats" value={c.occupied_seats ?? 0} icon="grid-outline" tone="purple" onPress={() => go('/librarian/seats')} />
          <KpiTile label="Available seats" value={c.available_seats ?? 0} icon="checkbox-outline" tone="success" onPress={() => go('/librarian/seats')} />
          <KpiTile label="Today's attendance" value={c.today_attendance ?? 0} icon="location-outline" tone="info" onPress={() => go('/librarian/attendance')} />
          <KpiTile label="Pending bookings" value={c.pending_bookings ?? 0} icon="bookmark-outline" tone="warning"
            hint={c.pending_bookings ? 'Needs your review' : null} onPress={() => go('/librarian/bookings')} />
          <KpiTile label="Expiring memberships" value={c.expiring_memberships ?? 0} icon="hourglass-outline" tone="warning" onPress={() => go('/librarian/memberships?status=expiring')} />
          <KpiTile label="Today's collection" value={inr(c.today_collection, true)} icon="cash-outline" tone="success" onPress={() => go('/librarian/payments')} />
          <KpiTile label="Pending fees" value={inr(c.pending_fees, true)} icon="alert-circle-outline" tone="error" onPress={() => go('/librarian/collect')} />
          <KpiTile label="Pending complaints" value={c.pending_complaints ?? 0} icon="chatbubble-ellipses-outline" tone="error" onPress={() => go('/librarian/complaints')} />
          <KpiSpacer />
        </KpiGrid>

        <SectionCard title="Quick actions">
          <View style={styles.quick}>
            {QUICK.map((a) => (
              <PressScale key={a.label} onPress={() => go(a.href)} style={styles.qItem}>
                <View style={[styles.qIcon, { backgroundColor: Tone[a.tone].bg }]}>
                  <Ionicons name={a.icon} size={20} color={Tone[a.tone].fg} />
                </View>
                <Text style={styles.qLabel} numberOfLines={2}>{a.label}</Text>
              </PressScale>
            ))}
          </View>
        </SectionCard>

        <SectionCard title="Shift-wise seat occupancy" action="Shifts" onAction={() => go('/librarian/shifts')}>
          {(d?.shift_occupancy ?? []).length ? d.shift_occupancy.map((s: any, i: number) => (
            <View key={s.shift_id} style={[styles.shift, i > 0 && styles.shiftBorder]}>
              <View style={styles.shiftHead}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.shiftName}>{s.shift_name}</Text>
                  <Text style={styles.shiftTime}>{fmtTime(s.start_time)} – {fmtTime(s.end_time)}</Text>
                </View>
                <Text style={styles.shiftPct}>{s.occupancy_pct}%</Text>
              </View>
              <ProgressBar pct={s.occupancy_pct} color={s.occupancy_pct >= 90 ? Tone.error.fg : Product.blueBright} />
              <Text style={styles.shiftMeta}>{s.allocated_seats} allocated · {s.available_seats} available · {s.total_seats} seats</Text>
            </View>
          )) : <EmptyState compact icon="time-outline" title="No active shifts" message="Create a shift to start allocating seats." />}
        </SectionCard>

        <SectionCard title="Today's attendance" action="View all" onAction={() => go('/librarian/attendance')} padded={false}>
          {(d?.today_attendance ?? []).length ? d.today_attendance.slice(0, 6).map((a: any, i: number, arr: any[]) => (
            <ListRow key={a.id} avatar={{ name: a.student_name }} title={a.student_name}
              subtitle={`${a.student_code ?? a.student_id ?? ''}${a.shift_name ? ` · ${a.shift_name}` : ''}`}
              value={fmtClock(a.check_in_time)} status={a.verification === 'manual' ? 'manual' : a.status} last={i === arr.length - 1} />
          )) : <EmptyState compact icon="location-outline" title="No check-ins yet today" message="Students mark attendance from their phone at the library." />}
        </SectionCard>

        <SectionCard title="Recent activities" padded={false}>
          {(d?.recent_activity ?? []).length ? d.recent_activity.map((a: any, i: number, arr: any[]) => (
            <ListRow key={`${a.type}-${a.at}-${i}`} icon={ACTIVITY_ICON[a.type] ?? 'ellipse-outline'}
              tone={a.type === 'payment' || a.type.endsWith('approved') ? 'success' : a.type === 'complaint' ? 'error' : 'info'}
              title={a.title} subtitle={a.subtitle} meta={relTime(a.at)} last={i === arr.length - 1} />
          )) : <EmptyState compact icon="pulse-outline" title="No activity yet" />}
        </SectionCard>
      </QueryState>
    </Page>
  );
}

const styles = StyleSheet.create({
  hello: { marginTop: 18, marginBottom: 14 },
  greet: { fontSize: 14, color: UI.textMuted },
  name: { fontSize: 24, fontWeight: '800', color: UI.text, marginTop: 1 },
  lib: { fontSize: 13, color: UI.textMuted, marginTop: 4 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  qItem: { width: '33.333%', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4 },
  qIcon: { width: 48, height: 48, borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  qLabel: { fontSize: 12, fontWeight: '700', color: UI.textBody, textAlign: 'center' },
  shift: { paddingVertical: 10 },
  shiftBorder: { borderTopWidth: 1, borderTopColor: '#EEF2F7' },
  shiftHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  shiftName: { fontSize: 14.5, fontWeight: '700', color: UI.text },
  shiftTime: { fontSize: 12, color: UI.textMuted, marginTop: 1 },
  shiftPct: { fontSize: 16, fontWeight: '800', color: UI.text },
  shiftMeta: { fontSize: 12, color: UI.textMuted, marginTop: 6 },
});
