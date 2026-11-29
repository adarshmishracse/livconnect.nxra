import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { Page, Segmented, ListCard, ListRow, EmptyState, QueryState, inr, fmtDate, relTime } from '../../../../src/components/common';
import { UI } from '../../../../src/constants/colors';
import { librarianService as svc } from '../../../../src/services/librarian.service';
import { useLibList } from '../../../../src/hooks/useLibrarian';
import { LibrarySwitcher } from '../../../../src/components/librarian/kit';

const TABS = ['pending', 'approved', 'rejected', 'cancelled'] as const;

export default function BookingsScreen() {
  const router = useRouter();
  const [status, setStatus] = useState<string>('pending');
  const q = useLibList('bookings', svc.bookings, { status });
  const items = q.data?.items ?? [];
  const counts = q.data?.raw?.counts ?? {};

  return (
    <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
      <LibrarySwitcher />
      <Segmented
        options={TABS.map((t) => ({ label: t[0]!.toUpperCase() + t.slice(1), value: t, count: counts[t] }))}
        value={status} onChange={setStatus}
      />
      <Text style={styles.hint}>
        {status === 'pending' ? 'Review each request, check the seat and approve or reject.' : `${items.length} ${status} request${items.length === 1 ? '' : 's'}`}
      </Text>
      <QueryState query={q} skeletonRows={5}>
        {items.length ? (
          <ListCard>
            {items.map((b: any, i: number) => (
              <ListRow
                key={b.id}
                avatar={{ name: b.student_name, url: b.student_photo }}
                title={b.student_name}
                subtitle={`${b.request_no}${b.kind === 'renewal' ? ' · Renewal' : ''} · ${b.shift ?? ''}`}
                meta={`${b.floor ? `${b.floor} · ` : ''}Seat ${b.requested_seat ?? '—'} · ${b.duration} days · ${status === 'pending' ? relTime(b.request_date) : fmtDate(b.decided_at ?? b.request_date, true)}`}
                value={inr(b.approved_price ?? b.requested_fee)}
                status={b.status}
                onPress={() => router.push(`/librarian/booking/${b.id}` as any)}
                last={i === items.length - 1}
              />
            ))}
          </ListCard>
        ) : (
          <EmptyState icon="bookmark-outline" title={status === 'pending' ? 'No pending requests' : `No ${status} requests`}
            message={status === 'pending' ? 'New seat requests from students will appear here.' : undefined} />
        )}
      </QueryState>
    </Page>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 13, color: UI.textMuted, marginTop: 12, marginBottom: 12 },
});
