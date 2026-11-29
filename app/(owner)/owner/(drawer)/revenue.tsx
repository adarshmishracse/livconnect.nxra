import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { UI, Tone } from '../../../../src/constants/colors';
import { useLibraries, useRevenueChart, useRevenuePayments, useRevenueSummary } from '../../../../src/hooks/useOwner';
import { fmtDate, inr, isoDate } from '../../../../src/components/owner/kit';
import {
  Page, Card, Kpi, KpiGrid, SectionTitle, ChipScroll, BarChart, RankBars, ListCard, ListItem, QueryState, Empty, Search, labelFor,
} from '../../../../src/components/owner/ui';

type Range = 'today' | '7d' | 'month' | 'year';
const range = (r: Range) => {
  const now = new Date(); const f = new Date(now);
  if (r === '7d') f.setDate(f.getDate() - 6);
  if (r === 'month') f.setDate(1);
  if (r === 'year') { f.setMonth(0); f.setDate(1); }
  return { from: isoDate(f), to: isoDate(now) };
};
const GROUPS = [
  { label: 'Daily', value: 'daily' }, { label: 'Monthly', value: 'monthly' }, { label: 'Library', value: 'library' }, { label: 'Seat', value: 'seat' },
  { label: 'Shift', value: 'shift' }, { label: 'Plan', value: 'plan' }, { label: 'Method', value: 'method' },
] as const;
type Group = typeof GROUPS[number]['value'];

