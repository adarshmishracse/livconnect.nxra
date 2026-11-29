import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { UI } from '../../../../src/constants/colors';
import { ownerService } from '../../../../src/services/owner.service';
import { useOwnerMutation, useStudent } from '../../../../src/hooks/useOwner';
import { useUIStore } from '../../../../src/store/uiStore';
import { Button } from '../../../../src/components/ui/Button';
import { Input } from '../../../../src/components/ui/Input';
import { confirmAction, errorMessage, fmtDate, fmtClock, inr, Bar } from '../../../../src/components/owner/kit';
import {
  Page, ScreenHeader, HeaderAction, Card, Avatar, InfoRow, SectionTitle, ChipScroll, ListCard, ListItem, Sheet, Loading, ErrorView,
  StatusPill, toneFor, labelFor, Empty,
} from '../../../../src/components/owner/ui';
import { fileUrl } from '../../../../src/lib/api';

type Hist = 'memberships' | 'bookings' | 'payments' | 'attendance' | 'complaints';

export default function StudentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useUIStore(s => s.addToast);
  const q = useStudent(id);
  const [tab, setTab] = useState<Hist>('memberships');
  const [editing, setEditing] = useState(false);
  const update = useOwnerMutation((d: Record<string, any>) => ownerService.updateStudent(id!, d));

  if (q.isLoading) return <><ScreenHeader title="Student" /><Loading /></>;
  if (q.isError || !q.data) return <><ScreenHeader title="Student" /><ErrorView message={(q.error as Error)?.message} onRetry={q.refetch} /></>;
  const st = q.data;
  const suspended = (st.status ?? '') === 'suspended';
  const m = st.membership;
  const fees = st.fees ?? {};
  const hist: Record<Hist, any[]> = {
    memberships: st.memberships ?? [], bookings: st.bookings ?? [], payments: st.payments ?? [], attendance: st.attendance ?? [], complaints: st.complaints ?? [],
  };

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Student" right={<HeaderAction icon="create-outline" onPress={() => setEditing(true)} />} />
      <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
        <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
          <Avatar name={st.full_name} url={fileUrl(st.avatar_url)} size={76} />
          <Text style={s.name}>{st.full_name}</Text>
          <Text style={s.meta}>{[st.student_code, st.phone].filter(Boolean).join(' · ')}</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            {suspended ? <StatusPill status="suspended" /> : <StatusPill status={st.membership_status ?? 'active'} />}
            {!!st.payment_status && st.payment_status !== 'none' && <StatusPill status={st.payment_status} />}
          </View>
        </Card>

        <SectionTitle title="Current library" />
        {m ? (
          <Card>
            <View style={s.memHead}>
              <View style={{ flex: 1 }}>
                <Text style={s.memLib}>{st.library_name ?? 'Library'}</Text>
                <Text style={s.meta}>{[st.floor_name, st.seat_number && `Seat ${st.seat_number}`, st.shift_name].filter(Boolean).join(' · ')}</Text>
              </View>
              <StatusPill status={m.status} />
            </View>
            <View style={s.feeRow}>
              <Fee label="Agreed fee" value={inr(m.agreed_fee ?? fees.total)} />
              <Fee label="Paid" value={inr(fees.paid)} />
              <Fee label="Remaining" value={inr(fees.remaining)} danger={(fees.remaining ?? 0) > 0} />
            </View>
            <Bar pct={fees.total ? ((fees.paid ?? 0) / fees.total) * 100 : 0} color="#16A34A" />
            <Text style={s.memDates}>{m.membership_no ? `${m.membership_no} · ` : ''}{m.plan_name ? `${m.plan_name} · ` : ''}{fmtDate(m.start_date, true)} – {fmtDate(m.end_date, true)}</Text>
          </Card>
        ) : <Card><Text style={s.muted}>No active membership.</Text></Card>}

        <SectionTitle title="Personal information" />
        <Card style={{ paddingVertical: 4 }}>
          <InfoRow icon="call-outline" label="Mobile" value={st.phone} />
          <InfoRow icon="mail-outline" label="Email" value={st.email} />
          <InfoRow icon="calendar-outline" label="Date of birth" value={st.date_of_birth ? fmtDate(st.date_of_birth, true) : null} />
          <InfoRow icon="time-outline" label="Registered" value={fmtDate(st.registration_date ?? st.created_at, true)} last />
        </Card>
        <SectionTitle title="Education & emergency contact" />
        <Card style={{ paddingVertical: 4 }}>
          <InfoRow icon="school-outline" label="Education" value={st.education} />
          <InfoRow icon="business-outline" label="School / college" value={st.school_college} />
          <InfoRow icon="book-outline" label="Course" value={st.course} />
          <InfoRow icon="medkit-outline" label="Emergency contact" value={[st.emergency_contact_name, st.emergency_contact_phone].filter(Boolean).join(' · ')} last />
        </Card>

        <SectionTitle title="History" />
        <ChipScroll value={tab} onChange={setTab} options={(Object.keys(hist) as Hist[]).map(k => ({ label: labelFor(k), value: k, count: hist[k].length }))} />
        <View style={{ marginTop: 12 }}>
          {hist[tab].length ? (
            <ListCard>
              {hist[tab].slice(0, 40).map((r: any, i: number, arr: any[]) => <HistRow key={r.id ?? i} tab={tab} r={r} last={i === arr.length - 1} />)}
            </ListCard>
          ) : <Empty icon="file-tray-outline" title={`No ${tab} yet`} />}
        </View>

        <Button label={suspended ? 'Activate student' : 'Suspend student'} icon={suspended ? 'play-circle-outline' : 'pause-circle-outline'}
          variant={suspended ? 'success' : 'ghost'} style={{ marginTop: 24 }} loading={update.isPending}
          onPress={() => confirmAction(suspended ? 'Activate student?' : 'Suspend student?',
            suspended ? 'The student can book and mark attendance again.' : 'The student cannot book seats or mark attendance while suspended.',
            suspended ? 'Activate' : 'Suspend',
            () => update.mutate({ status: suspended ? 'active' : 'suspended' }, { onError: e => toast({ type: 'error', message: errorMessage(e) }) }), !suspended)} />
      </Page>
      <EditSheet visible={editing} onClose={() => setEditing(false)} student={st} onSave={(d) => update.mutate(d, {
        onSuccess: () => { setEditing(false); toast({ type: 'success', message: 'Student updated' }); },
        onError: e => toast({ type: 'error', message: errorMessage(e) }),
      })} saving={update.isPending} />
    </View>
  );
}

