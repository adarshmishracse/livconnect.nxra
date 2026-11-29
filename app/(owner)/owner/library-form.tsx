import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../../src/constants/colors';
import { ownerService, LibraryInput, Status } from '../../../src/services/owner.service';
import { useHolidays, useLibrary, useOwnerMutation } from '../../../src/hooks/useOwner';
import { Input } from '../../../src/components/ui/Input';
import { Button } from '../../../src/components/ui/Button';
import { useUIStore } from '../../../src/store/uiStore';
import { Chips, errorMessage, fmtDate, getCurrentPoint, Note } from '../../../src/components/owner/kit';
import {
  Page, ScreenHeader, Card, SectionTitle, MultiChips, ImageField, WEEK_DAYS, FieldLabel, Loading, ListItem, ListCard,
} from '../../../src/components/owner/ui';

const FACILITIES = ['AC', 'Wi-Fi', 'CCTV', 'Drinking water', 'Power backup', 'Parking', 'Lockers', 'Washroom', 'Charging points', 'Newspaper', 'Discussion room', 'Cafeteria'];
const RADII = [50, 100, 150, 250, 500];
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

type Form = {
  name: string; logo_url: string | null; description: string; contact_phone: string; contact_email: string;
  address: string; city: string; state: string; postal_code: string; latitude: string; longitude: string;
  attendance_radius_m: number; opens_at: string; closes_at: string; working_days: string[]; facilities: string[]; status: Status;
};
const EMPTY: Form = {
  name: '', logo_url: null, description: '', contact_phone: '', contact_email: '', address: '', city: '', state: '', postal_code: '',
  latitude: '', longitude: '', attendance_radius_m: 150, opens_at: '06:00', closes_at: '22:00',
  working_days: WEEK_DAYS.map(d => d.value), facilities: [], status: 'active',
};

