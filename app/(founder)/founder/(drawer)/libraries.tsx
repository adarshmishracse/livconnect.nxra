import React, { useMemo, useState } from 'react';
import { View, FlatList, RefreshControl, StyleSheet, Text, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, CardShadow, Tone } from '../../../../src/constants/colors';
import {
  SearchBox, FilterChips, EmptyState, ErrorState, SkeletonList, StatusPill, ConfirmSheet, num, errorMessage,
} from '../../../../src/components/common';
import { useFounderLibraries, useSetLibraryStatus } from '../../../../src/hooks/useFounder';
import type { FounderLibrary } from '../../../../src/services/founder.service';
import { useUIStore } from '../../../../src/store/uiStore';

type F = 'all' | 'active' | 'inactive';

export default function FounderLibraries() {
  const q = useFounderLibraries();
  const setStatus = useSetLibraryStatus();
  const addToast = useUIStore((s) => s.addToast);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<F>('all');
  const [target, setTarget] = useState<FounderLibrary | null>(null);
  const all = q.data ?? [];
  const items = useMemo(() => {
    const s = search.trim().toLowerCase();
    return all.filter((l) => (filter === 'all' || (filter === 'active' ? l.status === 'active' : l.status !== 'active'))
      && (!s || `${l.name} ${l.city ?? ''} ${l.organization_name ?? ''}`.toLowerCase().includes(s)));
  }, [all, search, filter]);
  const activeCount = all.filter((l) => l.status === 'active').length;

  return (
    <View style={styles.flex}>
      <View style={{ padding: 16, paddingBottom: 4 }}>
        <SearchBox value={search} onChangeText={setSearch} placeholder="Search library, city or business" />
        <FilterChips
          options={[
            { label: 'All', value: 'all', count: all.length }, { label: 'Active', value: 'active', count: activeCount },
            { label: 'Inactive', value: 'inactive', count: all.length - activeCount },
          ]}
          value={filter} onChange={setFilter} style={{ marginTop: 12 }}
        />
      </View>
      {q.isLoading ? <View style={{ padding: 16 }}><SkeletonList /></View> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : (
        <FlatList
          data={items} keyExtractor={(l) => l.id} contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => q.refetch()} tintColor={Product.blueBright} />}
          ListEmptyComponent={<EmptyState icon="library-outline" title="No libraries" message="Libraries created by owners appear here." />}
          renderItem={({ item }) => {
            const active = item.status === 'active';
            return (
              <View style={styles.card}>
                <View style={styles.icon}><Ionicons name="library" size={20} color={Tone.purple.fg} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
                  <Text style={styles.sub} numberOfLines={1}>{[item.city, item.organization_name].filter(Boolean).join(' · ') || item.address || '—'}</Text>
                  <Text style={styles.meta}>{num(item.total_seats)} seats · {num(item.active_students ?? item.students)} students</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 8 }}>
                  <StatusPill status={active ? 'active' : 'inactive'} />
                  <Pressable onPress={() => setTarget(item)} hitSlop={8}>
                    <Text style={[styles.action, active && { color: Tone.error.fg }]}>{active ? 'Deactivate' : 'Activate'}</Text>
                  </Pressable>
                </View>
              </View>
            );
          }}
        />
      )}
      <ConfirmSheet
        visible={!!target} destructive={target?.status === 'active'} loading={setStatus.isPending}
        title={target?.status === 'active' ? 'Deactivate library?' : 'Activate library?'}
        message={target?.status === 'active' ? `${target?.name} stops accepting bookings and attendance.` : `${target?.name} becomes available again.`}
        confirmLabel={target?.status === 'active' ? 'Deactivate' : 'Activate'}
        onClose={() => setTarget(null)}
        onConfirm={() => target && setStatus.mutate({ id: target.id, status: target.status === 'active' ? 'inactive' : 'active' }, {
          onSuccess: () => { setTarget(null); addToast({ type: 'success', message: 'Library updated' }); },
          onError: (e) => addToast({ type: 'error', message: errorMessage(e) }),
        })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Product.bg },
  list: { padding: 16, paddingTop: 8, paddingBottom: 40, gap: 10, flexGrow: 1 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 18, padding: 14, ...CardShadow },
  icon: { width: 44, height: 44, borderRadius: 14, backgroundColor: Tone.purple.bg, justifyContent: 'center', alignItems: 'center' },
  name: { fontSize: 15, fontWeight: '800', color: UI.text },
  sub: { fontSize: 12.5, color: UI.textMuted, marginTop: 2 },
  meta: { fontSize: 12, color: UI.textFaint, marginTop: 3 },
  action: { fontSize: 12.5, fontWeight: '800', color: Product.blue },
});
