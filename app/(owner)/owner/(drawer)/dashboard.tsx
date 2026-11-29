import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { UI, Tone } from '../../../../src/constants/colors';
import { AskBar } from '../../../../src/components/common';
import { useAuthStore } from '../../../../src/store/authStore';
import { useLibraries, useOwnerDashboard } from '../../../../src/hooks/useOwner';
import { greeting, inr, isoDate, Segmented, Bar, ToneName, IconName } from '../../../../src/components/owner/kit';
import {
  Page, Kpi, KpiGrid, SectionTitle, Card, BarChart, RankBars, ChipScroll, ListCard, ListItem, StatusPill,
  SkeletonList, ErrorView, Empty,
} from '../../../../src/components/owner/ui';

type Range = 'month' | 'last_month' | '7d' | 'year';
function rangeDates(r: Range) {
  const now = new Date();
  if (r === '7d') { const f = new Date(now); f.setDate(f.getDate() - 6); return { from: isoDate(f), to: isoDate(now) }; }
  if (r === 'last_month') return { from: isoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: isoDate(new Date(now.getFullYear(), now.getMonth(), 0)) };
  if (r === 'year') return { from: isoDate(new Date(now.getFullYear(), 0, 1)), to: isoDate(now) };
  return { from: isoDate(new Date(now.getFullYear(), now.getMonth(), 1)), to: isoDate(now) };
}

const ACTIVITY_ICON: Record<string, IconName> = {
  student: 'person-add', booking: 'bookmark', payment: 'cash', expense: 'receipt', complaint: 'chatbubble-ellipses',
  membership: 'id-card', library: 'business', seat: 'grid', librarian: 'id-card', announcement: 'megaphone',
};
const activityIcon = (type: string): IconName => ACTIVITY_ICON[type.split(/[._]/)[0] ?? ''] ?? 'flash';
const activityTone = (type: string): ToneName =>
  /reject|cancel|fail/.test(type) ? 'error' : /approv|paid|resolv|record/.test(type) ? 'success' : /expense|complaint/.test(type) ? 'warning' : 'info';
const shortWhen = (ts: string) => {
  const d = new Date(ts);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const chartLabel = (label: string) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(label)) return String(Number(label.slice(8)));
  if (/^\d{4}-\d{2}$/.test(label)) return MONTHS[Number(label.slice(5)) - 1] ?? label;
  if (/^\d{4}-W\d+$/i.test(label)) return label.slice(5);
  return label;
};
const SEVERITY: Record<string, ToneName> = { high: 'error', error: 'error', medium: 'warning', warning: 'warning', low: 'info', info: 'info', neutral: 'neutral' };
const ALERT_ROUTE: Record<string, string> = {
  expiring_memberships: '/owner/students', pending_expenses: '/owner/expenses', outstanding_fees: '/owner/revenue',
  low_occupancy: '/owner/libraries', inactive_librarians: '/owner/librarians',
};

