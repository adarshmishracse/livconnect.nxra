import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, CardShadow, Tone } from '../../constants/colors';
import type { LibraryCard } from '../../types/student.types';
import { fmtMoney, fmtRange } from './ui';

export function shiftNames(shifts: LibraryCard['shifts']): string[] {
  return (shifts ?? []).map((s: any) => (typeof s === 'string' ? s : s?.name)).filter(Boolean);
}

export function LibraryCardView({ lib, onPress }: { lib: LibraryCard; onPress: () => void }) {
  const image = lib.photo_url ?? lib.photos?.[0] ?? lib.logo_url ?? null;
  const seats = lib.available_seats ?? 0;
  const shifts = shiftNames(lib.shifts);
  return (
    <TouchableOpacity style={s.card} activeOpacity={0.85} onPress={onPress}>
      <View style={s.top}>
        {image ? <Image source={{ uri: image }} style={s.image} /> : (
          <View style={[s.image, s.placeholder]}><Ionicons name="library" size={28} color={Product.blue} /></View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={s.name} numberOfLines={1}>{lib.name}</Text>
          <View style={s.line}>
            <Ionicons name="location-outline" size={13} color={UI.textMuted} />
            <Text style={s.meta} numberOfLines={1}>
              {lib.address ?? lib.city ?? '—'}{lib.distance_km != null ? ` · ${lib.distance_km.toFixed(1)} km` : ''}
            </Text>
          </View>
          {lib.opens_at || lib.closes_at ? (
            <View style={s.line}>
              <Ionicons name="time-outline" size={13} color={UI.textMuted} />
              <Text style={s.meta}>{fmtRange(lib.opens_at, lib.closes_at)}</Text>
            </View>
          ) : null}
        </View>
      </View>

      {(lib.facilities ?? []).length > 0 && (
        <View style={s.chips}>
          {(lib.facilities ?? []).slice(0, 4).map((f) => (
            <View key={f} style={s.chip}><Text style={s.chipText}>{f}</Text></View>
          ))}
          {(lib.facilities ?? []).length > 4 && <Text style={s.more}>+{(lib.facilities ?? []).length - 4}</Text>}
        </View>
      )}

      <View style={s.bottom}>
        <View>
          <Text style={s.priceLabel}>From</Text>
          {lib.starting_price
            ? <Text style={s.price}>{fmtMoney(lib.starting_price)}<Text style={s.per}> /month</Text></Text>
            : <Text style={s.per}>Ask the library</Text>}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <View style={[s.seatPill, { backgroundColor: seats > 0 ? Tone.success.bg : Tone.error.bg }]}>
            <Text style={[s.seatText, { color: seats > 0 ? Tone.success.fg : Tone.error.fg }]}>
              {seats > 0 ? `${seats} seats free` : 'Full'}
            </Text>
          </View>
          {shifts.length > 0 && <Text style={s.shifts} numberOfLines={1}>{shifts.length} shift{shifts.length > 1 ? 's' : ''}</Text>}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 14, marginBottom: 12, ...CardShadow },
  top: { flexDirection: 'row', gap: 12 },
  image: { width: 66, height: 66, borderRadius: 14 },
  placeholder: { backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center' },
  name: { fontSize: 16, fontWeight: '800', color: UI.text, marginBottom: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  meta: { flex: 1, fontSize: 12.5, color: UI.textMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12, alignItems: 'center' },
  chip: { backgroundColor: '#F1F5F9', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4 },
  chipText: { fontSize: 11, color: UI.textBody, fontWeight: '600' },
  more: { fontSize: 11, color: UI.textMuted, fontWeight: '600' },
  bottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#EEF2F7' },
  priceLabel: { fontSize: 11, color: UI.textMuted, fontWeight: '600' },
  price: { fontSize: 18, fontWeight: '800', color: Product.blue },
  per: { fontSize: 12, fontWeight: '600', color: UI.textMuted },
  seatPill: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  seatText: { fontSize: 11.5, fontWeight: '800' },
  shifts: { fontSize: 11.5, color: UI.textMuted, marginTop: 4 },
});
