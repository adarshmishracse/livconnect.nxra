import React, { useState } from 'react';
import { View, Text, StyleSheet, LayoutChangeEvent } from 'react-native';
import { Product, UI } from '../../constants/colors';

export type ChartPoint = { label: string; value: number; color?: string };

/** Vertical bars built from Views; labels under each bar, value on top of the tallest ones. */
export function MiniBarChart({ data, height = 140, color = Product.blueBright, format = (v) => String(v), showValues = true }: {
  data: ChartPoint[]; height?: number; color?: string; format?: (v: number) => string; showValues?: boolean;
}) {
  if (!data.length) return <Text style={styles.empty}>No data for this period</Text>;
  const max = Math.max(1, ...data.map((d) => d.value || 0));
  const many = data.length > 8;
  return (
    <View>
      <View style={[styles.bars, { height }]}>
        {data.map((d, i) => {
          const h = Math.max(3, ((d.value || 0) / max) * (height - 22));
          return (
            <View key={`${d.label}-${i}`} style={styles.barCol}>
              {showValues && !many && <Text style={styles.barValue} numberOfLines={1}>{d.value ? format(d.value) : ''}</Text>}
              <View style={[styles.bar, { height: h, backgroundColor: d.color ?? color, opacity: d.value ? 1 : 0.35 }]} />
            </View>
          );
        })}
      </View>
      <View style={styles.labels}>
        {data.map((d, i) => (
          <Text key={`${d.label}-${i}`} style={styles.label} numberOfLines={1}>
            {many && i % Math.ceil(data.length / 7) !== 0 ? '' : d.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Line chart drawn with rotated Views (no SVG/chart lib). */
export function MiniLineChart({ data, height = 140, color = Product.blueBright, format = (v) => String(v) }: {
  data: ChartPoint[]; height?: number; color?: string; format?: (v: number) => string;
}) {
  const [w, setW] = useState(0);
  if (!data.length) return <Text style={styles.empty}>No data for this period</Text>;
  const max = Math.max(1, ...data.map((d) => d.value || 0));
  const pad = 8;
  const innerH = height - 24;
  const step = data.length > 1 ? (w - pad * 2) / (data.length - 1) : 0;
  const pts = data.map((d, i) => ({
    x: data.length > 1 ? pad + i * step : w / 2,
    y: 12 + innerH - ((d.value || 0) / max) * innerH,
  }));
  const last = data[data.length - 1];
  return (
    <View>
      <View style={{ height }} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
        {[0, 0.5, 1].map((g) => (
          <View key={g} style={[styles.grid, { top: 12 + innerH * g }]} />
        ))}
        {w > 0 && pts.slice(1).map((p, i) => {
          const a = pts[i]!;
          const dx = p.x - a.x; const dy = p.y - a.y;
          const len = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx);
          return (
            <View key={i} style={{
              position: 'absolute', left: (a.x + p.x) / 2 - len / 2, top: (a.y + p.y) / 2 - 1.25,
              width: len, height: 2.5, borderRadius: 2, backgroundColor: color, transform: [{ rotate: `${angle}rad` }],
            }} />
          );
        })}
        {w > 0 && pts.map((p, i) => (
          <View key={`d${i}`} style={[styles.dot, { left: p.x - 4, top: p.y - 4, borderColor: color }]} />
        ))}
        {w > 0 && last && (
          <Text style={[styles.lastValue, { right: 0, top: Math.max(0, pts[pts.length - 1]!.y - 22) }]}>{format(last.value)}</Text>
        )}
      </View>
      <View style={styles.labels}>
        {data.map((d, i) => (
          <Text key={`${d.label}-${i}`} style={styles.label} numberOfLines={1}>
            {data.length > 8 && i % Math.ceil(data.length / 7) !== 0 ? '' : d.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Horizontal comparison bars (e.g. collection per library). */
export function HBarList({ data, format = (v) => String(v), color = Product.blueBright }: {
  data: ChartPoint[]; format?: (v: number) => string; color?: string;
}) {
  if (!data.length) return <Text style={styles.empty}>No data for this period</Text>;
  const max = Math.max(1, ...data.map((d) => d.value || 0));
  return (
    <View style={{ gap: 14 }}>
      {data.map((d, i) => (
        <View key={`${d.label}-${i}`}>
          <View style={styles.hHead}>
            <Text style={styles.hLabel} numberOfLines={1}>{d.label}</Text>
            <Text style={styles.hValue}>{format(d.value)}</Text>
          </View>
          <View style={styles.hTrack}>
            <View style={[styles.hFill, { width: `${Math.max(2, ((d.value || 0) / max) * 100)}%`, backgroundColor: d.color ?? color }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function ProgressBar({ pct, color = Product.blueBright }: { pct: number; color?: string }) {
  const w = Math.max(0, Math.min(100, pct || 0));
  return <View style={styles.hTrack}><View style={[styles.hFill, { width: `${w}%`, backgroundColor: color }]} /></View>;
}

const styles = StyleSheet.create({
  empty: { fontSize: 13, color: UI.textFaint, textAlign: 'center', paddingVertical: 24 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '70%', maxWidth: 28, borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  barValue: { fontSize: 9.5, fontWeight: '700', color: UI.textMuted, marginBottom: 4 },
  labels: { flexDirection: 'row', gap: 6, marginTop: 8 },
  label: { flex: 1, fontSize: 10, color: UI.textMuted, textAlign: 'center' },
  grid: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#EEF2F7' },
  dot: { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff', borderWidth: 2 },
  lastValue: { position: 'absolute', fontSize: 11, fontWeight: '800', color: UI.text },
  hHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  hLabel: { flex: 1, fontSize: 13, fontWeight: '600', color: UI.textBody, marginRight: 8 },
  hValue: { fontSize: 13, fontWeight: '800', color: UI.text },
  hTrack: { height: 8, borderRadius: 4, backgroundColor: '#E9EEF8', overflow: 'hidden' },
  hFill: { height: '100%', borderRadius: 4 },
});
