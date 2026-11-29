import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Page, ActionButton, EmptyState, QueryState, StatusPill, PressScale, ProgressBar, fmtTime, commonStyles,
} from '../../../../src/components/common';
import { Product, UI } from '../../../../src/constants/colors';
import { useShifts } from '../../../../src/hooks/useLibrarian';
import { LibrarySwitcher, shortDay, toDays, WEEKDAYS } from '../../../../src/components/librarian/kit';

export default function ShiftsScreen() {
  const router = useRouter();
  const q = useShifts();
  const shifts = q.data ?? [];

  return (
    <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
      <LibrarySwitcher />
      <ActionButton label="Create shift" icon="add" onPress={() => router.push('/librarian/shift-edit' as any)} />
      <View style={{ height: 16 }} />
      <QueryState query={q} skeletonRows={4}>
        {shifts.length ? shifts.map((s: any) => {
          const cap = s.total_seat_capacity ?? s.capacity ?? 0;
          const pct = cap > 0 ? Math.round((s.assigned_students / cap) * 100) : 0;
          const days = toDays(s.working_days);
          return (
            <PressScale key={s.id} onPress={() => router.push(`/librarian/shift/${s.id}` as any)} style={[commonStyles.card, styles.card]}>
              <View style={styles.head}>
                <View style={styles.icon}><Ionicons name="time-outline" size={20} color={Product.blue} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{s.name}</Text>
                  <Text style={styles.time}>{fmtTime(s.start_time)} – {fmtTime(s.end_time)}{s.is_overnight ? ' · overnight' : ''}</Text>
                </View>
                <StatusPill status={s.status} />
              </View>
              <View style={styles.days}>
                {WEEKDAYS.map((d) => (
                  <Text key={d} style={[styles.day, days.includes(d) && styles.dayOn]}>{shortDay(d)[0]}</Text>
                ))}
                <View style={{ flex: 1 }} />
                {!s.booking_open && <Text style={styles.closed}>Booking closed</Text>}
              </View>
              <ProgressBar pct={pct} />
              <Text style={styles.meta}>{s.assigned_students} students · capacity {cap}</Text>
            </PressScale>
          );
        }) : (
          <EmptyState icon="time-outline" title="No shifts yet" message="Create your library's operating shifts, e.g. Morning 6–10 AM."
            actionLabel="Create shift" onAction={() => router.push('/librarian/shift-edit' as any)} />
        )}
      </QueryState>
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, marginBottom: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 42, height: 42, borderRadius: 13, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center' },
  name: { fontSize: 16, fontWeight: '800', color: UI.text },
  time: { fontSize: 13, color: UI.textMuted, marginTop: 2 },
  days: { flexDirection: 'row', alignItems: 'center', gap: 5, marginVertical: 12 },
  day: { width: 24, height: 24, borderRadius: 12, textAlign: 'center', lineHeight: 24, fontSize: 11, fontWeight: '800', color: UI.textFaint, backgroundColor: '#F1F5F9', overflow: 'hidden' },
  dayOn: { color: '#fff', backgroundColor: Product.blueBright },
  closed: { fontSize: 11.5, fontWeight: '700', color: '#B45309' },
  meta: { fontSize: 12, color: UI.textMuted, marginTop: 8 },
});
