import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, RefreshControl, Pressable, Modal, ActivityIndicator, TextInput,
  KeyboardAvoidingView, Platform, ViewStyle, Switch, Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Product, UI, Tone, CardShadow } from '../../constants/colors';
import { PageHeader } from '../common/PageHeader';
import { Pill, ToneName, IconName, PressScale, inr } from './kit';
import { api, fileUrl } from '../../lib/api';

/** White header for stack (detail/create) screens: back arrow, centered title, optional right action. */
export function ScreenHeader({ title, right }: { title: string; right?: React.ReactNode }) {
  return <PageHeader title={title} right={right} fallbackHref="/owner/dashboard" />;
}

export function HeaderAction({ icon, onPress, label }: { icon: IconName; onPress: () => void; label?: string }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} style={s.headerAction}>
      <Ionicons name={icon} size={20} color={Product.blue} />
      {!!label && <Text style={s.headerActionText}>{label}</Text>}
    </Pressable>
  );
}

/** Library selector used by Floors, Pricing and other per-library screens. */
export function LibraryPicker({ libraries, value, onChange, allowAll }: {
  libraries: { id: string; name: string }[]; value: string; onChange: (id: string) => void; allowAll?: boolean;
}) {
  const opts = [...(allowAll ? [{ label: 'All libraries', value: '' }] : []), ...libraries.map(l => ({ label: l.name, value: l.id }))];
  return <ChipScroll options={opts} value={value} onChange={onChange} />;
}

/** Scrollable page body with the standard background, gutters and pull-to-refresh. */
export function Page({ children, refreshing, onRefresh, padded = true, style }: {
  children: React.ReactNode; refreshing?: boolean; onRefresh?: () => void; padded?: boolean; style?: ViewStyle;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: Product.bg }}
      contentContainerStyle={[padded && { padding: 16 }, { paddingBottom: insets.bottom + 32 }, style]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={Product.blue} /> : undefined}
    >
      {children}
    </ScrollView>
  );
}