function Fee({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return <View style={{ flex: 1 }}><Text style={[s.feeValue, danger && { color: UI.danger }]}>{value}</Text><Text style={s.feeLabel}>{label}</Text></View>;
}

function HistRow({ tab, r, last }: { tab: Hist; r: any; last: boolean }) {
  if (tab === 'memberships') return <ListItem icon="id-card-outline" title={r.plan_name ?? r.membership_no ?? 'Membership'} meta={`${fmtDate(r.start_date)} – ${fmtDate(r.end_date, true)}`}
    meta2={[r.seat_number && `Seat ${r.seat_number}`, r.shift_name].filter(Boolean).join(' · ')} right={r.agreed_fee != null ? inr(r.agreed_fee) : undefined} rightSub={labelFor(r.status)} last={last} />;
  if (tab === 'bookings') return <ListItem icon="bookmark-outline" title={r.request_no ?? 'Booking'} meta={[r.seat_number && `Seat ${r.seat_number}`, r.shift_name].filter(Boolean).join(' · ')}
    meta2={fmtDate(r.created_at, true)} right={r.price != null ? inr(r.price) : undefined} rightSub={labelFor(r.status)} last={last} />;
  if (tab === 'payments') return <ListItem icon="cash-outline" tone={r.transaction_type === 'refund' ? 'neutral' : 'success'} title={r.receipt_number ?? 'Payment'}
    meta={`${fmtDate(r.payment_date, true)} · ${labelFor(r.payment_method)}`} meta2={r.recorded_by ? `By ${r.recorded_by}` : undefined}
    right={`${r.transaction_type === 'refund' ? '−' : ''}${inr(r.amount)}`} last={last} />;
  if (tab === 'attendance') return <ListItem icon="finger-print-outline" tone={toneFor(r.verification ?? r.status)} title={fmtDate(r.attendance_date, true)}
    meta={[r.shift_name, r.check_in_time && `Check-in ${fmtClock(r.check_in_time)}`].filter(Boolean).join(' · ')} pill={{ label: labelFor(r.verification ?? r.status), tone: toneFor(r.verification ?? r.status) }} last={last} />;
  return <ListItem icon="chatbubble-ellipses-outline" tone="warning" title={r.title ?? labelFor(r.category)} meta={`${r.ticket_no ?? ''} · ${fmtDate(r.created_at, true)}`}
    pill={{ label: labelFor(r.status), tone: toneFor(r.status) }} last={last} />;
}

function EditSheet({ visible, onClose, student, onSave, saving }: { visible: boolean; onClose: () => void; student: any; onSave: (d: Record<string, any>) => void; saving: boolean }) {
  const [f, setF] = useState<Record<string, string>>({});
  useEffect(() => {
    if (visible) setF({
      full_name: student.full_name ?? '', email: student.email ?? '', education: student.education ?? '', school_college: student.school_college ?? '',
      course: student.course ?? '', emergency_contact_name: student.emergency_contact_name ?? '', emergency_contact_phone: student.emergency_contact_phone ?? '',
    });
  }, [visible]);
  const field = (k: string, label: string, extra: object = {}) => <Input key={k} label={label} value={f[k] ?? ''} onChangeText={v => setF(p => ({ ...p, [k]: v }))} {...extra} />;
  return (
    <Sheet visible={visible} onClose={onClose} title="Edit student"
      footer={<Button label="Save" loading={saving} onPress={() => onSave(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null])))} />}>
      {field('full_name', 'Full name')}
      {field('email', 'Email', { keyboardType: 'email-address', autoCapitalize: 'none' })}
      {field('education', 'Education')}
      {field('school_college', 'School / college')}
      {field('course', 'Course')}
      {field('emergency_contact_name', 'Emergency contact name')}
      {field('emergency_contact_phone', 'Emergency contact phone', { keyboardType: 'phone-pad' })}
    </Sheet>
  );
}

const s = StyleSheet.create({
  name: { fontSize: 20, fontWeight: '800', color: UI.text, marginTop: 12 },
  meta: { fontSize: 13, color: UI.textMuted, marginTop: 4 },
  muted: { fontSize: 13, color: UI.textMuted, textAlign: 'center' },
  memHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  memLib: { fontSize: 16, fontWeight: '800', color: UI.text },
  feeRow: { flexDirection: 'row', marginVertical: 14 },
  feeValue: { fontSize: 16, fontWeight: '800', color: UI.text },
  feeLabel: { fontSize: 11, color: UI.textMuted, fontWeight: '600', marginTop: 2 },
  memDates: { fontSize: 12, color: UI.textMuted, marginTop: 10 },
});
