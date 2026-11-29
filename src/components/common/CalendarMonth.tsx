import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone } from '../../constants/colors';
import { isoDate } from './format';

export type DayMark = 'present' | 'absent' | 'holiday' | 'pending' | 'selected' | string;

const MARK_COLOR: Record<string, { bg: string; fg: string }> = {
  present: { bg: Tone.success.bg, fg: Tone.success.fg },
  absent: { bg: Tone.error.bg, fg: Tone.error.fg },
  holiday: { bg: Tone.purple.bg, fg: Tone.purple.fg },
  pending: { bg: Tone.warning.bg, fg: Tone.warning.fg },
  due: { bg: Tone.warning.bg, fg: Tone.warning.fg },
};

/**
 * Month grid. `marks` maps 'YYYY-MM-DD' -> status for coloured days; `month` is 'YYYY-MM'
 * (controlled) or internal when omitted.
 */
export function CalendarMonth({ marks = {}, month, onMonthChange, onDayPress, selected, legend }: {
  marks?: Record<string, DayMark>; month?: string; onMonthChange?: (m: string) => void;
  onDayPress?: (iso: string) => void; selected?: string | null; legend?: { label: string; mark: DayMark }[];
}) {
  const [own, setOwn] = useState(() => isoDate(new Date()).slice(0, 7));
  const current = month ?? own;
  const [y, m] = current.split('-').map(Number) as [number, number];

  const cells = useMemo(() => {
    const first = new Date(y, m - 1, 1);
    const startPad = (first.getDay() + 6) % 7; // Monday first
    const days = new Date(y, m, 0).getDate();
    const out: (string | null)[] = Array.from({ length: startPad }, () => null);
    for (let d = 1; d <= days; d++) out.push(isoDate(new Date(y, m - 1, d)));
    while (out.length % 7) out.push(null);
    return out;
  }, [y, m]);

  const change = (delta: number) => {
    const d = new Date(y, m - 1 + delta, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (onMonthChange) onMonthChange(key); else setOwn(key);
  };
  const today = isoDate(new Date());
  const title = new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  return (
    <View>
      <View style={styles.head}>
        <Pressable onPress={() => change(-1)} hitSlop={10} style={styles.nav}><Ionicons name="chevron-back" size={18} color={UI.textBody} /></Pressable>
        <Text style={styles.title}>{title}</Text>
        <Pressable onPress={() => change(1)} hitSlop={10} style={styles.nav}><Ionicons name="chevron-forward" size={18} color={UI.textBody} /></Pressable>
      </View>
      <View style={styles.week}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <Text key={i} style={styles.weekDay}>{d}</Text>)}
      </View>
      <View style={styles.grid}>
        {cells.map((iso, i) => {
          if (!iso) return <View key={i} style={styles.cell} />;
          const mark = marks[iso];
          const c = mark ? MARK_COLOR[mark] : undefined;
          const isSel = selected === iso;
          return (
            <Pressable key={iso} onPress={onDayPress ? () => onDayPress(iso) : undefined} style={styles.cell}>
              <View style={[
                styles.day,
                c && { backgroundColor: c.bg },
                iso === today && styles.today,
                isSel && { backgroundColor: Product.blueBright },
              ]}>
                <Text style={[styles.dayText, c && { color: c.fg, fontWeight: '800' }, isSel && { color: '#fff' }]}>
                  {Number(iso.slice(8))}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      {!!legend?.length && (
        <View style={styles.legend}>
          {legend.map((l) => (
            <View key={l.label} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: MARK_COLOR[l.mark]?.fg ?? UI.textFaint }]} />
              <Text style={styles.legendText}>{l.label}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  nav: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#F1F5FB', justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '800', color: UI.text },
  week: { flexDirection: 'row', marginBottom: 4 },
  weekDay: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700', color: UI.textFaint },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, padding: 3 },
  day: { flex: 1, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  today: { borderWidth: 1.5, borderColor: Product.blueBright },
  dayText: { fontSize: 13, color: UI.textBody, fontWeight: '600' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 12, color: UI.textMuted },
});
