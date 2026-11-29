import React, { useState } from 'react';
import { View, Text, StyleSheet, Linking } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Page, PageHeader, SectionCard, ListCard, ListRow, StatusPill, Segmented, EmptyState, QueryState, ActionButton, ConfirmSheet,
  Avatar, PressScale, fmtDate, fmtClock, inr, errorMessage, titleCase, type IconName,
} from '../../../../src/components/common';
import { Product, Tone, UI, CardShadow } from '../../../../src/constants/colors';
import { useUIStore } from '../../../../src/store/uiStore';
import { librarianService as svc } from '../../../../src/services/librarian.service';
import { useDetail, useLibMutation } from '../../../../src/hooks/useLibrarian';
import { FreeSeatPicker, InfoLine, MoneyStrip, PlanChips, SheetScroll, ShiftChips, label } from '../../../../src/components/librarian/kit';

type Tab = 'memberships' | 'bookings' | 'attendance' | 'payments' | 'complaints';

export default function StudentDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useUIStore((s) => s.addToast);
  const q = useDetail('student', id, svc.student);
  const d = q.data;
  const [tab, setTab] = useState<Tab>('memberships');
  const [sheet, setSheet] = useState<null | 'seat' | 'renew' | 'suspend'>(null);
  const [plan, setPlan] = useState<string | null>(null);
  const [shift, setShift] = useState<string | null>(null);
  const [seat, setSeat] = useState<{ id: string; seat_number: string } | null>(null);

  const ok = (message: string) => () => { toast({ type: 'success', message }); setSheet(null); };
  const fail = (e: unknown) => toast({ type: 'error', message: errorMessage(e) });
  const renew = useLibMutation(() => svc.membershipAction(d.library.membership_id, 'renew', plan ? { plan_id: plan } : {}));
  const change = useLibMutation(() => svc.changeSeat(d.library.membership_id, { seat_id: seat?.id, shift_id: shift ?? undefined }));
  const suspend = useLibMutation((reason: string) => svc.suspendStudent(id!).then(() => reason));
  const activate = useLibMutation(() => svc.activateStudent(id!));

  const p = d?.personal;
  const lib = d?.library;
  const hasMembership = !!lib?.membership_id && !['cancelled', 'expired'].includes(lib?.membership_status);

  const ACTIONS: { label: string; icon: IconName; tone: keyof typeof Tone; onPress: () => void; hidden?: boolean }[] = [
    { label: 'Record payment', icon: 'cash-outline', tone: 'success', onPress: () => router.push(`/librarian/collect?member_id=${id}` as any) },
    { label: 'Renew', icon: 'refresh-outline', tone: 'info', onPress: () => { setPlan(null); setSheet('renew'); }, hidden: !lib?.membership_id },
    { label: 'Change seat / shift', icon: 'swap-horizontal-outline', tone: 'purple', onPress: () => { setShift(null); setSeat(null); setSheet('seat'); }, hidden: !hasMembership },
    { label: 'Edit', icon: 'create-outline', tone: 'neutral', onPress: () => router.push(`/librarian/student-edit?id=${id}` as any) },
  ];

  return (
    <Page header={<PageHeader title="Student details" fallbackHref="/librarian/students" />} refreshing={q.isRefetching} onRefresh={q.refetch}>
      <QueryState query={q}>
        {d && (
          <>
            <View style={styles.hero}>
              <Avatar name={p.name} url={p.photo} size={72} />
              <Text style={styles.name}>{p.name}</Text>
              <Text style={styles.code}>{p.student_id}</Text>
              <View style={styles.pills}>
                {p.status === 'suspended' ? <StatusPill status="suspended" label="Suspended" /> : null}
                {lib?.membership_status && lib.membership_status !== 'none' ? <StatusPill status={lib.membership_status} label={label(lib.membership_status)} /> : null}
                {d.payment?.payment_status ? <StatusPill status={d.payment.payment_status} label={`Fees ${label(d.payment.payment_status).toLowerCase()}`} /> : null}
              </View>
              <View style={styles.contact}>
                <PressScale onPress={() => Linking.openURL(`tel:${p.mobile}`)} style={styles.contactBtn}>
                  <Ionicons name="call-outline" size={16} color={Product.blue} /><Text style={styles.contactText}>{p.mobile}</Text>
                </PressScale>
              </View>
            </View>

            <View style={styles.actions}>
              {ACTIONS.filter((a) => !a.hidden).map((a) => (
                <PressScale key={a.label} onPress={a.onPress} style={styles.action}>
                  <View style={[styles.actionIcon, { backgroundColor: Tone[a.tone].bg }]}><Ionicons name={a.icon} size={19} color={Tone[a.tone].fg} /></View>
                  <Text style={styles.actionText} numberOfLines={2}>{a.label}</Text>
                </PressScale>
              ))}
            </View>

            <SectionCard title="Library information">
              <InfoLine label="Library" value={lib.library} />
              <InfoLine label="Floor" value={lib.floor} />
              <InfoLine label="Seat" value={lib.seat} strong />
              <InfoLine label="Shift" value={lib.shift} />
              <InfoLine label="Membership start" value={fmtDate(lib.membership_start, true)} />
              <InfoLine label="Membership expiry" value={fmtDate(lib.membership_expiry, true)} />
              <InfoLine label="Agreed fee" value={lib.agreed_fee != null ? inr(lib.agreed_fee) : null} last />
            </SectionCard>

            <SectionCard title="Payment details" padded={false} style={{}}>
              <View style={{ padding: 4 }}><MoneyStrip total={d.payment.total_fee} paid={d.payment.amount_paid} remaining={d.payment.remaining} /></View>
              <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
                <InfoLine label="Payment status" value={<StatusPill status={d.payment.payment_status} label={label(d.payment.payment_status)} />} />
                <InfoLine label="Last payment" value={fmtDate(d.payment.last_payment_date, true)} last />
              </View>
            </SectionCard>

            <SectionCard title="Personal details">
              <InfoLine label="Email" value={p.email} />
              <InfoLine label="Education" value={[p.education, p.course].filter(Boolean).join(' · ') || null} />
              <InfoLine label="School / college" value={p.school_college} />
              <InfoLine label="Date of birth" value={fmtDate(p.date_of_birth, true)} />
              <InfoLine label="Emergency contact" value={[p.emergency_contact?.name, p.emergency_contact?.phone].filter(Boolean).join(' · ') || null} />
              <InfoLine label="Registered" value={fmtDate(p.registration_date, true)} last />
            </SectionCard>

            <SectionCard title="History" padded={false}>
              <View style={{ padding: 12, paddingBottom: 4 }}>
                <Segmented
                  options={[
                    { label: 'Plans', value: 'memberships' }, { label: 'Bookings', value: 'bookings' }, { label: 'Attend.', value: 'attendance' },
                    { label: 'Payments', value: 'payments' }, { label: 'Issues', value: 'complaints' },
                  ]}
                  value={tab} onChange={(v) => setTab(v as Tab)}
                />
              </View>
              <HistoryList tab={tab} history={d.history} onOpen={(href) => router.push(href as any)} />
            </SectionCard>

            <ActionButton
              label={p.status === 'suspended' ? 'Activate student' : 'Suspend student'}
              icon={p.status === 'suspended' ? 'play-outline' : 'ban-outline'}
              variant={p.status === 'suspended' ? 'primary' : 'danger'} style={{ marginTop: 22 }}
              loading={activate.isPending}
              onPress={() => p.status === 'suspended'
                ? activate.mutate(undefined, { onSuccess: ok('Student activated'), onError: fail })
                : setSheet('suspend')}
            />
          </>
        )}
      </QueryState>

      <ConfirmSheet visible={sheet === 'suspend'} title="Suspend this student?" message="They will not be able to use their membership until you activate them again."
        confirmLabel="Suspend" destructive icon="ban-outline" inputLabel="Reason (optional)" loading={suspend.isPending}
        onConfirm={(reason) => suspend.mutate(reason, { onSuccess: ok('Student suspended'), onError: fail })} onClose={() => setSheet(null)} />

      <ConfirmSheet visible={sheet === 'renew'} title="Renew membership" message="Same seat and shift. The renewal price comes from the owner's pricing."
        confirmLabel="Renew" icon="refresh-outline" loading={renew.isPending}
        onConfirm={() => renew.mutate(undefined, { onSuccess: (r: any) => ok(`Renewed till ${fmtDate(r.end_date, true)} · ${inr(r.agreed_fee)}`)(), onError: fail })}
        onClose={() => setSheet(null)}>
        <View style={styles.sheetBody}><PlanChips value={plan} onChange={setPlan} optional /></View>
      </ConfirmSheet>

      <ConfirmSheet visible={sheet === 'seat'} title="Change seat or shift" message={lib?.seat ? `Current: Seat ${lib.seat} · ${lib.shift ?? ''}` : undefined}
        confirmLabel="Save" icon="swap-horizontal-outline" loading={change.isPending}
        onConfirm={() => (seat || shift) ? change.mutate(undefined, { onSuccess: (r: any) => ok(`Seat ${r.seat_number} from ${fmtDate(r.effective_from)}`)(), onError: fail }) : toast({ type: 'warning', message: 'Pick a shift and seat' })}
        onClose={() => setSheet(null)}>
        <SheetScroll>
          <Text style={styles.step}>Shift</Text>
          <ShiftChips value={shift} onChange={(v) => { setShift(v); setSeat(null); }} />
          <Text style={styles.step}>Seat {seat ? `· ${seat.seat_number}` : ''}</Text>
          <FreeSeatPicker shiftId={shift} value={seat?.id} onChange={setSeat} />
        </SheetScroll>
      </ConfirmSheet>
    </Page>
  );
}

