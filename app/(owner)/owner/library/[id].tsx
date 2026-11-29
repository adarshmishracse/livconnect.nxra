import React, { useState } from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../../../src/constants/colors';
import { ownerService, Shift } from '../../../../src/services/owner.service';
import { useFloors, useLibrary, useLibraryTab, useOwnerMutation, useShifts } from '../../../../src/hooks/useOwner';
import { useUIStore } from '../../../../src/store/uiStore';
import { Button } from '../../../../src/components/ui/Button';
import { Input } from '../../../../src/components/ui/Input';
import { confirmAction, errorMessage, fmtDate, fmtTime, fmtClock, inr } from '../../../../src/components/owner/kit';
import {
  Page, ScreenHeader, HeaderAction, Card, Kpi, KpiGrid, ChipScroll, InfoRow, ListCard, ListItem, StatusPill, toneFor, labelFor,
  QueryState, Empty, Loading, ErrorView, Sheet, SectionTitle, MultiChips, WEEK_DAYS, FieldLabel, SwitchRow,
} from '../../../../src/components/owner/ui';
import { fileUrl } from '../../../../src/lib/api';

type Tab = 'overview' | 'floors' | 'seats' | 'shifts' | 'students' | 'librarians' | 'revenue' | 'expenses' | 'attendance';
const TABS: { label: string; value: Tab }[] = [
  { label: 'Overview', value: 'overview' }, { label: 'Floors', value: 'floors' }, { label: 'Seats', value: 'seats' },
  { label: 'Shifts', value: 'shifts' }, { label: 'Students', value: 'students' }, { label: 'Librarians', value: 'librarians' },
  { label: 'Revenue', value: 'revenue' }, { label: 'Expenses', value: 'expenses' }, { label: 'Attendance', value: 'attendance' },
];
const rowsOf = (v: any): any[] => (Array.isArray(v) ? v : v?.items ?? v?.rows ?? v?.payments ?? v?.records ?? []);
const dayLabel = (days?: string[] | null) =>
  !days?.length || days.length === 7 ? 'Every day' : WEEK_DAYS.filter(d => days.includes(d.value)).map(d => d.label).join(', ');

