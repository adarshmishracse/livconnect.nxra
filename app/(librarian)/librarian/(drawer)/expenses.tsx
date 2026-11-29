import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  Page, KpiGrid, KpiTile, FilterChips, ListCard, ListRow, EmptyState, QueryState, ActionButton, inr, fmtDate, titleCase,
} from '../../../../src/components/common';
import { librarianService as svc } from '../../../../src/services/librarian.service';
import { LK, useLibList, useLibrarianLibrary } from '../../../../src/hooks/useLibrarian';
import { KpiSpacer, LibrarySwitcher } from '../../../../src/components/librarian/kit';

const FILTERS = [
  { label: 'All', value: '' }, { label: 'Pending', value: 'pending' }, { label: 'Approved', value: 'approved' },
  { label: 'Rejected', value: 'rejected' }, { label: 'Paid', value: 'paid' },
];

export default function ExpensesScreen() {
  const router = useRouter();
  const libraryId = useLibrarianLibrary((s) => s.libraryId);
  const [filter, setFilter] = useState('');
  const summary = useQuery({ queryKey: LK.of('expense-summary', libraryId), queryFn: () => svc.expenseSummary({ library_id: libraryId }) });
  const q = useLibList('expenses', svc.expenses, filter === 'paid' ? { payment_status: 'paid' } : { status: filter || undefined });
  const items = q.data?.items ?? [];
  const s = summary.data ?? {};
  const tile = (k: string) => `${s[k]?.count ?? 0} · ${inr(s[k]?.amount ?? 0, true)}`;

  return (
    <Page refreshing={q.isRefetching} onRefresh={() => { q.refetch(); summary.refetch(); }}>
      <LibrarySwitcher />
      <ActionButton label="Submit expense" icon="add" onPress={() => router.push('/librarian/expense-edit' as any)} />
      <View style={{ height: 16 }} />
      <KpiGrid>
        <KpiTile label="Submitted" value={tile('submitted')} icon="document-text-outline" tone="info" onPress={() => setFilter('')} />
        <KpiTile label="Pending approval" value={tile('pending')} icon="hourglass-outline" tone="warning" onPress={() => setFilter('pending')} />
        <KpiTile label="Approved" value={tile('approved')} icon="checkmark-circle-outline" tone="success" onPress={() => setFilter('approved')} />
        <KpiTile label="Rejected" value={tile('rejected')} icon="close-circle-outline" tone="error" onPress={() => setFilter('rejected')} />
        <KpiTile label="Paid" value={tile('paid')} icon="wallet-outline" tone="purple" onPress={() => setFilter('paid')} />
        <KpiSpacer />
      </KpiGrid>

      <FilterChips options={FILTERS} value={filter} onChange={setFilter} style={{ marginTop: 18, marginBottom: 12 }} />
      <QueryState query={q} skeletonRows={5}>
        {items.length ? (
          <ListCard>
            {items.map((e: any, i: number) => (
              <ListRow key={e.id} icon="receipt-outline" tone={e.status === 'rejected' ? 'error' : e.status === 'approved' ? 'success' : 'warning'}
                title={e.title} subtitle={`${e.expense_no} · ${titleCase(e.category)} · ${fmtDate(e.expense_date, true)}`}
                meta={e.payment_status === 'paid' ? 'Paid by owner' : e.owner_remarks ? `Owner: ${e.owner_remarks}` : `By ${e.submitted_by ?? '—'}`}
                value={inr(e.amount)} status={e.status}
                onPress={() => router.push(`/librarian/expense/${e.id}` as any)} last={i === items.length - 1} />
            ))}
          </ListCard>
        ) : <EmptyState icon="wallet-outline" title="No expenses here" message="Submit bills like electricity, internet or repairs for the owner to approve."
          actionLabel="Submit expense" onAction={() => router.push('/librarian/expense-edit' as any)} />}
      </QueryState>
    </Page>
  );
}
