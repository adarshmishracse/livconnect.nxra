import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useExpenseSummary, useExpenses, useLibraries } from '../../../../src/hooks/useOwner';
import { fmtDate, inr } from '../../../../src/components/owner/kit';
import { Page, Kpi, KpiGrid, ChipScroll, ListCard, ListItem, QueryState, Empty, SectionTitle, labelFor, toneFor } from '../../../../src/components/owner/ui';

const CATEGORY_ICON: Record<string, any> = {
  electricity: 'flash-outline', internet: 'wifi-outline', rent: 'home-outline', staff_salary: 'people-outline', cleaning: 'sparkles-outline',
  furniture: 'bed-outline', maintenance: 'construct-outline', repair: 'hammer-outline', other: 'ellipsis-horizontal-circle-outline',
};

export default function ExpensesScreen() {
  const router = useRouter();
  const libs = useLibraries();
  const [status, setStatus] = useState('pending');
  const [libraryId, setLibraryId] = useState('');
  const sum = useExpenseSummary({ library_id: libraryId });
  const isPaid = status === 'paid';
  const q = useExpenses({ status: isPaid ? 'approved' : status, payment_status: isPaid ? 'paid' : undefined, library_id: libraryId });
  const s = sum.data ?? {};
  const n = (k: string) => Number(s[`${k}_count`] ?? s[k] ?? 0);
  const amt = (k: string) => s[`${k}_amount`];

  return (
    <Page refreshing={q.isRefetching} onRefresh={() => { q.refetch(); sum.refetch(); }}>
      <KpiGrid>
        <Kpi label="Total submitted" value={inr(amt('submitted') ?? s.submitted_total ?? 0, true)} hint={`${n('submitted')}`} icon="receipt-outline" tone="info" onPress={() => setStatus('')} />
        <Kpi label="Pending approval" value={inr(amt('pending') ?? 0, true)} hint={`${n('pending')}`} icon="hourglass-outline" tone="warning" onPress={() => setStatus('pending')} />
        <Kpi label="Approved" value={inr(amt('approved') ?? 0, true)} hint={`${n('approved')}`} icon="checkmark-circle-outline" tone="success" onPress={() => setStatus('approved')} />
        <Kpi label="Rejected" value={inr(amt('rejected') ?? 0, true)} hint={`${n('rejected')}`} icon="close-circle-outline" tone="error" onPress={() => setStatus('rejected')} />
        <Kpi label="Paid" value={inr(amt('paid') ?? 0, true)} hint={`${n('paid')}`} icon="wallet-outline" tone="purple" onPress={() => setStatus('paid')} />
        <Kpi label="Approved, not paid" value={inr(Math.max(0, Number(amt('approved') ?? 0) - Number(amt('paid') ?? 0)), true)} icon="time-outline" tone="neutral" onPress={() => setStatus('approved')} />
      </KpiGrid>

      <SectionTitle title="Expenses" />
      <ChipScroll value={status} onChange={setStatus} options={[
        { label: 'Pending', value: 'pending' }, { label: 'Approved', value: 'approved' }, { label: 'Paid', value: 'paid' }, { label: 'Rejected', value: 'rejected' }, { label: 'All', value: '' },
      ]} />
      {(libs.data?.length ?? 0) > 1 && (
        <ChipScroll style={{ marginTop: 8 }} value={libraryId} onChange={setLibraryId}
          options={[{ label: 'All libraries', value: '' }, ...(libs.data ?? []).map(l => ({ label: l.name, value: l.id }))]} />
      )}
      <View style={{ marginTop: 12 }}>
        <QueryState query={q}>
          {q.data?.length ? (
            <ListCard>
              {q.data.map((e, i, arr) => {
                const st = e.status === 'approved' && e.payment_status === 'paid' ? 'paid' : e.status;
                return (
                  <ListItem key={e.id} icon={CATEGORY_ICON[e.category] ?? 'receipt-outline'} tone={toneFor(st)}
                    title={e.title || labelFor(e.category)} meta={[e.expense_no, labelFor(e.category), e.library_name].filter(Boolean).join(' · ')}
                    meta2={`${fmtDate(e.expense_date ?? e.created_at, true)} · by ${e.submitted_by_name ?? e.submitted_by ?? 'librarian'}`}
                    right={inr(e.amount)} rightSub={labelFor(st)} onPress={() => router.push(`/owner/expense/${e.id}` as any)} last={i === arr.length - 1} />
                );
              })}
            </ListCard>
          ) : <Empty icon="receipt-outline" title={status === 'pending' ? 'Nothing waiting for approval' : 'No expenses here'} text="Expenses submitted by librarians appear here." />}
        </QueryState>
      </View>
    </Page>
  );
}
