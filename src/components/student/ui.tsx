import React from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, RefreshControl, ViewStyle, StyleProp, TextInput,
  TextInputProps, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Header } from '../layout/Header';
import { Product, UI, CardShadow, Tone } from '../../constants/colors';
import type { Named } from '../../types/student.types';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

/** Standard student page: white header with back arrow, scrollable body on the soft blue page background. */
export function StudentScreen({
  title, children, showBack = true, right, refreshing, onRefresh, scroll = true, contentStyle, footer,
}: {
  title: string; children: React.ReactNode; showBack?: boolean; right?: React.ReactNode;
  refreshing?: boolean; onRefresh?: () => void; scroll?: boolean; contentStyle?: ViewStyle; footer?: React.ReactNode;
}) {
  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <Header title={title} showBack={showBack} rightContent={right} />
      {scroll ? (
        <ScrollView
          contentContainerStyle={[s.content, contentStyle]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={Product.blue} /> : undefined}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
      )}
      {footer ? <View style={s.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export function SectionTitle({ title, action, onAction, style }: { title: string; action?: string; onAction?: () => void; style?: ViewStyle }) {
  return (
    <View style={[s.section, style]}>
      <Text style={s.sectionTitle}>{title}</Text>
      {action && onAction && (
        <TouchableOpacity onPress={onAction} style={s.row} hitSlop={8}>
          <Text style={s.sectionAction}>{action}</Text>
          <Ionicons name="chevron-forward" size={13} color={Product.blue} />
        </TouchableOpacity>
      )}
    </View>
  );
}

export function WhiteCard({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return <TouchableOpacity activeOpacity={0.75} onPress={onPress} style={[s.card, style]}>{children}</TouchableOpacity>;
  }
  return <View style={[s.card, style]}>{children}</View>;
}

export function MenuRow({
  icon, label, sub, onPress, danger, value, last, badge, tone,
}: {
  icon: IconName; label: string; sub?: string; onPress: () => void; danger?: boolean; value?: string; last?: boolean; badge?: number;
  tone?: keyof typeof Tone;
}) {
  const t = danger ? Tone.error : Tone[tone ?? 'info'];
  return (
    <TouchableOpacity style={[s.menuRow, !last && s.menuDivider]} onPress={onPress} activeOpacity={0.6}>
      <View style={[s.menuIcon, { backgroundColor: t.bg }]}>
        <Ionicons name={icon} size={18} color={danger ? '#DC2626' : t.fg} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.menuLabel, danger && { color: '#DC2626' }]}>{label}</Text>
        {sub ? <Text style={s.menuSub} numberOfLines={1}>{sub}</Text> : null}
      </View>
      {badge ? <View style={s.badge}><Text style={s.badgeText}>{badge > 9 ? '9+' : badge}</Text></View> : null}
      {value ? <Text style={s.menuValue}>{value}</Text> : null}
      {!danger && <Ionicons name="chevron-forward" size={18} color={UI.textFaint} />}
    </TouchableOpacity>
  );
}

export function Pill({ label, active, onPress, disabled, icon }: { label: string; active?: boolean; onPress?: () => void; disabled?: boolean; icon?: IconName }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={!onPress || disabled}
      style={[s.pill, active ? s.pillActive : s.pillIdle, disabled && { opacity: 0.4 }]}
      activeOpacity={0.8}
    >
      {icon ? <Ionicons name={icon} size={14} color={active ? '#fff' : UI.textBody} style={{ marginRight: 6 }} /> : null}
      <Text style={[s.pillText, active && { color: '#fff' }]}>{label}</Text>
    </TouchableOpacity>
  );
}

/** Horizontal scroll of filter pills. */
export function PillRow({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[{ marginHorizontal: -16, flexGrow: 0, marginBottom: 6 }, style]} contentContainerStyle={{ paddingHorizontal: 16 }}>
      {children}
    </ScrollView>
  );
}

