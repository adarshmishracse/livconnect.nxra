import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../../src/constants/colors';
import { useBookings } from '../../../src/hooks/useStudent';
import {
  StudentScreen, WhiteCard, StatusPill, Pill, PillRow, EmptyBlock, LoadingBlock, ErrorBlock,
  fmtDate, fmtMoney,
} from '../../../src/components/student/ui';

const FILTERS = ['all', 'pending', 'approved', 'rejected', 'cancelled', 'expired'];

export default function MyBookingsScreen() {
  const router = useRouter();
  const { data, isLoading, isError, refetch, isRefetching } = useBookings();
  const [filter, setFilter] = useState('all');
  const list = (data ?? []).filter((b) => filter === 'all' || b.status === filter);

  return (
    <StudentScreen title="My booking requests" refreshing={isRefetching} onRefresh={refetch}
      right={<TouchableOpacity onPress={() => router.push('/student/book' as any)} hitSlop={8}><Ionicons name="add-circle" size={26} color={Product.blue} /></TouchableOpacity>}>
      <PillRow>
        {FILTERS.map((f) => {
          const n = f === 'all' ? data?.length : data?.filter((b) => b.status === f).length;
          return <Pill key={f} label={`${f[0].toUpperCase()}${f.slice(1)}${n ? ` (${n})` : ''}`} active={filter === f} onPress={() => setFilter(f)} />;
        })}
      </PillRow>

      {isLoading ? <LoadingBlock /> : isError ? <ErrorBlock onRetry={refetch} /> : list.length === 0 ? (
        <EmptyBlock icon="document-text-outline" title={filter === 'all' ? 'No booking requests yet' : `No ${filter} requests`}
          text="Pick a seat and shift at a library to send your first request."
          action="Book a seat" onAction={() => router.push('/student/explore' as any)} />
      ) : list.map((b) => (
        <WhiteCard key={b.id} style={s.card} onPress={() => router.push(`/student/booking/${b.id}` as any)}>
          <View style={s.top}>
            <Text style={s.reqNo}>{b.request_no ?? 'Request'}{b.kind === 'renewal' ? ' · Renewal' : ''}</Text>
            <StatusPill status={b.status} />
          </View>
          <Text style={s.lib} numberOfLines={1}>{b.library_name ?? 'Library'}</Text>
          <View style={s.metaRow}>
            <Meta icon="layers-outline" text={b.floor_name ?? '—'} />
            <Meta icon="grid-outline" text={b.seat_number ? `Seat ${b.seat_number}` : '—'} />
            <Meta icon="time-outline" text={b.shift_name ?? '—'} />
          </View>
          <View style={s.bottom}>
            <Text style={s.date}>Requested {fmtDate(b.created_at)} · {b.duration_days ? `${b.duration_days} days` : b.plan_name ?? ''}</Text>
            <Text style={s.price}>{fmtMoney(b.approved_price ?? b.price)}</Text>
          </View>
        </WhiteCard>
      ))}
    </StudentScreen>
  );
}

function Meta({ icon, text }: { icon: React.ComponentProps<typeof Ionicons>['name']; text: string }) {
  return (
    <View style={s.meta}>
      <Ionicons name={icon} size={13} color={UI.textMuted} />
      <Text style={s.metaText} numberOfLines={1}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: { marginBottom: 12 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reqNo: { fontSize: 12, fontWeight: '800', color: UI.textMuted, letterSpacing: 0.3 },
  lib: { fontSize: 16, fontWeight: '800', color: UI.text, marginTop: 8 },
  metaRow: { flexDirection: 'row', gap: 14, marginTop: 8 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  metaText: { fontSize: 12.5, color: UI.textBody, fontWeight: '600' },
  bottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#EEF2F7' },
  date: { fontSize: 12, color: UI.textMuted, flex: 1 },
  price: { fontSize: 16, fontWeight: '800', color: Product.blue },
});
