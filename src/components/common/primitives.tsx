import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Pressable, Animated, TextInput, ScrollView, RefreshControl, Image,
  ViewStyle, StyleProp, TextInputProps, ActivityIndicator, Platform, Alert, type PressableProps,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone, CardShadow } from '../../constants/colors';
import { fileUrl } from '../../lib/api';
import { initials, titleCase } from './format';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];
export type ToneName = keyof typeof Tone;

// ── Press feedback ────────────────────────────────────────────
const OUTER_KEYS = new Set([
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf',
  'width', 'minWidth', 'maxWidth',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
  'position', 'top', 'bottom', 'left', 'right', 'zIndex',
]);

/**
 * Pressable with a gentle scale-down. Layout props (flex, width, margins, position) go on the
 * Pressable — it's the element the parent lays out — visuals and the animation on the inner view.
 */
export function PressScale({ onPress, children, style, disabled, accessibilityLabel }: {
  onPress?: () => void; children: React.ReactNode; style?: StyleProp<ViewStyle>; disabled?: boolean; accessibilityLabel?: string;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: Platform.OS !== 'web', speed: 40, bounciness: 0 }).start();
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, any>;
  const outer: Record<string, any> = {};
  const inner: Record<string, any> = {};
  for (const [k, v] of Object.entries(flat)) (OUTER_KEYS.has(k) ? outer : inner)[k] = v;
  return (
    <Pressable
      style={outer} onPress={onPress} disabled={disabled || !onPress} accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel} onPressIn={() => to(0.97)} onPressOut={() => to(1)}
    >
      <Animated.View style={[inner, { flexGrow: 1, transform: [{ scale }] }, disabled && { opacity: 0.55 }]}>{children}</Animated.View>
    </Pressable>
  );
}

/**
 * Pressable with a static style array (no `style={({pressed}) => …}` function form, which some style
 * transformers drop on native) — pressed feedback is tracked with local state instead.
 */
export function Tap({ style, pressedStyle, children, onPressIn, onPressOut, ...rest }: Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>; pressedStyle?: StyleProp<ViewStyle>; children?: React.ReactNode;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      {...rest}
      onPressIn={(e) => { setPressed(true); onPressIn?.(e); }}
      onPressOut={(e) => { setPressed(false); onPressOut?.(e); }}
      style={[style, pressed && (pressedStyle ?? { opacity: 0.85 })]}
    >
      {children}
    </Pressable>
  );
}

// ── Page scaffold ─────────────────────────────────────────────
/** Scrollable page body with the app background, 16px gutters and optional pull-to-refresh. */
export function Page({ children, refreshing, onRefresh, contentStyle, header }: {
  children: React.ReactNode; refreshing?: boolean; onRefresh?: () => void; contentStyle?: StyleProp<ViewStyle>; header?: React.ReactNode;
}) {
  return (
    <View style={styles.page}>
      {header}
      <ScrollView
        contentContainerStyle={[styles.pageBody, contentStyle]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={Product.blueBright} /> : undefined}
      >
        {children}
      </ScrollView>
    </View>
  );
}

// ── Cards & sections ──────────────────────────────────────────
export function SectionTitle({ title, action, onAction, style }: { title: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.sectionHead, style]}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {!!action && <Pressable onPress={onAction} hitSlop={8}><Text style={styles.sectionAction}>{action}</Text></Pressable>}
    </View>
  );
}

/** White rounded card; pass `title` for a section heading above it. */
export function SectionCard({ title, action, onAction, children, style, padded = true }: {
  title?: string; action?: string; onAction?: () => void; children: React.ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean;
}) {
  return (
    <View style={[styles.sectionWrap, style]}>
      {!!title && <SectionTitle title={title} action={action} onAction={onAction} />}
      <View style={[styles.card, padded && styles.cardPad]}>{children}</View>
    </View>
  );
}