const STATUS_TONE: Record<string, keyof typeof Tone> = {
  active: 'success', approved: 'success', paid: 'success', resolved: 'success', present: 'success', completed: 'success',
  gps_verified: 'success', verified: 'success', done: 'success', checked_in: 'success', refunded: 'info',
  pending: 'warning', partial: 'warning', in_progress: 'warning', open: 'warning', expiring: 'warning', renewal_requested: 'warning', medium: 'warning',
  rejected: 'error', expired: 'error', overdue: 'error', urgent: 'error', absent: 'error', gps_failed: 'error', failed: 'error', high: 'error', none: 'neutral',
  escalated: 'purple',
  inactive: 'neutral', cancelled: 'neutral', suspended: 'neutral', not_checked_in: 'neutral', low: 'neutral', unpaid: 'warning',
  holiday: 'info', manual: 'info', refund: 'info',
};

export function StatusPill({ status, label }: { status?: string | null; label?: string }) {
  const key = (status ?? 'unknown').toLowerCase();
  const t = Tone[STATUS_TONE[key] ?? 'neutral'];
  return (
    <View style={[s.status, { backgroundColor: t.bg }]}>
      <Text style={[s.statusText, { color: t.fg }]}>{label ?? key.replace(/_/g, ' ')}</Text>
    </View>
  );
}

