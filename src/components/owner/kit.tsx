import React, { useRef } from 'react';
import { View, Text, StyleSheet, Pressable, Animated, ViewStyle, StyleProp, Alert, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { Product, UI, Tone, CardShadow } from '../../constants/colors';
import { BrandLogo } from '../brand/BrandLogo';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];
export type ToneName = keyof typeof Tone;

/** Pressable with a gentle scale-down — the only motion used across the panels. */
export function PressScale({ onPress, children, style, disabled }: {
  onPress?: () => void; children: React.ReactNode; style?: ViewStyle | ViewStyle[]; disabled?: boolean;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 0 }).start();
  // The Pressable is the item its parent lays out, so sizing/flex/margins must live on it;
  // the inner view keeps the visuals (background, padding, radius) and the scale animation.
  const flat = (StyleSheet.flatten(style as StyleProp<ViewStyle>) ?? {}) as Record<string, any>;
  const outer: Record<string, any> = {};
  const inner: Record<string, any> = {};
  for (const [k, v] of Object.entries(flat)) (OUTER_KEYS.has(k) ? outer : inner)[k] = v;
  return (
    <Pressable style={outer} onPress={onPress} disabled={disabled || !onPress} onPressIn={() => to(0.97)} onPressOut={() => to(1)}>
      <Animated.View style={[inner, { flexGrow: 1, transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

const OUTER_KEYS = new Set([
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf',
  'width', 'minWidth', 'maxWidth',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
  'position', 'top', 'bottom', 'left', 'right', 'zIndex',
]);

/** Blue home header with the LibConnect logo; `children` sit at the bottom (e.g. the help search bar). */
export function PanelHeader({ greeting, title, subtitle, right, children }: {
  greeting?: string; title: string; subtitle?: string; right?: React.ReactNode; children?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <LinearGradient colors={[Product.headerFrom, Product.headerTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={[styles.header, { paddingTop: insets.top + 12 }]}>
      <View style={styles.bubble} />
      <View style={styles.headerTop}>
        <BrandLogo size="sm" variant="light" showTagline={false} horizontal />
        {right}
      </View>
      {!!greeting && <Text style={styles.greeting}>{greeting}</Text>}
      <Text style={styles.title} numberOfLines={1}>{title}</Text>
      {!!subtitle && <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text>}
      {children ? <View style={{ marginTop: 16 }}>{children}</View> : null}
    </LinearGradient>
  );
}

export function HeaderIconButton({ icon, onPress, badge }: { icon: IconName; onPress: () => void; badge?: boolean }) {
  return (
    <Pressable onPress={onPress} style={styles.iconBtn} hitSlop={8}>
      <Ionicons name={icon} size={20} color="#fff" />
      {badge && <View style={styles.dot} />}
    </Pressable>
  );
}

export function Tile({ label, value, icon, tone = 'info', onPress }: {
  label: string; value: string | number; icon: IconName; tone?: ToneName; onPress?: () => void;
}) {
  const t = Tone[tone];
  return (
    <PressScale onPress={onPress} style={styles.tile}>
      <View style={[styles.tileIcon, { backgroundColor: t.bg }]}><Ionicons name={icon} size={18} color={t.fg} /></View>
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={styles.tileLabel} numberOfLines={1}>{label}</Text>
    </PressScale>
  );
}

export function TileGrid({ children }: { children: React.ReactNode }) {
  return <View style={styles.tileGrid}>{children}</View>;
}

export function Section({ title, action, onAction, children, style }: {
  title: string; action?: string; onAction?: () => void; children: React.ReactNode; style?: ViewStyle;
}) {
  return (
    <View style={[styles.section, style]}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {!!action && (
          <Pressable onPress={onAction} hitSlop={8}><Text style={styles.sectionAction}>{action}</Text></Pressable>
        )}
      </View>
      {children}
    </View>
  );
}

export function Panel({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

export function Row({ icon, tone = 'info', title, subtitle, right, onPress, last, danger }: {
  icon?: IconName; tone?: ToneName; title: string; subtitle?: string | null; right?: React.ReactNode;
  onPress?: () => void; last?: boolean; danger?: boolean;
}) {
  const t = danger ? Tone.error : Tone[tone];
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.row, !last && styles.rowBorder, pressed && { backgroundColor: '#F6F8FD' }]}>
      {icon && <View style={[styles.rowIcon, { backgroundColor: t.bg }]}><Ionicons name={icon} size={18} color={t.fg} /></View>}
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, danger && { color: Tone.error.fg }]} numberOfLines={1}>{title}</Text>
        {!!subtitle && <Text style={styles.rowSub} numberOfLines={2}>{subtitle}</Text>}
      </View>
      {right}
      {onPress && !right && <Ionicons name="chevron-forward" size={18} color={UI.textFaint} />}
    </Pressable>
  );
}

export function Segmented<T extends string>({ options, value, onChange, style }: {
  options: { label: string; value: T; count?: number }[]; value: T; onChange: (v: T) => void; style?: ViewStyle;
}) {
  return (
    <View style={[styles.segment, style]}>
      {options.map(o => {
        const active = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={[styles.segBtn, active && styles.segActive]}>
            <Text style={[styles.segText, active && styles.segTextActive]}>
              {o.label}{o.count !== undefined && o.count > 0 ? ` · ${o.count}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chips<T extends string>({ options, value, onChange }: {
  options: { label: string; value: T; hint?: string }[]; value: T | null; onChange: (v: T) => void;
}) {
  return (
    <View style={styles.chips}>
      {options.map(o => {
        const active = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={[styles.chip, active && styles.chipActive]}>
            <Text style={[styles.chipText, active && { color: '#fff' }]}>{o.label}</Text>
            {!!o.hint && <Text style={[styles.chipHint, active && { color: 'rgba(255,255,255,0.8)' }]}>{o.hint}</Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Bar({ pct, color = Product.blueBright }: { pct: number; color?: string }) {
  const w = Math.max(0, Math.min(100, pct || 0));
  return (
    <View style={styles.barTrack}><View style={[styles.barFill, { width: `${w}%`, backgroundColor: color }]} /></View>
  );
}

export function Pill({ label, tone = 'neutral' }: { label: string; tone?: ToneName }) {
  return <View style={[styles.pill, { backgroundColor: Tone[tone].bg }]}><Text style={[styles.pillText, { color: Tone[tone].fg }]}>{label}</Text></View>;
}

export function Note({ text, icon = 'information-circle-outline' }: { text: string; icon?: IconName }) {
  return (
    <View style={styles.note}>
      <Ionicons name={icon} size={16} color={Product.blue} />
      <Text style={styles.noteText}>{text}</Text>
    </View>
  );
}

// ── formatting ───────────────────────────────────────────
export function inr(n: number | null | undefined, compact = false): string {
  const v = Number(n ?? 0);
  if (compact && v >= 100000) return `₹${(v / 100000).toFixed(v >= 1000000 ? 0 : 1)}L`;
  if (compact && v >= 1000) return `₹${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k`;
  return `₹${v.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

export function fmtTime(t?: string | null): string {
  if (!t) return '';
  const [h, m] = t.slice(0, 5).split(':').map(Number);
  if (Number.isNaN(h)) return t;
  const ampm = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${String(m ?? 0).padStart(2, '0')} ${ampm}`;
}

export function fmtDate(d?: string | null, withYear = false): string {
  if (!d) return '';
  const date = new Date(d.length === 10 ? `${d}T00:00:00` : d);
  if (Number.isNaN(date.getTime())) return d;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
}

export function fmtClock(ts?: string | null): string {
  if (!ts) return '';
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return fmtTime(ts);
  return date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

export const todayISO = () => isoDate(new Date());
export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export function addMonths(iso: string, months: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setMonth(d.getMonth() + months);
  d.setDate(d.getDate() - 1);
  return isoDate(d);
}

export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  return monthKey(new Date(y!, m! - 1 + delta, 1));
}

export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(y!, m! - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

// ── device helpers ───────────────────────────────────────
export async function getCurrentPoint(): Promise<{ latitude: number; longitude: number }> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') throw new Error('Location permission is needed to continue.');
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  return { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
}

export function confirmAction(title: string, message: string, confirmLabel: string, onConfirm: () => void, destructive = false) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: onConfirm },
  ]);
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong';
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 22, overflow: 'hidden', borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  bubble: { position: 'absolute', width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(255,255,255,0.07)', top: -90, right: -60 },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  greeting: { color: 'rgba(255,255,255,0.75)', fontSize: 13 },
  title: { color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 2 },
  subtitle: { color: '#BFDBFE', fontSize: 13, marginTop: 2 },
  iconBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.16)', justifyContent: 'center', alignItems: 'center' },
  dot: { position: 'absolute', top: 9, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: '#F87171' },
  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexGrow: 1, flexBasis: '45%', backgroundColor: '#fff', borderRadius: 18, padding: 16, ...CardShadow },
  tileIcon: { width: 36, height: 36, borderRadius: 11, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  tileValue: { fontSize: 22, fontWeight: '800', color: UI.text },
  tileLabel: { fontSize: 12, color: UI.textMuted, marginTop: 2, fontWeight: '600' },
  section: { marginTop: 24 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: UI.text },
  sectionAction: { fontSize: 13, fontWeight: '700', color: Product.blue },
  panel: { backgroundColor: '#fff', borderRadius: 18, overflow: 'hidden', ...CardShadow },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: '#EEF2F7' },
  rowIcon: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  rowTitle: { fontSize: 15, fontWeight: '600', color: UI.text },
  rowSub: { fontSize: 12, color: UI.textMuted, marginTop: 2 },
  segment: { flexDirection: 'row', backgroundColor: '#E9EEF8', borderRadius: 14, padding: 4 },
  segBtn: { flex: 1, height: 38, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
  segActive: { backgroundColor: '#fff', ...CardShadow },
  segText: { fontSize: 13, fontWeight: '700', color: UI.textMuted },
  segTextActive: { color: Product.blue },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: UI.border },
  chipActive: { backgroundColor: Product.blueBright, borderColor: Product.blueBright },
  chipText: { fontSize: 13, fontWeight: '700', color: UI.textBody },
  chipHint: { fontSize: 11, color: UI.textMuted, marginTop: 1 },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: '#E9EEF8', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  pillText: { fontSize: 11, fontWeight: '700' },
  note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: UI.tint, borderRadius: 12, padding: 12 },
  noteText: { flex: 1, fontSize: 12, color: UI.textBody, lineHeight: 17 },
});