export default function RevenueScreen() {
  const libs = useLibraries();
  const [r, setR] = useState<Range>('month');
  const [libraryId, setLibraryId] = useState('');
  const [group, setGroup] = useState<Group>('daily');
  const [method, setMethod] = useState('');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => { const t = setTimeout(() => setDebounced(search.trim()), 350); return () => clearTimeout(t); }, [search]);
  const dates = useMemo(() => range(r), [r]);
  const base = { ...dates, library_id: libraryId };
  const sum = useRevenueSummary({ library_id: libraryId });
  const chart = useRevenueChart({ ...base, group });
  const pay = useRevenuePayments({ ...base, payment_method: method, search: debounced });
  const s0 = sum.data ?? {};
  const confirmed = s0.confirmed_fees ?? 0;
  const collected = s0.collected ?? 0;

  return (
    <Page refreshing={sum.isRefetching} onRefresh={() => { sum.refetch(); chart.refetch(); pay.refetch(); }}>
      {(libs.data?.length ?? 0) > 1 && (
        <ChipScroll style={{ marginBottom: 12 }} value={libraryId} onChange={setLibraryId}
          options={[{ label: 'All libraries', value: '' }, ...(libs.data ?? []).map(l => ({ label: l.name, value: l.id }))]} />
      )}
      <QueryState query={sum} skeleton={4}>
        <KpiGrid>
          <Kpi label="Today's collection" value={inr(s0.today, true)} icon="today-outline" tone="success" />
          <Kpi label="This week" value={inr(s0.week, true)} icon="calendar-outline" tone="success" />
          <Kpi label="This month" value={inr(s0.month, true)} icon="trending-up-outline" tone="info" />
          <Kpi label="This year" value={inr(s0.year, true)} icon="stats-chart-outline" tone="info" />
          <Kpi label="Outstanding fees" value={inr(s0.outstanding, true)} icon="hourglass-outline" tone="error" />
          <Kpi label="Partial payments" value={inr(s0.partial_amount, true)} hint={`${s0.partial_count ?? 0} students`} icon="pie-chart-outline" tone="warning" />
          <Kpi label="Refunded" value={inr(s0.refunded ?? s0.refunds, true)} icon="return-down-back-outline" tone="neutral" />
          <Kpi label="Collected (all time)" value={inr(s0.collected, true)} icon="wallet-outline" tone="purple" />
        </KpiGrid>

        <SectionTitle title="Where the money stands" />
        <Card>
          <Split label="Confirmed membership fees" value={confirmed} tone="info" />
          <Split label="Actually collected" value={collected} tone="success" base={confirmed} />
          <Split label="Outstanding" value={s0.outstanding ?? 0} tone="error" base={confirmed} />
          <Split label="Refunds" value={s0.refunds ?? s0.refunded ?? 0} tone="neutral" base={confirmed} last />
          <Text style={st.note}>Only payments recorded by a librarian count as collected.</Text>
        </Card>
      </QueryState>

      <SectionTitle title="Collections" />
      <ChipScroll value={r} onChange={setR} options={[{ label: 'Today', value: 'today' }, { label: 'Last 7 days', value: '7d' }, { label: 'This month', value: 'month' }, { label: 'This year', value: 'year' }]} />
      <Card style={{ marginTop: 12 }}>
        <ChipScroll value={group} onChange={setGroup} options={[...GROUPS]} style={{ marginBottom: 16 }} />
        {chart.isLoading ? <Text style={st.muted}>Loading…</Text> :
          group === 'daily' || group === 'monthly' ? <BarChart data={chart.data ?? []} /> :
          <RankBars data={(chart.data ?? []).map(p => ({ ...p, label: group === 'method' ? labelFor(p.label) : p.label }))} />}
      </Card>

      <SectionTitle title="Payments" />
      <Search value={search} onChange={setSearch} placeholder="Search student or receipt" />
      <ChipScroll style={{ marginTop: 10 }} value={method} onChange={setMethod} options={[
        { label: 'All methods', value: '' }, { label: 'Cash', value: 'cash' }, { label: 'UPI', value: 'upi' }, { label: 'Bank transfer', value: 'bank_transfer' }, { label: 'Card', value: 'card' }, { label: 'Other', value: 'other' },
      ]} />
      <View style={{ marginTop: 12 }}>
        <QueryState query={pay}>
          {pay.data?.length ? (
            <ListCard>
              {pay.data.slice(0, 100).map((p, i, arr) => {
                const refund = p.transaction_type === 'refund';
                return (
                  <ListItem key={p.id} icon={refund ? 'return-down-back-outline' : 'cash-outline'} tone={refund ? 'neutral' : 'success'}
                    title={p.student_name ?? 'Student'} meta={[p.receipt_number, fmtDate(p.payment_date, true), labelFor(p.payment_method)].filter(Boolean).join(' · ')}
                    meta2={[p.library_name, p.membership, p.recorded_by && `by ${p.recorded_by}`].filter(Boolean).join(' · ')}
                    right={`${refund ? '−' : ''}${inr(p.amount)}`} last={i === arr.length - 1} />
                );
              })}
            </ListCard>
          ) : <Empty icon="cash-outline" title="No payments in this period" text="Payments recorded by librarians appear here." />}
        </QueryState>
      </View>
    </Page>
  );
}

function Split({ label, value, tone, base, last }: { label: string; value: number; tone: keyof typeof Tone; base?: number; last?: boolean }) {
  const pct = base ? Math.min(100, (value / base) * 100) : 100;
  return (
    <View style={[st.split, !last && st.splitBorder]}>
      <View style={st.splitHead}>
        <Text style={st.splitLabel}>{label}</Text>
        <Text style={[st.splitValue, { color: Tone[tone].fg }]}>{inr(value)}</Text>
      </View>
      <View style={st.track}><View style={[st.fill, { width: `${Math.max(2, pct)}%`, backgroundColor: Tone[tone].fg }]} /></View>
    </View>
  );
}

const st = StyleSheet.create({
  split: { paddingVertical: 12 },
  splitBorder: { borderBottomWidth: 1, borderBottomColor: '#EEF2F7' },
  splitHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  splitLabel: { fontSize: 13, fontWeight: '600', color: UI.textBody },
  splitValue: { fontSize: 15, fontWeight: '800' },
  track: { height: 6, borderRadius: 3, backgroundColor: '#EEF2F7', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3, opacity: 0.85 },
  note: { fontSize: 12, color: UI.textMuted, marginTop: 10 },
  muted: { fontSize: 13, color: UI.textMuted, textAlign: 'center', paddingVertical: 20 },
});
