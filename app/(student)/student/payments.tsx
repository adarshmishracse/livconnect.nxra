import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone } from '../../../src/constants/colors';
import { usePayments } from '../../../src/hooks/useStudent';
import {
  StudentScreen, WhiteCard, SectionTitle, StatusPill, EmptyBlock, LoadingBlock, ErrorBlock,
  fmtDate, fmtMoney, titleCase,
} from '../../../src/components/student/ui';

export default function PaymentsScreen() {
  const router = useRouter();
  const { data, isLoading, isError, refetch, isRefetching } = usePayments();
  const sum = data?.summary ?? {};
  const remaining = Number(sum.remaining ?? 0);

  return (
    <StudentScreen title="Payments & receipts" refreshing={isRefetching} onRefresh={refetch}>
      {isLoading ? <LoadingBlock /> : isError ? <ErrorBlock onRetry={refetch} /> : (
        <>
          <WhiteCard style={s.summary}>
            <View style={s.sumTop}>
              <View>
                <Text style={s.sumLabel}>Remaining balance</Text>
                <Text style={[s.sumBig, { color: remaining > 0 ? Tone.error.fg : Tone.success.fg }]}>{fmtMoney(remaining)}</Text>
              </View>
              <View style={[s.sumIcon, { backgroundColor: remaining > 0 ? Tone.warning.bg : Tone.success.bg }]}>
                <Ionicons name={remaining > 0 ? 'hourglass' : 'checkmark-done'} size={22} color={remaining > 0 ? Tone.warning.fg : Tone.success.fg} />
              </View>
            </View>
            <View style={s.sumGrid}>
              <SumCell label="Total fee" value={fmtMoney(sum.total_fee)} />
              <SumCell label="Paid" value={fmtMoney(sum.total_paid)} />
              <SumCell label="Last payment" value={sum.last_payment_date ? fmtDate(sum.last_payment_date) : '—'} />
            </View>
          </WhiteCard>
          <View style={s.note}>
            <Ionicons name="storefront-outline" size={16} color={Product.blue} />
            <Text style={s.noteText}>Payments are made at the library and recorded by your librarian. You can't edit payment records.</Text>
          </View>

          <SectionTitle title="Payment history" />
          {(data?.items ?? []).length === 0 ? (
            <WhiteCard><EmptyBlock icon="receipt-outline" title="No payments yet" text="Receipts appear here once the librarian records a payment." /></WhiteCard>
          ) : (
            <WhiteCard style={{ paddingVertical: 4 }}>
              {(data?.items ?? []).map((p, i, arr) => {
                const refund = p.transaction_type === 'refund';
                return (
                  <View key={p.id} style={[s.row, i < arr.length - 1 && s.divider]}>
                    <View style={[s.rowIcon, { backgroundColor: refund ? Tone.info.bg : Tone.success.bg }]}>
                      <Ionicons name={refund ? 'return-down-back' : 'cash'} size={18} color={refund ? Tone.info.fg : Tone.success.fg} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.rowTitle}>{p.receipt_number ?? 'Payment'}</Text>
                      <Text style={s.rowSub}>{fmtDate(p.payment_date)} · {titleCase(p.payment_method)}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <Text style={[s.amount, refund && { color: Tone.info.fg }]}>{refund ? '−' : ''}{fmtMoney(p.amount)}</Text>
                      <Text style={s.view} onPress={() => router.push(`/student/receipt/${p.id}` as any)}>View receipt</Text>
                    </View>
                  </View>
                );
              })}
            </WhiteCard>
          )}
          {(data?.items ?? []).some((p) => p.status && p.status !== 'completed') && (
            <View style={{ marginTop: 10 }}>{(data?.items ?? []).filter((p) => p.status && p.status !== 'completed').map((p) => (
              <View key={p.id} style={s.statusRow}><Text style={s.rowSub}>{p.receipt_number}</Text><StatusPill status={p.status} /></View>
            ))}</View>
          )}
        </>
      )}
    </StudentScreen>
  );
}

function SumCell({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.cell}>
      <Text style={s.cellLabel}>{label}</Text>
      <Text style={s.cellValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  summary: { padding: 18 },
  sumTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sumLabel: { fontSize: 12.5, color: UI.textMuted, fontWeight: '600' },
  sumBig: { fontSize: 30, fontWeight: '800', marginTop: 2 },
  sumIcon: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  sumGrid: { flexDirection: 'row', marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#EEF2F7' },
  cell: { flex: 1 },
  cellLabel: { fontSize: 11.5, color: UI.textMuted, fontWeight: '600' },
  cellValue: { fontSize: 15, fontWeight: '800', color: UI.text, marginTop: 3 },
  note: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: UI.tint, borderRadius: 12, padding: 12, marginTop: 12 },
  noteText: { flex: 1, fontSize: 12.5, color: UI.textBody, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
  divider: { borderBottomWidth: 1, borderBottomColor: '#EEF2F7' },
  rowIcon: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  rowTitle: { fontSize: 14, fontWeight: '700', color: UI.text },
  rowSub: { fontSize: 12, color: UI.textMuted, marginTop: 2 },
  amount: { fontSize: 15, fontWeight: '800', color: UI.text },
  view: { fontSize: 12, fontWeight: '700', color: Product.blue },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
});
