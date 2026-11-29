import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone } from '../../../../src/constants/colors';
import { ownerService, Floor, Seat } from '../../../../src/services/owner.service';
import { useFloors, useFloorSeats, useLibraries, useOwnerMutation, useSeatHistory, useShifts } from '../../../../src/hooks/useOwner';
import { useUIStore } from '../../../../src/store/uiStore';
import { Button } from '../../../../src/components/ui/Button';
import { Input } from '../../../../src/components/ui/Input';
import { Chips, errorMessage, fmtDate, fmtTime, inr, Segmented, Bar } from '../../../../src/components/owner/kit';
import {
  Page, Card, ChipScroll, LibraryPicker, SectionTitle, Sheet, InfoRow, ListCard, ListItem, Empty, SkeletonList, ErrorView, FieldLabel, labelFor, StatusPill,
} from '../../../../src/components/owner/ui';

const SEAT_COLORS: Record<string, { bg: string; fg: string; label: string }> = {
  available: { bg: '#DCFCE7', fg: '#15803D', label: 'Available' },
  occupied: { bg: '#DBE6FF', fg: '#1D4ED8', label: 'Occupied' },
  reserved: { bg: '#FEF3C7', fg: '#B45309', label: 'Reserved' },
  maintenance: { bg: '#FEE2E2', fg: '#B91C1C', label: 'Maintenance' },
  blocked: { bg: '#E2E8F0', fg: '#475569', label: 'Blocked' },
};
const CATEGORIES = ['standard', 'premium', 'ac', 'cabin', 'window'];