export default function LibraryDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useUIStore(s => s.addToast);
  const [tab, setTab] = useState<Tab>('overview');
  const q = useLibrary(id);
  const l = q.data;
  const toggle = useOwnerMutation((st: 'active' | 'inactive') => ownerService.setLibraryStatus(id!, st));

  if (q.isLoading) return <><ScreenHeader title="Library" /><Loading /></>;
  if (q.isError || !l) return <><ScreenHeader title="Library" /><ErrorView message={(q.error as Error)?.message} onRetry={q.refetch} /></>;
  const active = (l.status ?? 'active') === 'active';
  const logo = fileUrl(l.logo_url);

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title={l.name} right={<HeaderAction icon="create-outline" onPress={() => router.push(`/owner/library-form?id=${id}` as any)} />} />
      <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
        <Card style={s.hero}>
          <View style={s.logo}>{logo ? <Image source={{ uri: logo }} style={s.logoImg} /> : <Ionicons name="business" size={28} color={Product.blue} />}</View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.name} numberOfLines={2}>{l.name}</Text>
            <Text style={s.meta} numberOfLines={1}>{[l.library_code, l.city].filter(Boolean).join(' · ')}</Text>
            <View style={{ flexDirection: 'row', marginTop: 8 }}><StatusPill status={l.status ?? 'active'} /></View>
          </View>
        </Card>

        <ChipScroll style={{ marginTop: 16 }} options={TABS} value={tab} onChange={setTab} />

        <View style={{ marginTop: 16 }}>
          {tab === 'overview' && (
            <>
              <KpiGrid>
                <Kpi label="Total floors" value={l.total_floors ?? 0} icon="layers-outline" tone="purple" />
                <Kpi label="Total seats" value={l.total_seats ?? 0} icon="grid-outline" tone="info" />
                <Kpi label="Occupied seats" value={l.occupied_seats ?? 0} icon="cube-outline" tone="warning" />
                <Kpi label="Available seats" value={l.available_seats ?? 0} icon="cube-outline" tone="success" />
                <Kpi label="Total students" value={l.total_students ?? 0} icon="people-outline" tone="info" />
                <Kpi label="Active memberships" value={l.active_memberships ?? l.active_students ?? 0} icon="id-card-outline" tone="success" />
                <Kpi label="Monthly collection" value={inr(l.monthly_collection, true)} icon="trending-up-outline" tone="success" />
                <Kpi label="Monthly expenses" value={inr(l.monthly_expenses, true)} icon="receipt-outline" tone="warning" />
              </KpiGrid>
              <SectionTitle title="Library information" />
              <Card style={{ paddingVertical: 4 }}>
                <InfoRow icon="location-outline" label="Address" value={[l.address, l.city, l.state, l.postal_code].filter(Boolean).join(', ')} />
                <InfoRow icon="call-outline" label="Contact" value={[l.contact_phone, l.contact_email].filter(Boolean).join('\n')} />
                <InfoRow icon="navigate-outline" label="GPS" value={l.latitude != null ? `${Number(l.latitude).toFixed(5)}, ${Number(l.longitude).toFixed(5)}` : 'Not set'} />
                <InfoRow icon="radio-outline" label="Attendance radius" value={`${l.attendance_radius_m ?? 150} m`} />
                <InfoRow icon="time-outline" label="Timings" value={l.opens_at ? `${fmtTime(l.opens_at)} – ${fmtTime(l.closes_at)}` : '—'} />
                <InfoRow icon="calendar-outline" label="Working days" value={dayLabel(l.working_days)} />
                <InfoRow icon="sparkles-outline" label="Facilities" value={l.facilities?.join(', ') || '—'} last />
              </Card>
              {!!l.description && <Card style={{ marginTop: 12 }}><Text style={s.desc}>{l.description}</Text></Card>}
              <View style={{ gap: 10, marginTop: 20 }}>
                <Button label="Edit details" icon="create-outline" variant="secondary" onPress={() => router.push(`/owner/library-form?id=${id}` as any)} />
                <Button label="Manage floors & seats" icon="layers-outline" variant="outline" onPress={() => router.push(`/owner/floors?library_id=${id}` as any)} />
                <Button label={active ? 'Deactivate library' : 'Activate library'} icon={active ? 'pause-circle-outline' : 'play-circle-outline'}
                  variant={active ? 'ghost' : 'success'} loading={toggle.isPending}
                  onPress={() => confirmAction(active ? 'Deactivate library?' : 'Activate library?',
                    active ? 'Students will no longer see it and new bookings stop. Existing memberships stay.' : 'Students can see and book this library again.',
                    active ? 'Deactivate' : 'Activate',
                    () => toggle.mutate(active ? 'inactive' : 'active', { onError: e => toast({ type: 'error', message: errorMessage(e) }) }), active)} />
              </View>
            </>
          )}
          {(tab === 'floors' || tab === 'seats') && <FloorsTab libraryId={id!} seats={tab === 'seats'} />}
          {tab === 'shifts' && <ShiftsTab libraryId={id!} />}
          {['students', 'librarians', 'revenue', 'expenses', 'attendance'].includes(tab) && <DataTab libraryId={id!} tab={tab as any} />}
        </View>
      </Page>
    </View>
  );
}

