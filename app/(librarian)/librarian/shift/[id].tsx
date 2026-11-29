import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Page, PageHeader, SectionCard, ListCard, ListRow, KpiGrid, KpiTile, ProgressBar, StatusPill, EmptyState, QueryState,
  ActionButton, fmtTime, fmtDate, inr, errorMessage,
} from '../../../../src/components/common';
import { UI } from '../../../../src/constants/colors';
import { useUIStore } from '../../../../src/store/uiStore';
import { librarianService as svc } from '../../../../src/services/librarian.service';
import { useDetail, useLibMutation } from '../../../../src/hooks/useLibrarian';
import { shortDay, toDays } from '../../../../src/components/librarian/kit';

export default function ShiftDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useUIStore((s) => s.addToast);
  const q = useDetail('shift', id, svc.shift);
  const s = q.data;
  const toggle = useLibMutation((active: boolean) => svc.updateShift(id!, { is_active: active }));

  return (
    <Page header={<PageHeader title={s?.name ?? 'Shift'} subtitle={s ? `${fmtTime(s.start_time)} – ${fmtTime(s.end_time)}` : undefined} fallbackHref="/librarian/shifts" />}
      refreshing={q.isRefetching} onRefresh={q.refetch}>
      <QueryState query={q}>
        {s && (
          <>
            <View style={styles.top}>
              <StatusPill status={s.status} />
              <Text style={styles.days}>{toDays(s.working_days).map(shortDay).join(' · ')}</Text>
            </View>
            <KpiGrid>
              <KpiTile label="Students assigned" value={s.availability?.allocated ?? 0} icon="people-outline" tone="info" />
              <KpiTile label="Seats available" value={s.availability?.available ?? 0} icon="checkbox-outline" tone="success" />
              <KpiTile label="Pending bookings" value={s.pending_bookings?.length ?? 0} icon="bookmark-outline" tone="warning" />
              <KpiTile label="Collected this month" value={inr(s.collection_this_month, true)} icon="cash-outline" tone="success" />
            </KpiGrid>

            <SectionCard title="Occupancy">
              <View style={styles.occHead}>
                <Text style={styles.occPct}>{s.occupancy_pct}%</Text>
                <Text style={styles.occSub}>{s.availability?.allocated} of {s.availability?.total_seats} seats</Text>
              </View>
              <ProgressBar pct={s.occupancy_pct} />
            </SectionCard>

            {!!s.pending_bookings?.length && (
              <SectionCard title="Booking requests" padded={false}>
                {s.pending_bookings.map((b: any, i: number, arr: any[]) => (
                  <ListRow key={b.id} icon="bookmark-outline" tone="warning" title={b.student_name}
                    subtitle={`${b.request_no} · Seat ${b.seat_number ?? '—'}`} value={inr(b.price)}
                    onPress={() => router.push(`/librarian/booking/${b.id}` as any)} last={i === arr.length - 1} />
                ))}
              </SectionCard>
            )}

            <SectionCard title={`Students (${s.students?.length ?? 0})`} padded={false}>
              {s.students?.length ? s.students.map((m: any, i: number, arr: any[]) => (
                <ListRow key={m.member_id} avatar={{ name: m.full_name, url: m.avatar_url }} title={m.full_name}
                  subtitle={`${m.student_code ?? m.student_id} · Seat ${m.seat_number}`} meta={`Till ${fmtDate(m.end_date, true)}`}
                  onPress={() => router.push(`/librarian/student/${m.member_id}` as any)} last={i === arr.length - 1} />
              )) : <EmptyState compact icon="people-outline" title="No students in this shift yet" />}
            </SectionCard>

            <View style={styles.actions}>
              <ActionButton label="Edit shift" icon="create-outline" variant="secondary" style={{ flex: 1 }}
                onPress={() => router.push(`/librarian/shift-edit?id=${s.id}` as any)} />
              <ActionButton label={s.is_active ? 'Deactivate' : 'Activate'} icon={s.is_active ? 'pause-outline' : 'play-outline'}
                variant={s.is_active ? 'danger' : 'primary'} style={{ flex: 1 }} loading={toggle.isPending}
                onPress={() => toggle.mutate(!s.is_active, {
                  onSuccess: () => toast({ type: 'success', message: s.is_active ? 'Shift deactivated' : 'Shift activated' }),
                  onError: (e) => toast({ type: 'error', message: errorMessage(e) }),
                })} />
            </View>
          </>
        )}
      </QueryState>
    </Page>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  days: { flex: 1, fontSize: 12.5, color: UI.textMuted, fontWeight: '600' },
  occHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 10 },
  occPct: { fontSize: 26, fontWeight: '800', color: UI.text },
  occSub: { fontSize: 13, color: UI.textMuted },
  actions: { flexDirection: 'row', gap: 12, marginTop: 22 },
});