// ── List rows ─────────────────────────────────────────────────
export function ListRow({ icon, tone = 'info', avatar, title, subtitle, meta, right, value, status, onPress, last, danger }: {
  icon?: IconName; tone?: ToneName; avatar?: { name?: string | null; url?: string | null };
  title: string; subtitle?: string | null; meta?: string | null; right?: React.ReactNode; value?: string | null;
  status?: string | null; onPress?: () => void; last?: boolean; danger?: boolean;
}) {
  const t = danger ? Tone.error : Tone[tone];
  return (
    <Tap
      onPress={onPress} disabled={!onPress}
      style={[styles.row, !last && styles.rowBorder]} pressedStyle={{ backgroundColor: '#F6F8FD' }}
    >
      {avatar ? <Avatar name={avatar.name} url={avatar.url} size={40} /> : icon ? (
        <View style={[styles.rowIcon, { backgroundColor: t.bg }]}><Ionicons name={icon} size={18} color={t.fg} /></View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.rowTitle, danger && { color: Tone.error.fg }]} numberOfLines={1}>{title}</Text>
        {!!subtitle && <Text style={styles.rowSub} numberOfLines={1}>{subtitle}</Text>}
        {!!meta && <Text style={styles.rowMeta} numberOfLines={1}>{meta}</Text>}
      </View>
      {(value || status) ? (
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          {!!value && <Text style={styles.rowValue}>{value}</Text>}
          {!!status && <StatusPill status={status} />}
        </View>
      ) : null}
      {right}
      {onPress && !right && <Ionicons name="chevron-forward" size={18} color={UI.textFaint} />}
    </Tap>
  );
}

/** Groups ListRows in one white card. */
export function ListCard({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, { overflow: 'hidden' }, style]}>{children}</View>;
}

// ── Status pills ──────────────────────────────────────────────
const STATUS_TONE: Record<string, ToneName> = {
  active: 'success', approved: 'success', paid: 'success', resolved: 'success', completed: 'success', present: 'success',
  verified: 'success', gps_verified: 'success', open: 'info', delivered: 'success', available: 'success', closed: 'neutral',
  pending: 'warning', partial: 'warning', in_progress: 'warning', expiring: 'warning', unpaid: 'warning', reserved: 'warning',
  medium: 'warning', manual: 'info', renewal_requested: 'info', scheduled: 'info', new: 'info',
  rejected: 'error', expired: 'error', overdue: 'error', urgent: 'error', high: 'error', failed: 'error', gps_failed: 'error',
  absent: 'error', escalated: 'error', suspended: 'error', occupied: 'error', maintenance: 'neutral', blocked: 'neutral',
  inactive: 'neutral', cancelled: 'neutral', low: 'neutral', deleted: 'neutral', refunded: 'purple', holiday: 'purple',
};

export function statusTone(status?: string | null): ToneName {
  return STATUS_TONE[(status ?? '').toLowerCase()] ?? 'neutral';
}

export function StatusPill({ status, label, tone }: { status?: string | null; label?: string; tone?: ToneName }) {
  const t = Tone[tone ?? statusTone(status)];
  return (
    <View style={[styles.pill, { backgroundColor: t.bg }]}>
      <Text style={[styles.pillText, { color: t.fg }]} numberOfLines={1}>{label ?? titleCase(status)}</Text>
    </View>
  );
}

