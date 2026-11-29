import React, { useMemo, useState } from 'react';
import { View, FlatList, RefreshControl, StyleSheet, Text, Pressable } from 'react-native';
import { Product, UI, CardShadow } from '../../../../src/constants/colors';
import {
  SearchBox, EmptyState, ErrorState, SkeletonList, StatusPill, ConfirmSheet, inr, num, fmtDate, errorMessage,
} from '../../../../src/components/common';
import { useFounderOrgs, useSetOrgActive } from '../../../../src/hooks/useFounder';
import type { FounderOrg } from '../../../../src/services/founder.service';
import { useUIStore } from '../../../../src/store/uiStore';

const isActive = (o: FounderOrg) => o.is_active;
const ownerOf = (o: FounderOrg) => o.owners?.[0];

export default function FounderBusinesses() {
  const q = useFounderOrgs();
  const toggle = useSetOrgActive();
  const addToast = useUIStore((s) => s.addToast);
  const [search, setSearch] = useState('');
  const [target, setTarget] = useState<FounderOrg | null>(null);
  const items = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (q.data ?? []).filter((o) => !s || `${o.name} ${ownerOf(o)?.full_name ?? ''} ${ownerOf(o)?.phone ?? ''}`.toLowerCase().includes(s));
  }, [q.data, search]);

  return (
    <View style={styles.flex}>
      <View style={{ padding: 16, paddingBottom: 4 }}>
        <SearchBox value={search} onChangeText={setSearch} placeholder="Search business or owner" />
      </View>
      {q.isLoading ? <View style={{ padding: 16 }}><SkeletonList /></View> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : (
        <FlatList
          data={items} keyExtractor={(o) => o.id} contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => q.refetch()} tintColor={Product.blueBright} />}
          ListEmptyComponent={<EmptyState icon="briefcase-outline" title="No businesses" message="Owner accounts appear here once they register." />}
          renderItem={({ item }) => {
            const active = isActive(item);
            return (
              <View style={styles.card}>
                <View style={styles.head}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
                    <Text style={styles.owner} numberOfLines={1}>
                      {ownerOf(item)?.full_name ?? 'No owner'}{ownerOf(item)?.phone ? ` · ${ownerOf(item)!.phone}` : ''}
                    </Text>
                  </View>
                  <StatusPill status={active ? 'active' : 'suspended'} />
                </View>
                <View style={styles.stats}>
                  <Stat label="Libraries" value={num(item.libraries)} />
                  <Stat label="Librarians" value={num(item.librarians)} />
                  <Stat label="Students" value={num(item.students)} />
                  <Stat label="This month" value={inr(item.collections_month ?? 0, true)} />
                </View>
                <View style={styles.foot}>
                  <Text style={styles.since}>Since {fmtDate(item.created_at, true)}</Text>
                  <Pressable onPress={() => setTarget(item)} hitSlop={8}>
                    <Text style={[styles.action, active && { color: '#B91C1C' }]}>{active ? 'Deactivate' : 'Activate'}</Text>
                  </Pressable>
                </View>
              </View>
            );
          }}
        />
      )}
      <ConfirmSheet
        visible={!!target} destructive={!!target && isActive(target)} loading={toggle.isPending}
        title={target && isActive(target) ? 'Deactivate business?' : 'Activate business?'}
        message={target && isActive(target)
          ? `${target.name}: the owner and its librarians lose access until reactivated. Data is kept.`
          : `${target?.name} and its staff can use LivConnect again.`}
        confirmLabel={target && isActive(target) ? 'Deactivate' : 'Activate'}
        onClose={() => setTarget(null)}
        onConfirm={() => target && toggle.mutate({ id: target.id, active: !isActive(target) }, {
          onSuccess: () => { setTarget(null); addToast({ type: 'success', message: 'Business updated' }); },
          onError: (e) => addToast({ type: 'error', message: errorMessage(e) }),
        })}
      />
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Product.bg },
  list: { padding: 16, paddingTop: 8, paddingBottom: 40, gap: 12, flexGrow: 1 },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 16, ...CardShadow },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 16, fontWeight: '800', color: UI.text },
  owner: { fontSize: 12.5, color: UI.textMuted, marginTop: 2 },
  stats: { flexDirection: 'row', backgroundColor: '#F6F8FD', borderRadius: 14, paddingVertical: 12, marginTop: 14 },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 17, fontWeight: '800', color: UI.text },
  statLabel: { fontSize: 11, color: UI.textMuted, marginTop: 2, fontWeight: '600' },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  since: { fontSize: 12, color: UI.textFaint },
  action: { fontSize: 13, fontWeight: '800', color: Product.blue },
});