export default function LibraryForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const toast = useUIStore(s => s.addToast);
  const lib = useLibrary(id);
  const [f, setF] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [locating, setLocating] = useState(false);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF(p => ({ ...p, [k]: v }));

  useEffect(() => {
    const l = lib.data;
    if (!l) return;
    setF({
      name: l.name ?? '', logo_url: l.logo_url ?? null, description: l.description ?? '', contact_phone: l.contact_phone ?? '',
      contact_email: l.contact_email ?? '', address: l.address ?? '', city: l.city ?? '', state: l.state ?? '', postal_code: l.postal_code ?? '',
      latitude: l.latitude != null ? String(l.latitude) : '', longitude: l.longitude != null ? String(l.longitude) : '',
      attendance_radius_m: l.attendance_radius_m ?? 150, opens_at: (l.opens_at ?? '06:00').slice(0, 5), closes_at: (l.closes_at ?? '22:00').slice(0, 5),
      working_days: l.working_days?.length ? l.working_days : EMPTY.working_days, facilities: l.facilities ?? [], status: (l.status as Status) ?? 'active',
    });
  }, [lib.data]);

  const save = useOwnerMutation((d: LibraryInput) => (id ? ownerService.updateLibrary(id, d) : ownerService.createLibrary(d)));

  const useLocation = async () => {
    setLocating(true);
    try {
      const p = await getCurrentPoint();
      setF(prev => ({ ...prev, latitude: p.latitude.toFixed(6), longitude: p.longitude.toFixed(6) }));
    } catch (e) { toast({ type: 'error', message: errorMessage(e) }); }
    finally { setLocating(false); }
  };

  const submit = () => {
    const e: typeof errors = {};
    if (f.name.trim().length < 2) e.name = 'Enter the library name';
    if (f.address.trim().length < 3) e.address = 'Enter the complete address';
    if (f.contact_email && !/^\S+@\S+\.\S+$/.test(f.contact_email)) e.contact_email = 'Enter a valid email';
    if (f.contact_phone && !/^[6-9]\d{9}$/.test(f.contact_phone.replace(/\D/g, '').slice(-10))) e.contact_phone = 'Enter a 10-digit mobile number';
    if (!TIME_RE.test(f.opens_at)) e.opens_at = 'Use HH:MM, e.g. 06:00';
    if (!TIME_RE.test(f.closes_at)) e.closes_at = 'Use HH:MM, e.g. 22:00';
    if ((f.latitude && isNaN(Number(f.latitude))) || (f.longitude && isNaN(Number(f.longitude)))) e.latitude = 'Coordinates must be numbers';
    if (!f.working_days.length) e.working_days = 'Pick at least one working day';
    setErrors(e);
    if (Object.keys(e).length) return;
    save.mutate({
      name: f.name.trim(), logo_url: f.logo_url, description: f.description.trim() || null, contact_phone: f.contact_phone.trim() || null,
      contact_email: f.contact_email.trim() || null, address: f.address.trim(), city: f.city.trim() || null, state: f.state.trim() || null,
      postal_code: f.postal_code.trim() || null, latitude: f.latitude ? Number(f.latitude) : null, longitude: f.longitude ? Number(f.longitude) : null,
      attendance_radius_m: f.attendance_radius_m, opens_at: f.opens_at, closes_at: f.closes_at, working_days: f.working_days,
      facilities: f.facilities, status: f.status,
    }, {
      onSuccess: (res: any) => {
        toast({ type: 'success', message: id ? 'Library updated' : 'Library created' });
        if (id) router.back(); else router.replace(`/owner/library/${res?.id}` as any);
      },
      onError: (err) => toast({ type: 'error', message: errorMessage(err) }),
    });
  };

  if (id && lib.isLoading) return <><ScreenHeader title="Edit library" /><Loading /></>;

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title={id ? 'Edit library' : 'Add new library'} />
      <Page>
        <Card>
          <ImageField label="Logo" value={f.logo_url} onChange={v => set('logo_url', v)} />
          <Input label="Library name" required icon="business-outline" value={f.name} onChangeText={v => set('name', v)} placeholder="e.g. City Central Library" error={errors.name} />
          <Input label="Description" value={f.description} onChangeText={v => set('description', v)} placeholder="A quiet reading centre for competitive exam aspirants" multiline numberOfLines={3} />
          <Input label="Contact number" icon="call-outline" keyboardType="phone-pad" value={f.contact_phone} onChangeText={v => set('contact_phone', v)} placeholder="10-digit mobile" error={errors.contact_phone} />
          <Input label="Email address" icon="mail-outline" keyboardType="email-address" autoCapitalize="none" value={f.contact_email} onChangeText={v => set('contact_email', v)} placeholder="library@example.com" error={errors.contact_email} />
        </Card>

        <SectionTitle title="Address" />
        <Card>
          <Input label="Complete address" required icon="location-outline" value={f.address} onChangeText={v => set('address', v)} placeholder="Street, area" error={errors.address} />
          <View style={s.two}>
            <View style={{ flex: 1 }}><Input label="City" value={f.city} onChangeText={v => set('city', v)} placeholder="Lucknow" /></View>
            <View style={{ flex: 1 }}><Input label="State" value={f.state} onChangeText={v => set('state', v)} placeholder="Uttar Pradesh" /></View>
          </View>
          <Input label="Postal code" keyboardType="number-pad" value={f.postal_code} onChangeText={v => set('postal_code', v)} placeholder="226001" maxLength={6} />
        </Card>

        <SectionTitle title="Attendance location" />
        <Card>
          <Note text="Students can mark attendance only within this distance of the library. Set the location while standing inside the library." />
          <Pressable onPress={useLocation} style={s.locBtn} disabled={locating}>
            <Ionicons name="navigate" size={18} color={Product.blue} />
            <Text style={s.locText}>{locating ? 'Getting location…' : 'Use current location'}</Text>
          </Pressable>
          <View style={s.two}>
            <View style={{ flex: 1 }}><Input label="Latitude" keyboardType="decimal-pad" value={f.latitude} onChangeText={v => set('latitude', v)} placeholder="26.8467" error={errors.latitude} /></View>
            <View style={{ flex: 1 }}><Input label="Longitude" keyboardType="decimal-pad" value={f.longitude} onChangeText={v => set('longitude', v)} placeholder="80.9462" /></View>
          </View>
          <FieldLabel text="Attendance radius" />
          <Chips value={String(f.attendance_radius_m)} onChange={v => set('attendance_radius_m', Number(v))}
            options={RADII.map(r => ({ label: `${r} m`, value: String(r) }))} />
        </Card>

        <SectionTitle title="Timings" />
        <Card>
          <View style={s.two}>
            <View style={{ flex: 1 }}><Input label="Opening time" icon="time-outline" value={f.opens_at} onChangeText={v => set('opens_at', v)} placeholder="06:00" maxLength={5} error={errors.opens_at} /></View>
            <View style={{ flex: 1 }}><Input label="Closing time" icon="time-outline" value={f.closes_at} onChangeText={v => set('closes_at', v)} placeholder="22:00" maxLength={5} error={errors.closes_at} /></View>
          </View>
          <FieldLabel text="Working days" required />
          <MultiChips options={WEEK_DAYS} value={f.working_days} onChange={v => set('working_days', v)} />
          {!!errors.working_days && <Text style={s.err}>{errors.working_days}</Text>}
        </Card>

        <SectionTitle title="Facilities" />
        <Card><MultiChips options={FACILITIES.map(x => ({ label: x, value: x }))} value={f.facilities} onChange={v => set('facilities', v)} /></Card>

        <SectionTitle title="Status" />
        <Card>
          <Chips value={f.status} onChange={v => set('status', v)} options={[{ label: 'Active', value: 'active' }, { label: 'Inactive', value: 'inactive' }]} />
          <Text style={s.hint}>Inactive libraries are hidden from students and stop taking bookings.</Text>
        </Card>

        {!!id && <Holidays libraryId={id} />}

        <Button label={id ? 'Save changes' : 'Create library'} onPress={submit} loading={save.isPending} style={{ marginTop: 24 }} />
      </Page>
    </View>
  );
}

