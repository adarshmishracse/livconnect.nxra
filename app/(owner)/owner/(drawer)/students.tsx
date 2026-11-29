import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../../../src/constants/colors';
import { useFloors, useLibraries, useShifts, useStudents } from '../../../../src/hooks/useOwner';
import {
  Page, Search, ChipScroll, ListCard, ListItem, QueryState, Empty, ExportButtons, FieldLabel, toneFor, labelFor,
} from '../../../../src/components/owner/ui';
import { fileUrl } from '../../../../src/lib/api';

const MEMBERSHIP = ['', 'active', 'pending', 'expiring', 'expired', 'suspended'];
const PAYMENT = ['', 'paid', 'partial', 'pending'];

export default function StudentsScreen() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [libraryId, setLibraryId] = useState('');
  const [floorId, setFloorId] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [membership, setMembership] = useState('');
  const [payment, setPayment] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  useEffect(() => { const t = setTimeout(() => setDebounced(search.trim()), 350); return () => clearTimeout(t); }, [search]);

  const libs = useLibraries();
  const floors = useFloors(libraryId || undefined);
  const shifts = useShifts(libraryId || undefined);
  const params = { search: debounced, library_id: libraryId, floor_id: floorId, shift_id: shiftId, membership_status: membership, payment_status: payment };
  const q = useStudents(params);
  const active = [libraryId, floorId, shiftId, membership, payment].filter(Boolean).length;

  return (
    <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
      <View style={s.searchRow}>
        <View style={{ flex: 1 }}><Search value={search} onChange={setSearch} placeholder="Name, student ID or mobile" /></View>
        <Pressable onPress={() => setShowFilters(v => !v)} style={[s.filterBtn, (showFilters || active > 0) && s.filterBtnOn]}>
          <Ionicons name="options-outline" size={20} color={showFilters || active ? '#fff' : Product.blue} />
          {active > 0 && <View style={s.filterCount}><Text style={s.filterCountText}>{active}</Text></View>}
        </Pressable>
      </View>

      {showFilters && (
        <View style={s.filters}>
          <FieldLabel text="Library" />
          <ChipScroll value={libraryId} onChange={v => { setLibraryId(v); setFloorId(''); setShiftId(''); }}
            options={[{ label: 'All', value: '' }, ...(libs.data ?? []).map(l => ({ label: l.name, value: l.id }))]} />
          {!!libraryId && !!floors.data?.length && (<>
            <FieldLabel text="Floor" />
            <ChipScroll value={floorId} onChange={setFloorId} options={[{ label: 'All', value: '' }, ...floors.data.map(f => ({ label: f.name, value: f.id }))]} />
          </>)}
          {!!libraryId && !!shifts.data?.length && (<>
            <FieldLabel text="Shift" />
            <ChipScroll value={shiftId} onChange={setShiftId} options={[{ label: 'All', value: '' }, ...shifts.data.map(sh => ({ label: sh.name, value: sh.id }))]} />
          </>)}
          <FieldLabel text="Membership" />
          <ChipScroll value={membership} onChange={setMembership} options={MEMBERSHIP.map(m => ({ label: m ? labelFor(m) : 'All', value: m }))} />
          <FieldLabel text="Payment" />
          <ChipScroll value={payment} onChange={setPayment} options={PAYMENT.map(m => ({ label: m ? labelFor(m) : 'All', value: m }))} />
          {active > 0 && <Pressable onPress={() => { setLibraryId(''); setFloorId(''); setShiftId(''); setMembership(''); setPayment(''); }}><Text style={s.clear}>Clear filters</Text></Pressable>}
        </View>
      )}

      <View style={s.countRow}>
        <Text style={s.count}>{q.data ? `${q.data.length} student${q.data.length === 1 ? '' : 's'}` : ' '}</Text>
      </View>
      <ExportButtons path="/owner/students/export" params={params} filename="students" />

      <View style={{ marginTop: 14 }}>
        <QueryState query={q} skeleton={7}>
          {q.data?.length ? (
            <ListCard>
              {q.data.map((st, i) => (
                <ListItem key={st.id} avatar={{ name: st.full_name, url: fileUrl(st.avatar_url) }} title={st.full_name}
                  meta={[st.student_code, st.phone].filter(Boolean).join(' · ')}
                  meta2={[st.library_name, st.floor_name, st.seat_number && `Seat ${st.seat_number}`, st.shift_name].filter(Boolean).join(' · ') || 'No seat yet'}
                  pill={{ label: labelFor(st.membership_status ?? st.status ?? 'none'), tone: toneFor(st.membership_status ?? st.status) }}
                  rightSub={st.payment_status && st.payment_status !== 'none' ? labelFor(st.payment_status) : undefined}
                  onPress={() => router.push(`/owner/student/${st.id}` as any)} last={i === q.data!.length - 1} />
              ))}
            </ListCard>
          ) : <Empty icon="people-outline" title="No students found" text={active || debounced ? 'Try another search or clear the filters.' : 'Students appear here once they register and book a seat.'} />}
        </QueryState>
      </View>
    </Page>
  );
}

const s = StyleSheet.create({
  searchRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  filterBtn: { width: 46, height: 46, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: UI.border, justifyContent: 'center', alignItems: 'center' },
  filterBtnOn: { backgroundColor: Product.blueBright, borderColor: Product.blueBright },
  filterCount: { position: 'absolute', top: -5, right: -5, width: 18, height: 18, borderRadius: 9, backgroundColor: '#EF4444', justifyContent: 'center', alignItems: 'center' },
  filterCountText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  filters: { backgroundColor: '#fff', borderRadius: 18, padding: 14, marginTop: 12, gap: 4 },
  clear: { color: Product.blue, fontWeight: '800', fontSize: 13, marginTop: 10, textAlign: 'right' },
  countRow: { marginTop: 16, marginBottom: 10 },
  count: { fontSize: 13, fontWeight: '700', color: UI.textMuted },
});
