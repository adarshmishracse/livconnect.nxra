import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Page, SearchBox, FilterChips, ListCard, ListRow, EmptyState, QueryState, ExportButton, DateRangePicker, rangeFor, ActionButton,
  inr, fmtDate, titleCase, type DateRange,
} from '../../../../src/components/common';
import { UI, CardShadow } from '../../../../src/constants/colors';
import { librarianService as svc } from '../../../../src/services/librarian.service';
import { useLibList, useLibrarianLibrary } from '../../../../src/hooks/useLibrarian';
import { LibrarySwitcher } from '../../../../src/components/librarian/kit';

const METHODS = [{ label: 'All methods', value: '' }, { label: 'Cash', value: 'cash' }, { label: 'UPI', value: 'upi' }, { label: 'Bank', value: 'bank_transfer' }, { label: 'Card', value: 'card' }, { label: 'Other', value: 'other' }];
const TYPES = [{ label: 'All', value: '' }, { label: 'Payments', value: 'payment' }, { label: 'Refunds', value: 'refund' }];

/** L10: every receipt recorded at this library, with filters, totals and export. */
export default function PaymentHistory() {
  const router = useRouter();
  const libraryId = useLibrarianLibrary((s) => s.libraryId);
  const [range, setRange] = useState<DateRange>(rangeFor('month'));
  const [student, setStudent] = useState('');
  const [method, setMethod] = useState('');
  const [type, setType] = useState('');
  const params = { from: range.from, to: range.to, student: student.trim() || undefined, method: method || undefined, type: type || undefined };
  const q = useLibList('payments', svc.payments, params);
  const items = q.data?.items ?? [];

  return (
    <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
      <LibrarySwitcher />
      <ActionButton label="Record a payment" icon="cash-outline" onPress={() => router.push('/librarian/collect' as any)} />
      <View style={{ height: 14 }} />
      <DateRangePicker value={range} onChange={setRange} />
      <SearchBox value={student} onChangeText={setStudent} placeholder="Search student" style={{ marginTop: 12 }} />
      <View style={{ gap: 10, marginTop: 12 }}>
        <FilterChips options={METHODS} value={method} onChange={setMethod} />
        <FilterChips options={TYPES} value={type} onChange={setType} />
      </View>

      <View style={styles.total}>
        <View>
          <Text style={styles.totalLabel}>Net collected</Text>
          <Text style={styles.totalValue}>{inr(q.data?.raw?.total ?? 0)}</Text>
        </View>
        <Text style={styles.totalCount}>{items.length} record{items.length === 1 ? '' : 's'}</Text>
      </View>
      <ExportButton path="/librarian/payments" params={{ library_id: libraryId, ...params }} baseName="payments" />
      <View style={{ height: 14 }} />

      <QueryState query={q} skeletonRows={6}>
        {items.length ? (
          <ListCard>
            {items.map((p: any, i: number) => {
              const refund = p.transaction_type === 'refund';
              return (
                <ListRow key={p.id} icon={refund ? 'return-down-back-outline' : 'receipt-outline'} tone={refund ? 'purple' : 'success'}
                  title={p.student_name} subtitle={`${p.receipt_number} · ${fmtDate(p.date, true)}`}
                  meta={`${titleCase(p.payment_method)}${p.recorded_by ? ` · by ${p.recorded_by}` : ''}`}
                  value={`${refund ? '−' : ''}${inr(p.amount)}`} status={refund ? 'refunded' : null}
                  onPress={() => router.push(`/librarian/receipt/${p.id}` as any)} last={i === items.length - 1} />
              );
            })}
          </ListCard>
        ) : <EmptyState icon="receipt-outline" title="No payments in this period" message="Try a wider date range." />}
      </QueryState>
    </Page>
  );
}

const styles = StyleSheet.create({
  total: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', borderRadius: 18, padding: 16, marginTop: 16, marginBottom: 10, ...CardShadow },
  totalLabel: { fontSize: 12.5, color: UI.textMuted, fontWeight: '600' },
  totalValue: { fontSize: 24, fontWeight: '800', color: UI.text, marginTop: 2 },
  totalCount: { fontSize: 13, color: UI.textMuted, fontWeight: '700' },
});
