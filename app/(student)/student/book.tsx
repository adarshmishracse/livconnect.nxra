import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Platform } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone } from '../../../src/constants/colors';
import { useFloors, useLibraries, useLibrary, useQuote, useSeats, useCreateBooking } from '../../../src/hooks/useStudent';
import { SeatLayout, SeatLegend } from '../../../src/components/student/SeatLayout';
import { LibraryCardView } from '../../../src/components/student/LibraryCardView';
import { Button } from '../../../src/components/ui/Button';
import type { Booking, SeatTile } from '../../../src/types/student.types';
import {
  StudentScreen, WhiteCard, Pill, Field, Input, EmptyBlock, LoadingBlock, ErrorBlock, InfoLine,
  fmtMoney, fmtTime, studentStyles,
} from '../../../src/components/student/ui';

const STEPS = ['Library', 'Floor', 'Shift', 'Seat', 'Duration', 'Review'];

export default function BookSeatScreen() {
  const params = useLocalSearchParams<{ library_id?: string }>();
  const router = useRouter();
  const [libraryId, setLibraryId] = useState<string | undefined>(params.library_id);
  const [step, setStep] = useState(params.library_id ? 1 : 0);
  const [floorId, setFloorId] = useState<string>();
  const [shiftId, setShiftId] = useState<string>();
  const [seat, setSeat] = useState<SeatTile>();
  const [planId, setPlanId] = useState<string>();
  const [remarks, setRemarks] = useState('');
  const [done, setDone] = useState<Booking | null>(null);
  const [error, setError] = useState<string | null>(null);

  const libs = useLibraries({});
  const lib = useLibrary(libraryId);
  const floors = useFloors(libraryId);
  const seats = useSeats(floorId, shiftId, planId);
  const quote = useQuote(seat?.id, shiftId, planId);
  const create = useCreateBooking();

  // Library details carry per-floor seat counts; the floors endpoint is the fallback.
  const floorList = (lib.data?.floors?.length ? lib.data.floors : floors.data) ?? [];
  const shifts = (lib.data?.shifts ?? []).filter((sh) => sh.booking_open !== false);
  const plans = useMemo(() => [...(lib.data?.plans ?? [])].sort((a, b) => a.duration_days - b.duration_days), [lib.data]);
  const floor = floorList.find((f) => f.id === floorId);
  const shift = shifts.find((sh) => sh.id === shiftId);
  const plan = plans.find((p) => p.id === planId);

  // Changing an earlier choice invalidates the later ones.
  useEffect(() => { setSeat(undefined); }, [floorId, shiftId]);
  useEffect(() => { if (floorList.length === 1 && !floorId && step === 1) setFloorId(floorList[0].id); }, [floorList.length]);

  const canNext = [!!libraryId, !!floorId, !!shiftId, !!seat, !!planId, true][step];
  const back = () => (step > 0 && !done ? setStep(step - 1) : router.back());

  const submit = () => {
    if (!libraryId || !floorId || !seat || !shiftId || !planId) return;
    setError(null);
    create.mutate(
      { library_id: libraryId, floor_id: floorId, seat_id: seat.id, shift_id: shiftId, plan_id: planId, remarks: remarks.trim() || undefined },
      {
        onSuccess: (b) => setDone(b),
        onError: (e: any) => {
          const msg = e?.statusCode === 409 ? `${e.message} Please pick another seat.` : e?.message ?? 'Could not send the request.';
          setError(msg);
          if (e?.statusCode === 409) { setStep(3); seats.refetch(); }
          if (Platform.OS !== 'web') Alert.alert('Booking not sent', msg);
        },
      },
    );
  };

  if (done) {
    return (
      <StudentScreen title="Request sent" showBack={false}>
        <View style={s.success}>
          <View style={s.successIcon}><Ionicons name="checkmark" size={40} color="#fff" /></View>
          <Text style={s.successTitle}>Booking request sent</Text>
          <Text style={s.successText}>The librarian will review it. You'll get a notification when it's approved.</Text>
          <WhiteCard style={{ alignSelf: 'stretch', marginTop: 20 }}>
            <InfoLine label="Request ID" value={done.request_no ?? done.id.slice(0, 8).toUpperCase()} />
            <InfoLine label="Status" value="Pending" />
            <InfoLine label="Seat" value={`${seat?.seat_number} · ${floor?.name ?? ''}`} />
            <InfoLine label="Shift" value={shift?.name} />
            <InfoLine label="Total fee" value={fmtMoney(done.price ?? quote.data?.price)} last />
          </WhiteCard>
          <Text style={s.offline}>Pay at the library after approval — there is no online payment.</Text>
          <Button label="View my requests" onPress={() => router.replace('/student/bookings' as any)} fullWidth style={{ marginTop: 18 }} />
          <Button label="Back to home" variant="ghost" onPress={() => router.replace('/student/home' as any)} fullWidth style={{ marginTop: 6 }} />
        </View>
      </StudentScreen>
    );
  }

  return (
    <StudentScreen
      title="Book a seat"
      footer={
        <View style={s.footerRow}>
          {step > 0 && <Button label="Back" variant="outline" onPress={back} style={{ flex: 1 }} />}
          {step < 5 ? (
            <Button label="Continue" iconRight="arrow-forward" disabled={!canNext} onPress={() => setStep(step + 1)} style={{ flex: 2 }} />
          ) : (
            <Button label="Submit request" icon="send" loading={create.isPending} disabled={!quote.data && quote.isLoading} onPress={submit} style={{ flex: 2 }} />
          )}
        </View>
      }
    >
      <View style={s.progress}>
        {STEPS.map((label, i) => (
          <View key={label} style={s.stepItem}>
            <View style={[s.stepBar, i <= step && s.stepBarOn]} />
            <Text style={[s.stepLabel, i === step && s.stepLabelOn]} numberOfLines={1}>{label}</Text>
          </View>
        ))}
      </View>

      {step === 0 && (
        <>
          <Text style={s.h}>Choose a library</Text>
          {libs.isLoading ? <LoadingBlock /> : (libs.data ?? []).length === 0 ? (
            <EmptyBlock icon="library" title="No libraries yet" />
          ) : (libs.data ?? []).map((l) => (
            <View key={l.id} style={libraryId === l.id ? s.selectedWrap : undefined}>
              <LibraryCardView lib={l} onPress={() => { setLibraryId(l.id); setFloorId(undefined); setShiftId(undefined); setPlanId(undefined); setStep(1); }} />
            </View>
          ))}
        </>
      )}

      {step >= 1 && lib.isLoading && <LoadingBlock />}
      {step >= 1 && lib.isError && <ErrorBlock onRetry={lib.refetch} />}

      {step === 1 && lib.data && (
        <>
          <Text style={s.h}>Select a floor</Text>
          <Text style={s.sub}>{lib.data.name}</Text>
          {floors.isLoading ? <LoadingBlock /> : floorList.length === 0 ? (
            <EmptyBlock icon="layers" title="No floors available" text="This library hasn't opened seats for booking yet." />
          ) : floorList.map((f) => (
            <ChoiceCard key={f.id} active={floorId === f.id} onPress={() => setFloorId(f.id)} icon="layers"
              title={f.name}
              sub={f.available_seats != null ? `${f.available_seats} of ${f.total_seats ?? '—'} seats free` : f.total_seats != null ? `${f.total_seats} seats` : `Floor ${f.floor_number ?? ''}`} />
          ))}
        </>
      )}

      {step === 2 && lib.data && (
        <>
          <Text style={s.h}>Select a shift</Text>
          <Text style={s.sub}>{floor?.name}</Text>
          {shifts.length === 0 ? <EmptyBlock icon="time" title="No shifts open for booking" /> : shifts.map((sh) => (
            <ChoiceCard key={sh.id} active={shiftId === sh.id} onPress={() => setShiftId(sh.id)} icon="time"
              title={sh.name} sub={`${fmtTime(sh.start_time)} – ${fmtTime(sh.end_time)}`}
              right={sh.available_seats != null ? `${sh.available_seats} free` : undefined} />
          ))}
        </>
      )}

      {step === 3 && (
        <>
          <Text style={s.h}>Pick your seat</Text>
          <Text style={s.sub}>{floor?.name} · {shift?.name} ({fmtTime(shift?.start_time)} – {fmtTime(shift?.end_time)})</Text>
          <WhiteCard>
            <SeatLegend />
            {seats.isLoading ? <LoadingBlock /> : seats.isError ? <ErrorBlock onRetry={seats.refetch} /> : (seats.data ?? []).length === 0 ? (
              <EmptyBlock icon="grid" title="No seats on this floor" />
            ) : (
              <SeatLayout seats={seats.data ?? []} selectedId={seat?.id} onSelect={setSeat} />
            )}
          </WhiteCard>
          {seat && (
            <View style={s.pickedBar}>
              <Ionicons name="checkmark-circle" size={18} color={Product.blue} />
              <Text style={s.pickedText}>
                Seat {seat.seat_number}{seat.category && seat.category !== 'standard' ? ` · ${seat.category.toUpperCase()}` : ''}{seat.price ? ` · ${fmtMoney(seat.price)}` : ''} selected
              </Text>
            </View>
          )}
          {error && <Text style={s.error}>{error}</Text>}
        </>
      )}

      {step === 4 && (
        <>
          <Text style={s.h}>Membership duration</Text>
          <Text style={s.sub}>Seat {seat?.seat_number} · {shift?.name}</Text>
          {plans.length === 0 ? <EmptyBlock icon="calendar" title="No plans available" /> : plans.map((p) => (
            <ChoiceCard key={p.id} active={planId === p.id} onPress={() => setPlanId(p.id)} icon="calendar"
              title={p.name} sub={`${p.duration_days} days`} />
          ))}
        </>
      )}

      {step === 5 && (
        <>
          <Text style={s.h}>Review & submit</Text>
          <WhiteCard>
            <Text style={s.cardTitle}>Booking summary</Text>
            <InfoLine label="Library" value={lib.data?.name} />
            <InfoLine label="Floor" value={floor?.name} />
            <InfoLine label="Seat" value={seat?.seat_number} />
            <InfoLine label="Shift" value={`${shift?.name} · ${fmtTime(shift?.start_time)} – ${fmtTime(shift?.end_time)}`} />
            <InfoLine label="Duration" value={plan ? `${plan.name} (${plan.duration_days} days)` : '—'} last />
            <View style={s.totalRow}>
              <Text style={s.totalLabel}>Total fee</Text>
              {quote.isLoading ? <Text style={s.totalValue}>…</Text> : (
                <View style={{ alignItems: 'flex-end' }}>
                  {quote.data?.base_price && quote.data.base_price !== quote.data.price ? (
                    <Text style={s.strike}>{fmtMoney(quote.data.base_price)}</Text>
                  ) : null}
                  <Text style={s.totalValue}>{fmtMoney(quote.data?.price)}</Text>
                </View>
              )}
            </View>
            {quote.data?.promo_label ? (
              <View style={s.promo}><Ionicons name="pricetag" size={13} color={Tone.success.fg} /><Text style={s.promoText}>{quote.data.promo_label}</Text></View>
            ) : null}
          </WhiteCard>

          <View style={{ marginTop: 16 }}>
            <Field label="Remarks (optional)">
              <Input value={remarks} onChangeText={setRemarks} placeholder="Anything the librarian should know" multiline maxLength={300} />
            </Field>
          </View>
          <View style={s.infoBox}>
            <Ionicons name="information-circle" size={18} color={Product.blue} />
            <Text style={s.infoText}>Your request goes to the librarian for approval. Fees are paid at the library — there is no online payment.</Text>
          </View>
          {error && <Text style={s.error}>{error}</Text>}
        </>
      )}
    </StudentScreen>
  );
}