export function Card({ children, style, title, right }: { children: React.ReactNode; style?: ViewStyle | ViewStyle[]; title?: string; right?: React.ReactNode }) {
  return (
    <View style={[s.card, style as any]}>
      {(title || right) && (
        <View style={s.cardHead}>
          {!!title && <Text style={s.cardTitle}>{title}</Text>}
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={s.sectionHead}>
      <Text style={s.sectionTitle}>{title}</Text>
      {!!action && <Pressable onPress={onAction} hitSlop={8}><Text style={s.sectionAction}>{action}</Text></Pressable>}
    </View>
  );
}

/** Two-column KPI grid; values stay big and bold, labels small and muted. */
export function Kpi({ label, value, icon, tone = 'info', hint, onPress }: {
  label: string; value: string | number; icon: IconName; tone?: ToneName; hint?: string; onPress?: () => void;
}) {
  const t = Tone[tone];
  return (
    <PressScale onPress={onPress} style={s.kpi}>
      <View style={s.kpiTop}>
        <View style={[s.kpiIcon, { backgroundColor: t.bg }]}><Ionicons name={icon} size={17} color={t.fg} /></View>
        {!!hint && <Text style={[s.kpiHint, { color: t.fg }]} numberOfLines={1}>{hint}</Text>}
      </View>
      <Text style={s.kpiValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={s.kpiLabel} numberOfLines={1}>{label}</Text>
    </PressScale>
  );
}
export function KpiGrid({ children }: { children: React.ReactNode }) {
  return <View style={s.kpiGrid}>{children}</View>;
}

/** Vertical bar chart built from Views; labels are thinned automatically when there are many points. */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Short axis label: 2026-11-19 → "19 Nov", 2026-11 → "Nov", anything else unchanged. */
export function axisLabel(label: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(label)) return `${Number(label.slice(8, 10))} ${MONTHS[Number(label.slice(5, 7)) - 1] ?? ''}`.trim();
  if (/^\d{4}-\d{2}$/.test(label)) return MONTHS[Number(label.slice(5)) - 1] ?? label;
  return label;
}

export function BarChart({ data, height = 150, money = true, color = Product.blueBright }: {
  data: { label: string; value: number }[]; height?: number; money?: boolean; color?: string;
}) {
  if (!data.length) return <Text style={s.chartEmpty}>No data for this period</Text>;
  const max = Math.max(...data.map(d => d.value), 1);
  const peak = data.reduce((a, b) => (b.value > a.value ? b : a), data[0]!);
  // Labels sit under groups of bars so each one has room; at most ~5 labels across a phone screen.
  const group = Math.max(1, Math.ceil(data.length / 5));
  const groups = Array.from({ length: Math.ceil(data.length / group) }, (_, g) => ({ label: data[g * group]!.label, size: Math.min(group, data.length - g * group) }));
  return (
    <View>
      <Text style={s.chartPeak}>Peak {money ? inr(peak.value, true) : peak.value} · {axisLabel(peak.label)}</Text>
      <View style={[s.chartRow, { height }]}>
        {data.map((d, i) => (
          <View key={`${d.label}-${i}`} style={s.chartCol}>
            <View style={[s.chartBar, { height: `${Math.max(2, (d.value / max) * 100)}%`, backgroundColor: d === peak ? color : `${color}99` }]} />
          </View>
        ))}
      </View>
      <View style={s.chartLabels}>
        {groups.map((g, i) => (
          <Text key={`${g.label}-l-${i}`} style={[s.chartLabel, { flex: g.size }]} numberOfLines={1}>{axisLabel(g.label)}</Text>
        ))}
      </View>
    </View>
  );
}

/** Horizontal ranked bars — used for branch / method / shift comparisons. */
export function RankBars({ data, money = true }: { data: { label: string; value: number }[]; money?: boolean }) {
  if (!data.length) return <Text style={s.chartEmpty}>No data for this period</Text>;
  const max = Math.max(...data.map(d => d.value), 1);
  return (
    <View style={{ gap: 12 }}>
      {data.map((d, i) => (
        <View key={`${d.label}-${i}`}>
          <View style={s.rankHead}>
            <Text style={s.rankLabel} numberOfLines={1}>{d.label}</Text>
            <Text style={s.rankValue}>{money ? inr(d.value) : d.value}</Text>
          </View>
          <View style={s.rankTrack}><View style={[s.rankFill, { width: `${Math.max(2, (d.value / max) * 100)}%` }]} /></View>
        </View>
      ))}
    </View>
  );
}

/** Scrollable single-select chip row (filters, tabs with many options). */
export function ChipScroll<T extends string>({ options, value, onChange, style }: {
  options: { label: string; value: T; count?: number }[]; value: T; onChange: (v: T) => void; style?: ViewStyle;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[{ gap: 8, paddingRight: 16 }, style]}>
      {options.map(o => {
        const active = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={[s.chip, active && s.chipActive]}>
            <Text style={[s.chipText, active && { color: '#fff' }]}>
              {o.label}{o.count !== undefined ? ` (${o.count})` : ''}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Multi-select chips (facilities, working days). */
export function MultiChips({ options, value, onChange }: { options: { label: string; value: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <View style={s.wrapChips}>
      {options.map(o => {
        const on = value.includes(o.value);
        return (
          <Pressable key={o.value} onPress={() => onChange(on ? value.filter(v => v !== o.value) : [...value, o.value])} style={[s.chip, on && s.chipActive]}>
            {on && <Ionicons name="checkmark" size={14} color="#fff" style={{ marginRight: 4 }} />}
            <Text style={[s.chipText, on && { color: '#fff' }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Search({ value, onChange, placeholder = 'Search' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <View style={s.search}>
      <Ionicons name="search" size={18} color={UI.textFaint} />
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={UI.textFaint}
        style={s.searchInput} autoCorrect={false} returnKeyType="search" />
      {!!value && <Pressable onPress={() => onChange('')} hitSlop={8}><Ionicons name="close-circle" size={18} color={UI.textFaint} /></Pressable>}
    </View>
  );
}

/** One list row inside a white card: title + up to two meta lines + right value / pill. */
export function ListItem({ title, meta, meta2, right, rightSub, pill, icon, tone = 'info', avatar, onPress, last }: {
  title: string; meta?: string | null; meta2?: string | null; right?: string | null; rightSub?: string | null;
  pill?: { label: string; tone: ToneName } | null; icon?: IconName; tone?: ToneName; avatar?: { name: string; url?: string | null };
  onPress?: () => void; last?: boolean;
}) {
  const t = Tone[tone];
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [s.item, !last && s.itemBorder, pressed && { backgroundColor: '#F6F8FD' }]}>
      {avatar ? <Avatar name={avatar.name} url={avatar.url} /> :
        icon ? <View style={[s.itemIcon, { backgroundColor: t.bg }]}><Ionicons name={icon} size={18} color={t.fg} /></View> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.itemTitle} numberOfLines={1}>{title}</Text>
        {!!meta && <Text style={s.itemMeta} numberOfLines={1}>{meta}</Text>}
        {!!meta2 && <Text style={s.itemMeta} numberOfLines={1}>{meta2}</Text>}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4, maxWidth: '45%' }}>
        {!!right && <Text style={s.itemRight} numberOfLines={1}>{right}</Text>}
        {!!rightSub && <Text style={s.itemMeta} numberOfLines={1}>{rightSub}</Text>}
        {pill && <Pill label={pill.label} tone={pill.tone} />}
      </View>
      {onPress && !right && !pill && <Ionicons name="chevron-forward" size={18} color={UI.textFaint} />}
    </Pressable>
  );
}

export function ListCard({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.listCard, style]}>{children}</View>;
}

export function Avatar({ name, url, size = 40 }: { name: string; url?: string | null; size?: number }) {
  const initials = name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('') || '?';
  if (url) return <Image source={{ uri: url }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: UI.tint }} />;
  return (
    <View style={[s.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[s.avatarText, { fontSize: size * 0.36 }]}>{initials}</Text>
    </View>
  );
}

/** Label/value line for detail screens. */
export function InfoRow({ label, value, icon, last }: { label: string; value?: string | number | null; icon?: IconName; last?: boolean }) {
  const text = value === undefined || value === null || value === '' ? '—' : String(value);
  // Long values (addresses, emails, lists) go under the label so they never break mid-word in a narrow column.
  const stacked = text.length > 24 || text.includes('@') || text.includes('\n');
  return (
    <View style={[s.info, !last && s.itemBorder]}>
      {icon && <Ionicons name={icon} size={17} color={UI.textMuted} style={{ marginTop: 1 }} />}
      {stacked ? (
        <View style={{ flex: 1 }}>
          <Text style={[s.infoLabel, { width: undefined }]}>{label}</Text>
          <Text style={[s.infoValue, { textAlign: 'left', marginTop: 3 }]}>{text}</Text>
        </View>
      ) : (
        <>
          <Text style={s.infoLabel}>{label}</Text>
          <Text style={s.infoValue} numberOfLines={2}>{text}</Text>
        </>
      )}
    </View>
  );
}

export function SwitchRow({ label, hint, value, onChange, last }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; last?: boolean }) {
  return (
    <View style={[s.info, { alignItems: 'center' }, !last && s.itemBorder]}>
      <View style={{ flex: 1 }}>
        <Text style={s.switchLabel}>{label}</Text>
        {!!hint && <Text style={s.itemMeta}>{hint}</Text>}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: Product.blueBright, false: '#CBD5E1' }} thumbColor="#fff" />
    </View>
  );
}

export function Loading() {
  return <View style={s.center}><ActivityIndicator color={Product.blue} /></View>;
}

export function SkeletonList({ rows = 5 }: { rows?: number }) {
  return (
    <View style={s.listCard}>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={[s.item, i < rows - 1 && s.itemBorder]}>
          <View style={[s.itemIcon, { backgroundColor: UI.skeleton }]} />
          <View style={{ flex: 1, gap: 6 }}>
            <View style={{ height: 12, width: '55%', borderRadius: 6, backgroundColor: UI.skeleton }} />
            <View style={{ height: 10, width: '35%', borderRadius: 5, backgroundColor: UI.skeleton }} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function Empty({ icon = 'file-tray-outline', title, text, action, onAction }: {
  icon?: IconName; title: string; text?: string; action?: string; onAction?: () => void;
}) {
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}><Ionicons name={icon} size={26} color={Product.blue} /></View>
      <Text style={s.emptyTitle}>{title}</Text>
      {!!text && <Text style={s.emptyText}>{text}</Text>}
      {!!action && <Pressable onPress={onAction} style={s.emptyBtn}><Text style={s.emptyBtnText}>{action}</Text></Pressable>}
    </View>
  );
}

export function ErrorView({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <Empty icon="cloud-offline-outline" title="Couldn't load this" text={message ?? 'Check your connection and try again.'}
      action={onRetry ? 'Try again' : undefined} onAction={onRetry} />
  );
}

/** Wraps a react-query result: skeleton while loading, error with retry, otherwise children. */
export function QueryState({ query, children, skeleton = 5 }: { query: { isLoading: boolean; isError: boolean; error?: unknown; refetch: () => void }; children: React.ReactNode; skeleton?: number }) {
  if (query.isLoading) return <SkeletonList rows={skeleton} />;
  if (query.isError) return <ErrorView message={query.error instanceof Error ? query.error.message : undefined} onRetry={query.refetch} />;
  return <>{children}</>;
}

/** Bottom sheet modal for quick forms and details. */
export function Sheet({ visible, onClose, title, children, footer }: {
  visible: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={s.backdrop} onPress={onClose} />
        <View style={[s.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={s.grabber} />
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle} numberOfLines={1}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10} style={s.sheetClose}><Ionicons name="close" size={20} color={UI.textBody} /></Pressable>
          </View>
          <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer && <View style={{ marginTop: 12 }}>{footer}</View>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Picks an image from the device, uploads it to /files and reports the stored URL. */
export function ImageField({ label, value, onChange, round }: { label: string; value?: string | null; onChange: (url: string | null) => void; round?: boolean }) {
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const pick = async () => {
    setErr(null);
    const ImagePicker = require('expo-image-picker') as typeof import('expo-image-picker');
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7, allowsEditing: true, aspect: [1, 1] });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    setBusy(true);
    try {
      const { url } = await api.upload({ uri: a.uri, name: a.fileName ?? undefined, mimeType: a.mimeType ?? undefined });
      onChange(url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Upload failed');
    } finally { setBusy(false); }
  };
  const uri = fileUrl(value);
  return (
    <View style={{ marginBottom: 14 }}>
      <FieldLabel text={label} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Pressable onPress={pick} style={[s.imgBox, round && { borderRadius: 40 }]}>
          {uri ? <Image source={{ uri }} style={[s.img, round && { borderRadius: 40 }]} /> :
            busy ? <ActivityIndicator color={Product.blue} /> : <Ionicons name="image-outline" size={26} color={Product.blue} />}
        </Pressable>
        <View style={{ flex: 1, gap: 6 }}>
          <Pressable onPress={pick} disabled={busy}><Text style={s.imgAction}>{busy ? 'Uploading…' : uri ? 'Change image' : 'Upload image'}</Text></Pressable>
          {!!uri && !busy && <Pressable onPress={() => onChange(null)}><Text style={[s.imgAction, { color: UI.danger }]}>Remove</Text></Pressable>}
          {!!err && <Text style={{ fontSize: 12, color: UI.danger }}>{err}</Text>}
        </View>
      </View>
    </View>
  );
}

/** "Excel" + "PDF" download buttons for any export endpoint that takes `format=xlsx|pdf`. */
export function ExportButtons({ path, params, filename }: { path: string; params?: Record<string, any>; filename: string }) {
  const [busy, setBusy] = React.useState<'xlsx' | 'pdf' | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const run = async (format: 'xlsx' | 'pdf') => {
    setBusy(format); setErr(null);
    try { await api.download(path, `${filename}.${format}`, { ...(params ?? {}), format }); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Download failed'); }
    finally { setBusy(null); }
  };
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {(['xlsx', 'pdf'] as const).map(f => (
          <Pressable key={f} onPress={() => run(f)} disabled={!!busy} style={s.exportBtn}>
            {busy === f ? <ActivityIndicator size="small" color={Product.blue} /> :
              <Ionicons name={f === 'xlsx' ? 'grid-outline' : 'document-text-outline'} size={17} color={Product.blue} />}
            <Text style={s.exportText}>{f === 'xlsx' ? 'Excel' : 'PDF'}</Text>
          </Pressable>
        ))}
      </View>
      {!!err && <Text style={{ fontSize: 12, color: UI.danger, marginTop: 6 }}>{err}</Text>}
    </View>
  );
}

export function FieldLabel({ text, required }: { text: string; required?: boolean }) {
  return <Text style={s.fieldLabel}>{text}{required && <Text style={{ color: '#EF4444' }}> *</Text>}</Text>;
}

// ── status → tone mapping used by every list ─────────────────────────
const TONES: Record<string, ToneName> = {
  active: 'success', approved: 'success', paid: 'success', resolved: 'success', completed: 'success', present: 'success', gps_verified: 'success', delivered: 'success', available: 'success',
  pending: 'warning', partial: 'warning', in_progress: 'warning', expiring: 'warning', unpaid: 'warning', reserved: 'warning', scheduled: 'warning',
  rejected: 'error', expired: 'error', overdue: 'error', urgent: 'error', suspended: 'error', gps_failed: 'error', absent: 'error', maintenance: 'error', occupied: 'info',
  inactive: 'neutral', cancelled: 'neutral', blocked: 'neutral', refund: 'neutral', refunded: 'neutral', manual: 'purple', escalated: 'purple',
};
export const toneFor = (status?: string | null): ToneName => TONES[(status ?? '').toLowerCase()] ?? 'info';
export const labelFor = (status?: string | null) =>
  (status ?? '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) || '—';
export function StatusPill({ status }: { status?: string | null }) {
  return <Pill label={labelFor(status)} tone={toneFor(status)} />;
}

export const WEEK_DAYS = [
  { label: 'Mon', value: 'monday' }, { label: 'Tue', value: 'tuesday' }, { label: 'Wed', value: 'wednesday' },
  { label: 'Thu', value: 'thursday' }, { label: 'Fri', value: 'friday' }, { label: 'Sat', value: 'saturday' }, { label: 'Sun', value: 'sunday' },
];

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 10, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#EEF2F7' },
  headerBtn: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800', color: UI.text },
  headerAction: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, height: 40 },
  headerActionText: { color: Product.blue, fontWeight: '800', fontSize: 14 },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 16, ...CardShadow },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: UI.text },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 22, marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: UI.text },
  sectionAction: { fontSize: 13, fontWeight: '700', color: Product.blue },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  kpi: { width: '48.4%', backgroundColor: '#fff', borderRadius: 18, padding: 14, ...CardShadow },
  kpiTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  kpiIcon: { width: 34, height: 34, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
  kpiHint: { fontSize: 11, fontWeight: '700', flexShrink: 1, marginLeft: 6 },
  kpiValue: { fontSize: 21, fontWeight: '800', color: UI.text },
  kpiLabel: { fontSize: 12, color: UI.textMuted, marginTop: 2, fontWeight: '600' },
  chartEmpty: { fontSize: 13, color: UI.textMuted, textAlign: 'center', paddingVertical: 24 },
  chartPeak: { fontSize: 12, color: UI.textMuted, marginBottom: 10, fontWeight: '600' },
  chartRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  chartCol: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  chartBar: { width: '100%', borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  chartLabels: { flexDirection: 'row', marginTop: 8 },
  chartLabel: { fontSize: 10, color: UI.textMuted, textAlign: 'left', fontWeight: '600' },
  rankHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6, gap: 8 },
  rankLabel: { flex: 1, fontSize: 13, fontWeight: '600', color: UI.textBody },
  rankValue: { fontSize: 13, fontWeight: '800', color: UI.text },
  rankTrack: { height: 8, borderRadius: 4, backgroundColor: '#E9EEF8', overflow: 'hidden' },
  rankFill: { height: '100%', borderRadius: 4, backgroundColor: Product.blueBright },
  chip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: UI.border },
  chipActive: { backgroundColor: Product.blueBright, borderColor: Product.blueBright },
  chipText: { fontSize: 13, fontWeight: '700', color: UI.textBody },
  wrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 14, backgroundColor: '#fff', paddingHorizontal: 14, borderWidth: 1, borderColor: UI.border },
  searchInput: { flex: 1, fontSize: 14, color: UI.text, height: '100%', outlineStyle: 'none' } as any,
  listCard: { backgroundColor: '#fff', borderRadius: 18, overflow: 'hidden', ...CardShadow },
  item: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 13, gap: 12 },
  itemBorder: { borderBottomWidth: 1, borderBottomColor: '#EEF2F7' },
  itemIcon: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  itemTitle: { fontSize: 15, fontWeight: '700', color: UI.text },
  itemMeta: { fontSize: 12, color: UI.textMuted, marginTop: 2 },
  itemRight: { fontSize: 15, fontWeight: '800', color: UI.text },
  avatar: { backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: Product.blue, fontWeight: '800' },
  info: { flexDirection: 'row', gap: 10, paddingVertical: 12, alignItems: 'flex-start' },
  infoLabel: { width: 118, fontSize: 13, color: UI.textMuted, fontWeight: '600' },
  infoValue: { flex: 1, fontSize: 14, color: UI.text, fontWeight: '600', textAlign: 'right' },
  switchLabel: { fontSize: 14, fontWeight: '700', color: UI.text },
  center: { paddingVertical: 48, alignItems: 'center' },
  empty: { alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: UI.text, textAlign: 'center' },
  emptyText: { fontSize: 13, color: UI.textMuted, textAlign: 'center', marginTop: 6, lineHeight: 19 },
  emptyBtn: { marginTop: 16, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, backgroundColor: UI.tint },
  emptyBtnText: { color: Product.blue, fontWeight: '800', fontSize: 13 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 18, paddingTop: 8 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#D6DEEB', marginBottom: 10 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  sheetTitle: { flex: 1, fontSize: 17, fontWeight: '800', color: UI.text },
  sheetClose: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#F1F5F9', justifyContent: 'center', alignItems: 'center' },
  imgBox: { width: 72, height: 72, borderRadius: 18, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  img: { width: 72, height: 72, borderRadius: 18 },
  imgAction: { fontSize: 14, fontWeight: '700', color: Product.blue },
  exportBtn: { flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', height: 44, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#CBD5E1' },
  exportText: { fontSize: 14, fontWeight: '800', color: Product.blue },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: UI.textBody, marginBottom: 8, marginTop: 4 },
});
