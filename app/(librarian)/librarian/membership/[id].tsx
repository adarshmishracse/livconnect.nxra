import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  Page, PageHeader, SectionCard, ListRow, StatusPill, QueryState, ActionButton, ConfirmSheet, EmptyState, Field, Note,
  inr, fmtDate, titleCase, errorMessage,
} from '../../../../src/components/common';
import { UI, CardShadow } from '../../../../src/constants/colors';
import { useUIStore } from '../../../../src/store/uiStore';
import { librarianService as svc, itemsOf } from '../../../../src/services/librarian.service';
import { LK, useDetail, useLibMutation } from '../../../../src/hooks/useLibrarian';
import { InfoLine, MoneyStrip, PlanChips, label } from '../../../../src/components/librarian/kit';

type Sheet = null | 'renew' | 'extend' | 'suspend' | 'cancel';

export default function MembershipDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useUIStore((s) => s.addToast);
  const q = useDetail('membership', id, svc.membership);
  const m = q.data;
  const [sheet, setSheet] = useState<Sheet>(null);
  const [plan, setPlan] = useState<string | null>(null);
  const [days, setDays] = useState('');
  const [fee, setFee] = useState('');

  // A pending renewal request for this membership (approved from Booking Requests).
  const renewal = useQuery({
    queryKey: LK.of('renewal-for', id),
    queryFn: async () => itemsOf(await svc.bookings({ status: 'pending', kind: 'renewal' })).find((b: any) => b.membership_id === id) ?? null,
    enabled: !!m?.renewal_requested,
  });

  const done = (message: string) => { toast({ type: 'success', message }); setSheet(null); };
  const fail = (e: unknown) => toast({ type: 'error', message: errorMessage(e) });
  const renew = useLibMutation(() => svc.membershipAction(id!, 'renew', plan ? { plan_id: plan } : {}));
  const extend = useLibMutation(() => svc.membershipAction(id!, 'extend', { days: Number(days), ...(fee ? { additional_fee: Number(fee) } : {}) }));
  const suspend = useLibMutation((reason: string) => svc.membershipAction(id!, 'suspend', { reason }));
  const resume = useLibMutation(() => svc.membershipAction(id!, 'resume'));
  const cancel = useLibMutation((reason: string) => svc.membershipAction(id!, 'cancel', { reason }));

  const status: string = m?.status ?? '';
  const live = ['active', 'expiring'].includes(status);

  return (
    <Page header={<PageHeader title={m?.membership_no ?? 'Membership'} subtitle={m?.student_name} fallbackHref="/librarian/memberships" />}
      refreshing={q.isRefetching} onRefresh={q.refetch}>
      <QueryState query={q}>
        {m && (
          <>
            <View style={styles.hero}>
              <View style={{ flex: 1 }}>
                <Text style={styles.plan}>{m.plan ?? 'Membership'}</Text>
                <Text style={styles.dates}>{fmtDate(m.start_date, true)} – {fmtDate(m.expiry_date, true)}</Text>
              </View>
              <StatusPill status={m.renewal_requested ? 'renewal_requested' : status} label={label(m.renewal_requested ? 'renewal_requested' : status)} />
            </View>

            {m.renewal_requested && (
              <SectionCard>
                <Note text="The student has requested a renewal." />
                <ActionButton label="Review renewal request" icon="refresh-outline" style={{ marginTop: 12 }} disabled={!renewal.data}
                  onPress={() => router.push(`/librarian/booking/${renewal.data.id}` as any)} />
              </SectionCard>
            )}

            <SectionCard title="Student & seat">
              <InfoLine label="Student" value={m.student_name} strong />
              <InfoLine label="Student ID" value={m.student_id} />
              <InfoLine label="Mobile" value={m.phone} />
              <InfoLine label="Library" value={m.library} />
              <InfoLine label="Seat" value={m.seat_number ? `${m.floor ? `${m.floor} · ` : ''}${m.seat_number}` : 'Not assigned'} />
              <InfoLine label="Shift" value={m.shift} />
              <InfoLine label="Plan duration" value={m.duration_days ? `${m.duration_days} days` : null} last={!m.cancel_reason} />
              {!!m.cancel_reason && <InfoLine label="Cancel reason" value={m.cancel_reason} last />}
            </SectionCard>

            <SectionCard title="Fees" padded={false}>
              <View style={{ padding: 4 }}><MoneyStrip total={m.total_fee} paid={m.amount_paid} remaining={m.remaining} /></View>
              <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
                <InfoLine label="Agreed fee" value={inr(m.agreed_fee)} />
                <InfoLine label="Payment status" value={<StatusPill status={m.payment_status} label={label(m.payment_status)} />} last />
              </View>
            </SectionCard>

            <View style={styles.grid}>
              {Number(m.remaining) > 0 && <ActionButton label="Record payment" icon="cash-outline" style={styles.half} onPress={() => router.push(`/librarian/collect?member_id=${m.member_id}` as any)} />}
              {status !== 'cancelled' && <ActionButton label="Renew" icon="refresh-outline" variant="secondary" style={styles.half} onPress={() => { setPlan(null); setSheet('renew'); }} />}
              {(live || status === 'suspended') && <ActionButton label="Extend" icon="add-circle-outline" variant="secondary" style={styles.half} onPress={() => { setDays(''); setFee(''); setSheet('extend'); }} />}
              {live && <ActionButton label="Suspend" icon="pause-outline" variant="secondary" style={styles.half} onPress={() => setSheet('suspend')} />}
              {status === 'suspended' && <ActionButton label="Resume" icon="play-outline" variant="secondary" style={styles.half} loading={resume.isPending}
                onPress={() => resume.mutate(undefined, { onSuccess: () => done('Membership resumed'), onError: fail })} />}
              {!['cancelled', 'expired'].includes(status) && <ActionButton label="Cancel" icon="close-circle-outline" variant="danger" style={styles.half} onPress={() => setSheet('cancel')} />}
            </View>

            <SectionCard title="Payment history" padded={false}>
              {(m.payments ?? []).length ? m.payments.map((p: any, i: number, arr: any[]) => (
                <ListRow key={p.id} icon={p.transaction_type === 'refund' ? 'return-down-back-outline' : 'receipt-outline'} tone={p.transaction_type === 'refund' ? 'purple' : 'success'}
                  title={p.receipt_number ?? 'Payment'} subtitle={`${fmtDate(p.payment_date, true)} · ${titleCase(p.method)}`} meta={p.recorded_by ? `By ${p.recorded_by}` : null}
                  value={`${p.transaction_type === 'refund' ? '−' : ''}${inr(p.amount)}`} onPress={() => router.push(`/librarian/receipt/${p.id}` as any)} last={i === arr.length - 1} />
              )) : <EmptyState compact icon="receipt-outline" title="No payments yet" />}
            </SectionCard>
          </>
        )}
      </QueryState>

      <ConfirmSheet visible={sheet === 'renew'} title="Renew membership" message={`Same seat and shift, starting after the current end date. Plan: ${plan ? 'as selected' : m?.plan ?? 'current plan'}. Price comes from the owner's renewal pricing.`}
        confirmLabel="Renew" icon="refresh-outline" loading={renew.isPending}
        onConfirm={() => renew.mutate(undefined, { onSuccess: (r: any) => done(`Renewed till ${fmtDate(r.end_date, true)} · ${inr(r.agreed_fee)} due`), onError: fail })}
        onClose={() => setSheet(null)}>
        <View style={styles.sheetBody}><PlanChips value={plan} onChange={setPlan} optional /></View>
      </ConfirmSheet>

      <ConfirmSheet visible={sheet === 'extend'} title="Extend membership" message={`Current end date ${fmtDate(m?.expiry_date, true)}.`}
        confirmLabel="Extend" icon="add-circle-outline" loading={extend.isPending}
        onConfirm={() => /^\d+$/.test(days) && Number(days) > 0 ? extend.mutate(undefined, { onSuccess: (r: any) => done(`Extended till ${fmtDate(r.end_date, true)}`), onError: fail }) : toast({ type: 'warning', message: 'Enter the number of days' })}
        onClose={() => setSheet(null)}>
        <View style={styles.sheetBody}>
          <Field label="Extra days" required keyboardType="number-pad" placeholder="e.g. 7" value={days} onChangeText={setDays} />
          <Field label="Additional fee (optional)" keyboardType="decimal-pad" placeholder="₹" value={fee} onChangeText={setFee} hint="Adds a new outstanding fee for the extension." />
        </View>
      </ConfirmSheet>

      <ConfirmSheet visible={sheet === 'suspend'} title="Suspend membership?" message="The student is notified. You can resume it later."
        confirmLabel="Suspend" destructive icon="pause-outline" inputLabel="Reason (optional)" loading={suspend.isPending}
        onConfirm={(r) => suspend.mutate(r, { onSuccess: () => done('Membership suspended'), onError: fail })} onClose={() => setSheet(null)} />

      <ConfirmSheet visible={sheet === 'cancel'} title="Cancel membership?" message="The seat is released and the student is notified. This cannot be undone."
        confirmLabel="Cancel membership" destructive icon="close-circle-outline" inputLabel="Reason" inputRequired loading={cancel.isPending}
        onConfirm={(r) => cancel.mutate(r, { onSuccess: () => done('Membership cancelled'), onError: fail })} onClose={() => setSheet(null)} />
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 20, padding: 18, ...CardShadow },
  plan: { fontSize: 19, fontWeight: '800', color: UI.text },
  dates: { fontSize: 13, color: UI.textMuted, marginTop: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 18 },
  half: { flexGrow: 1, flexBasis: '45%' },
  sheetBody: { alignSelf: 'stretch', marginTop: 14 },
});