function FloorsTab({ libraryId, seats }: { libraryId: string; seats?: boolean }) {
  const router = useRouter();
  const q = useFloors(libraryId);
  return (
    <QueryState query={q}>
      {q.data?.length ? (
        <ListCard>
          {q.data.map((fl, i, arr) => (
            <ListItem key={fl.id} icon="layers-outline" tone="purple" title={`${fl.name}`} meta={`Floor ${fl.floor_number}${fl.max_capacity ? ` · capacity ${fl.max_capacity}` : ''}`}
              right={seats ? `${fl.available_seats ?? 0} free` : `${fl.total_seats ?? 0} seats`} rightSub={seats ? `${fl.occupied_seats ?? 0} occupied of ${fl.total_seats ?? 0}` : labelFor(fl.status)}
              onPress={() => router.push(`/owner/floors?library_id=${libraryId}&floor_id=${fl.id}` as any)} last={i === arr.length - 1} />
          ))}
        </ListCard>
      ) : <Empty icon="layers-outline" title="No floors yet" text="Add floors and seats to start taking bookings." action="Add floor" onAction={() => router.push(`/owner/floors?library_id=${libraryId}` as any)} />}
      {!!q.data?.length && <Button label={seats ? 'Open seat layout' : 'Manage floors'} variant="secondary" icon="arrow-forward" style={{ marginTop: 14 }}
        onPress={() => router.push(`/owner/floors?library_id=${libraryId}` as any)} />}
    </QueryState>
  );
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
function ShiftsTab({ libraryId }: { libraryId: string }) {
  const toast = useUIStore(s => s.addToast);
  const q = useShifts(libraryId);
  const [edit, setEdit] = useState<Partial<Shift> | null>(null);
  const save = useOwnerMutation((d: Partial<Shift>) => (d.id ? ownerService.updateShift(d.id, d) : ownerService.createShift(libraryId, d)));
  const submit = () => {
    if (!edit) return;
    if ((edit.name ?? '').trim().length < 2) return toast({ type: 'error', message: 'Enter a shift name' });
    if (!TIME_RE.test(edit.start_time ?? '') || !TIME_RE.test(edit.end_time ?? '')) return toast({ type: 'error', message: 'Times must look like 06:00' });
    if (edit.start_time === edit.end_time) return toast({ type: 'error', message: 'Start and end time cannot be the same' });
    const { id, name, start_time, end_time, capacity, applicable_days, booking_open, is_active, price } = edit;
    if (!applicable_days?.length) return toast({ type: 'error', message: 'Pick at least one working day' });
    save.mutate({ id, name: name!.trim(), start_time, end_time, capacity: capacity ? Number(capacity) : null, working_days: applicable_days,
      price: price != null && !Number.isNaN(Number(price)) ? Number(price) : undefined, booking_open, is_active } as any,
      { onSuccess: () => { setEdit(null); toast({ type: 'success', message: 'Shift saved' }); }, onError: e => toast({ type: 'error', message: errorMessage(e) }) });
  };
  return (
    <>
      <QueryState query={q}>
        {q.data?.length ? (
          <ListCard>
            {q.data.map((sh, i, arr) => (
              <ListItem key={sh.id} icon="time-outline" tone={sh.is_active === false ? 'neutral' : 'info'} title={sh.name}
                meta={`${fmtTime(sh.start_time)} – ${fmtTime(sh.end_time)} · ${dayLabel(sh.applicable_days ?? sh.working_days)}`}
                meta2={`${(sh.price ?? sh.base_fee) != null ? `${inr(sh.price ?? sh.base_fee)}/mo · ` : ''}${sh.assigned_students ?? 0} students${sh.capacity ? ` · cap ${sh.capacity}` : ''}${sh.booking_open === false ? ' · bookings closed' : ''}`}
                pill={{ label: sh.is_active === false ? 'Inactive' : 'Active', tone: sh.is_active === false ? 'neutral' : 'success' }}
                onPress={() => setEdit({ ...sh, start_time: sh.start_time?.slice(0, 5), end_time: sh.end_time?.slice(0, 5), applicable_days: sh.applicable_days ?? sh.working_days ?? WEEK_DAYS.map(d => d.value) })}
                last={i === arr.length - 1} />
            ))}
          </ListCard>
        ) : <Empty icon="time-outline" title="No shifts yet" text="Shifts decide when students can sit and what they pay." />}
      </QueryState>
      <Button label="Add shift" icon="add" variant="secondary" style={{ marginTop: 14 }}
        onPress={() => setEdit({ name: '', start_time: '06:00', end_time: '10:00', applicable_days: WEEK_DAYS.map(d => d.value), booking_open: true, is_active: true })} />
      <Sheet visible={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit shift' : 'Add shift'}
        footer={<Button label="Save shift" onPress={submit} loading={save.isPending} />}>
        {edit && (
          <>
            <Input label="Shift name" required value={edit.name ?? ''} onChangeText={v => setEdit({ ...edit, name: v })} placeholder="e.g. Morning" />
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1 }}><Input label="Start" value={edit.start_time ?? ''} onChangeText={v => setEdit({ ...edit, start_time: v })} placeholder="06:00" maxLength={5} /></View>
              <View style={{ flex: 1 }}><Input label="End" value={edit.end_time ?? ''} onChangeText={v => setEdit({ ...edit, end_time: v })} placeholder="10:00" maxLength={5} /></View>
            </View>
            <Input label="Default seat price / month (₹)" keyboardType="number-pad" value={(edit.price ?? edit.base_fee) != null ? String(edit.price ?? edit.base_fee) : ''}
              onChangeText={v => setEdit({ ...edit, price: v ? Number(v.replace(/[^\d.]/g, '')) : null })} placeholder="e.g. 800 — pricing rules can override" />
            <Input label="Maximum capacity" keyboardType="number-pad" value={edit.capacity ? String(edit.capacity) : ''} onChangeText={v => setEdit({ ...edit, capacity: v ? Number(v.replace(/\D/g, '')) : null })} placeholder="Leave empty to use all seats" />
            <FieldLabel text="Working days" />
            <MultiChips options={WEEK_DAYS} value={edit.applicable_days ?? []} onChange={v => setEdit({ ...edit, applicable_days: v })} />
            <View style={{ marginTop: 8 }}>
              <SwitchRow label="Open for bookings" hint="Students can request seats in this shift" value={edit.booking_open !== false} onChange={v => setEdit({ ...edit, booking_open: v })} />
              <SwitchRow label="Active" value={edit.is_active !== false} onChange={v => setEdit({ ...edit, is_active: v })} last />
            </View>
          </>
        )}
      </Sheet>
    </>
  );
}

