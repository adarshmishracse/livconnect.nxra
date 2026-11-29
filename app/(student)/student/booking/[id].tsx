import React from 'react';
import { View, Text, StyleSheet, Alert, Platform } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone } from '../../../../src/constants/colors';
import { useBooking, useCancelBooking } from '../../../../src/hooks/useStudent';
import { Button } from '../../../../src/components/ui/Button';
import {
  StudentScreen, WhiteCard, StatusPill, SectionTitle, InfoLine, LoadingBlock, ErrorBlock,
  fmtDate, fmtDateTime, fmtMoney, fmtTime, titleCase,
} from '../../../../src/components/student/ui';

export default function BookingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { data: b, isLoading, isError, refetch } = useBooking(id);
  const cancel = useCancelBooking();

  const confirmCancel = () => {
    const go = () => cancel.mutate(id!, { onSuccess: () => refetch() });
    if (Platform.OS === 'web') { if (globalThis.confirm?.('Cancel this booking request?')) go(); return; }
    Alert.alert('Cancel request?', 'The librarian will no longer see this request.', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Cancel request', style: 'destructive', onPress: go },
    ]);
  };

  if (isLoading) return <StudentScreen title="Booking request"><LoadingBlock /></StudentScreen>;
  if (isError || !b) return <StudentScreen title="Booking request"><ErrorBlock onRetry={refetch} /></StudentScreen>;

  const approved = b.status === 'approved';
  const rejected = b.status === 'rejected';
  const banner = approved
    ? { icon: 'checkmark-circle' as const, tone: Tone.success, text: 'Approved — your seat is allocated.' }
    : rejected
      ? { icon: 'close-circle' as const, tone: Tone.error, text: 'Rejected by the librarian.' }
      : b.status === 'pending'
        ? { icon: 'hourglass' as const, tone: Tone.warning, text: 'Waiting for the librarian to review.' }
        : { icon: 'information-circle' as const, tone: Tone.neutral, text: `This request is ${b.status}.` };

  return (
    <StudentScreen
      title="Booking request"
      footer={b.status === 'pending' ? <Button label="Cancel request" variant="outline" icon="close" loading={cancel.isPending} onPress={confirmCancel} fullWidth /> : undefined}
    >
      <View style={[s.banner, { backgroundColor: banner.tone.bg }]}>
        <Ionicons name={banner.icon} size={22} color={banner.tone.fg} />
        <Text style={[s.bannerText, { color: banner.tone.fg }]}>{banner.text}</Text>
      </View>

      <WhiteCard>
        <View style={s.head}>
          <View>
            <Text style={s.reqNo}>{b.request_no ?? 'Request'}</Text>
            <Text style={s.lib}>{b.library_name}</Text>
          </View>
          <StatusPill status={b.status} />
        </View>
        <InfoLine icon="layers-outline" label="Floor" value={b.floor_name} />
        <InfoLine icon="grid-outline" label="Requested seat" value={b.seat_number} />
        <InfoLine icon="time-outline" label="Shift" value={b.shift_name ? `${b.shift_name}${b.shift_start ? ` · ${fmtTime(b.shift_start)} – ${fmtTime(b.shift_end)}` : ''}` : '—'} />
        <InfoLine icon="calendar-outline" label="Duration" value={b.plan_name ? `${b.plan_name} (${b.duration_days} days)` : b.duration_days ? `${b.duration_days} days` : '—'} />
        <InfoLine icon="pricetag-outline" label="Price" value={fmtMoney(b.price)} />
        <InfoLine icon="send-outline" label="Submitted" value={fmtDateTime(b.created_at)} last={!b.remarks} />
        {b.remarks ? <InfoLine icon="chatbox-outline" label="Your remarks" value={b.remarks} last /> : null}
      </WhiteCard>

      {(b.decided_at || b.decision_reason) && (
        <>
          <SectionTitle title="Librarian response" />
          <WhiteCard>
            {b.decided_at ? <InfoLine label="Decided on" value={fmtDate(b.decided_at)} /> : null}
            <Text style={s.reason}>{b.decision_reason ?? (approved ? 'Approved.' : '—')}</Text>
          </WhiteCard>
        </>
      )}

      {approved && (
        <>
          <SectionTitle title="Your allocation" />
          <WhiteCard>
            <InfoLine label="Seat" value={b.approved_seat_number ?? b.seat_number} />
            <InfoLine label="Shift" value={b.shift_name} />
            <InfoLine label="Agreed fee" value={fmtMoney(b.approved_price ?? b.price)} last />
          </WhiteCard>
          {b.payment && (
            <>
              <SectionTitle title="Payment" />
              <WhiteCard>
                <InfoLine label="Total fee" value={fmtMoney(b.payment.total)} />
                <InfoLine label="Paid" value={fmtMoney(b.payment.paid)} />
                <InfoLine label="Remaining" value={fmtMoney(b.payment.remaining)} />
                <InfoLine label="Status" value={<StatusPill status={b.payment.status ?? 'pending'} />} last />
              </WhiteCard>
            </>
          )}
          <Text style={s.offline}>Fees are paid at the library. Show your request ID to the librarian.</Text>
          <Button label="View membership" variant="secondary" onPress={() => router.push('/student/membership' as any)} fullWidth style={{ marginTop: 12 }} />
        </>
      )}
      {b.kind === 'renewal' && <Text style={s.offline}>{titleCase(b.kind)} request</Text>}
    </StudentScreen>
  );
}

const s = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 14, marginBottom: 14 },
  bannerText: { flex: 1, fontSize: 14, fontWeight: '700' },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 },
  reqNo: { fontSize: 12, fontWeight: '800', color: UI.textMuted },
  lib: { fontSize: 17, fontWeight: '800', color: UI.text, marginTop: 3 },
  reason: { fontSize: 14, color: UI.textBody, lineHeight: 20, marginTop: 6 },
  offline: { fontSize: 12.5, color: UI.textMuted, textAlign: 'center', marginTop: 14 },
});
