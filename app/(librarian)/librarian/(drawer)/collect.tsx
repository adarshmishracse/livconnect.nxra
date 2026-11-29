import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import {
  Page, SearchBox, SectionCard, ListCard, ListRow, EmptyState, SkeletonList, Field, FilterChips, ActionButton, Avatar, Note,
  inr, fmtDate, todayISO, errorMessage,
} from '../../../../src/components/common';
import { Product, Tone, UI, CardShadow } from '../../../../src/constants/colors';
import { useAuthStore } from '../../../../src/store/authStore';
import { useUIStore } from '../../../../src/store/uiStore';
import { librarianService as svc } from '../../../../src/services/librarian.service';
import { LK, useLibMutation, useLibrarianLibrary } from '../../../../src/hooks/useLibrarian';
import { LibrarySwitcher, MoneyStrip } from '../../../../src/components/librarian/kit';

const METHODS = [
  { label: 'Cash', value: 'cash' }, { label: 'UPI', value: 'upi' }, { label: 'Bank transfer', value: 'bank_transfer' },
  { label: 'Card', value: 'card' }, { label: 'Other', value: 'other' },
];

/** L9: find a student, pick the fee record, record money received offline, then open the receipt. */
export default function CollectPayment() {
  const params = useLocalSearchParams<{ member_id?: string }>();
  const router = useRouter();
  const toast = useUIStore((s) => s.addToast);
  const me = useAuthStore((s) => s.profile?.full_name);
  const libraryId = useLibrarianLibrary((s) => s.libraryId);
  const [search, setSearch] = useState('');
  const [memberId, setMemberId] = useState<string | undefined>(params.member_id);
  const [feeId, setFeeId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [method, setMethod] = useState('cash');
  const [reference, setReference] = useState('');
  const [remarks, setRemarks] = useState('');
  const [touched, setTouched] = useState(false);
  useEffect(() => { if (params.member_id) setMemberId(params.member_id); }, [params.member_id]);

  const lookup = useQuery({
    queryKey: LK.of('payment-lookup', libraryId, search),
    queryFn: () => svc.paymentLookup(search.trim(), libraryId),
    enabled: !memberId && search.trim().length >= 2,
  });
  const fees = useQuery({ queryKey: LK.of('student-fees', memberId), queryFn: () => svc.studentFees(memberId!), enabled: !!memberId });
  const student = useQuery({ queryKey: LK.of('student', memberId), queryFn: () => svc.student(memberId!), enabled: !!memberId });
  const records: any[] = fees.data?.fee_records ?? [];
  const open = records.filter((r) => r.remaining > 0);
  const fee = records.find((r) => r.id === feeId);

  useEffect(() => {
    if (!feeId && open.length) { setFeeId(open[0].id); setAmount(String(open[0].remaining)); }
  }, [open.length, feeId]);

  const amt = Number(amount);
  const errors = {
    fee: !fee ? 'Choose the fee to pay' : null,
    amount: !(amt > 0) ? 'Enter the amount received' : fee && amt > fee.remaining + 0.001 ? `More than the outstanding ${inr(fee.remaining)}` : null,
    date: !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > todayISO() ? 'Use YYYY-MM-DD, not in the future' : null,
  };
  const err = (k: keyof typeof errors) => (touched ? errors[k] : null);

  const save = useLibMutation(() => svc.recordPayment({
    member_id: memberId, fee_record_id: feeId, amount: amt, payment_date: date, method,
    reference: reference.trim() || undefined, remarks: remarks.trim() || undefined,
  }));

  const reset = () => { setMemberId(undefined); setFeeId(null); setAmount(''); setReference(''); setRemarks(''); setTouched(false); };
  const sp = student.data?.personal;

  return (
    <Page>
      <LibrarySwitcher />
      {!memberId ? (
        <>
          <Text style={styles.lead}>Search the student who is paying</Text>
          <SearchBox value={search} onChangeText={setSearch} placeholder="Student ID, name, mobile or booking ID" />
          <View style={{ height: 14 }} />
          {search.trim().length < 2 ? (
            <EmptyState icon="search-outline" title="Find a student" message="Type at least 2 characters. Students with outstanding fees show the amount due." />
          ) : lookup.isLoading ? <SkeletonList rows={4} /> : (lookup.data ?? []).length ? (
            <ListCard>
              {lookup.data.map((s: any, i: number, arr: any[]) => (
                <ListRow key={s.id} avatar={{ name: s.name, url: s.photo }} title={s.name} subtitle={`${s.student_id} · ${s.mobile}`}
                  value={s.remaining > 0 ? inr(s.remaining) : null} status={s.remaining > 0 ? 'pending' : 'paid'}
                  onPress={() => { setMemberId(s.id); setFeeId(null); }} last={i === arr.length - 1} />
              ))}
            </ListCard>
          ) : <EmptyState icon="person-outline" title="No match" message="Check the spelling, ID or mobile number." />}
        </>
      ) : (
        <>
          <View style={styles.student}>
            <Avatar name={sp?.name ?? fees.data?.name} url={sp?.photo} size={48} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{sp?.name ?? fees.data?.name ?? '…'}</Text>
              <Text style={styles.sub}>{sp?.student_id}{student.data?.library?.seat ? ` · Seat ${student.data.library.seat}` : ''}</Text>
            </View>
            <Pressable onPress={reset} hitSlop={8}><Text style={styles.change}>Change</Text></Pressable>
          </View>

          <View style={{ marginTop: 14 }}>
            <MoneyStrip total={fees.data?.total_fee} paid={fees.data?.previously_paid} remaining={fees.data?.remaining} />
          </View>

          {fees.isLoading ? <SkeletonList rows={2} /> : !open.length ? (
            <View style={{ marginTop: 16 }}>
              <EmptyState icon="checkmark-done-outline" title="Nothing outstanding" message="All fees for this student are paid." actionLabel="Choose another student" onAction={reset} />
            </View>
          ) : (
            <>
              <SectionCard title="Fee record" padded={false}>
                {open.map((r: any, i: number) => {
                  const on = r.id === feeId;
                  return (
                    <Pressable key={r.id} onPress={() => { setFeeId(r.id); setAmount(String(r.remaining)); }}
                      style={[styles.fee, i > 0 && styles.feeBorder, on && styles.feeOn]}>
                      <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? Product.blue : UI.textFaint} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.feeTitle} numberOfLines={2}>{r.description}</Text>
                        <Text style={styles.feeSub}>{r.membership_no ?? ''} · due {fmtDate(r.due_date, true)} · paid {inr(r.paid)} of {inr(r.total)}</Text>
                      </View>
                      <Text style={styles.feeDue}>{inr(r.remaining)}</Text>
                    </Pressable>
                  );
                })}
              </SectionCard>
              {!!err('fee') && <Text style={styles.err}>{err('fee')}</Text>}

              <SectionCard title="Record payment">
                <Field label="Outstanding amount" value={fee ? inr(fee.remaining) : '—'} editable={false} />
                <Field label="Amount received" required icon="cash-outline" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} error={err('amount')}
                  hint={fee && amt > 0 && amt < fee.remaining ? `Partial payment · ${inr(fee.remaining - amt)} will remain` : undefined} />
                <Field label="Payment date" required icon="calendar-outline" placeholder="YYYY-MM-DD" value={date} onChangeText={setDate} error={err('date')} maxLength={10} />
                <Text style={styles.label}>Payment method</Text>
                <FilterChips options={METHODS} value={method} onChange={setMethod} />
                <View style={{ height: 14 }} />
                {method !== 'cash' && <Field label="Transaction reference" icon="pricetag-outline" placeholder="UPI / bank reference" value={reference} onChangeText={setReference} />}
                <Field label="Remarks" multiline placeholder="Optional" value={remarks} onChangeText={setRemarks} />
                <View style={styles.by}><Ionicons name="person-circle-outline" size={18} color={UI.textMuted} /><Text style={styles.byText}>Recorded by {me ?? 'you'}</Text></View>
              </SectionCard>

              <ActionButton label={amt > 0 ? `Record ${inr(amt)}` : 'Record payment'} icon="checkmark" style={{ marginTop: 22 }} loading={save.isPending}
                onPress={() => {
                  setTouched(true);
                  if (Object.values(errors).some(Boolean)) return;
                  save.mutate(undefined, {
                    onSuccess: (r: any) => {
                      toast({ type: 'success', message: `Payment recorded · ${r.receipt_number}` });
                      reset();
                      router.push(`/librarian/receipt/${r.id}` as any);
                    },
                    onError: (e) => toast({ type: 'error', message: errorMessage(e) }),
                  });
                }} />
              <Note text="Only payments recorded here count as collected revenue. The student is notified with the receipt." />
            </>
          )}
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  lead: { fontSize: 15, fontWeight: '700', color: UI.text, marginBottom: 10 },
  student: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 18, padding: 14, ...CardShadow },
  name: { fontSize: 16, fontWeight: '800', color: UI.text },
  sub: { fontSize: 12.5, color: UI.textMuted, marginTop: 2 },
  change: { fontSize: 13, fontWeight: '700', color: Product.blue },
  fee: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  feeBorder: { borderTopWidth: 1, borderTopColor: '#EEF2F7' },
  feeOn: { backgroundColor: '#F5F8FF' },
  feeTitle: { fontSize: 14, fontWeight: '700', color: UI.text },
  feeSub: { fontSize: 12, color: UI.textMuted, marginTop: 3 },
  feeDue: { fontSize: 15, fontWeight: '800', color: Tone.warning.fg },
  err: { fontSize: 11.5, color: UI.danger, marginTop: 6 },
  label: { fontSize: 13, fontWeight: '600', color: UI.textBody, marginBottom: 8 },
  by: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  byText: { fontSize: 12.5, color: UI.textMuted },
});