function Holidays({ libraryId }: { libraryId: string }) {
  const toast = useUIStore(s => s.addToast);
  const q = useHolidays(libraryId);
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const add = useOwnerMutation(() => ownerService.addHoliday(libraryId, { name: name.trim(), holiday_date: date }));
  const del = useOwnerMutation((hid: string) => ownerService.deleteHoliday(libraryId, hid));
  const submit = () => {
    if (name.trim().length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return toast({ type: 'error', message: 'Enter a name and a date like 2026-12-25' });
    add.mutate(undefined, { onSuccess: () => { setName(''); setDate(''); q.refetch(); }, onError: e => toast({ type: 'error', message: errorMessage(e) }) });
  };
  return (
    <>
      <SectionTitle title="Holidays" />
      {!!q.data?.length && (
        <ListCard style={{ marginBottom: 12 }}>
          {q.data.map((h, i, arr) => (
            <ListItem key={h.id} icon="calendar-outline" tone="warning" title={h.name} meta={fmtDate(h.holiday_date, true)} last={i === arr.length - 1}
              right={undefined} pill={null} onPress={() => del.mutate(h.id, { onSuccess: () => q.refetch() })} meta2="Tap to remove" />
          ))}
        </ListCard>
      )}
      <Card>
        <Input label="Holiday name" value={name} onChangeText={setName} placeholder="e.g. Diwali" />
        <Input label="Date" icon="calendar-outline" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" maxLength={10} />
        <Button label="Add holiday" variant="secondary" icon="add" onPress={submit} loading={add.isPending} />
      </Card>
    </>
  );
}

const s = StyleSheet.create({
  two: { flexDirection: 'row', gap: 12 },
  locBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, borderRadius: 12, backgroundColor: UI.tint, marginVertical: 14 },
  locText: { color: Product.blue, fontWeight: '800', fontSize: 14 },
  err: { fontSize: 11, color: UI.danger, marginTop: 6 },
  hint: { fontSize: 12, color: UI.textMuted, marginTop: 10 },
});