function ChoiceCard({ title, sub, icon, active, onPress, right }: {
  title: string; sub?: string; icon: React.ComponentProps<typeof Ionicons>['name']; active: boolean; onPress: () => void; right?: string;
}) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.8} style={[s.choice, active && s.choiceActive]}>
      <View style={[s.choiceIcon, active && { backgroundColor: Product.blueBright }]}>
        <Ionicons name={icon} size={18} color={active ? '#fff' : Product.blue} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.choiceTitle}>{title}</Text>
        {sub ? <Text style={s.choiceSub}>{sub}</Text> : null}
      </View>
      {right ? <Text style={s.choiceRight}>{right}</Text> : null}
      <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={22} color={active ? Product.blueBright : UI.textFaint} />
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  footerRow: { flexDirection: 'row', gap: 10 },
  progress: { flexDirection: 'row', gap: 4, marginBottom: 18 },
  stepItem: { flex: 1 },
  stepBar: { height: 4, borderRadius: 2, backgroundColor: '#DDE5F3' },
  stepBarOn: { backgroundColor: Product.blueBright },
  stepLabel: { fontSize: 10, color: UI.textFaint, marginTop: 5, fontWeight: '600' },
  stepLabelOn: { color: Product.blue, fontWeight: '800' },
  h: { fontSize: 19, fontWeight: '800', color: UI.text },
  sub: { fontSize: 13, color: UI.textMuted, marginTop: 3, marginBottom: 14 },
  selectedWrap: { borderRadius: 20, borderWidth: 2, borderColor: Product.blueBright, marginBottom: 4 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1.5, borderColor: 'transparent' },
  choiceActive: { borderColor: Product.blueBright, backgroundColor: '#F5F8FF' },
  choiceIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center' },
  choiceTitle: { fontSize: 15, fontWeight: '700', color: UI.text },
  choiceSub: { fontSize: 12.5, color: UI.textMuted, marginTop: 2 },
  choiceRight: { fontSize: 12, fontWeight: '800', color: Tone.success.fg, marginRight: 4 },
  pickedBar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, backgroundColor: UI.tint, borderRadius: 12, padding: 12 },
  pickedText: { fontSize: 13.5, fontWeight: '700', color: Product.blue },
  cardTitle: { fontSize: 15, fontWeight: '800', color: UI.text, marginBottom: 4 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#EEF2F7' },
  totalLabel: { fontSize: 15, fontWeight: '700', color: UI.text },
  totalValue: { fontSize: 24, fontWeight: '800', color: Product.blue },
  strike: { fontSize: 13, color: UI.textFaint, textDecorationLine: 'line-through' },
  promo: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, backgroundColor: Tone.success.bg, borderRadius: 10, padding: 8 },
  promoText: { fontSize: 12.5, fontWeight: '700', color: Tone.success.fg },
  infoBox: { flexDirection: 'row', gap: 10, backgroundColor: UI.tint, borderRadius: 14, padding: 14 },
  infoText: { flex: 1, fontSize: 13, color: UI.textBody, lineHeight: 19 },
  error: { color: UI.danger, fontSize: 13, fontWeight: '600', marginTop: 12 },
  success: { alignItems: 'center', paddingTop: 20 },
  successIcon: { width: 84, height: 84, borderRadius: 42, backgroundColor: '#16A34A', justifyContent: 'center', alignItems: 'center' },
  successTitle: { fontSize: 22, fontWeight: '800', color: UI.text, marginTop: 18 },
  successText: { fontSize: 14, color: UI.textMuted, textAlign: 'center', marginTop: 8, lineHeight: 20, paddingHorizontal: 12 },
  offline: { fontSize: 12.5, color: UI.textMuted, textAlign: 'center', marginTop: 14 },
});