export default function FloorsScreen() {
  const params = useLocalSearchParams<{ library_id?: string; floor_id?: string }>();
  const toast = useUIStore(s => s.addToast);
  const libs = useLibraries();
  const [libraryId, setLibraryId] = useState(params.library_id ?? '');
  const [floorId, setFloorId] = useState(params.floor_id ?? '');
  const [shiftId, setShiftId] = useState('');
  const [seat, setSeat] = useState<Seat | null>(null);
  const [floorForm, setFloorForm] = useState<Partial<Floor> | null>(null);
  const [addSeats, setAddSeats] = useState(false);

  useEffect(() => { if (!libraryId && libs.data?.[0]) setLibraryId(libs.data[0].id); }, [libs.data, libraryId]);
  useEffect(() => { if (params.library_id) setLibraryId(params.library_id); if (params.floor_id) setFloorId(params.floor_id); }, [params.library_id, params.floor_id]);
  const floors = useFloors(libraryId || undefined);
  const shifts = useShifts(libraryId || undefined);
  useEffect(() => {
    if (floors.data && !floors.data.some(f => f.id === floorId)) setFloorId(floors.data[0]?.id ?? '');
  }, [floors.data, floorId]);
  const floor = floors.data?.find(f => f.id === floorId);
  const seatQ = useFloorSeats(floorId || undefined, shiftId || undefined);
  const seatList = seatQ.data?.seats;
  useEffect(() => { if (!shiftId && seatQ.data?.shiftId) setShiftId(seatQ.data.shiftId); }, [seatQ.data?.shiftId, shiftId]);
  const seats = { ...seatQ, data: seatList };

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    (seatList ?? []).forEach(st => { c[st.status] = (c[st.status] ?? 0) + 1; });
    return c;
  }, [seatList]);

  const saveFloor = useOwnerMutation((d: Partial<Floor>) => (d.id ? ownerService.updateFloor(d.id, d) : ownerService.createFloor(libraryId, d)));
  const submitFloor = () => {
    const f = floorForm!;
    if ((f.name ?? '').trim().length < 2) return toast({ type: 'error', message: 'Enter a floor name' });
    if (f.floor_number === undefined || Number.isNaN(Number(f.floor_number))) return toast({ type: 'error', message: 'Enter a floor number' });
    saveFloor.mutate({ id: f.id, name: f.name!.trim(), floor_number: Number(f.floor_number), description: f.description || null, max_capacity: f.max_capacity ? Number(f.max_capacity) : null, status: f.status ?? 'active' }, {
      onSuccess: (res: any) => { setFloorForm(null); if (res?.id) setFloorId(res.id); toast({ type: 'success', message: 'Floor saved' }); },
      onError: e => toast({ type: 'error', message: errorMessage(e) }),
    });
  };

  return (
    <Page refreshing={floors.isRefetching || seats.isRefetching} onRefresh={() => { floors.refetch(); seats.refetch(); }}>
      <FieldLabel text="Library" />
      <LibraryPicker libraries={libs.data ?? []} value={libraryId} onChange={id => { setLibraryId(id); setFloorId(''); setShiftId(''); }} />

      <SectionTitle title="Floors" action="+ Add floor" onAction={() => setFloorForm({ name: '', floor_number: (floors.data?.length ?? 0), status: 'active' })} />
      {floors.isLoading ? <SkeletonList rows={2} /> : floors.isError ? <ErrorView onRetry={floors.refetch} /> : floors.data?.length ? (
        <>
          <ChipScroll value={floorId} onChange={setFloorId} options={floors.data.map(f => ({ label: f.name, value: f.id }))} />
          {floor && (
            <Card style={{ marginTop: 12 }}>
              <View style={s.floorHead}>
                <View style={{ flex: 1 }}>
                  <Text style={s.floorName}>{floor.name}</Text>
                  <Text style={s.floorMeta}>Floor {floor.floor_number}{floor.max_capacity ? ` · max ${floor.max_capacity}` : ''}{floor.description ? ` · ${floor.description}` : ''}</Text>
                </View>
                <StatusPill status={floor.status} />
                <Pressable hitSlop={10} onPress={() => setFloorForm(floor)} style={{ marginLeft: 8 }}><Ionicons name="create-outline" size={20} color={Product.blue} /></Pressable>
              </View>
              <View style={s.statRow}>
                <Stat label="Seats" value={floor.total_seats ?? seats.data?.length ?? 0} />
                <Stat label="Occupied" value={floor.occupied_seats ?? counts.occupied ?? 0} />
                <Stat label="Available" value={floor.available_seats ?? counts.available ?? 0} />
              </View>
              <Bar pct={(floor.total_seats ?? 0) ? ((floor.occupied_seats ?? 0) / (floor.total_seats ?? 1)) * 100 : 0} />
            </Card>
          )}
        </>
      ) : <Empty icon="layers-outline" title="No floors yet" text="Add a floor, then add seats to it." action="Add floor" onAction={() => setFloorForm({ name: 'Ground Floor', floor_number: 0, status: 'active' })} />}

      {!!floor && (
        <>
          <SectionTitle title="Seat layout" action="+ Add seats" onAction={() => setAddSeats(true)} />
          {!!shifts.data?.length && <ChipScroll value={shiftId} onChange={setShiftId} options={shifts.data.map(sh => ({ label: `${sh.name} · ${fmtTime(sh.start_time)}`, value: sh.id }))} />}
          <Card style={{ marginTop: 12 }}>
            <View style={s.legend}>
              {Object.entries(SEAT_COLORS).map(([k, v]) => (
                <View key={k} style={s.legendItem}><View style={[s.legendDot, { backgroundColor: v.bg, borderColor: v.fg }]} /><Text style={s.legendText}>{v.label}{counts[k] ? ` ${counts[k]}` : ''}</Text></View>
              ))}
            </View>
            {seats.isLoading ? <Text style={s.muted}>Loading seats…</Text> : seats.data?.length ? (
              <View style={s.grid}>
                {seats.data.map(st => {
                  const c = SEAT_COLORS[st.status] ?? SEAT_COLORS.available!;
                  return (
                    <Pressable key={st.id} onPress={() => setSeat(st)} style={[s.seat, { backgroundColor: c.bg, borderColor: `${c.fg}33` }]}>
                      <Text style={[s.seatNo, { color: c.fg }]} numberOfLines={1}>{st.seat_number}</Text>
                      {st.category && st.category !== 'standard' && <Text style={[s.seatCat, { color: c.fg }]} numberOfLines={1}>{st.category.toUpperCase()}</Text>}
                    </Pressable>
                  );
                })}
              </View>
            ) : <Text style={s.muted}>No seats on this floor yet.</Text>}
            {!!seats.data?.length && <Text style={s.hint}>Availability is per shift — one seat can be booked by different students in different shifts.</Text>}
          </Card>
        </>
      )}

      <FloorSheet form={floorForm} setForm={setFloorForm} onSubmit={submitFloor} loading={saveFloor.isPending} />
      {!!floor && <AddSeatsSheet visible={addSeats} onClose={() => setAddSeats(false)} floor={floor} />}
      <SeatSheet seat={seat} onClose={() => setSeat(null)} shiftSelected shiftName={shifts.data?.find(x => x.id === shiftId)?.name} />
    </Page>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return <View style={{ flex: 1 }}><Text style={s.statValue}>{value}</Text><Text style={s.statLabel}>{label}</Text></View>;
}

