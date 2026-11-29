import React, { useEffect, useState } from 'react';
import { View, FlatList, RefreshControl, StyleSheet, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Product, UI } from '../../../../src/constants/colors';
import {
  SearchBox, FilterChips, ListRow, ListCard, EmptyState, ErrorState, SkeletonList, ROLE_LABEL,
} from '../../../../src/components/common';
import { useFounderUsers } from '../../../../src/hooks/useFounder';

type RoleFilter = 'all' | 'founder' | 'owner' | 'librarian' | 'student';
type StatusFilter = 'all' | 'active' | 'inactive' | 'deleted';

const ROLES: { label: string; value: RoleFilter }[] = [
  { label: 'All', value: 'all' }, { label: 'Owners', value: 'owner' }, { label: 'Librarians', value: 'librarian' },
  { label: 'Students', value: 'student' }, { label: 'Founders', value: 'founder' },
];

export default function FounderUsers() {
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string }>();
  const [role, setRole] = useState<RoleFilter>((params.role as RoleFilter) ?? 'all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => { const t = setTimeout(() => setDebounced(search.trim()), 300); return () => clearTimeout(t); }, [search]);
  useEffect(() => { if (params.role) setRole(params.role as RoleFilter); }, [params.role]);

  const q = useFounderUsers({ role: role === 'all' ? undefined : role, status: status === 'all' ? undefined : status, search: debounced || undefined });
  const users = q.data ?? [];

  return (
    <View style={styles.flex}>
      <View style={styles.filters}>
        <SearchBox value={search} onChangeText={setSearch} placeholder="Search name, mobile or email" />
        <FilterChips options={ROLES} value={role} onChange={setRole} style={{ marginTop: 12 }} />
        <FilterChips
          options={[{ label: 'Any status', value: 'all' }, { label: 'Active', value: 'active' }, { label: 'Deactivated', value: 'inactive' }, { label: 'Deleted', value: 'deleted' }]}
          value={status} onChange={setStatus} style={{ marginTop: 8 }}
        />
      </View>
      {q.isLoading ? <View style={{ padding: 16 }}><SkeletonList rows={6} /></View> : q.isError ? (
        <ErrorState message={(q.error as Error)?.message} onRetry={() => q.refetch()} />
      ) : (
        <FlatList
          data={users}
          keyExtractor={(u) => u.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => q.refetch()} tintColor={Product.blueBright} />}
          ListHeaderComponent={users.length ? <Text style={styles.count}>{users.length} account{users.length === 1 ? '' : 's'}</Text> : null}
          ListEmptyComponent={<EmptyState icon="people-outline" title="No accounts found" message="Try a different search or filter." />}
          renderItem={({ item, index }) => (
            <ListCard style={index === 0 ? undefined : { marginTop: 8 }}>
              <ListRow
                avatar={{ name: item.full_name, url: item.avatar_url }} title={item.full_name}
                subtitle={`${ROLE_LABEL[item.role] ?? item.role}${item.phone ? ` · ${item.phone}` : ''}`}
                meta={item.organization_name ?? item.email ?? undefined}
                status={item.deleted_at ? 'deleted' : item.is_active ? 'active' : 'inactive'}
                onPress={() => router.push(`/founder/user/${item.id}` as any)} last
              />
            </ListCard>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Product.bg },
  filters: { padding: 16, paddingBottom: 4 },
  list: { padding: 16, paddingTop: 8, paddingBottom: 40, flexGrow: 1 },
  count: { fontSize: 12, color: UI.textMuted, fontWeight: '600', marginBottom: 8, marginLeft: 2 },
});
