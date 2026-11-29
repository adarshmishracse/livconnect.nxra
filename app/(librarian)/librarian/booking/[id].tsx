import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Page, PageHeader, SectionCard, StatusPill, Avatar, QueryState, ActionButton, ConfirmSheet, Note, inr, fmtDate, fmtTime, errorMessage,
} from '../../../../src/components/common';
import { Product, Tone, UI, CardShadow } from '../../../../src/constants/colors';
import { useUIStore } from '../../../../src/store/uiStore';
import { librarianService as svc } from '../../../../src/services/librarian.service';
import { useDetail, useLibMutation } from '../../../../src/hooks/useLibrarian';
import { FreeSeatPicker, InfoLine, SheetScroll, label } from '../../../../src/components/librarian/kit';

export default function BookingDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useUIStore((s) => s.addToast);
  const q = useDetail('booking', id, svc.booking);
  const b = q.data;
  const [sheet, setSheet] = useState<null | 'approve' | 'reject' | 'seat'>(null);
  const [altSeat, setAltSeat] = useState<{ id: string; seat_number: string } | null>(null);
  const freeIds = useMemo(() => (b?.seat_availability?.available_seats ?? []).map((s: any) => s.id), [b]);

  const approve = useLibMutation(() => svc.approveBooking(id!, altSeat ? { seat_id: altSeat.id } : {}));
  const reject = useLibMutation((reason: string) => svc.rejectBooking(id!, reason));
  const fail = (e: unknown) => toast({ type: 'error', message: errorMessage(e) });

  const pending = b?.status === 'pending';
  const requestedFree = !!b?.seat_availability?.requested_seat_available;
  const seatToAssign = altSeat?.seat_number ?? (requestedFree ? b?.requested_seat : null);
  const price = altSeat ? b?.applicable_pricing?.current_price : b?.requested_fee;
  const sp = b?.student_profile;

  return (
    <Page header={<PageHeader title={b?.request_no ?? 'Booking request'} subtitle={b?.kind === 'renewal' ? 'Renewal request' : 'New seat request'} fallbackHref="/librarian/bookings" />}
      refreshing={q.isRefetching} onRefresh={q.refetch}>
      <QueryState query={q}>
        {b && (
          <>
            <View style={styles.student}>
              <Avatar name={b.student_name} url={b.student_photo} size={56} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{b.student_name}</Text>
                <Text style={styles.sub} numberOfLines={1}>{b.student_id ?? sp?.student_code} · {b.student_mobile}</Text>
                {!!b.student_email && <Text style={styles.sub} numberOfLines={1} ellipsizeMode="middle">{b.student_email}</Text>}
              </View>
              <StatusPill status={b.status} />
            </View>

            <SectionCard title="Requested">
              <InfoLine label="Library" value={b.library} />
              <InfoLine label="Floor" value={b.floor} />
              <InfoLine label="Seat" value={b.requested_seat} strong />
              <InfoLine label="Shift" value={b.shift ? `${b.shift} · ${fmtTime(b.shift_start)}–${fmtTime(b.shift_end)}` : null} />
              <InfoLine label="Plan & duration" value={`${b.plan ?? ''} · ${b.duration} days`} />
              <InfoLine label="Period" value={`${fmtDate(b.period?.start_date, true)} – ${fmtDate(b.period?.end_date, true)}`} />
              <InfoLine label="Request date" value={fmtDate(b.request_date, true)} last={!b.remarks} />
              {!!b.remarks && <InfoLine label="Student remarks" value={b.remarks} last />}
            </SectionCard>

            <SectionCard title="Pricing">
              <InfoLine label="Requested fee" value={inr(b.requested_fee)} strong />
              <InfoLine label="Current price for this seat" value={b.applicable_pricing?.current_price != null ? inr(b.applicable_pricing.current_price) : 'Not configured'} last={!b.approved_price} />
              {b.approved_price != null && <InfoLine label="Agreed fee" value={inr(b.approved_price)} strong last />}
            </SectionCard>

            {pending && (
              <SectionCard title="Seat availability">
                <View style={[styles.avail, { backgroundColor: requestedFree ? Tone.success.bg : Tone.error.bg }]}>
                  <Ionicons name={requestedFree ? 'checkmark-circle' : 'close-circle'} size={20} color={requestedFree ? Tone.success.fg : Tone.error.fg} />
                  <Text style={[styles.availText, { color: requestedFree ? Tone.success.fg : Tone.error.fg }]}>
                    {requestedFree ? `Seat ${b.requested_seat} is free for this shift` : `Seat ${b.requested_seat ?? ''} is no longer free — assign another seat`}
                  </Text>
                </View>
                <Text style={styles.freeCount}>{b.seat_availability?.available_seats?.length ?? 0} seats free in {b.shift} for the whole period</Text>
                {altSeat && <Text style={styles.alt}>Will assign seat {altSeat.seat_number} instead</Text>}
                <ActionButton label={altSeat ? 'Change seat' : 'Assign another available seat'} icon="apps-outline" variant="secondary"
                  style={{ marginTop: 12 }} onPress={() => setSheet('seat')} />
              </SectionCard>
            )}

            {b.previous_membership && (
              <SectionCard title="Previous membership">
                <InfoLine label="Membership" value={b.previous_membership.membership_no} />
                <InfoLine label="Period" value={`${fmtDate(b.previous_membership.start_date, true)} – ${fmtDate(b.previous_membership.end_date, true)}`} />
                <InfoLine label="Seat & shift" value={`${b.previous_membership.seat_number ?? '—'} · ${b.previous_membership.shift ?? ''}`} />
                <InfoLine label="Status" value={<StatusPill status={b.previous_membership.status} label={label(b.previous_membership.status)} />} last />
              </SectionCard>
            )}

            {!pending && (b.decision_reason || b.approved_seat) && (
              <SectionCard title="Decision">
                {b.approved_seat && <InfoLine label="Approved seat" value={b.approved_seat} strong />}
                {b.decision_reason && <InfoLine label="Reason" value={b.decision_reason} />}
                <InfoLine label="Decided" value={fmtDate(b.decided_at, true)} last />
              </SectionCard>
            )}

            {pending && (
              <View style={styles.actions}>
                <ActionButton label="Reject" variant="danger" icon="close" style={{ flex: 1 }} onPress={() => setSheet('reject')} />
                <ActionButton label="Approve" icon="checkmark" style={{ flex: 1.4 }} onPress={() => setSheet('approve')}
                  disabled={!seatToAssign} />
              </View>
            )}
            {pending && !seatToAssign && <Note text="Choose an available seat before approving." tone="warning" />}
          </>
        )}
      </QueryState>

      <ConfirmSheet visible={sheet === 'approve'} title="Approve this booking?"
        message={`Seat ${seatToAssign ?? ''} · ${b?.shift ?? ''} · ${b?.duration ?? ''} days\nAgreed fee ${price != null ? inr(price) : '(from owner pricing)'} — saved on the membership and shown as outstanding until paid.`}
        confirmLabel="Approve" icon="checkmark-circle-outline" loading={approve.isPending}
        onConfirm={() => approve.mutate(undefined, {
          onSuccess: (r: any) => {
            toast({ type: 'success', message: `Approved · ${r.membership?.membership_no ?? ''} · ${inr(r.membership?.agreed_fee)} due` });
            setSheet(null);
            router.replace(`/librarian/membership/${r.membership.id}` as any);
          },
          onError: fail,
        })}
        onClose={() => setSheet(null)} />

      <ConfirmSheet visible={sheet === 'reject'} title="Reject this request?" message="The student is notified with your reason."
        confirmLabel="Reject" destructive icon="close-circle-outline" inputLabel="Rejection reason" inputPlaceholder="e.g. Seat not available for this shift" inputRequired
        loading={reject.isPending}
        onConfirm={(reason) => reject.mutate(reason, { onSuccess: () => { toast({ type: 'success', message: 'Request rejected' }); setSheet(null); }, onError: fail })}
        onClose={() => setSheet(null)} />

      <ConfirmSheet visible={sheet === 'seat'} title="Assign another seat" message={`Only seats free in ${b?.shift ?? 'this shift'} for the whole period can be chosen.`}
        confirmLabel="Use this seat" icon="apps-outline"
        onConfirm={() => setSheet(null)} onClose={() => setSheet(null)}>
        <SheetScroll>
          <FreeSeatPicker shiftId={b?.shift_id} value={altSeat?.id} allowedIds={freeIds} onChange={(s) => setAltSeat(s)} />
        </SheetScroll>
      </ConfirmSheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  student: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 20, padding: 16, ...CardShadow },
  name: { fontSize: 17, fontWeight: '800', color: UI.text },
  sub: { fontSize: 12.5, color: UI.textMuted, marginTop: 2 },
  avail: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12 },
  availText: { flex: 1, fontSize: 13.5, fontWeight: '700' },
  freeCount: { fontSize: 12.5, color: UI.textMuted, marginTop: 10 },
  alt: { fontSize: 14, fontWeight: '800', color: Product.blue, marginTop: 8 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 22 },
});
