import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../../src/constants/colors';
import { useComplaints } from '../../../src/hooks/useStudent';
import { categoryIcon, categoryLabel } from '../../../src/components/student/complaintMeta';
import { Button } from '../../../src/components/ui/Button';
import {
  StudentScreen, WhiteCard, StatusPill, Pill, PillRow, EmptyBlock, LoadingBlock, ErrorBlock, fmtDate,
} from '../../../src/components/student/ui';

const FILTERS = ['all', 'open', 'in_progress', 'resolved', 'escalated'];

export default function MyComplaintsScreen() {
  const router = useRouter();
  const { data, isLoading, isError, refetch, isRefetching } = useComplaints();
  const [filter, setFilter] = useState('all');
  const list = (data ?? []).filter((c) => filter === 'all' || c.status === filter);

  return (
    <StudentScreen
      title="My complaints"
      refreshing={isRefetching}
      onRefresh={refetch}
      footer={<Button label="New complaint" icon="add" onPress={() => router.push('/student/complaint-new' as any)} fullWidth />}
    >
      <PillRow>
        {FILTERS.map((f) => (
          <Pill key={f} label={f === 'all' ? 'All' : f === 'in_progress' ? 'In progress' : f[0].toUpperCase() + f.slice(1)} active={filter === f} onPress={() => setFilter(f)} />
        ))}
      </PillRow>

      {isLoading ? <LoadingBlock /> : isError ? <ErrorBlock onRetry={refetch} /> : list.length === 0 ? (
        <EmptyBlock icon="chatbox-ellipses-outline" title={filter === 'all' ? 'No complaints' : 'Nothing here'}
          text="Something not working at the library? Let your librarian know." />
      ) : list.map((c) => (
        <WhiteCard key={c.id} style={s.card} onPress={() => router.push(`/student/complaint/${c.id}` as any)}>
          <View style={s.row}>
            <View style={s.icon}><Ionicons name={categoryIcon(c.category)} size={18} color={Product.blue} /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.ticket}>{c.ticket_no ?? 'Ticket'} · {categoryLabel(c.category)}</Text>
              <Text style={s.title} numberOfLines={2}>{c.title ?? c.description}</Text>
            </View>
            <StatusPill status={c.status} />
          </View>
          {c.latest_response ? (
            <View style={s.response}>
              <Ionicons name="return-down-forward" size={14} color={UI.textMuted} />
              <Text style={s.responseText} numberOfLines={2}>{c.latest_response}</Text>
            </View>
          ) : null}
          <Text style={s.date}>{fmtDate(c.created_at)}</Text>
        </WhiteCard>
      ))}
    </StudentScreen>
  );
}

const s = StyleSheet.create({
  card: { marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center' },
  ticket: { fontSize: 11.5, fontWeight: '700', color: UI.textMuted },
  title: { fontSize: 15, fontWeight: '700', color: UI.text, marginTop: 2 },
  response: { flexDirection: 'row', gap: 6, marginTop: 10, backgroundColor: '#F8FAFF', borderRadius: 10, padding: 10 },
  responseText: { flex: 1, fontSize: 12.5, color: UI.textBody, lineHeight: 18 },
  date: { fontSize: 11.5, color: UI.textFaint, marginTop: 8 },
});
void TouchableOpacity;
