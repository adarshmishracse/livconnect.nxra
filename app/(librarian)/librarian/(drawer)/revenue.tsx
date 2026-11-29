import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  Page, KpiGrid, KpiTile, SectionCard, FilterChips, MiniBarChart, MiniLineChart, HBarList, ListRow, EmptyState, QueryState,
  ExportButton, DateRangePicker, rangeFor, SkeletonList, inr, fmtDate, titleCase, type DateRange,
} from '../../../../src/components/common';
import { librarianService as svc } from '../../../../src/services/librarian.service';
import { LK, useLibList, useLibrarianLibrary } from '../../../../src/hooks/useLibrarian';
import { LibrarySwitcher, ShiftChips } from '../../../../src/components/librarian/kit';

const GROUPS = [
  { label: 'Daily', value: 'daily' }, { label: 'Monthly', value: 'monthly' }, { label: 'Method', value: 'method' },
  { label: 'Seat', value: 'seat' }, { label: 'Shift', value: 'shift' }, { label: 'Membership', value: 'plan' },
];
const METHODS = [{ label: 'All methods', value: '' }, { label: 'Cash', value: 'cash' }, { label: 'UPI', value: 'upi' }, { label: 'Bank', value: 'bank_transfer' }, { label: 'Card', value: 'card' }];
const STATUS = [{ label: 'Any fee status', value: '' }, { label: 'Paid', value: 'paid' }, { label: 'Partial', value: 'partial' }];

export default function RevenueReports() {
  const router = useRouter();
  const libraryId = useLibrarianLibrary((s) => s.libraryId);
  const [group, setGroup] = useState('daily');
  const [range, setRange] = useState<DateRange>(rangeFor('month'));
  const [shift, setShift] = useState('');
  const [method, setMethod] = useState('');
  const [status, setStatus] = useState('');
  const summary = useQuery({ queryKey: LK.of('revenue-summary', libraryId), queryFn: () => svc.revenueSummary({ library_id: libraryId }) });
  const charts = useQuery({
    queryKey: LK.of('revenue-charts', libraryId, group, group === 'daily' || group === 'monthly' ? null : range.from, range.to),
    queryFn: () => svc.revenueCharts({ library_id: libraryId, group, ...(group === 'daily' || group === 'monthly' ? {} : { from: range.from, to: range.to }) }),
  });
  const params = { from: range.from, to: range.to, shift_id: shift || undefined, method: method || undefined, payment_status: status || undefined };
  const list = useLibList('revenue-payments', svc.revenuePayments, params);
  const s = summary.data ?? {};
  // Short axis labels: day of month for the daily view, "Mon" for monthly, names otherwise.
  const points = (charts.data?.points ?? []).map((p: any) => ({
    label: group === 'daily' ? String(Number(String(p.key).slice(8, 10))) : group === 'monthly' ? String(p.label).slice(0, 3) : p.label,
    value: p.value,
  }));
  const fmt = (v: number) => inr(v, true);

  return (
    <Page refreshing={summary.isRefetching} onRefresh={() => { summary.refetch(); charts.refetch(); list.refetch(); }}>
      <LibrarySwitcher />
      <QueryState query={summary} skeletonRows={3}>
        <KpiGrid>
          <KpiTile label="Today" value={inr(s.today_collection, true)} icon="today-outline" tone="success" />
          <KpiTile label="This week" value={inr(s.weekly_collection, true)} icon="calendar-outline" tone="info" />
          <KpiTile label="This month" value={inr(s.monthly_collection, true)} icon="calendar-number-outline" tone="info" />
          <KpiTile label="This year" value={inr(s.yearly_collection, true)} icon="trending-up-outline" tone="purple" />
          <KpiTile label="Pending fees" value={inr(s.pending_fees, true)} icon="alert-circle-outline" tone="error" onPress={() => router.push('/librarian/collect' as any)} />
          <KpiTile label="Partial payments" value={s.partial_payments?.count ?? 0} icon="pie-chart-outline" tone="warning" hint={s.partial_payments ? `${inr(s.partial_payments.amount)} paid so far` : null} />
        </KpiGrid>
      </QueryState>

      <SectionCard title="Revenue graph">
        <FilterChips options={GROUPS} value={group} onChange={setGroup} />
        <View style={{ height: 16 }} />
        {charts.isLoading ? <SkeletonList rows={2} /> : !points.length || points.every((p: any) => !p.value) ? (
          <EmptyState compact icon="bar-chart-outline" title="No collections in this period" />
        ) : group === 'daily' ? <MiniLineChart data={points.slice(-30)} format={fmt} />
          : group === 'monthly' ? <MiniBarChart data={points.slice(-12)} format={fmt} />
          : <HBarList data={points.slice(0, 10)} format={(v) => inr(v)} />}
      </SectionCard>

      <SectionCard title="Collection table" padded={false}>
        <View style={styles.filters}>
          <DateRangePicker value={range} onChange={setRange} />
          <ShiftChips value={shift} onChange={setShift} allLabel="All shifts" />
          <FilterChips options={METHODS} value={method} onChange={setMethod} />
          <FilterChips options={STATUS} value={status} onChange={setStatus} />
          <ExportButton path="/librarian/revenue/payments" params={{ library_id: libraryId, ...params }} baseName="revenue" />
        </View>
        <QueryState query={list} skeletonRows={4}>
          {(list.data?.items ?? []).length ? list.data!.items.slice(0, 50).map((p: any, i: number, arr: any[]) => (
            <ListRow key={p.id} icon={p.transaction_type === 'refund' ? 'return-down-back-outline' : 'receipt-outline'} tone={p.transaction_type === 'refund' ? 'purple' : 'success'}
              title={p.student_name} subtitle={`${fmtDate(p.date, true)} · ${p.receipt_number}`}
              meta={[p.seat ? `Seat ${p.seat}` : null, p.shift, titleCase(p.payment_method), p.recorded_by ? `by ${p.recorded_by}` : null].filter(Boolean).join(' · ')}
              value={`${p.transaction_type === 'refund' ? '−' : ''}${inr(p.amount)}`}
              onPress={() => router.push(`/librarian/receipt/${p.id}` as any)} last={i === arr.length - 1} />
          )) : <EmptyState compact icon="receipt-outline" title="No payments match these filters" />}
        </QueryState>
      </SectionCard>
    </Page>
  );
}

const styles = StyleSheet.create({
  filters: { padding: 14, gap: 10, borderBottomWidth: 1, borderBottomColor: '#EEF2F7' },
});
