import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../constants/colors';
import type { SeatTile } from '../../types/student.types';
import { fmtMoney } from './ui';

const STATUS_STYLE: Record<string, { bg: string; border: string; fg: string; label: string }> = {
  available: { bg: '#ECFDF5', border: '#86EFAC', fg: '#15803D', label: 'Available' },
  occupied: { bg: '#FEF2F2', border: '#FCA5A5', fg: '#B91C1C', label: 'Occupied' },
  reserved: { bg: '#FFFBEB', border: '#FCD34D', fg: '#B45309', label: 'Reserved' },
  maintenance: { bg: '#F1F5F9', border: '#CBD5E1', fg: '#64748B', label: 'Maintenance' },
};

function styleFor(status: string) {
  if (status === 'allocated' || status === 'booked') return STATUS_STYLE.occupied;
  if (status === 'blocked') return STATUS_STYLE.maintenance;
  return STATUS_STYLE[status] ?? STATUS_STYLE.maintenance;
}

export function SeatLegend() {
  return (
    <View style={s.legend}>
      {Object.entries(STATUS_STYLE).map(([k, v]) => (
        <View key={k} style={s.legendItem}>
          <View style={[s.legendDot, { backgroundColor: v.bg, borderColor: v.border }]} />
          <Text style={s.legendText}>{v.label}</Text>
        </View>
      ))}
      <View style={s.legendItem}>
        <View style={[s.legendDot, { backgroundColor: Product.blueBright, borderColor: Product.blueBright }]} />
        <Text style={s.legendText}>Selected</Text>
      </View>
    </View>
  );
}

export function SeatLayout({ seats, selectedId, onSelect }: { seats: SeatTile[]; selectedId?: string; onSelect: (seat: SeatTile) => void }) {
  return (
    <View style={s.grid}>
      {seats.map((seat) => {
        const st = styleFor(seat.status);
        const selected = seat.id === selectedId;
        const free = seat.status === 'available';
        return (
          <TouchableOpacity
            key={seat.id}
            disabled={!free}
            onPress={() => onSelect(seat)}
            activeOpacity={0.75}
            style={[
              s.seat,
              { backgroundColor: st.bg, borderColor: st.border },
              selected && { backgroundColor: Product.blueBright, borderColor: Product.blueBright },
            ]}
            accessibilityLabel={`Seat ${seat.seat_number}, ${st.label}`}
          >
            {!free && seat.status !== 'available' ? (
              <Ionicons name={seat.status === 'maintenance' || seat.status === 'blocked' ? 'construct-outline' : 'person'} size={11} color={st.fg} style={s.seatIcon} />
            ) : null}
            <Text style={[s.seatNo, { color: selected ? '#fff' : st.fg }]} numberOfLines={1}>{seat.seat_number}</Text>
            {seat.category && seat.category !== 'standard' ? (
              <Text style={[s.cat, { color: selected ? '#DBEAFE' : UI.textMuted }]} numberOfLines={1}>{seat.category.toUpperCase()}</Text>
            ) : null}
            {free && seat.price ? (
              <Text style={[s.price, { color: selected ? '#fff' : UI.textBody }]} numberOfLines={1}>{fmtMoney(seat.price)}</Text>
            ) : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 14, height: 14, borderRadius: 4, borderWidth: 1.5 },
  legendText: { fontSize: 12, color: UI.textBody, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  seat: {
    width: '22.8%', aspectRatio: 1, borderRadius: 12, borderWidth: 1.5,
    justifyContent: 'center', alignItems: 'center', paddingHorizontal: 2,
  },
  seatIcon: { position: 'absolute', top: 4, right: 5 },
  seatNo: { fontSize: 13, fontWeight: '800' },
  cat: { fontSize: 8.5, fontWeight: '800', marginTop: 1, letterSpacing: 0.3 },
  price: { fontSize: 9.5, fontWeight: '700', marginTop: 2 },
});
