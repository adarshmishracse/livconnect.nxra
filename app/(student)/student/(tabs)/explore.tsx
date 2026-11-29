import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { Product, UI, CardShadow } from '../../../../src/constants/colors';
import { useLibraries } from '../../../../src/hooks/useStudent';
import type { LibraryFilters } from '../../../../src/services/student.service';
import { LibraryCardView } from '../../../../src/components/student/LibraryCardView';
import { LibraryMap } from '../../../../src/components/student/LibraryMap';
import { Pill, PillRow, EmptyBlock, ErrorBlock, LoadingBlock, studentStyles } from '../../../../src/components/student/ui';

const SHIFTS = ['Morning', 'Day', 'Evening', 'Night'];
const FACILITIES = ['AC', 'Wi-Fi', 'CCTV', 'Water', 'Power Backup', 'Parking', 'Lockers', 'Washroom'];
const PRICES: { label: string; min?: number; max?: number }[] = [
  { label: 'Under ₹800', max: 800 },
  { label: '₹800 – ₹1,500', min: 800, max: 1500 },
  { label: '₹1,500+', min: 1500 },
];

export default function ExploreScreen() {
  const router = useRouter();
  const [mode, setMode] = useState<'list' | 'map'>('list');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [city, setCity] = useState<string>();
  const [shift, setShift] = useState<string>();
  const [price, setPrice] = useState<number>();
  const [facility, setFacility] = useState<string>();
  const [hasSeats, setHasSeats] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);

  useEffect(() => { const t = setTimeout(() => setDebounced(search.trim()), 350); return () => clearTimeout(t); }, [search]);

  // Distance sorting is a nicety — if location is denied or unavailable we simply skip it.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== 'granted') return;
        const pos = await Location.getLastKnownPositionAsync() ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (alive && pos) setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      } catch { /* ignore */ }
    })();
    return () => { alive = false; };
  }, []);

  const filters: LibraryFilters = {
    search: debounced || undefined,
    city,
    shift,
    min_price: price != null ? PRICES[price].min : undefined,
    max_price: price != null ? PRICES[price].max : undefined,
    facility,
    has_seats: hasSeats || undefined,
    lat: coords?.latitude,
    lng: coords?.longitude,
  };
  const { data, isLoading, isError, refetch, isRefetching } = useLibraries(filters);
  const libs = data ?? [];
  const cities = useMemo(() => Array.from(new Set(libs.map((l) => l.city).filter(Boolean) as string[])).slice(0, 8), [libs]);
  const activeCount = [city, shift, price, facility].filter((v) => v != null).length + (hasSeats ? 1 : 0);
  const open = (id: string) => router.push(`/student/library/${id}` as any);
  const clear = () => { setCity(undefined); setShift(undefined); setPrice(undefined); setFacility(undefined); setHasSeats(false); };

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.head}>
        <Text style={s.title}>Explore libraries</Text>
        <View style={s.toggle}>
          {(['list', 'map'] as const).map((m) => (
            <TouchableOpacity key={m} style={[s.toggleBtn, mode === m && s.toggleActive]} onPress={() => setMode(m)}>
              <Ionicons name={m === 'list' ? 'list' : 'map'} size={15} color={mode === m ? '#fff' : UI.textBody} />
              <Text style={[s.toggleText, mode === m && { color: '#fff' }]}>{m === 'list' ? 'List' : 'Map'}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={s.searchRow}>
        <View style={s.search}>
          <Ionicons name="search" size={18} color={UI.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search by library name or area"
            placeholderTextColor={UI.textFaint}
            style={s.searchInput}
            returnKeyType="search"
          />
          {search ? <TouchableOpacity onPress={() => setSearch('')} hitSlop={8}><Ionicons name="close-circle" size={18} color={UI.textFaint} /></TouchableOpacity> : null}
        </View>
        <TouchableOpacity style={[s.filterBtn, (showFilters || activeCount > 0) && s.filterBtnActive]} onPress={() => setShowFilters((v) => !v)}>
          <Ionicons name="options" size={20} color={showFilters || activeCount > 0 ? '#fff' : Product.blue} />
          {activeCount > 0 && <View style={s.filterCount}><Text style={s.filterCountText}>{activeCount}</Text></View>}
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={Product.blue} />}
      >
        {showFilters && (
          <View style={s.filters}>
            {cities.length > 0 && (
              <>
                <Text style={studentStyles.label}>City</Text>
                <PillRow>{cities.map((c) => <Pill key={c} label={c} active={city === c} onPress={() => setCity(city === c ? undefined : c)} />)}</PillRow>
              </>
            )}
            <Text style={studentStyles.label}>Shift</Text>
            <PillRow>{SHIFTS.map((x) => <Pill key={x} label={x} active={shift === x} onPress={() => setShift(shift === x ? undefined : x)} />)}</PillRow>
            <Text style={studentStyles.label}>Monthly price</Text>
            <PillRow>{PRICES.map((p, i) => <Pill key={p.label} label={p.label} active={price === i} onPress={() => setPrice(price === i ? undefined : i)} />)}</PillRow>
            <Text style={studentStyles.label}>Facilities</Text>
            <PillRow>{FACILITIES.map((f) => <Pill key={f} label={f} active={facility === f} onPress={() => setFacility(facility === f ? undefined : f)} />)}</PillRow>
            <View style={s.filterFoot}>
              <Pill label="Seats available" icon="checkmark-circle" active={hasSeats} onPress={() => setHasSeats((v) => !v)} />
              {activeCount > 0 && <TouchableOpacity onPress={clear}><Text style={s.clear}>Clear all</Text></TouchableOpacity>}
            </View>
          </View>
        )}

        {isLoading ? <LoadingBlock label="Finding libraries…" /> : isError ? <ErrorBlock onRetry={refetch} /> : libs.length === 0 ? (
          <EmptyBlock icon="search" title="No libraries match" text="Try a different name or remove some filters."
            action={activeCount ? 'Clear filters' : undefined} onAction={activeCount ? clear : undefined} />
        ) : mode === 'map' ? (
          <LibraryMap libraries={libs} onOpen={open} user={coords} height={460} />
        ) : (
          <>
            <Text style={s.count}>{libs.length} librar{libs.length === 1 ? 'y' : 'ies'}{coords ? ' · nearest first' : ''}</Text>
            {libs.map((l) => <LibraryCardView key={l.id} lib={l} onPress={() => open(l.id)} />)}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Product.bg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 },
  title: { fontSize: 22, fontWeight: '800', color: UI.text },
  toggle: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 12, padding: 3, ...CardShadow },
  toggleBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, height: 32, borderRadius: 10 },
  toggleActive: { backgroundColor: Product.blueBright },
  toggleText: { fontSize: 12.5, fontWeight: '700', color: UI.textBody },
  searchRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingBottom: 6 },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 14, height: 48, ...CardShadow },
  searchInput: { flex: 1, fontSize: 14, color: UI.text, outlineStyle: 'none' } as any,
  filterBtn: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center', ...CardShadow },
  filterBtnActive: { backgroundColor: Product.blueBright },
  filterCount: { position: 'absolute', top: 6, right: 6, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: '#F59E0B', justifyContent: 'center', alignItems: 'center' },
  filterCountText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  content: { padding: 16, paddingBottom: 40 },
  filters: { backgroundColor: '#fff', borderRadius: 18, padding: 16, paddingBottom: 8, marginBottom: 16, ...CardShadow },
  filterFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  clear: { color: Product.blue, fontWeight: '700', fontSize: 13, marginBottom: 8 },
  count: { fontSize: 12.5, color: UI.textMuted, fontWeight: '600', marginBottom: 10 },
});