function FloorSheet({ form, setForm, onSubmit, loading }: { form: Partial<Floor> | null; setForm: (f: Partial<Floor> | null) => void; onSubmit: () => void; loading: boolean }) {
  return (
    <Sheet visible={!!form} onClose={() => setForm(null)} title={form?.id ? 'Edit floor' : 'Add floor'} footer={<Button label="Save floor" onPress={onSubmit} loading={loading} />}>
      {form && (
        <>
          <Input label="Floor name" required value={form.name ?? ''} onChangeText={v => setForm({ ...form, name: v })} placeholder="e.g. First Floor" />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}><Input label="Floor number" required keyboardType="number-pad" value={form.floor_number !== undefined ? String(form.floor_number) : ''} onChangeText={v => setForm({ ...form, floor_number: v === '' ? undefined : Number(v.replace(/[^\d-]/g, '')) })} placeholder="0" /></View>
            <View style={{ flex: 1 }}><Input label="Max capacity" keyboardType="number-pad" value={form.max_capacity ? String(form.max_capacity) : ''} onChangeText={v => setForm({ ...form, max_capacity: v ? Number(v.replace(/\D/g, '')) : null })} placeholder="40" /></View>
          </View>
          <Input label="Description" value={form.description ?? ''} onChangeText={v => setForm({ ...form, description: v })} placeholder="AC hall with window seats" />
          <FieldLabel text="Status" />
          <Chips value={form.status ?? 'active'} onChange={v => setForm({ ...form, status: v as any })} options={[{ label: 'Active', value: 'active' }, { label: 'Inactive', value: 'inactive' }]} />
        </>
      )}
    </Sheet>
  );
}

function AddSeatsSheet({ visible, onClose, floor }: { visible: boolean; onClose: () => void; floor: Floor }) {
  const toast = useUIStore(s => s.addToast);
  const [mode, setMode] = useState<'bulk' | 'single'>('bulk');
  const [prefix, setPrefix] = useState(floor.name?.[0]?.toUpperCase() ? `${floor.name[0]!.toUpperCase()}-` : '');
  const [start, setStart] = useState('1');
  const [end, setEnd] = useState('20');
  const [single, setSingle] = useState('');
  const [category, setCategory] = useState('standard');
  const [status, setStatus] = useState('available');
  const add = useOwnerMutation((d: any) => ownerService.addSeats(floor.id, d));
  const submit = () => {
    const d: any = { category, status };
    if (mode === 'single') {
      if (!single.trim()) return toast({ type: 'error', message: 'Enter a seat number' });
      d.seat_number = single.trim();
    } else {
      const a = Number(start), b = Number(end);
      if (!a || !b || b < a) return toast({ type: 'error', message: 'Ending number must be after the starting number' });
      if (b - a > 199) return toast({ type: 'error', message: 'Add at most 200 seats at once' });
      Object.assign(d, { prefix, start_number: a, end_number: b });
    }
    add.mutate(d, {
      onSuccess: (res: any) => { toast({ type: 'success', message: `${Array.isArray(res) ? res.length : 1} seat(s) added` }); onClose(); },
      onError: e => toast({ type: 'error', message: errorMessage(e) }),
    });
  };
  const preview = mode === 'bulk' && Number(start) && Number(end) >= Number(start)
    ? `${prefix}${String(start).padStart(2, '0')} … ${prefix}${String(end).padStart(2, '0')} · ${Number(end) - Number(start) + 1} seats` : '';
  return (
    <Sheet visible={visible} onClose={onClose} title={`Add seats · ${floor.name}`} footer={<Button label="Add seats" onPress={submit} loading={add.isPending} />}>
      <Segmented value={mode} onChange={setMode} options={[{ label: 'In bulk', value: 'bulk' }, { label: 'Single seat', value: 'single' }]} style={{ marginBottom: 16 }} />
      {mode === 'bulk' ? (
        <>
          <Input label="Prefix" value={prefix} onChangeText={setPrefix} placeholder="G-" autoCapitalize="characters" />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}><Input label="Starting number" keyboardType="number-pad" value={start} onChangeText={setStart} /></View>
            <View style={{ flex: 1 }}><Input label="Ending number" keyboardType="number-pad" value={end} onChangeText={setEnd} /></View>
          </View>
          {!!preview && <Text style={s.preview}>{preview}</Text>}
        </>
      ) : <Input label="Seat number" value={single} onChangeText={setSingle} placeholder="G-21" autoCapitalize="characters" />}
      <FieldLabel text="Seat category" />
      <Chips value={category} onChange={setCategory} options={CATEGORIES.map(c => ({ label: labelFor(c === 'ac' ? 'AC' : c), value: c }))} />
      <View style={{ height: 12 }} />
      <FieldLabel text="Seat status" />
      <Chips value={status} onChange={setStatus} options={['available', 'reserved', 'maintenance', 'blocked'].map(v => ({ label: labelFor(v), value: v }))} />
    </Sheet>
  );
}

