import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Product, UI, CardShadow } from '../../constants/colors';
import {
  FilterChips, SearchBox, ListRow, ListCard, EmptyState, Avatar, SkeletonList, fmtTime, inr,
} from '../common';
import { librarianService as svc, itemsOf } from '../../services/librarian.service';
import { LK, useFloors, useLibrarianLibrary, useMyLibraries, usePlans, useShifts } from '../../hooks/useLibrarian';
import { SeatLayout, SeatLegend, type SeatCell } from './SeatLayout';

export const STATUS_LABEL: Record<string, string> = {
  active: 'Active', pending: 'Pending', expiring: 'Expiring soon', expired: 'Expired', suspended: 'Suspended',
  cancelled: 'Cancelled', renewal_requested: 'Renewal requested', none: 'No membership', paid: 'Paid', partial: 'Partial',
  approved: 'Approved', rejected: 'Rejected', open: 'Open', in_progress: 'In progress', resolved: 'Resolved', escalated: 'Escalated',
  gps_verified: 'GPS verified', gps_failed: 'GPS failed', manual: 'Manual', present: 'Present', absent: 'Absent', late: 'Late',
};
export const label = (s?: string | null) => (s ? STATUS_LABEL[s] ?? s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : '—');

/** Library chips shown when the librarian is assigned to more than one library. */
export function LibrarySwitcher() {
  const { libraries } = useMyLibraries();
  const { libraryId, setLibraryId } = useLibrarianLibrary();
  if (libraries.length < 2) return null;
  return (
    <FilterChips
      options={libraries.map((l) => ({ label: l.name, value: l.id }))}
      value={libraryId ?? libraries[0]!.id}
      onChange={(v) => setLibraryId(v)}
      style={{ marginBottom: 14 }}
    />
  );
}

/** Empty cell that keeps the last tile of an odd-length KpiGrid at half width (exactly two equal columns). */
export function KpiSpacer() {
  return <View style={{ flexGrow: 1, flexBasis: '44%' }} />;
}

/** Label / value line used inside detail cards. */
export function InfoLine({ label: k, value, strong, last }: { label: string; value?: React.ReactNode; strong?: boolean; last?: boolean }) {
  return (
    <View style={[styles.line, !last && styles.lineBorder]}>
      <Text style={styles.k}>{k}</Text>
      {typeof value === 'string' || typeof value === 'number' || value == null ? (
        <Text style={[styles.v, strong && styles.vStrong]} numberOfLines={2}>{value == null || value === '' ? '—' : String(value)}</Text>
      ) : value}
    </View>
  );
}

/** Three-number money summary (total / paid / remaining). */
export function MoneyStrip({ total, paid, remaining }: { total?: number | null; paid?: number | null; remaining?: number | null }) {
  const items: [string, number | null | undefined, string][] = [
    ['Total fee', total, UI.text], ['Paid', paid, '#15803D'], ['Remaining', remaining, Number(remaining ?? 0) > 0 ? '#B45309' : UI.text],
  ];
  return (
    <View style={styles.strip}>
      {items.map(([k, v, c], i) => (
        <View key={k} style={[styles.stripCell, i > 0 && styles.stripDivider]}>
          <Text style={styles.stripLabel}>{k}</Text>
          <Text style={[styles.stripValue, { color: c }]} numberOfLines={1} adjustsFontSizeToFit>{inr(v ?? 0)}</Text>
        </View>
      ))}
    </View>
  );
}

/** Plan chips (Monthly / Quarterly / …) for the selected library. */
/** `optional`: adds a "Same plan" chip (empty value) and hides the warning when no plans are listed. */
export function PlanChips({ value, onChange, optional }: { value?: string | null; onChange: (id: string) => void; optional?: boolean }) {
  const plans = usePlans();
  const list = plans.data ?? [];
  if (plans.isLoading) return <ActivityIndicator color={Product.blue} />;
  if (!list.length) {
    return optional ? <Text style={styles.muted}>The current plan will be used.</Text>
      : <Text style={styles.muted}>No membership plans found. Ask the owner to create plans.</Text>;
  }
  return (
    <FilterChips
      options={[...(optional ? [{ label: 'Same plan', value: '' }] : []), ...list.map((p: any) => ({ label: `${p.name} · ${p.duration_days}d`, value: p.id as string }))]}
      value={(value ?? '') as string}
      onChange={onChange}
    />
  );
}

