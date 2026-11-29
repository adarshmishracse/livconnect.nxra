import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, TouchableOpacity, Linking, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone } from '../../../../src/constants/colors';
import { useLibrary } from '../../../../src/hooks/useStudent';
import { LibraryMap } from '../../../../src/components/student/LibraryMap';
import { Button } from '../../../../src/components/ui/Button';
import {
  StudentScreen, SectionTitle, WhiteCard, InfoLine, InfoTile, TileGrid, LoadingBlock, ErrorBlock,
  fmtRange, fmtMoney, fmtDate, titleCase, fmtTime,
} from '../../../../src/components/student/ui';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export default function LibraryDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { data: lib, isLoading, isError, refetch } = useLibrary(id);
  const [slide, setSlide] = useState(0);

  const photos = useMemo(() => {
    const list = [...(lib?.photos ?? []), lib?.photo_url, lib?.logo_url].filter(Boolean) as string[];
    return Array.from(new Set(list));
  }, [lib]);

  // Pricing grid: one row per shift, one price per plan.
  const grid = useMemo(() => {
    const shifts = lib?.shifts ?? [];
    const plans = [...(lib?.plans ?? [])].sort((a, b) => a.duration_days - b.duration_days);
    return shifts.map((sh) => ({
      shift: sh,
      prices: plans.map((p) => ({
        plan: p,
        price: lib?.pricing?.find((x) => x.shift_id === sh.id && x.plan_id === p.id)?.price ?? p.base_fee ?? null,
      })),
    }));
  }, [lib]);

  if (isLoading) return <StudentScreen title="Library"><LoadingBlock /></StudentScreen>;
  if (isError || !lib) return <StudentScreen title="Library"><ErrorBlock onRetry={refetch} /></StudentScreen>;

  const lat = Number(lib.latitude); const lng = Number(lib.longitude);
  const hasLocation = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0;
  const working = new Set((lib.working_days ?? []).map((d) => d.toLowerCase()));
  const rules = lib.rules ?? lib.policies;
  const av = lib.availability ?? {};
  const mr = lib.membership_rules ?? {};
  const imgW = width - 32;

  return (
    <StudentScreen
      title="Library details"
      footer={
        <Button label="Select Seat and Join Library" icon="grid" onPress={() => router.push(`/student/book?library_id=${lib.id}` as any)} fullWidth />
      }
    >
      {photos.length > 0 ? (
        <View>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setSlide(Math.round(e.nativeEvent.contentOffset.x / imgW))}
            style={s.carousel}>
            {photos.map((p) => <Image key={p} source={{ uri: p }} style={[s.photo, { width: imgW }]} />)}
          </ScrollView>
          {photos.length > 1 && (
            <View style={s.dots}>{photos.map((p, i) => <View key={p} style={[s.dot, i === slide && s.dotActive]} />)}</View>
          )}
        </View>
      ) : (
        <View style={[s.photo, s.photoEmpty]}><Ionicons name="library" size={44} color={Product.blue} /></View>
      )}

      <View style={s.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.name}>{lib.name}</Text>
          <Text style={s.address}>
            {lib.address ?? '—'}{lib.city && !(lib.address ?? '').toLowerCase().includes(lib.city.toLowerCase()) ? `, ${lib.city}` : ''}
          </Text>
        </View>
        {lib.contact_phone ? (
          <TouchableOpacity style={s.callBtn} onPress={() => Linking.openURL(`tel:${lib.contact_phone}`)} accessibilityLabel="Call library">
            <Ionicons name="call" size={18} color="#fff" />
          </TouchableOpacity>
        ) : null}
      </View>
      {lib.description ? <Text style={s.desc}>{lib.description}</Text> : null}

      <SectionTitle title="Availability" />
      <TileGrid>
        <InfoTile icon="grid" label="Total seats" value={String(av.total_seats ?? '—')} tone="info" />
        <InfoTile icon="checkmark-circle" label="Available" value={String(av.available_seats ?? lib.available_seats ?? '—')} tone="success" />
        <InfoTile icon="people" label="Occupied" value={String(av.occupied_seats ?? '—')} tone="warning" />
        <InfoTile icon="layers" label="Floors · Shifts" value={`${av.floors ?? lib.floors?.length ?? 0} · ${av.shifts ?? lib.shifts?.length ?? 0}`} tone="purple" />
      </TileGrid>

      <SectionTitle title="Timings" />
      <WhiteCard>
        <InfoLine icon="time-outline" label="Open" value={fmtRange(lib.opens_at, lib.closes_at)} />
        {lib.contact_phone ? <InfoLine icon="call-outline" label="Contact" value={lib.contact_phone} /> : null}
        <View style={s.daysRow}>
          {DAYS.map((d) => {
            const on = working.size === 0 || working.has(d);
            return (
              <View key={d} style={[s.day, on ? s.dayOn : s.dayOff]}>
                <Text style={[s.dayText, on ? { color: Product.blue } : { color: UI.textFaint }]}>{d.slice(0, 2).toUpperCase()}</Text>
              </View>
            );
          })}
        </View>
        {(lib.holidays ?? []).length > 0 && (
          <View style={s.holidays}>
            <Text style={s.subhead}>Holidays</Text>
            {(lib.holidays ?? []).slice(0, 5).map((h, i) => (
              <Text key={h.id ?? i} style={s.holiday}>• {fmtDate(h.holiday_date ?? h.date)}{h.name ? ` — ${h.name}` : ''}</Text>
            ))}
          </View>
        )}
      </WhiteCard>

      {(lib.facilities ?? []).length > 0 && (
        <>
          <SectionTitle title="Facilities" />
          <View style={s.facilities}>
            {(lib.facilities ?? []).map((f) => (
              <View key={f} style={s.facility}>
                <Ionicons name="checkmark-circle" size={15} color={Tone.success.fg} />
                <Text style={s.facilityText}>{f}</Text>
              </View>
            ))}
          </View>
        </>
      )}

      {grid.length > 0 && (
        <>
          <SectionTitle title="Membership pricing" />
          {grid.map(({ shift, prices }) => (
            <WhiteCard key={shift.id} style={s.priceCard}>
              <View style={s.priceHead}>
                <View>
                  <Text style={s.shiftName}>{shift.name}</Text>
                  <Text style={s.shiftTime}>{fmtTime(shift.start_time)} – {fmtTime(shift.end_time)}</Text>
                </View>
                {shift.available_seats != null && (
                  <Text style={[s.seatsLeft, { color: shift.available_seats > 0 ? Tone.success.fg : Tone.error.fg }]}>
                    {shift.available_seats > 0 ? `${shift.available_seats} free` : 'Full'}
                  </Text>
                )}
              </View>
              <View style={s.planRow}>
                {prices.map(({ plan, price }) => (
                  <View key={plan.id} style={s.planCell}>
                    <Text style={s.planName} numberOfLines={1}>{plan.name}</Text>
                    <Text style={s.planPrice}>{price != null ? fmtMoney(price) : '—'}</Text>
                  </View>
                ))}
              </View>
            </WhiteCard>
          ))}
          <Text style={s.note}>Prices shown are starting prices; the exact fee depends on the seat you pick.</Text>
        </>
      )}

      {(rules || Object.values(mr).some(Boolean)) && (
        <>
          <SectionTitle title="Rules & policies" />
          <WhiteCard>
            {rules ? <Text style={s.rules}>{rules}</Text> : null}
            {Object.entries(mr).filter(([, v]) => !!v).map(([k, v]) => (
              <View key={k} style={s.ruleItem}>
                <Text style={s.ruleTitle}>{titleCase(k)}</Text>
                <Text style={s.rules}>{v}</Text>
              </View>
            ))}
          </WhiteCard>
        </>
      )}

      {hasLocation && (
        <>
          <SectionTitle title="Location" action="Directions"
            onAction={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`)} />
          <LibraryMap libraries={[lib]} onOpen={() => {}} height={190} />
        </>
      )}
    </StudentScreen>
  );
}

const s = StyleSheet.create({
  carousel: { borderRadius: 18 },
  photo: { height: 190, borderRadius: 18 },
  photoEmpty: { backgroundColor: '#E8EFFF', justifyContent: 'center', alignItems: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#CBD5E1' },
  dotActive: { width: 18, backgroundColor: Product.blueBright },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
  name: { fontSize: 22, fontWeight: '800', color: UI.text },
  address: { fontSize: 13, color: UI.textMuted, marginTop: 4, lineHeight: 18 },
  callBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#16A34A', justifyContent: 'center', alignItems: 'center' },
  desc: { fontSize: 14, color: UI.textBody, lineHeight: 21, marginTop: 10 },
  daysRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12 },
  day: { width: 38, height: 34, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  dayOn: { backgroundColor: UI.tint },
  dayOff: { backgroundColor: '#F1F5F9' },
  dayText: { fontSize: 11.5, fontWeight: '800' },
  holidays: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#EEF2F7' },
  subhead: { fontSize: 13, fontWeight: '700', color: UI.text, marginBottom: 6 },
  holiday: { fontSize: 13, color: UI.textBody, marginTop: 2 },
  facilities: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  facility: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: '#EEF2F7' },
  facilityText: { fontSize: 13, fontWeight: '600', color: UI.textBody },
  priceCard: { marginBottom: 10 },
  priceHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  shiftName: { fontSize: 15, fontWeight: '800', color: UI.text },
  shiftTime: { fontSize: 12, color: UI.textMuted, marginTop: 2 },
  seatsLeft: { fontSize: 12, fontWeight: '800' },
  planRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  planCell: { flexGrow: 1, flexBasis: '22%', backgroundColor: '#F8FAFF', borderRadius: 12, paddingVertical: 9, paddingHorizontal: 8, alignItems: 'center' },
  planName: { fontSize: 11, color: UI.textMuted, fontWeight: '600' },
  planPrice: { fontSize: 14, fontWeight: '800', color: Product.blue, marginTop: 2 },
  note: { fontSize: 12, color: UI.textMuted, marginTop: 2 },
  rules: { fontSize: 13.5, color: UI.textBody, lineHeight: 20 },
  ruleItem: { marginTop: 10 },
  ruleTitle: { fontSize: 13, fontWeight: '700', color: UI.text, marginBottom: 2 },
});
