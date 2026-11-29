import React, { useEffect, useState } from 'react';
import { View, FlatList, RefreshControl, StyleSheet, Text, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, CardShadow } from '../../../../src/constants/colors';
import {
  SearchBox, FilterChips, EmptyState, ErrorState, SkeletonList, StatusPill, ROLE_LABEL, fmtDateTime, titleCase,
} from '../../../../src/components/common';
import { useFounderActivity } from '../../../../src/hooks/useFounder';
import type { ActivityLog } from '../../../../src/services/founder.service';

type R = 'all' | 'founder' | 'owner' | 'librarian' | 'student';

function show(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

export default function FounderActivity() {
  const [role, setRole] = useState<R>('all');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { const t = setTimeout(() => setDebounced(search.trim()), 300); return () => clearTimeout(t); }, [search]);
  const q = useFounderActivity({ role: role === 'all' ? undefined : role, search: debounced || undefined });

  return (
    <View style={styles.flex}>
      <View style={{ padding: 16, paddingBottom: 4 }}>
        <SearchBox value={search} onChangeText={setSearch} placeholder="Search action, user or record" />
        <FilterChips
          options={[
            { label: 'Everyone', value: 'all' }, { label: 'Owners', value: 'owner' }, { label: 'Librarians', value: 'librarian' },
            { label: 'Students', value: 'student' }, { label: 'Founders', value: 'founder' },
          ]}
          value={role} onChange={setRole} style={{ marginTop: 12 }}
        />
      </View>
      {q.isLoading ? <View style={{ padding: 16 }}><SkeletonList rows={6} /></View> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : (
        <FlatList
          data={q.data ?? []} keyExtractor={(a) => a.id} contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => q.refetch()} tintColor={Product.blueBright} />}
          ListEmptyComponent={<EmptyState icon="pulse-outline" title="No activity found" message="Changes to payments, seats, bookings and accounts are logged here." />}
          renderItem={({ item }) => <LogCard log={item} open={open === item.id} onToggle={() => setOpen(open === item.id ? null : item.id)} />}
        />
      )}
    </View>
  );
}

function LogCard({ log, open, onToggle }: { log: ActivityLog; open: boolean; onToggle: () => void }) {
  const keys = Array.from(new Set([...Object.keys(log.old_values ?? {}), ...Object.keys(log.new_values ?? {})]))
    .filter((k) => !/password|token|hash/i.test(k));
  const changed = keys.filter((k) => show(log.old_values?.[k]) !== show(log.new_values?.[k]));
  return (
    <Pressable onPress={keys.length ? onToggle : undefined} style={styles.card}>
      <View style={styles.row}>
        <View style={styles.dot} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.action} numberOfLines={2}>{titleCase(log.action.replace(/\./g, ' '))}</Text>
          <Text style={styles.who} numberOfLines={1}>
            {log.user_name ?? 'System'}{log.role ? ` · ${ROLE_LABEL[log.role] ?? log.role}` : ''}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {[titleCase(log.resource_type), log.library_name ?? log.organization_name].filter(Boolean).join(' · ') || '—'}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <Text style={styles.time}>{fmtDateTime(log.created_at)}</Text>
          {!!keys.length && <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={UI.textFaint} />}
        </View>
      </View>
      {open && (
        <View style={styles.diff}>
          {(changed.length ? changed : keys).slice(0, 12).map((k) => (
            <View key={k} style={styles.diffRow}>
              <Text style={styles.diffKey}>{titleCase(k)}</Text>
              <Text style={styles.diffOld} numberOfLines={2}>{show(log.old_values?.[k])}</Text>
              <Ionicons name="arrow-forward" size={12} color={UI.textFaint} />
              <Text style={styles.diffNew} numberOfLines={2}>{show(log.new_values?.[k])}</Text>
            </View>
          ))}
          {!changed.length && <StatusPill status="new" label="Created" />}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Product.bg },
  list: { padding: 16, paddingTop: 8, paddingBottom: 40, gap: 10, flexGrow: 1 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 14, ...CardShadow },
  row: { flexDirection: 'row', gap: 12 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Product.blueBright, marginTop: 5 },
  action: { fontSize: 14.5, fontWeight: '800', color: UI.text },
  who: { fontSize: 12.5, color: UI.textBody, marginTop: 2 },
  meta: { fontSize: 12, color: UI.textFaint, marginTop: 1 },
  time: { fontSize: 11, color: UI.textFaint, textAlign: 'right', maxWidth: 110 },
  diff: { marginTop: 12, backgroundColor: '#F6F8FD', borderRadius: 12, padding: 10, gap: 8 },
  diffRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  diffKey: { width: 92, fontSize: 11.5, fontWeight: '700', color: UI.textMuted },
  diffOld: { flex: 1, fontSize: 12, color: '#B91C1C', textDecorationLine: 'line-through' },
  diffNew: { flex: 1, fontSize: 12, color: '#15803D', fontWeight: '600' },
});
