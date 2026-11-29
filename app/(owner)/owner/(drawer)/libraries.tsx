import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Image } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../../../src/constants/colors';
import { useLibraries } from '../../../../src/hooks/useOwner';
import { Button } from '../../../../src/components/ui/Button';
import { inr, Bar } from '../../../../src/components/owner/kit';
import { Page, Search, ChipScroll, Card, StatusPill, QueryState, Empty } from '../../../../src/components/owner/ui';
import { fileUrl } from '../../../../src/lib/api';

type Sort = 'name' | 'seats' | 'students' | 'collection';

export default function LibrariesScreen() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'' | 'active' | 'inactive'>('');
  const [sort, setSort] = useState<Sort>('name');
  const q = useLibraries();

  const rows = useMemo(() => {
    const t = search.trim().toLowerCase();
    const list = (q.data ?? []).filter(l =>
      (!status || (l.status ?? 'active') === status) &&
      (!t || [l.name, l.city, l.address, l.library_code].some(v => (v ?? '').toLowerCase().includes(t))));
    const by: Record<Sort, (l: any) => number | string> = {
      name: l => l.name.toLowerCase(), seats: l => -(l.total_seats ?? 0),
      students: l => -(l.active_students ?? 0), collection: l => -(l.monthly_collection ?? 0),
    };
    return [...list].sort((a, b) => (by[sort](a) < by[sort](b) ? -1 : by[sort](a) > by[sort](b) ? 1 : 0));
  }, [q.data, search, status, sort]);

  return (
    <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
      <Button label="Add new library" icon="add" onPress={() => router.push('/owner/library-form' as any)} />
      <View style={{ marginTop: 16 }}><Search value={search} onChange={setSearch} placeholder="Search name or location" /></View>
      <ChipScroll style={{ marginTop: 12 }} value={status} onChange={setStatus} options={[
        { label: 'All', value: '' }, { label: 'Active', value: 'active' }, { label: 'Inactive', value: 'inactive' },
      ]} />
      <View style={s.sortRow}>
        <Text style={s.sortLabel}>Sort</Text>
        <ChipScroll value={sort} onChange={setSort} options={[
          { label: 'Name', value: 'name' }, { label: 'Seats', value: 'seats' }, { label: 'Students', value: 'students' }, { label: 'Collection', value: 'collection' },
        ]} />
      </View>

      <View style={{ marginTop: 14 }}>
        <QueryState query={q}>
          {rows.length ? (
            <View style={{ gap: 12 }}>
              {rows.map(l => {
                const total = l.total_seats ?? 0;
                const occ = l.occupied_seats ?? 0;
                const logo = fileUrl(l.logo_url);
                return (
                  <Pressable key={l.id} onPress={() => router.push(`/owner/library/${l.id}` as any)}>
                    <Card>
                      <View style={s.head}>
                        <View style={s.logo}>
                          {logo ? <Image source={{ uri: logo }} style={s.logoImg} /> : <Ionicons name="business" size={22} color={Product.blue} />}
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={s.name} numberOfLines={1}>{l.name}</Text>
                          <Text style={s.meta} numberOfLines={1}>{[l.library_code, l.city ?? l.address].filter(Boolean).join(' · ')}</Text>
                        </View>
                        <StatusPill status={l.status ?? 'active'} />
                      </View>
                      <View style={s.grid}>
                        <Cell label="Floors" value={l.total_floors ?? 0} />
                        <Cell label="Seats" value={total} />
                        <Cell label="Occupied" value={occ} />
                        <Cell label="Available" value={l.available_seats ?? Math.max(0, total - occ)} />
                      </View>
                      <Bar pct={total ? (occ / total) * 100 : 0} />
                      <View style={s.foot}>
                        <Text style={s.footText}><Ionicons name="people-outline" size={13} /> {l.active_students ?? 0} active students</Text>
                        <Text style={s.footMoney}>{inr(l.monthly_collection)}<Text style={s.footText}> this month</Text></Text>
                      </View>
                    </Card>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <Empty icon="business-outline" title={q.data?.length ? 'No matching libraries' : 'No libraries yet'}
              text={q.data?.length ? 'Try another search or filter.' : 'Add your first reading centre to get started.'}
              action={q.data?.length ? undefined : 'Add library'} onAction={() => router.push('/owner/library-form' as any)} />
          )}
        </QueryState>
      </View>
    </Page>
  );
}

function Cell({ label, value }: { label: string; value: number }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={s.cellValue}>{value}</Text>
      <Text style={s.cellLabel}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  sortRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  sortLabel: { fontSize: 12, fontWeight: '700', color: UI.textMuted },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 46, height: 46, borderRadius: 14, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  logoImg: { width: 46, height: 46 },
  name: { fontSize: 16, fontWeight: '800', color: UI.text },
  meta: { fontSize: 12, color: UI.textMuted, marginTop: 2 },
  grid: { flexDirection: 'row', marginTop: 16, marginBottom: 12 },
  cellValue: { fontSize: 17, fontWeight: '800', color: UI.text },
  cellLabel: { fontSize: 11, fontWeight: '600', color: UI.textMuted, marginTop: 2 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  footText: { fontSize: 12, color: UI.textMuted, fontWeight: '600' },
  footMoney: { fontSize: 14, fontWeight: '800', color: UI.text },
});
