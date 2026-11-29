import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, CardShadow } from '../../constants/colors';
import { isoDate, todayISO } from './kit';

/** Previous / next day switcher used by the attendance screens. */
export function DayPicker({ date, onChange }: { date: string; onChange: (d: string) => void }) {
  const shift = (days: number) => {
    const d = new Date(`${date}T00:00:00`);
    d.setDate(d.getDate() + days);
    onChange(isoDate(d));
  };
  const isToday = date === todayISO();
  const label = isToday ? 'Today' : new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <View style={styles.bar}>
      <Pressable onPress={() => shift(-1)} hitSlop={10} style={styles.arrow}><Ionicons name="chevron-back" size={20} color={Product.blue} /></Pressable>
      <Text style={styles.label}>{label}</Text>
      <Pressable onPress={() => !isToday && shift(1)} hitSlop={10} style={[styles.arrow, isToday && { opacity: 0.3 }]}>
        <Ionicons name="chevron-forward" size={20} color={Product.blue} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center', ...CardShadow },
  label: { fontSize: 16, fontWeight: '800', color: UI.text },
});