function DataTab({ libraryId, tab }: { libraryId: string; tab: 'students' | 'librarians' | 'revenue' | 'expenses' | 'attendance' }) {
  const router = useRouter();
  const q = useLibraryTab(libraryId, tab);
  const rows = rowsOf(q.data);
  const summary = (q.data as any)?.summary;
  return (
    <QueryState query={q}>
      {tab === 'revenue' && summary && (
        <KpiGrid>
          <Kpi label="Collected" value={inr(summary.collected ?? summary.month, true)} icon="trending-up-outline" tone="success" />
          <Kpi label="Pending fees" value={inr(summary.outstanding ?? summary.pending_fees, true)} icon="hourglass-outline" tone="error" />
        </KpiGrid>
      )}
      <View style={{ marginTop: tab === 'revenue' && summary ? 14 : 0 }}>
        {rows.length ? (
          <ListCard>
            {rows.slice(0, 50).map((r: any, i: number, arr: any[]) => {
              const last = i === arr.length - 1;
              if (tab === 'students') return <ListItem key={r.id ?? i} avatar={{ name: r.full_name ?? '?', url: fileUrl(r.avatar_url) }} title={r.full_name}
                meta={[r.student_code ?? r.student_id, r.phone].filter(Boolean).join(' · ')} meta2={[r.seat_number && `Seat ${r.seat_number}`, r.shift_name].filter(Boolean).join(' · ') || 'No seat yet'}
                pill={r.membership_status ? { label: labelFor(r.membership_status), tone: toneFor(r.membership_status) } : null}
                onPress={() => router.push(`/owner/student/${r.id}` as any)} last={last} />;
              if (tab === 'librarians') return <ListItem key={r.id ?? i} avatar={{ name: r.full_name ?? '?', url: fileUrl(r.avatar_url) }} title={r.full_name}
                meta={r.phone} pill={{ label: r.is_active === false ? 'Inactive' : 'Active', tone: r.is_active === false ? 'neutral' : 'success' }}
                onPress={() => router.push(`/owner/librarian/${r.id}` as any)} last={last} />;
              if (tab === 'expenses') return <ListItem key={r.id ?? i} icon="receipt-outline" tone="warning" title={r.title ?? labelFor(r.category)}
                meta={`${labelFor(r.category)} · ${fmtDate(r.expense_date ?? r.created_at)}`} right={inr(r.amount)}
                rightSub={labelFor(r.status)} onPress={() => router.push(`/owner/expense/${r.id}` as any)} last={last} />;
              if (tab === 'attendance') return <ListItem key={r.id ?? i} icon="finger-print-outline" tone={toneFor(r.verification ?? r.status)}
                title={r.student_name ?? r.full_name ?? 'Student'} meta={`${fmtDate(r.attendance_date)} · ${r.shift_name ?? ''}`}
                meta2={r.check_in_time ? `Check-in ${fmtClock(r.check_in_time)}` : r.failure_reason} pill={{ label: labelFor(r.verification ?? r.status), tone: toneFor(r.verification ?? r.status) }} last={last} />;
              return <ListItem key={r.id ?? i} icon="cash-outline" tone="success" title={r.student_name ?? 'Payment'}
                meta={[r.receipt_number, fmtDate(r.payment_date)].filter(Boolean).join(' · ')} meta2={r.recorded_by ? `by ${r.recorded_by}` : undefined}
                right={`${r.transaction_type === 'refund' ? '−' : ''}${inr(r.amount)}`} rightSub={labelFor(r.payment_method ?? r.method)} last={last} />;
            })}
          </ListCard>
        ) : <Empty icon="file-tray-outline" title={`No ${tab} yet`} text="Records for this library will appear here." />}
      </View>
    </QueryState>
  );
}

const s = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  logo: { width: 64, height: 64, borderRadius: 18, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  logoImg: { width: 64, height: 64 },
  name: { fontSize: 19, fontWeight: '800', color: UI.text },
  meta: { fontSize: 13, color: UI.textMuted, marginTop: 2 },
  desc: { fontSize: 14, color: UI.textBody, lineHeight: 21 },
});
