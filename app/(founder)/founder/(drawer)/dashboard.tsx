import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Product, UI, CardShadow } from '../../../../src/constants/colors';
import {
  Page, KpiGrid, KpiTile, SectionCard, ListRow, MiniBarChart, QueryState, EmptyState, StatusPill,
  greeting, inr, num, relTime, ROLE_LABEL,
} from '../../../../src/components/common';
import { useFounderDashboard } from '../../../../src/hooks/useFounder';
import { useAuthStore } from '../../../../src/store/authStore';

function monthShort(m: string) {
  const [y, mm] = m.split('-').map(Number);
  if (!y || !mm) return m;
  return new Date(y, mm - 1, 1).toLocaleDateString('en-IN', { month: 'short' });
}

export default function FounderDashboard() {
  const router = useRouter();
  const q = useFounderDashboard();
  const name = useAuthStore((s) => s.profile?.full_name);
  const d = q.data;
  const c: Partial<NonNullable<typeof d>['counts']> = d?.counts ?? {};
  const growth = (d?.growth ?? []).map((g) => ({
    label: monthShort(g.month),
    value: Number(g.owners ?? 0) + Number(g.students ?? 0) + Number(g.librarians ?? 0),
  }));

  return (
    <Page refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <LinearGradient colors={[Product.headerFrom, Product.headerTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.bubble} />
        <Text style={styles.hello}>{greeting()},</Text>
        <Text style={styles.name} numberOfLines={1}>{name ?? 'Founder'}</Text>
        <Text style={styles.sub}>Platform overview · full control</Text>
        <View style={styles.heroStat}>
          <Text style={styles.heroLabel}>Collections this month (all businesses)</Text>
          <Text style={styles.heroValue}>{inr(d?.collections?.month ?? 0)}</Text>
          <Text style={styles.heroFoot}>All time {inr(d?.collections?.all_time ?? 0, true)}</Text>
        </View>
      </LinearGradient>

      <QueryState query={q} skeletonRows={5}>
        <KpiGrid style={{ marginTop: 16 }}>
          <KpiTile label="Businesses" value={num(c.organizations)} icon="briefcase-outline" tone="info" hint={`${num(c.owners)} owners`} onPress={() => router.push('/founder/businesses' as any)} />
          <KpiTile label="Libraries" value={num(c.libraries)} icon="library-outline" tone="purple" hint={`${num(c.active_libraries)} active`} onPress={() => router.push('/founder/libraries' as any)} />
          <KpiTile label="Librarians" value={num(c.librarians)} icon="id-card-outline" tone="warning" onPress={() => router.push('/founder/users?role=librarian' as any)} />
          <KpiTile label="Students" value={num(c.students)} icon="school-outline" tone="success" hint={`${num(c.active_memberships)} active memberships`} onPress={() => router.push('/founder/users?role=student' as any)} />
        </KpiGrid>
        {(!!c.open_support || !!c.deactivated_accounts) && (
          <View style={styles.alerts}>
            {!!c.open_support && (
              <ListRow icon="help-buoy-outline" tone="warning" title={`${c.open_support} open support request${c.open_support === 1 ? '' : 's'}`} onPress={() => router.push('/founder/support' as any)} last={!c.deactivated_accounts} />
            )}
            {!!c.deactivated_accounts && (
              <ListRow icon="pause-circle-outline" tone="neutral" title={`${c.deactivated_accounts} deactivated account${c.deactivated_accounts === 1 ? '' : 's'}`} onPress={() => router.push('/founder/users' as any)} last />
            )}
          </View>
        )}

        <SectionCard title="New registrations" style={{ marginTop: 22 }}>
          <MiniBarChart data={growth} height={150} />
          <Text style={styles.caption}>Accounts created per month, last 6 months</Text>
        </SectionCard>

        <SectionCard title="Recent sign-ups" action="All accounts" onAction={() => router.push('/founder/users' as any)} padded={false}>
          {(d?.recent_signups ?? []).length === 0 ? (
            <EmptyState compact icon="person-add-outline" title="No sign-ups yet" />
          ) : (d?.recent_signups ?? []).slice(0, 6).map((u, i, arr) => (
            <ListRow
              key={u.id} avatar={{ name: u.full_name }} title={u.full_name}
              subtitle={`${ROLE_LABEL[u.role] ?? u.role}${u.phone ? ` · ${u.phone}` : ''}`}
              right={<Text style={styles.when}>{relTime(u.created_at)}</Text>}
              onPress={() => router.push(`/founder/user/${u.id}` as any)} last={i === arr.length - 1}
            />
          ))}
        </SectionCard>

        <SectionCard title="Quick actions" padded={false}>
          <ListRow icon="pulse-outline" tone="info" title="Activity logs" subtitle="Every important change across the platform" onPress={() => router.push('/founder/activity' as any)} />
          <ListRow icon="help-buoy-outline" tone="warning" title="Support requests" subtitle="Questions and issues from users" onPress={() => router.push('/founder/support' as any)} />
          <ListRow icon="megaphone-outline" tone="purple" title="Platform announcement" subtitle="Message owners, librarians or students" onPress={() => router.push('/founder/announcements' as any)} last />
        </SectionCard>
        <View style={{ alignItems: 'center', marginTop: 18 }}><StatusPill status="active" label="Founder access" /></View>
      </QueryState>
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 22, padding: 20, overflow: 'hidden' },
  bubble: { position: 'absolute', width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.07)', top: -80, right: -50 },
  hello: { color: 'rgba(255,255,255,0.75)', fontSize: 13 },
  name: { color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 2 },
  sub: { color: '#BFDBFE', fontSize: 13, marginTop: 2 },
  heroStat: { backgroundColor: 'rgba(255,255,255,0.13)', borderRadius: 16, padding: 14, marginTop: 16 },
  heroLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '600' },
  heroValue: { color: '#fff', fontSize: 28, fontWeight: '800', marginTop: 2 },
  heroFoot: { color: 'rgba(255,255,255,0.7)', fontSize: 12, marginTop: 2 },
  alerts: { backgroundColor: '#fff', borderRadius: 18, overflow: 'hidden', marginTop: 14, ...CardShadow },
  caption: { fontSize: 11.5, color: UI.textFaint, marginTop: 10, textAlign: 'center' },
  when: { fontSize: 11.5, color: UI.textFaint },
});