export function EmptyBlock({ icon, title, text, action, onAction }: { icon: IconName; title: string; text?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}><Ionicons name={icon} size={30} color={Product.blue} /></View>
      <Text style={s.emptyTitle}>{title}</Text>
      {text ? <Text style={s.emptyText}>{text}</Text> : null}
      {action && onAction ? (
        <TouchableOpacity onPress={onAction} style={s.emptyBtn} activeOpacity={0.8}>
          <Text style={s.emptyBtnText}>{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function LoadingBlock({ label }: { label?: string }) {
  return (
    <View style={s.loading}>
      <ActivityIndicator color={Product.blue} />
      {label ? <Text style={s.loadingText}>{label}</Text> : null}
    </View>
  );
}

export function ErrorBlock({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <EmptyBlock
      icon="cloud-offline-outline"
      title="Couldn't load this"
      text={message ?? 'Check your connection and try again.'}
      action={onRetry ? 'Try again' : undefined}
      onAction={onRetry}
    />
  );
}

/** Label + value line used inside detail cards. */
export function InfoLine({ icon, label, value, last }: { icon?: IconName; label: string; value?: React.ReactNode; last?: boolean }) {
  return (
    <View style={[s.infoLine, !last && s.menuDivider]}>
      {icon ? <Ionicons name={icon} size={17} color={UI.textMuted} style={{ marginRight: 10 }} /> : null}
      <Text style={s.infoLabel}>{label}</Text>
      {typeof value === 'string' || typeof value === 'number' || value == null
        ? <Text style={s.infoValue} numberOfLines={2}>{value ?? '—'}</Text>
        : value}
    </View>
  );
}

export function Field({ label, required, children, hint }: { label: string; required?: boolean; children: React.ReactNode; hint?: string }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={studentStyles.label}>{label}{required ? <Text style={{ color: UI.danger }}> *</Text> : null}</Text>
      {children}
      {hint ? <Text style={[studentStyles.muted, { marginTop: 4 }]}>{hint}</Text> : null}
    </View>
  );
}

export function Input(props: TextInputProps & { multiline?: boolean }) {
  return (
    <TextInput
      placeholderTextColor={UI.textFaint}
      {...props}
      style={[studentStyles.input, props.multiline && { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' }, props.style]}
    />
  );
}

/** Two-up tile for a single number/value. */
export function InfoTile({ icon, label, value, tone = 'info', wide }: { icon: IconName; label: string; value: string; tone?: keyof typeof Tone; wide?: boolean }) {
  const t = Tone[tone];
  return (
    <View style={[s.tile, wide && { flexBasis: '100%' }]}>
      <View style={[s.tileIcon, { backgroundColor: t.bg }]}><Ionicons name={icon} size={16} color={t.fg} /></View>
      <Text style={s.tileLabel} numberOfLines={1}>{label}</Text>
      <Text style={s.tileValue} numberOfLines={2}>{value}</Text>
    </View>
  );
}

export function TileGrid({ children }: { children: React.ReactNode }) {
  return <View style={s.tileGrid}>{children}</View>;
}

// ---------- formatting ----------

export function nameOf(v: Named): string | undefined {
  if (v == null) return undefined;
  if (typeof v === 'string') return v;
  return v.name ?? v.seat_number ?? undefined;
}

/** "06:00:00" / "18:30" -> "6:00 AM" / "6:30 PM"; ISO timestamps -> local time. */
export function fmtTime(t?: string | null): string {
  if (!t) return '—';
  if (t.includes('T')) {
    const d = new Date(t);
    if (!Number.isNaN(d.getTime())) return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
  }
  const [hh, mm] = t.split(':');
  const h = Number(hh);
  if (Number.isNaN(h)) return t;
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${(mm ?? '00').padStart(2, '0')} ${suffix}`;
}

export function fmtRange(a?: string | null, b?: string | null) {
  if (!a && !b) return '—';
  return `${fmtTime(a)} – ${fmtTime(b)}`;
}

export function fmtMoney(n?: number | string | null) {
  const v = Number(n ?? 0);
  return `₹${(Number.isFinite(v) ? v : 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

export function fmtDate(d?: string | null, withYear = true) {
  if (!d) return '—';
  const date = new Date(d.length === 10 ? `${d}T00:00:00` : d);
  if (Number.isNaN(date.getTime())) return d;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
}

export function fmtDateTime(d?: string | null) {
  if (!d) return '—';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return d;
  return `${date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })}`;
}

export function isoDate(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function titleCase(s?: string | null) {
  if (!s) return '—';
  if (/^upi$/i.test(s)) return 'UPI';
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export const studentStyles = StyleSheet.create({
  input: {
    minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: UI.border, backgroundColor: UI.inputBg,
    paddingHorizontal: 14, fontSize: 14, color: UI.text,
  },
  label: { fontSize: 13, fontWeight: '600', color: UI.textBody, marginBottom: 6 },
  muted: { fontSize: 12, color: UI.textMuted },
  title: { fontSize: 16, fontWeight: '700', color: UI.text },
  value: { fontSize: 14, fontWeight: '600', color: UI.text },
});

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Product.bg },
  content: { padding: 16, paddingBottom: 40 },
  footer: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 16, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#EEF2F7' },
  row: { flexDirection: 'row', alignItems: 'center' },
  section: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 22, marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: UI.text },
  sectionAction: { fontSize: 13, color: Product.blue, fontWeight: '700' },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 16, ...CardShadow },
  menuRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16 },
  menuDivider: { borderBottomWidth: 1, borderBottomColor: '#EEF2F7' },
  menuIcon: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginRight: 14 },
  menuLabel: { fontSize: 15, fontWeight: '600', color: UI.text },
  menuSub: { fontSize: 12, color: UI.textMuted, marginTop: 2 },
  menuValue: { fontSize: 13, color: UI.textMuted, marginRight: 6 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: '#EF4444', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 5, marginRight: 8 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  pill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, height: 36, borderRadius: 18, marginRight: 8, marginBottom: 8 },
  pillIdle: { backgroundColor: '#fff', borderWidth: 1, borderColor: UI.border },
  pillActive: { backgroundColor: Product.blueBright },
  pillText: { fontSize: 13, fontWeight: '600', color: UI.textBody },
  status: { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  statusText: { fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  empty: { alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: UI.text, textAlign: 'center' },
  emptyText: { fontSize: 13, color: UI.textMuted, textAlign: 'center', marginTop: 6, lineHeight: 19 },
  emptyBtn: { marginTop: 16, backgroundColor: Product.blueBright, paddingHorizontal: 20, height: 42, borderRadius: 12, justifyContent: 'center' },
  emptyBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  loading: { paddingVertical: 48, alignItems: 'center' },
  loadingText: { marginTop: 10, color: UI.textMuted, fontSize: 13 },
  infoLine: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  infoLabel: { flex: 1, fontSize: 13, color: UI.textMuted },
  infoValue: { fontSize: 14, fontWeight: '600', color: UI.text, maxWidth: '62%', textAlign: 'right' },
  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexGrow: 1, flexBasis: '46%', backgroundColor: '#fff', borderRadius: 16, padding: 14, ...CardShadow },
  tileIcon: { width: 30, height: 30, borderRadius: 9, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  tileLabel: { fontSize: 12, color: UI.textMuted, fontWeight: '600' },
  tileValue: { fontSize: 16, fontWeight: '800', color: UI.text, marginTop: 3, lineHeight: 21 },
});