// ── Filters & inputs ──────────────────────────────────────────
export function FilterChips<T extends string>({ options, value, onChange, style }: {
  options: { label: string; value: T; count?: number }[]; value: T; onChange: (v: T) => void; style?: StyleProp<ViewStyle>;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[{ flexGrow: 0 }, style]} contentContainerStyle={styles.chipsRow}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={[styles.chip, active && styles.chipActive]}>
            <Text style={[styles.chipText, active && { color: '#fff' }]}>
              {o.label}{o.count !== undefined ? ` · ${o.count}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function SearchBox({ value, onChangeText, placeholder = 'Search', style }: {
  value: string; onChangeText: (v: string) => void; placeholder?: string; style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.search, style]}>
      <Ionicons name="search" size={18} color={UI.textFaint} />
      <TextInput
        value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={UI.textFaint}
        style={styles.searchInput} returnKeyType="search" autoCorrect={false}
      />
      {!!value && (
        <Pressable onPress={() => onChangeText('')} hitSlop={8}><Ionicons name="close-circle" size={18} color={UI.textFaint} /></Pressable>
      )}
    </View>
  );
}

export function Segmented<T extends string>({ options, value, onChange, style }: {
  options: { label: string; value: T; count?: number }[]; value: T; onChange: (v: T) => void; style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.segment, style]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={[styles.segBtn, active && styles.segActive]}>
            <Text style={[styles.segText, active && styles.segTextActive]} numberOfLines={1}>
              {o.label}{o.count !== undefined && o.count > 0 ? ` · ${o.count}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Labelled text input with optional icon, password toggle and inline error. */
export function Field({ label, icon, error, required, hint, secure, style, ...rest }: TextInputProps & {
  label?: string; icon?: IconName; error?: string | null; required?: boolean; hint?: string; secure?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  return (
    <View style={[styles.field, style]}>
      {!!label && <Text style={styles.fieldLabel}>{label}{required ? <Text style={{ color: UI.danger }}> *</Text> : null}</Text>}
      <View style={[styles.inputBox, focused && styles.inputFocused, !!error && styles.inputError, rest.multiline && styles.inputMulti]}>
        {!!icon && <Ionicons name={icon} size={18} color={focused ? Product.blue : UI.textMuted} style={rest.multiline ? { marginTop: 2 } : undefined} />}
        <TextInput
          {...rest}
          secureTextEntry={secure ? hidden : rest.secureTextEntry}
          onFocus={(e) => { setFocused(true); rest.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); rest.onBlur?.(e); }}
          placeholderTextColor={UI.textFaint}
          style={[styles.input, rest.multiline && { minHeight: 84, textAlignVertical: 'top' }]}
        />
        {secure && (
          <Pressable onPress={() => setHidden((h) => !h)} hitSlop={10}>
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={19} color={UI.textMuted} />
          </Pressable>
        )}
      </View>
      {!!error ? <Text style={styles.fieldError}>{error}</Text> : !!hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

// ── KPIs ──────────────────────────────────────────────────────
export function KpiTile({ label, value, icon, tone = 'info', hint, onPress }: {
  label: string; value: string | number; icon: IconName; tone?: ToneName; hint?: string | null; onPress?: () => void;
}) {
  const t = Tone[tone];
  return (
    <PressScale onPress={onPress} style={styles.kpi}>
      <View style={[styles.kpiIcon, { backgroundColor: t.bg }]}><Ionicons name={icon} size={18} color={t.fg} /></View>
      <Text style={styles.kpiValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={styles.kpiLabel} numberOfLines={2}>{label}</Text>
      {!!hint && <Text style={[styles.kpiHint, { color: t.fg }]} numberOfLines={1}>{hint}</Text>}
    </PressScale>
  );
}

/** Exactly two equal columns; tiles in the same row stretch to the same height. */
export function KpiGrid({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={style}>
      <View style={styles.kpiGrid}>
        {items.map((child, i) => <View key={i} style={styles.kpiCell}>{child}</View>)}
      </View>
    </View>
  );
}

// ── Avatar ────────────────────────────────────────────────────
export function Avatar({ name, url, size = 44 }: { name?: string | null; url?: string | null; size?: number }) {
  const src = fileUrl(url ?? undefined);
  const r = size / 2;
  if (src) return <Image source={{ uri: src }} style={{ width: size, height: size, borderRadius: r, backgroundColor: UI.tint }} />;
  return (
    <View style={{ width: size, height: size, borderRadius: r, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center' }}>
      <Text style={{ color: Product.blue, fontWeight: '800', fontSize: size * 0.36 }}>{initials(name)}</Text>
    </View>
  );
}

// ── States ────────────────────────────────────────────────────
export function EmptyState({ icon = 'file-tray-outline', title, message, actionLabel, onAction, compact }: {
  icon?: IconName; title: string; message?: string; actionLabel?: string; onAction?: () => void; compact?: boolean;
}) {
  return (
    <View style={[styles.empty, compact && { paddingVertical: 24 }]}>
      <View style={styles.emptyIcon}><Ionicons name={icon} size={28} color={Product.blueBright} /></View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {!!message && <Text style={styles.emptyMsg}>{message}</Text>}
      {!!actionLabel && onAction && (
        <PressScale onPress={onAction} style={styles.emptyBtn}><Text style={styles.emptyBtnText}>{actionLabel}</Text></PressScale>
      )}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <EmptyState
      icon="cloud-offline-outline" title="Couldn't load this"
      message={message ?? 'Check your connection and try again.'} actionLabel={onRetry ? 'Try again' : undefined} onAction={onRetry}
    />
  );
}

export function Skeleton({ height = 16, width = '100%', radius = 8, style }: {
  height?: number; width?: number | `${number}%`; radius?: number; style?: StyleProp<ViewStyle>;
}) {
  const pulse = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 650, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(pulse, { toValue: 0.5, duration: 650, useNativeDriver: Platform.OS !== 'web' }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View style={[{ height, width, borderRadius: radius, backgroundColor: UI.skeleton, opacity: pulse }, style]} />;
}

/** A few placeholder rows inside a card while a list loads. */
export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <View style={[styles.card, styles.cardPad, { gap: 18 }]}>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Skeleton width={40} height={40} radius={12} />
          <View style={{ flex: 1, gap: 8 }}>
            <Skeleton width="60%" height={13} />
            <Skeleton width="40%" height={11} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Wraps a query result: skeleton while loading, error with retry, otherwise children. */
export function QueryState({ query, children, skeletonRows }: {
  query: { isLoading: boolean; isError: boolean; error?: unknown; refetch: () => unknown }; children: React.ReactNode; skeletonRows?: number;
}) {
  if (query.isLoading) return <SkeletonList rows={skeletonRows} />;
  if (query.isError) return <ErrorState message={query.error instanceof Error ? query.error.message : undefined} onRetry={() => query.refetch()} />;
  return <>{children}</>;
}

export function Note({ text, icon = 'information-circle-outline', tone = 'info' }: { text: string; icon?: IconName; tone?: ToneName }) {
  return (
    <View style={[styles.note, { backgroundColor: tone === 'info' ? UI.tint : Tone[tone].bg }]}>
      <Ionicons name={icon} size={16} color={Tone[tone].fg} />
      <Text style={styles.noteText}>{text}</Text>
    </View>
  );
}

/** Primary/secondary action button used across the common screens. */
export function ActionButton({ label, onPress, icon, variant = 'primary', loading, disabled, style }: {
  label: string; onPress: () => void; icon?: IconName; variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const v = BTN[variant];
  return (
    <PressScale onPress={onPress} disabled={disabled || loading} style={[styles.btn, { backgroundColor: v.bg, borderColor: v.border }, style]}>
      {loading ? <ActivityIndicator color={v.fg} /> : (
        <View style={styles.btnInner}>
          {!!icon && <Ionicons name={icon} size={18} color={v.fg} />}
          <Text style={[styles.btnText, { color: v.fg }]}>{label}</Text>
        </View>
      )}
    </PressScale>
  );
}

const BTN = {
  primary: { bg: Product.blueBright, fg: '#fff', border: Product.blueBright },
  secondary: { bg: '#fff', fg: Product.blue, border: '#D6E0F5' },
  danger: { bg: '#fff', fg: Tone.error.fg, border: '#F6CACA' },
  ghost: { bg: 'transparent', fg: Product.blue, border: 'transparent' },
};

/** Native confirm dialog (window.confirm on web). */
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

export const commonStyles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 18, ...CardShadow },
});

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: Product.bg },
  pageBody: { padding: 16, paddingBottom: 40 },
  sectionWrap: { marginTop: 18 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, paddingHorizontal: 2 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: UI.text },
  sectionAction: { fontSize: 13, fontWeight: '700', color: Product.blue },
  card: { backgroundColor: '#fff', borderRadius: 18, ...CardShadow },
  cardPad: { padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 13, gap: 12 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: '#EEF2F7' },
  rowIcon: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  rowTitle: { fontSize: 15, fontWeight: '700', color: UI.text },
  rowSub: { fontSize: 12.5, color: UI.textMuted, marginTop: 2 },
  rowMeta: { fontSize: 12, color: UI.textFaint, marginTop: 1 },
  rowValue: { fontSize: 15, fontWeight: '800', color: UI.text },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, alignSelf: 'flex-start' },
  pillText: { fontSize: 11, fontWeight: '700' },
  chipsRow: { gap: 8, paddingVertical: 2, paddingRight: 8 },
  chip: { paddingHorizontal: 14, height: 36, justifyContent: 'center', borderRadius: 18, backgroundColor: '#fff', borderWidth: 1, borderColor: UI.border },
  chipActive: { backgroundColor: Product.blueBright, borderColor: Product.blueBright },
  chipText: { fontSize: 13, fontWeight: '700', color: UI.textBody },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 14,
    paddingHorizontal: 14, height: 48, borderWidth: 1, borderColor: UI.border,
  },
  searchInput: { flex: 1, fontSize: 15, color: UI.text, height: '100%', outlineStyle: 'none' } as any,
  segment: { flexDirection: 'row', backgroundColor: '#E9EEF8', borderRadius: 14, padding: 4 },
  segBtn: { flex: 1, height: 38, borderRadius: 11, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 6 },
  segActive: { backgroundColor: '#fff', ...CardShadow },
  segText: { fontSize: 13, fontWeight: '700', color: UI.textMuted },
  segTextActive: { color: Product.blue },
  field: { marginBottom: 14 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: UI.textBody, marginBottom: 6 },
  inputBox: {
    flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, borderRadius: 12, borderWidth: 1,
    borderColor: UI.border, backgroundColor: UI.inputBg, paddingHorizontal: 14,
  },
  inputMulti: { alignItems: 'flex-start', paddingVertical: 12 },
  inputFocused: { borderColor: Product.blue, backgroundColor: '#fff' },
  inputError: { borderColor: '#EF4444' },
  input: { flex: 1, fontSize: 15, color: UI.text, paddingVertical: 12, outlineStyle: 'none' } as any,
  fieldError: { fontSize: 11.5, color: UI.danger, marginTop: 4, marginLeft: 2 },
  fieldHint: { fontSize: 11.5, color: UI.textMuted, marginTop: 4, marginLeft: 2 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', margin: -6 },
  kpiCell: { width: '50%', padding: 6 },
  kpi: { flex: 1, backgroundColor: '#fff', borderRadius: 18, padding: 16, minHeight: 124, ...CardShadow },
  kpiIcon: { width: 36, height: 36, borderRadius: 11, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  kpiValue: { fontSize: 22, fontWeight: '800', color: UI.text },
  kpiLabel: { fontSize: 12, color: UI.textMuted, marginTop: 2, fontWeight: '600' },
  kpiHint: { fontSize: 11, fontWeight: '700', marginTop: 6 },
  empty: { alignItems: 'center', paddingVertical: 40, paddingHorizontal: 24 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: UI.text, textAlign: 'center' },
  emptyMsg: { fontSize: 13, color: UI.textMuted, textAlign: 'center', marginTop: 6, lineHeight: 19 },
  emptyBtn: { marginTop: 16, paddingHorizontal: 20, height: 42, borderRadius: 12, backgroundColor: Product.blueBright, justifyContent: 'center' },
  emptyBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', borderRadius: 12, padding: 12 },
  noteText: { flex: 1, fontSize: 12.5, color: UI.textBody, lineHeight: 18 },
  btn: { height: 52, borderRadius: 14, borderWidth: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 18 },
  btnInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btnText: { fontSize: 15, fontWeight: '700' },
});