function HistoryList({ tab, history, onOpen }: { tab: Tab; history: any; onOpen: (href: string) => void }) {
  const rows: any[] = history?.[tab] ?? [];
  if (!rows.length) return <EmptyState compact icon="time-outline" title="Nothing here yet" />;
  return (
    <View>
      {rows.slice(0, 20).map((r, i) => {
        const last = i === Math.min(rows.length, 20) - 1;
        switch (tab) {
          case 'memberships':
            return <ListRow key={r.id} icon="card-outline" title={`${r.plan ?? 'Membership'} · ${r.membership_no ?? ''}`}
              subtitle={`${fmtDate(r.start_date, true)} – ${fmtDate(r.end_date, true)}`} meta={r.seat_number ? `Seat ${r.seat_number} · ${r.shift}` : r.cancel_reason}
              value={inr(r.agreed_fee)} status={r.status} onPress={() => onOpen(`/librarian/membership/${r.id}`)} last={last} />;
          case 'bookings':
            return <ListRow key={r.id} icon="bookmark-outline" tone={r.kind === 'renewal' ? 'purple' : 'info'} title={`${r.request_no}${r.kind === 'renewal' ? ' · Renewal' : ''}`}
              subtitle={`Seat ${r.seat_number ?? '—'} · ${r.shift ?? ''} · ${r.duration_days} days`} meta={r.decision_reason ?? fmtDate(r.created_at, true)}
              value={inr(r.approved_price ?? r.price)} status={r.status} onPress={() => onOpen(`/librarian/booking/${r.id}`)} last={last} />;
          case 'attendance':
            return <ListRow key={r.id} icon={r.verification === 'gps_failed' ? 'close-circle-outline' : 'location-outline'} tone={r.verification === 'gps_failed' ? 'error' : 'success'}
              title={fmtDate(r.attendance_date, true)} subtitle={`${r.shift ?? ''} · ${fmtClock(r.check_in_time)}`}
              meta={r.failure_reason ?? (r.distance_m != null ? `${Math.round(r.distance_m)} m from library` : null)} status={r.verification ?? r.status} last={last} />;
          case 'payments':
            return <ListRow key={r.id} icon={r.transaction_type === 'refund' ? 'return-down-back-outline' : 'receipt-outline'} tone={r.transaction_type === 'refund' ? 'purple' : 'success'}
              title={r.receipt_number ?? 'Payment'} subtitle={`${fmtDate(r.payment_date, true)} · ${titleCase(r.method)}`} meta={r.recorded_by ? `By ${r.recorded_by}` : null}
              value={`${r.transaction_type === 'refund' ? '−' : ''}${inr(r.amount)}`} onPress={() => onOpen(`/librarian/receipt/${r.id}`)} last={last} />;
          default:
            return <ListRow key={r.id} icon="chatbubble-ellipses-outline" tone="warning" title={r.title ?? titleCase(r.category)}
              subtitle={`${r.ticket_no ?? ''} · ${fmtDate(r.created_at, true)}`} status={r.status} onPress={() => onOpen(`/librarian/complaint/${r.id}`)} last={last} />;
        }
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', backgroundColor: '#fff', borderRadius: 22, paddingVertical: 22, paddingHorizontal: 16, ...CardShadow },
  name: { fontSize: 21, fontWeight: '800', color: UI.text, marginTop: 10 },
  code: { fontSize: 13, color: UI.textMuted, marginTop: 2, fontWeight: '600' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 10 },
  contact: { flexDirection: 'row', gap: 10, marginTop: 14 },
  contactBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: UI.tint, paddingHorizontal: 14, height: 36, borderRadius: 18 },
  contactText: { fontSize: 13, fontWeight: '700', color: Product.blue },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  action: { flex: 1, alignItems: 'center', backgroundColor: '#fff', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 4, ...CardShadow },
  actionIcon: { width: 40, height: 40, borderRadius: 13, justifyContent: 'center', alignItems: 'center', marginBottom: 6 },
  actionText: { fontSize: 11.5, fontWeight: '700', color: UI.textBody, textAlign: 'center' },
  sheetBody: { alignSelf: 'stretch', marginTop: 14 },
  step: { fontSize: 13, fontWeight: '800', color: UI.textBody, marginTop: 10, marginBottom: 8 },
});