export default function OwnerDashboard() {
  const router = useRouter();
  const profile = useAuthStore(s => s.profile);
  const [range, setRange] = useState<Range>('month');
  const [libraryId, setLibraryId] = useState('');
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('daily');
  const dates = useMemo(() => rangeDates(range), [range]);
  const libs = useLibraries();
  const q = useOwnerDashboard({ ...dates, library_id: libraryId });
  const d = q.data;
  const c = d?.cards;
  const series = (d?.revenue?.[period] ?? []).map(p => ({ ...p, label: /^\d{4}-W\d+$/i.test(p.label) ? chartLabel(p.label) : p.label }));

  return (
    <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
      <AskBar href="/owner/help" placeholder="Ask LivConnect: How do I approve an expense?" />

      <View style={s.hello}>
        <Text style={s.greet}>{greeting()},</Text>
        <Text style={s.name} numberOfLines={1}>{profile?.full_name ?? 'Owner'}</Text>
      </View>

      <ChipScroll value={range} onChange={setRange} options={[
        { label: 'This month', value: 'month' }, { label: 'Last month', value: 'last_month' },
        { label: 'Last 7 days', value: '7d' }, { label: 'This year', value: 'year' },
      ]} />
      {(libs.data?.length ?? 0) > 1 && (
        <ChipScroll style={{ marginTop: 8 }} value={libraryId} onChange={setLibraryId}
          options={[{ label: 'All libraries', value: '' }, ...(libs.data ?? []).map(l => ({ label: l.name, value: l.id }))]} />
      )}

      {q.isLoading ? <View style={{ marginTop: 16 }}><SkeletonList rows={6} /></View> :
        q.isError ? <ErrorView message={(q.error as Error)?.message} onRetry={q.refetch} /> : (
        <>
          <SectionTitle title="Overview" />
          <KpiGrid>
            <Kpi label="Total libraries" value={c?.total_libraries ?? 0} icon="business-outline" tone="info" hint={`${c?.active_libraries ?? 0} active`} onPress={() => router.push('/owner/libraries' as any)} />
            <Kpi label="Active libraries" value={c?.active_libraries ?? 0} icon="checkmark-circle-outline" tone="success" />
            <Kpi label="Total floors" value={c?.total_floors ?? 0} icon="layers-outline" tone="purple" onPress={() => router.push('/owner/floors' as any)} />
            <Kpi label="Total seats" value={c?.total_seats ?? 0} icon="grid-outline" tone="info" />
            <Kpi label="Total students" value={c?.total_students ?? 0} icon="people-outline" tone="info" onPress={() => router.push('/owner/students' as any)} />
            <Kpi label="Active students" value={c?.active_students ?? 0} icon="person-outline" tone="success" />
            <Kpi label="Occupied seats" value={c?.occupied_seats ?? 0} icon="cube-outline" tone="warning" />
            <Kpi label="Available seats" value={c?.available_seats ?? 0} icon="cube-outline" tone="success" />
            <Kpi label="Collection" value={inr(c?.monthly_collection, true)} icon="trending-up-outline" tone="success" onPress={() => router.push('/owner/revenue' as any)} />
            <Kpi label="Expenses" value={inr(c?.monthly_expenses, true)} icon="receipt-outline" tone="warning" onPress={() => router.push('/owner/expenses' as any)} />
            <Kpi label="Pending fees" value={inr(c?.pending_fees, true)} icon="hourglass-outline" tone="error" onPress={() => router.push('/owner/revenue' as any)} />
            <Kpi label="Expiring soon" value={c?.expiring_memberships ?? 0} icon="alarm-outline" tone="warning" onPress={() => router.push('/owner/students' as any)} />
          </KpiGrid>

          {!!d?.alerts?.length && (
            <>
              <SectionTitle title="Alerts" />
              <View style={{ gap: 10 }}>
                {d.alerts.map((a, i) => {
                  const t = Tone[SEVERITY[a.severity ?? 'info'] ?? 'info'];
                  return (
                    <Pressable key={`${a.type}-${i}`} onPress={() => ALERT_ROUTE[a.type] && router.push(ALERT_ROUTE[a.type] as any)}
                      style={[s.alert, { backgroundColor: t.bg }]}>
                      <Ionicons name="alert-circle" size={20} color={t.fg} />
                      <Text style={[s.alertText, { color: t.fg }]} numberOfLines={2}>{a.title}</Text>
                      {a.count !== undefined && <Text style={[s.alertCount, { color: t.fg }]}>{a.count}</Text>}
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          <SectionTitle title="Revenue" action="Details" onAction={() => router.push('/owner/revenue' as any)} />
          <Card>
            <Segmented value={period} onChange={setPeriod} style={{ marginBottom: 16 }} options={[
              { label: 'Daily', value: 'daily' }, { label: 'Weekly', value: 'weekly' }, { label: 'Monthly', value: 'monthly' }, { label: 'Yearly', value: 'yearly' },
            ]} />
            <BarChart data={series} />
          </Card>
          {(d?.revenue?.by_library?.length ?? 0) > 1 && (
            <Card title="Collection by branch" style={{ marginTop: 12 }}>
              <RankBars data={d!.revenue.by_library!} />
            </Card>
          )}

          <SectionTitle title="Library performance" action="All" onAction={() => router.push('/owner/libraries' as any)} />
          {d?.libraries?.length ? (
            <View style={{ gap: 12 }}>
              {d.libraries.map(l => {
                const pct = l.total_seats ? Math.round((l.occupied_seats / l.total_seats) * 100) : 0;
                return (
                  <Pressable key={l.id} onPress={() => router.push(`/owner/library/${l.id}` as any)}>
                    <Card>
                      <View style={s.libHead}>
                        <Text style={s.libName} numberOfLines={1}>{l.name}</Text>
                        <StatusPill status={l.status} />
                      </View>
                      <View style={s.libStats}>
                        <Stat label="Seats" value={`${l.occupied_seats}/${l.total_seats}`} />
                        <Stat label="Available" value={l.available_seats} />
                        <Stat label="Students" value={l.active_students} />
                      </View>
                      <Bar pct={pct} />
                      <View style={s.libMoney}>
                        <Text style={s.libMoneyText}>Collected <Text style={s.money}>{inr(l.monthly_collection)}</Text></Text>
                        <Text style={s.libMoneyText}>Expenses <Text style={s.money}>{inr(l.monthly_expenses)}</Text></Text>
                      </View>
                    </Card>
                  </Pressable>
                );
              })}
            </View>
          ) : <Empty icon="business-outline" title="No libraries yet" text="Create your first library to see its performance here." action="Create library" onAction={() => router.push('/owner/library-form' as any)} />}

          <SectionTitle title="Recent activity" action="All logs" onAction={() => router.push('/owner/activity' as any)} />
          {d?.recent_activity?.length ? (
            <ListCard>
              {d.recent_activity.slice(0, 8).map((a, i, arr) => (
                <ListItem key={`${a.at}-${i}`} icon={activityIcon(a.type)} tone={activityTone(a.type)} title={a.title} meta={a.subtitle}
                  rightSub={shortWhen(a.at)} last={i === arr.length - 1} />
              ))}
            </ListCard>
          ) : <Card><Text style={s.muted}>No activity in this period.</Text></Card>}
        </>
      )}
    </Page>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  hello: { marginTop: 18, marginBottom: 14 },
  greet: { fontSize: 13, color: UI.textMuted, fontWeight: '600' },
  name: { fontSize: 22, fontWeight: '800', color: UI.text, marginTop: 2 },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  alertText: { flex: 1, fontSize: 13, fontWeight: '700' },
  alertCount: { fontSize: 16, fontWeight: '800' },
  libHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  libName: { flex: 1, fontSize: 16, fontWeight: '800', color: UI.text },
  libStats: { flexDirection: 'row', marginVertical: 14 },
  statValue: { fontSize: 17, fontWeight: '800', color: UI.text },
  statLabel: { fontSize: 11, color: UI.textMuted, fontWeight: '600', marginTop: 2 },
  libMoney: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  libMoneyText: { fontSize: 12, color: UI.textMuted, fontWeight: '600' },
  money: { color: UI.text, fontWeight: '800' },
  muted: { fontSize: 13, color: UI.textMuted, textAlign: 'center' },
});
