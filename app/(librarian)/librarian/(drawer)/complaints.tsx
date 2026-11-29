import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Page, Segmented, FilterChips, ListCard, ListRow, EmptyState, QueryState, fmtDate, titleCase } from '../../../../src/components/common';
import { librarianService as svc } from '../../../../src/services/librarian.service';
import { useLibList } from '../../../../src/hooks/useLibrarian';
import { LibrarySwitcher } from '../../../../src/components/librarian/kit';

const PRIORITY = [{ label: 'Any priority', value: '' }, { label: 'Urgent', value: 'urgent' }, { label: 'High', value: 'high' }, { label: 'Medium', value: 'medium' }, { label: 'Low', value: 'low' }];

export default function ComplaintsScreen() {
  const router = useRouter();
  const [status, setStatus] = useState('open');
  const [priority, setPriority] = useState('');
  const q = useLibList('complaints', svc.complaints, { status, priority: priority || undefined });
  const items = q.data?.items ?? [];
  const counts = q.data?.raw?.counts ?? {};

  return (
    <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
      <LibrarySwitcher />
      <Segmented
        options={[
          { label: 'Open', value: 'open', count: counts.open }, { label: 'Working', value: 'in_progress', count: counts.in_progress },
          { label: 'Escalated', value: 'escalated', count: counts.escalated }, { label: 'Resolved', value: 'resolved', count: counts.resolved },
        ]}
        value={status} onChange={setStatus}
      />
      <FilterChips options={PRIORITY} value={priority} onChange={setPriority} style={{ marginTop: 12, marginBottom: 12 }} />
      <QueryState query={q} skeletonRows={5}>
        {items.length ? (
          <ListCard>
            {items.map((c: any, i: number) => (
              <ListRow key={c.id} icon="chatbubble-ellipses-outline"
                tone={c.priority === 'urgent' || c.priority === 'high' ? 'error' : c.priority === 'medium' ? 'warning' : 'neutral'}
                title={c.title ?? titleCase(c.category)} subtitle={`${c.ticket_no} · ${c.student_name}`}
                meta={`${titleCase(c.category)} · ${fmtDate(c.date, true)}`} status={c.priority}
                onPress={() => router.push(`/librarian/complaint/${c.id}` as any)} last={i === items.length - 1} />
            ))}
          </ListCard>
        ) : <EmptyState icon="happy-outline" title={status === 'resolved' ? 'Nothing resolved yet' : 'All clear'} message="Student complaints appear here." />}
      </QueryState>
      <View style={{ height: 8 }} />
    </Page>
  );
}
