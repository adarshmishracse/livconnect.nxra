import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone } from '../../../src/constants/colors';
import { useBookings, useLibrary, useMemberships, useQuote, useRequestRenewal } from '../../../src/hooks/useStudent';
import { Button } from '../../../src/components/ui/Button';
import {
  StudentScreen, WhiteCard, StatusPill, SectionTitle, InfoLine, EmptyBlock, LoadingBlock, ErrorBlock, Pill,
  fmtDate, fmtMoney, fmtTime, titleCase,
} from '../../../src/components/student/ui';

export default function MembershipScreen() {
  const router = useRouter();
  const { data, isLoading, isError, refetch, isRefetching } = useMemberships();
  const bookings = useBookings();
  const cur = data?.current ?? null;
  const lib = useLibrary(cur?.library_id);
  const plans = useMemo(() => [...(lib.data?.plans ?? [])].sort((a, b) => a.duration_days - b.duration_days), [lib.data]);
  const [planId, setPlanId] = useState<string>();
  const [showRenew, setShowRenew] = useState(false);
  const quote = useQuote(cur?.seat_id ?? undefined, cur?.shift_id ?? undefined, planId, true);
  const renew = useRequestRenewal();
  const [msg, setMsg] = useState<string | null>(null);

  const renewal = cur?.renewal_request
    ?? (bookings.data ?? []).find((b) => b.kind === 'renewal' && (b.membership_id === cur?.id || !b.membership_id) && ['pending', 'approved', 'rejected'].includes(b.status));

  const submitRenewal = () => {
    if (!cur || !planId) return;
    setMsg(null);
    renew.mutate({ membershipId: cur.id, planId }, {
      onSuccess: (r: any) => {
        setShowRenew(false); setPlanId(undefined);
        setMsg(`Renewal request sent to the librarian${r?.renewal_price != null ? ` · ${fmtMoney(r.renewal_price)}` : ''}.`);
        refetch(); bookings.refetch();
      },
      onError: (e: any) => setMsg(e?.message ?? 'Could not send the renewal request.'),
    });
  };

  if (isLoading) return <StudentScreen title="My membership"><LoadingBlock /></StudentScreen>;
  if (isError) return <StudentScreen title="My membership"><ErrorBlock onRetry={refetch} /></StudentScreen>;

  const days = cur?.days_remaining ?? null;
  const expiry = cur?.expiry_date ?? cur?.end_date;

  return (
    <StudentScreen title="My membership" refreshing={isRefetching} onRefresh={() => { refetch(); bookings.refetch(); }}>
      {!cur ? (
        <EmptyBlock icon="card-outline" title="No active membership" text="Book a seat at a library to start a membership."
          action="Explore libraries" onAction={() => router.push('/student/explore' as any)} />
      ) : (
        <>
          <LinearGradient colors={[Product.headerFrom, Product.headerTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.card}>
            <View style={s.bubble} />
            <View style={s.cardTop}>
              <Text style={s.cardLib} numberOfLines={1}>{cur.library_name}</Text>
              <View style={s.statusChip}><Text style={s.statusChipText}>{titleCase(cur.status)}</Text></View>
            </View>
            <Text style={s.memNo}>{cur.membership_no ?? 'Membership'}</Text>
            <View style={s.cardGrid}>
              <CardStat label="Seat" value={cur.seat_number ?? '—'} big />
              <CardStat label="Floor" value={cur.floor_name ?? '—'} />
              <CardStat label="Shift" value={cur.shift_name ?? '—'} sub={cur.shift_start ? `${fmtTime(cur.shift_start)} – ${fmtTime(cur.shift_end)}` : undefined} />
            </View>
            <View style={s.cardFoot}>
              <Text style={s.cardDates}>{fmtDate(cur.start_date)} → {fmtDate(expiry)}</Text>
              {days != null && <View style={s.daysChip}><Text style={s.daysText}>{days} day{days === 1 ? '' : 's'} left</Text></View>}
            </View>
          </LinearGradient>

          <SectionTitle title="Payment" />
          <WhiteCard>
            <InfoLine icon="pricetag-outline" label="Total fee" value={fmtMoney(cur.total_fee)} />
            <InfoLine icon="checkmark-done-outline" label="Amount paid" value={fmtMoney(cur.amount_paid)} />
            <InfoLine icon="hourglass-outline" label="Remaining" value={fmtMoney(cur.remaining)} />
            <InfoLine icon="wallet-outline" label="Status" value={<StatusPill status={cur.payment_status ?? 'pending'} />} last />
          </WhiteCard>
          <View style={s.offline}>
            <Ionicons name="storefront-outline" size={16} color={Product.blue} />
            <Text style={s.offlineText}>Pay at the library — there is no online payment. Your librarian records it and you get a receipt.</Text>
          </View>

          <SectionTitle title="Renewal" />
          {renewal ? (
            <WhiteCard style={{ marginBottom: 10 }} onPress={() => router.push(`/student/booking/${renewal.id}` as any)}>
              <View style={s.renewRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.renewTitle}>{renewal.request_no ?? 'Renewal request'}</Text>
                  <Text style={s.renewSub}>{renewal.plan_name ?? `${renewal.duration_days ?? ''} days`} · {fmtMoney(renewal.price)}</Text>
                  {renewal.decision_reason ? <Text style={s.renewSub}>{renewal.decision_reason}</Text> : null}
                </View>
                <StatusPill status={renewal.status} />
              </View>
            </WhiteCard>
          ) : null}

          {!showRenew ? (
            <Button label="Request renewal" icon="refresh" variant="secondary" onPress={() => setShowRenew(true)} fullWidth
              disabled={renewal?.status === 'pending'} />
          ) : (
            <WhiteCard>
              <Text style={s.renewTitle}>Choose a duration</Text>
              <View style={s.planWrap}>
                {lib.isLoading ? <Text style={s.renewSub}>Loading plans…</Text> : plans.map((p) => (
                  <Pill key={p.id} label={`${p.name} · ${p.duration_days}d`} active={planId === p.id} onPress={() => setPlanId(p.id)} />
                ))}
              </View>
              {planId && (
                <View style={s.quote}>
                  <Text style={s.quoteLabel}>Renewal price</Text>
                  {cur.seat_id ? (
                    <Text style={s.quoteValue}>{quote.isLoading ? '…' : quote.data ? fmtMoney(quote.data.price) : '—'}</Text>
                  ) : (
                    <Text style={s.quoteHint}>Shown once you send the request</Text>
                  )}
                </View>
              )}
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <Button label="Cancel" variant="outline" onPress={() => { setShowRenew(false); setPlanId(undefined); }} style={{ flex: 1 }} />
                <Button label="Send request" icon="send" disabled={!planId} loading={renew.isPending} onPress={submitRenewal} style={{ flex: 2 }} />
              </View>
            </WhiteCard>
          )}
          {msg ? <Text style={[s.msg, { color: renew.isError ? UI.danger : Tone.success.fg }]}>{msg}</Text> : null}
        </>
      )}

      <SectionTitle title="Membership history" />
      {(data?.history ?? []).length === 0 ? (
        <WhiteCard><Text style={s.none}>No previous memberships.</Text></WhiteCard>
      ) : (data?.history ?? []).map((h) => (
        <WhiteCard key={h.id} style={s.histCard}>
          <View style={{ flex: 1 }}>
            <Text style={s.histTitle}>{h.library_name ?? 'Library'}</Text>
            <Text style={s.histSub}>{h.membership_no ?? ''}{h.membership_no ? ' · ' : ''}{h.duration_days ? `${h.duration_days} days` : h.plan_name ?? ''}</Text>
            <Text style={s.histSub}>{fmtDate(h.start_date)} → {fmtDate(h.expiry_date ?? h.end_date)}</Text>
          </View>
          <StatusPill status={h.status} />
        </WhiteCard>
      ))}
    </StudentScreen>
  );
}

function CardStat({ label, value, sub, big }: { label: string; value: string; sub?: string; big?: boolean }) {
  return (
    <View style={{ flex: big ? 1.1 : 1 }}>
      <Text style={s.statLabel}>{label}</Text>
      <Text style={[s.statValue, big && { fontSize: 26 }]} numberOfLines={2}>{value}</Text>
      {sub ? <Text style={s.statSub} numberOfLines={2}>{sub}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 22, padding: 18, overflow: 'hidden' },
  bubble: { position: 'absolute', width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.08)', top: -80, right: -60 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  cardLib: { flex: 1, color: '#fff', fontSize: 17, fontWeight: '800' },
  statusChip: { backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  statusChipText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  memNo: { color: '#BFDBFE', fontSize: 12, fontWeight: '700', marginTop: 4 },
  cardGrid: { flexDirection: 'row', gap: 12, marginTop: 18 },
  statLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 11.5, fontWeight: '600' },
  statValue: { color: '#fff', fontSize: 16, fontWeight: '800', marginTop: 3 },
  statSub: { color: '#BFDBFE', fontSize: 11, marginTop: 2 },
  cardFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.18)' },
  cardDates: { color: '#fff', fontSize: 13, fontWeight: '600' },
  daysChip: { backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  daysText: { color: Product.blue, fontSize: 12, fontWeight: '800' },
  offline: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: UI.tint, borderRadius: 12, padding: 12, marginTop: 10 },
  offlineText: { flex: 1, fontSize: 12.5, color: UI.textBody, lineHeight: 18 },
  renewRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  renewTitle: { fontSize: 15, fontWeight: '800', color: UI.text },
  renewSub: { fontSize: 12.5, color: UI.textMuted, marginTop: 3 },
  planWrap: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 },
  quote: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#EEF2F7' },
  quoteLabel: { fontSize: 14, fontWeight: '600', color: UI.textBody },
  quoteValue: { fontSize: 20, fontWeight: '800', color: Product.blue },
  quoteHint: { fontSize: 12.5, color: UI.textMuted, fontWeight: '600' },
  msg: { fontSize: 13, fontWeight: '700', marginTop: 10, textAlign: 'center' },
  none: { fontSize: 13, color: UI.textMuted, textAlign: 'center', paddingVertical: 6 },
  histCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  histTitle: { fontSize: 15, fontWeight: '700', color: UI.text },
  histSub: { fontSize: 12.5, color: UI.textMuted, marginTop: 3 },
});
