import React, { useEffect, useState } from 'react';
import { Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Page, FilterChips, SearchBox, ListCard, ListRow, EmptyState, QueryState, inr, fmtDate } from '../../../../src/components/common';
import { UI } from '../../../../src/constants/colors';
import { librarianService as svc } from '../../../../src/services/librarian.service';
import { useLibList } from '../../../../src/hooks/useLibrarian';
import { LibrarySwitcher, label } from '../../../../src/components/librarian/kit';

const FILTERS = ['active', 'pending', 'expiring', 'expired', 'suspended', 'renewal_requested'] as const;

export default function MembershipsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ status?: string }>();
  const [status, setStatus] = useState<string>(params.status ?? 'active');
  const [search, setSearch] = useState('');
  useEffect(() => { if (params.status) setStatus(params.status); }, [params.status]);
  const q = useLibList('memberships', svc.memberships, { status: status || undefined, search: search.trim() || undefined });
  const items = q.data?.items ?? [];
  const counts = q.data?.raw?.counts ?? {};

  return (
    <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
      <LibrarySwitcher />
      <SearchBox value={search} onChangeText={setSearch} placeholder="Search student or membership ID" />
      <FilterChips
        style={{ marginTop: 12 }}
        options={[{ label: 'All', value: '' }, ...FILTERS.map((f) => ({ label: label(f), value: f, count: f === 'renewal_requested' ? undefined : counts[f] }))]}
        value={status} onChange={setStatus}
      />
      <Text style={styles.hint}>
        {status === 'expiring' ? `Ending within ${q.data?.raw?.expiring_days ?? 7} days` : `${items.length} membership${items.length === 1 ? '' : 's'}`}
      </Text>
      <QueryState query={q} skeletonRows={6}>
        {items.length ? (
          <ListCard>
            {items.map((m: any, i: number) => (
              <ListRow
                key={m.id}
                avatar={{ name: m.student_name }}
                title={m.student_name}
                subtitle={`${m.membership_no ?? ''} · ${m.plan ?? ''}`}
                meta={`${m.seat_number ? `Seat ${m.seat_number} · ` : ''}${m.shift ?? ''} · till ${fmtDate(m.expiry_date, true)}`}
                value={inr(m.agreed_fee)}
                status={m.renewal_requested ? 'renewal_requested' : m.status}
                onPress={() => router.push(`/librarian/membership/${m.id}` as any)}
                last={i === items.length - 1}
              />
            ))}
          </ListCard>
        ) : <EmptyState icon="card-outline" title="No memberships here" message="Try another filter." />}
      </QueryState>
    </Page>
  );
}

const styles = StyleSheet.create({ hint: { fontSize: 13, color: UI.textMuted, marginTop: 12, marginBottom: 12 } });