function SeatSheet({ seat, onClose, shiftSelected, shiftName }: { seat: Seat | null; onClose: () => void; shiftSelected: boolean; shiftName?: string }) {
  const toast = useUIStore(s => s.addToast);
  const hist = useSeatHistory(seat?.id);
  const upd = useOwnerMutation((d: { status?: string; category?: string }) => ownerService.updateSeat(seat!.id, d));
  const change = (d: { status?: string; category?: string }) =>
    upd.mutate(d, { onSuccess: () => { toast({ type: 'success', message: 'Seat updated' }); onClose(); }, onError: e => toast({ type: 'error', message: errorMessage(e) }) });
  if (!seat) return null;
  const base = seat.base_status ?? (seat.status === 'occupied' ? 'available' : seat.status);
  return (
    <Sheet visible onClose={onClose} title={`Seat ${seat.seat_number}`}>
      <Card style={{ paddingVertical: 4, shadowOpacity: 0, elevation: 0, backgroundColor: Product.bg }}>
        <InfoRow label="Floor" value={seat.floor_name} />
        <InfoRow label="Category" value={labelFor(seat.category ?? 'standard')} />
        <InfoRow label="Status" value={labelFor(seat.status)} />
        {shiftSelected && <InfoRow label="Assigned student" value={seat.student_name ?? 'Nobody'} />}
        {shiftSelected && <InfoRow label="Shift" value={seat.shift_name ?? shiftName} />}
        <InfoRow label="Price" value={seat.price != null ? `${inr(seat.price)} / month` : 'From pricing rules'} />
        <InfoRow label="Available shifts" value={seat.available_shifts?.join(', ') || '—'} last />
      </Card>
      <FieldLabel text="Change status" />
      <View style={s.actions}>
        {base !== 'available' && <Action icon="checkmark-circle-outline" label="Make available" tone="success" onPress={() => change({ status: 'available' })} />}
        {base !== 'blocked' && <Action icon="ban-outline" label="Block seat" tone="neutral" onPress={() => change({ status: 'blocked' })} />}
        {base !== 'maintenance' && <Action icon="construct-outline" label="Maintenance" tone="error" onPress={() => change({ status: 'maintenance' })} />}
        {base !== 'reserved' && <Action icon="bookmark-outline" label="Reserve" tone="warning" onPress={() => change({ status: 'reserved' })} />}
      </View>
      <FieldLabel text="Category" />
      <Chips value={seat.category ?? 'standard'} onChange={c => change({ category: c })} options={CATEGORIES.map(c => ({ label: c === 'ac' ? 'AC' : labelFor(c), value: c }))} />
      <View style={{ height: 8 }} />
      <FieldLabel text="Allocation history" />
      {hist.isLoading ? <Text style={s.muted}>Loading…</Text> : hist.data?.length ? (
        <ListCard style={{ shadowOpacity: 0, elevation: 0, borderWidth: 1, borderColor: UI.border }}>
          {hist.data.map((h, i, arr) => (
            <ListItem key={h.id} icon="person-outline" title={h.student_name} meta={`${h.shift_name ?? ''} · ${fmtDate(h.start_date)} – ${fmtDate(h.end_date, true)}`}
              right={h.agreed_fee != null ? inr(h.agreed_fee) : undefined} rightSub={h.is_active ? 'Current' : undefined} last={i === arr.length - 1} />
          ))}
        </ListCard>
      ) : <Text style={s.muted}>No one has been allocated this seat yet.</Text>}
    </Sheet>
  );
}

function Action({ icon, label, tone, onPress }: { icon: any; label: string; tone: keyof typeof Tone; onPress: () => void }) {
  const t = Tone[tone];
  return (
    <Pressable onPress={onPress} style={[s.action, { backgroundColor: t.bg }]}>
      <Ionicons name={icon} size={17} color={t.fg} />
      <Text style={[s.actionText, { color: t.fg }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  floorHead: { flexDirection: 'row', alignItems: 'center' },
  floorName: { fontSize: 16, fontWeight: '800', color: UI.text },
  floorMeta: { fontSize: 12, color: UI.textMuted, marginTop: 2 },
  statRow: { flexDirection: 'row', marginVertical: 14 },
  statValue: { fontSize: 18, fontWeight: '800', color: UI.text },
  statLabel: { fontSize: 11, color: UI.textMuted, fontWeight: '600', marginTop: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 14, height: 14, borderRadius: 4, borderWidth: 1 },
  legendText: { fontSize: 11, color: UI.textBody, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  seat: { width: '18.2%', aspectRatio: 1, borderRadius: 12, borderWidth: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 2 },
  seatNo: { fontSize: 12, fontWeight: '800' },
  seatCat: { fontSize: 8, fontWeight: '800', marginTop: 2 },
  muted: { fontSize: 13, color: UI.textMuted, textAlign: 'center', paddingVertical: 16 },
  hint: { fontSize: 12, color: UI.textMuted, marginTop: 14, lineHeight: 17 },
  preview: { fontSize: 13, fontWeight: '700', color: Product.blue, marginBottom: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12 },
  actionText: { fontSize: 13, fontWeight: '700' },
});
