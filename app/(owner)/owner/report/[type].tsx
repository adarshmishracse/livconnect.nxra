import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { UI } from '../../../../src/constants/colors';
import { useLibraries, useReport } from '../../../../src/hooks/useOwner';
import { inr, isoDate } from '../../../../src/components/owner/kit';
import {
  Page, ScreenHeader, Card, ChipScroll, SectionTitle, BarChart, QueryState, Empty, ExportButtons,
} from '../../../../src/components/owner/ui';
import { Input } from '../../../../src/components/ui/Input';
import { REPORTS } from '../../../../src/components/owner/reports';

type Range = '7d' | 'month' | 'last_month' | 'year' | 'custom';
const MONEY = /amount|collect|fee|paid|due|revenue|expense|price|refund|outstanding|balance|^net$|earning/i;

function rangeOf(r: Range, custom: { from: string; to: string }) {
  const now = new Date();
  if (r === 'custom') return custom;
  if (r === '7d') { const f = new Date(now); f.setDate(f.getDate() - 6); return { from: isoDate(f), to: isoDate(now) }; }
  if (r === 'last_month') return { from: isoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: isoDate(new Date(now.getFullYear(), now.getMonth(), 0)) };
  if (r === 'year') return { from: isoDate(new Date(now.getFullYear(), 0, 1)), to: isoDate(now) };
  return { from: isoDate(new Date(now.getFullYear(), now.getMonth(), 1)), to: isoDate(now) };
}
const fmt = (key: string, v: any) => {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'number' && MONEY.test(key)) return inr(v);
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return new Date(v.length === 10 ? `${v}T00:00:00` : v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  return String(v);
};

export default function ReportScreen() {
  const { type } = useLocalSearchParams<{ type: string }>();
  const meta = REPORTS.find(r => r.type === type);
  const libs = useLibraries();
  const [r, setR] = useState<Range>('month');
  const [custom, setCustom] = useState({ from: isoDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1)), to: isoDate(new Date()) });
  const [libraryId, setLibraryId] = useState('');
  const dates = useMemo(() => rangeOf(r, custom), [r, custom]);
  const validCustom = /^\d{4}-\d{2}-\d{2}$/.test(dates.from) && /^\d{4}-\d{2}-\d{2}$/.test(dates.to);
  const params = { ...dates, library_id: libraryId };
  const q = useReport(validCustom ? type! : '', params);
  const data = q.data;
  const cols = data?.columns ?? [];
  const [primary, ...rest] = cols;
  const valueCol = [...cols].reverse().find(c => typeof data?.rows?.[0]?.[c.key] === 'number');

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title={meta?.title ?? 'Report'} />
      <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
        <ChipScroll value={r} onChange={setR} options={[
          { label: 'Last 7 days', value: '7d' }, { label: 'This month', value: 'month' }, { label: 'Last month', value: 'last_month' },
          { label: 'This year', value: 'year' }, { label: 'Custom', value: 'custom' },
        ]} />
        {r === 'custom' && (
          <View style={s.two}>
            <View style={{ flex: 1 }}><Input label="From" value={custom.from} onChangeText={v => setCustom(c => ({ ...c, from: v }))} placeholder="YYYY-MM-DD" maxLength={10} /></View>
            <View style={{ flex: 1 }}><Input label="To" value={custom.to} onChangeText={v => setCustom(c => ({ ...c, to: v }))} placeholder="YYYY-MM-DD" maxLength={10} /></View>
          </View>
        )}
        {(libs.data?.length ?? 0) > 1 && (
          <ChipScroll style={{ marginTop: 8 }} value={libraryId} onChange={setLibraryId}
            options={[{ label: 'All libraries', value: '' }, ...(libs.data ?? []).map(l => ({ label: l.name, value: l.id }))]} />
        )}
        <View style={{ marginTop: 14 }}><ExportButtons path={`/owner/reports/${type}`} params={params} filename={`${type}-${dates.from}-to-${dates.to}`} /></View>

        <QueryState query={q} skeleton={6}>
          {data && (
            <>
              {!!data.totals && Object.keys(data.totals).length > 0 && (
                <View style={s.totals}>
                  {Object.entries(data.totals).slice(0, 4).map(([k, v], i, arr) => (
                    <Card key={k} style={[s.total, arr.length % 2 === 1 && i === arr.length - 1 ? { width: '100%' } : {}]}>
                      <Text style={s.totalValue} numberOfLines={1} adjustsFontSizeToFit>{fmt(k, v)}</Text>
                      <Text style={s.totalLabel} numberOfLines={1}>{cols.find(c => c.key === k)?.label ?? k.replace(/_/g, ' ')}</Text>
                    </Card>
                  ))}
                </View>
              )}
              {!!data.chart?.length && (
                <Card style={{ marginTop: 14 }}><BarChart data={data.chart} money={!!valueCol && MONEY.test(valueCol.key)} /></Card>
              )}
              <SectionTitle title={`${data.rows.length} record${data.rows.length === 1 ? '' : 's'}`} />
              {data.rows.length && primary ? (
                <View style={{ gap: 10 }}>
                  {data.rows.slice(0, 200).map((row, i) => (
                    <Card key={i} style={{ padding: 14 }}>
                      <View style={s.rowHead}>
                        <Text style={s.rowTitle} numberOfLines={1}>{fmt(primary.key, row[primary.key])}</Text>
                        {valueCol && valueCol.key !== primary.key && <Text style={s.rowValue}>{fmt(valueCol.key, row[valueCol.key])}</Text>}
                      </View>
                      <View style={s.fields}>
                        {rest.filter(c => c.key !== valueCol?.key).map(c => (
                          <View key={c.key} style={s.field}>
                            <Text style={s.fieldLabel} numberOfLines={1}>{c.label}</Text>
                            <Text style={s.fieldValue} numberOfLines={2}>{fmt(c.key, row[c.key])}</Text>
                          </View>
                        ))}
                      </View>
                    </Card>
                  ))}
                </View>
              ) : <Empty icon="document-text-outline" title="No records for these filters" text="Try a wider date range or another library." />}
            </>
          )}
        </QueryState>
      </Page>
    </View>
  );
}

const s = StyleSheet.create({
  two: { flexDirection: 'row', gap: 12, marginTop: 12 },
  totals: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12, marginTop: 16 },
  total: { width: '48.4%', padding: 14 },
  totalValue: { fontSize: 19, fontWeight: '800', color: UI.text },
  totalLabel: { fontSize: 12, color: UI.textMuted, fontWeight: '600', marginTop: 2, textTransform: 'capitalize' },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  rowTitle: { flex: 1, fontSize: 15, fontWeight: '800', color: UI.text },
  rowValue: { fontSize: 15, fontWeight: '800', color: UI.text },
  fields: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, rowGap: 8 },
  field: { width: '50%', paddingRight: 8 },
  fieldLabel: { fontSize: 11, color: UI.textMuted, fontWeight: '600' },
  fieldValue: { fontSize: 13, color: UI.textBody, fontWeight: '600', marginTop: 1 },
});
