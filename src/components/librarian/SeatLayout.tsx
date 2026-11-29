import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Product, UI } from '../../constants/colors';

export type SeatCell = {
  id: string;
  seat_number: string;
  category?: string | null;
  /** available | occupied | reserved | maintenance | blocked (per selected shift) */
  status: string;
  student_name?: string | null;
  price?: number | null;
};

export const SEAT_COLORS: Record<string, { bg: string; border: string; fg: string; label: string }> = {
  available: { bg: '#ECFDF3', border: '#86EFAC', fg: '#15803D', label: 'Available' },
  occupied: { bg: '#EEF2FF', border: '#A5B4FC', fg: '#3730A3', label: 'Occupied' },
  reserved: { bg: '#FFF7E6', border: '#FCD34D', fg: '#B45309', label: 'Reserved' },
  maintenance: { bg: '#F1F5F9', border: '#CBD5E1', fg: '#64748B', label: 'Maintenance' },
  blocked: { bg: '#FEF2F2', border: '#FCA5A5', fg: '#B91C1C', label: 'Blocked' },
};

export function seatTone(status?: string) {
  const s = (status ?? 'available').toLowerCase();
  if (s === 'allocated') return SEAT_COLORS.occupied;
  return SEAT_COLORS[s] ?? SEAT_COLORS.available;
}

/** Visual seat grid for one floor + shift. Tapping a seat calls `onPress`; `selectedId` gets a blue ring. */
export function SeatLayout({ seats, onPress, selectedId, columns = 5, disabledStatuses = [] }: {
  seats: SeatCell[];
  onPress?: (s: SeatCell) => void;
  selectedId?: string | null;
  columns?: number;
  disabledStatuses?: string[];
}) {
  return (
    <View style={styles.grid}>
      {seats.map((s) => {
        const tone = seatTone(s.status);
        const selected = s.id === selectedId;
        const disabled = disabledStatuses.includes(s.status);
        return (
          <Pressable
            key={s.id}
            onPress={() => onPress?.(s)}
            disabled={disabled || !onPress}
            style={({ pressed }) => [
              styles.cell,
              { width: `${100 / columns - 2.4}%` as any, backgroundColor: tone.bg, borderColor: selected ? Product.blue : tone.border },
              selected && styles.selected,
              disabled && { opacity: 0.45 },
              pressed && { transform: [{ scale: 0.95 }] },
            ]}
          >
            <Text style={[styles.num, { color: selected ? Product.blue : tone.fg }]} numberOfLines={1}>{s.seat_number}</Text>
            {s.category && s.category !== 'standard' ? (
              <Text style={styles.cat} numberOfLines={1}>{s.category.toUpperCase()}</Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function SeatLegend({ statuses = ['available', 'occupied', 'reserved', 'maintenance', 'blocked'] }: { statuses?: string[] }) {
  return (
    <View style={styles.legend}>
      {statuses.map((k) => {
        const t = SEAT_COLORS[k];
        return (
          <View key={k} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: t.bg, borderColor: t.border }]} />
            <Text style={styles.legendText}>{t.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: {
    aspectRatio: 1, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2,
  },
  selected: { borderWidth: 2.5, shadowColor: Product.blue, shadowOpacity: 0.25, shadowRadius: 6, elevation: 3 },
  num: { fontSize: 12, fontWeight: '800' },
  cat: { fontSize: 8, fontWeight: '700', color: UI.textMuted, marginTop: 1 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 14, height: 14, borderRadius: 4, borderWidth: 1.5 },
  legendText: { fontSize: 12, color: UI.textMuted, fontWeight: '600' },
});
