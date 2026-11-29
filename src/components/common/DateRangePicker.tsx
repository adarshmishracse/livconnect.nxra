import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, CardShadow } from '../../constants/colors';
import { CalendarMonth } from './CalendarMonth';
import { FilterChips, ActionButton } from './primitives';
import { fmtDate, isoDate } from './format';

export type DateRange = { from: string; to: string; preset: RangePreset };
export type RangePreset = 'today' | 'week' | 'month' | 'last_month' | 'year' | 'custom';

export function rangeFor(preset: Exclude<RangePreset, 'custom'>): DateRange {
  const now = new Date();
  const today = isoDate(now);
  if (preset === 'today') return { from: today, to: today, preset };
  if (preset === 'week') {
    const d = new Date(now); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return { from: isoDate(d), to: today, preset };
  }
  if (preset === 'month') return { from: isoDate(new Date(now.getFullYear(), now.getMonth(), 1)), to: today, preset };
  if (preset === 'last_month') {
    return {
      from: isoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      to: isoDate(new Date(now.getFullYear(), now.getMonth(), 0)), preset,
    };
  }
  return { from: isoDate(new Date(now.getFullYear(), 0, 1)), to: today, preset };
}

const PRESETS: { label: string; value: RangePreset }[] = [
  { label: 'Today', value: 'today' }, { label: 'This week', value: 'week' }, { label: 'This month', value: 'month' },
  { label: 'Last month', value: 'last_month' }, { label: 'This year', value: 'year' }, { label: 'Custom', value: 'custom' },
];

/** Preset chips (Today/Week/Month/…) plus a custom from–to picker in a bottom sheet. */
export function DateRangePicker({ value, onChange }: { value: DateRange; onChange: (r: DateRange) => void }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);

  const pick = (p: RangePreset) => {
    if (p === 'custom') { setFrom(value.from); setTo(value.to); setOpen(true); return; }
    onChange(rangeFor(p));
  };
  const onDay = (iso: string) => {
    if (!from || (from && to)) { setFrom(iso); setTo(null); return; }
    if (iso < from) { setTo(from); setFrom(iso); } else setTo(iso);
  };
  const marks: Record<string, string> = {};
  if (from) {
    const end = to ?? from;
    for (let d = new Date(`${from}T00:00:00`); isoDate(d) <= end; d.setDate(d.getDate() + 1)) marks[isoDate(d)] = 'pending';
  }

  return (
    <View>
      <FilterChips options={PRESETS} value={value.preset} onChange={pick} />
      {value.preset === 'custom' && (
        <Pressable onPress={() => pick('custom')} style={styles.customRow}>
          <Ionicons name="calendar-outline" size={16} color={Product.blue} />
          <Text style={styles.customText}>{fmtDate(value.from, true)} – {fmtDate(value.to, true)}</Text>
        </Pressable>
      )}
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>Choose dates</Text>
          <Text style={styles.sheetSub}>{from ? `${fmtDate(from, true)} → ${to ? fmtDate(to, true) : 'pick end date'}` : 'Pick a start date'}</Text>
          <CalendarMonth marks={marks} onDayPress={onDay} />
          <ActionButton
            label="Apply" style={{ marginTop: 16 }} disabled={!from}
            onPress={() => { if (from) onChange({ from, to: to ?? from, preset: 'custom' }); setOpen(false); }}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  customRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, alignSelf: 'flex-start' },
  customText: { fontSize: 13, fontWeight: '700', color: Product.blue },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 32, ...CardShadow },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: UI.border, marginBottom: 14 },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: UI.text },
  sheetSub: { fontSize: 13, color: UI.textMuted, marginTop: 2, marginBottom: 14 },
});