/** Shift chips for the selected library. */
export function ShiftChips({ value, onChange, allLabel }: { value?: string | null; onChange: (id: string) => void; allLabel?: string }) {
  const shifts = useShifts();
  const list = (shifts.data ?? []).filter((s: any) => s.is_active !== false);
  const options = [
    ...(allLabel ? [{ label: allLabel, value: '' }] : []),
    ...list.map((s: any) => ({ label: `${s.name} · ${fmtTime(s.start_time)}`, value: s.id as string })),
  ];
  if (!options.length) return null;
  return <FilterChips options={options} value={(value ?? '') as string} onChange={onChange} />;
}

/**
 * Seat picker for one shift: floor chips + visual layout; only available seats can be chosen.
 * Used by booking approval ("assign another seat"), add student, change seat and assign student.
 */
export function FreeSeatPicker({ shiftId, value, onChange, allowedIds }: {
  shiftId?: string | null; value?: string | null; onChange: (seat: SeatCell) => void; allowedIds?: string[];
}) {
  const floors = useFloors();
  const [floorId, setFloorId] = useState<string | undefined>();
  const list = floors.data ?? [];
  useEffect(() => { if (!floorId && list.length) setFloorId(list[0]!.id); }, [list.length]);
  const libraryId = useLibrarianLibrary((s) => s.libraryId);
  const seats = useQuery({
    queryKey: LK.of('floor-seats', floorId, shiftId, libraryId),
    queryFn: () => svc.floorSeats(floorId!, shiftId ?? undefined),
    enabled: !!floorId,
  });
  const cells: SeatCell[] = useMemo(() => (seats.data?.seats ?? []).map((s: any) => ({
    ...s,
    status: allowedIds && !allowedIds.includes(s.id) && s.status === 'available' ? 'reserved' : s.status,
  })), [seats.data, allowedIds]);

  if (!shiftId) return <Text style={styles.muted}>Choose a shift first.</Text>;
  return (
    <View>
      {list.length > 1 && (
        <FilterChips options={list.map((f: any) => ({ label: f.name, value: f.id }))} value={floorId ?? ''} onChange={setFloorId} style={{ marginBottom: 12 }} />
      )}
      {seats.isLoading ? <SkeletonList rows={2} /> : cells.length ? (
        <>
          <SeatLayout seats={cells} selectedId={value} onPress={onChange} disabledStatuses={['occupied', 'reserved', 'maintenance', 'blocked']} />
          <View style={{ marginTop: 12 }}><SeatLegend statuses={['available', 'occupied', 'reserved', 'maintenance']} /></View>
        </>
      ) : <EmptyState compact icon="grid-outline" title="No seats on this floor" />}
    </View>
  );
}

/** Full-screen student search used by payment collection, manual attendance and seat assignment. */
export function StudentPickerModal({ visible, onClose, onPick, title = 'Choose student' }: {
  visible: boolean; onClose: () => void; onPick: (s: any) => void; title?: string;
}) {
  const [search, setSearch] = useState('');
  const libraryId = useLibrarianLibrary((s) => s.libraryId);
  const q = useQuery({
    queryKey: LK.of('student-picker', libraryId, search),
    queryFn: async () => itemsOf(await svc.students({ library_id: libraryId, search: search || undefined })),
    enabled: visible,
  });
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet">
      <View style={styles.modal}>
        <View style={styles.modalHead}>
          <Text style={styles.modalTitle}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={10} style={styles.close}><Ionicons name="close" size={22} color={UI.text} /></Pressable>
        </View>
        <SearchBox value={search} onChangeText={setSearch} placeholder="Name, student ID or mobile" />
        <ScrollView style={{ marginTop: 12 }} contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {q.isLoading ? <SkeletonList rows={5} /> : (q.data ?? []).length ? (
            <ListCard>
              {(q.data ?? []).map((s: any, i: number, arr: any[]) => (
                <ListRow
                  key={s.id}
                  avatar={{ name: s.name, url: s.photo }}
                  title={s.name}
                  subtitle={`${s.student_id ?? ''}${s.mobile ? ` · ${s.mobile}` : ''}`}
                  meta={s.seat_number ? `Seat ${s.seat_number} · ${s.shift ?? ''}` : 'No seat'}
                  status={s.payment_status}
                  onPress={() => { onPick(s); onClose(); }}
                  last={i === arr.length - 1}
                />
              ))}
            </ListCard>
          ) : <EmptyState icon="people-outline" title="No students found" message="Try another name, ID or mobile number." />}
        </ScrollView>
      </View>
    </Modal>
  );
}

/** Selected-student summary row with a change button. */
export function PickedStudent({ student, onChange }: { student?: any; onChange: () => void }) {
  return (
    <Pressable onPress={onChange} style={styles.picked}>
      {student ? (
        <>
          <Avatar name={student.name} url={student.photo} size={40} />
          <View style={{ flex: 1 }}>
            <Text style={styles.pickedName}>{student.name}</Text>
            <Text style={styles.pickedSub}>{student.student_id}{student.mobile ? ` · ${student.mobile}` : ''}</Text>
          </View>
          <Text style={styles.change}>Change</Text>
        </>
      ) : (
        <>
          <View style={styles.pickIcon}><Ionicons name="person-add-outline" size={18} color={Product.blue} /></View>
          <Text style={[styles.pickedName, { flex: 1, color: Product.blue }]}>Choose a student</Text>
          <Ionicons name="chevron-forward" size={18} color={UI.textFaint} />
        </>
      )}
    </Pressable>
  );
}

/** Scrollable area for tall content inside a ConfirmSheet (seat pickers, forms). */
export function SheetScroll({ children, maxHeight = 400 }: { children: React.ReactNode; maxHeight?: number }) {
  return (
    <ScrollView style={{ alignSelf: 'stretch', maxHeight, marginTop: 12 }} contentContainerStyle={{ paddingBottom: 4 }} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export const WEEKDAYS =['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
/** working_days may arrive as an array or as a Postgres array literal like "{monday,friday}". */
export function toDays(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === 'string') return v.replace(/[{}"]/g, '').split(',').map((s) => s.trim()).filter(Boolean);
  return [];
}

export const shortDay =(d: string) => d.slice(0, 3).replace(/^\w/, (c) => c.toUpperCase());

/** Toggleable weekday pills. */
export function DayPills({ value, onChange }: { value: string[]; onChange: (days: string[]) => void }) {
  return (
    <View style={styles.days}>
      {WEEKDAYS.map((d) => {
        const on = value.includes(d);
        return (
          <Pressable key={d} onPress={() => onChange(on ? value.filter((x) => x !== d) : [...value, d])}
            style={[styles.day, on && styles.dayOn]}>
            <Text style={[styles.dayText, on && styles.dayTextOn]}>{shortDay(d)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 11, gap: 12 },
  lineBorder: { borderBottomWidth: 1, borderBottomColor: '#EEF2F7' },
  k: { fontSize: 13, color: UI.textMuted },
  v: { flex: 1, textAlign: 'right', fontSize: 14, fontWeight: '600', color: UI.text },
  vStrong: { fontWeight: '800', fontSize: 15 },
  strip: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 18, paddingVertical: 14, ...CardShadow },
  stripCell: { flex: 1, alignItems: 'center', paddingHorizontal: 6 },
  stripDivider: { borderLeftWidth: 1, borderLeftColor: '#EEF2F7' },
  stripLabel: { fontSize: 11.5, color: UI.textMuted, fontWeight: '600' },
  stripValue: { fontSize: 17, fontWeight: '800', marginTop: 4 },
  muted: { fontSize: 13, color: UI.textMuted },
  modal: { flex: 1, backgroundColor: Product.bg, padding: 16, paddingTop: 20 },
  modalHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  modalTitle: { fontSize: 19, fontWeight: '800', color: UI.text },
  close: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center', ...CardShadow },
  picked: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 16, padding: 12, borderWidth: 1, borderColor: UI.border },
  pickIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center' },
  pickedName: { fontSize: 15, fontWeight: '700', color: UI.text },
  pickedSub: { fontSize: 12.5, color: UI.textMuted, marginTop: 2 },
  change: { fontSize: 13, fontWeight: '700', color: Product.blue },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  day: { minWidth: 44, height: 36, borderRadius: 18, borderWidth: 1, borderColor: UI.border, backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 10 },
  dayOn: { backgroundColor: Product.blueBright, borderColor: Product.blueBright },
  dayText: { fontSize: 13, fontWeight: '700', color: UI.textBody },
  dayTextOn: { color: '#fff' },
});
