import React from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, Image } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, CardShadow, Tone } from '../../../../src/constants/colors';
import { BrandLogo } from '../../../../src/components/brand/BrandLogo';
import { NotificationsBell } from '../../../../src/components/common';
import { useStudentDashboard } from '../../../../src/hooks/useStudent';
import { useAuthStore } from '../../../../src/store/authStore';
import {
  SectionTitle, StatusPill, WhiteCard, InfoTile, TileGrid, ErrorBlock, LoadingBlock,
  nameOf, fmtDate, fmtMoney, fmtTime, fmtRange, fmtDateTime, titleCase, type IconName,
} from '../../../../src/components/student/ui';

const ACTIONS: { label: string; icon: IconName; route: string; tone: keyof typeof Tone }[] = [
  { label: 'Explore', icon: 'compass', route: '/student/explore', tone: 'info' },
  { label: 'Book a seat', icon: 'grid', route: '/student/explore', tone: 'purple' },
  { label: 'Membership', icon: 'card', route: '/student/membership', tone: 'success' },
  { label: 'Attendance', icon: 'location', route: '/student/attendance', tone: 'warning' },
  { label: 'Payments', icon: 'receipt', route: '/student/payments', tone: 'info' },
  { label: 'Add task', icon: 'add-circle', route: '/student/todo-edit', tone: 'success' },
  { label: 'Complaint', icon: 'chatbox-ellipses', route: '/student/complaint-new', tone: 'error' },
  { label: 'Bookings', icon: 'time', route: '/student/bookings', tone: 'neutral' },
];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function StudentHome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const profile = useAuthStore((s) => s.profile);
  const { data, isLoading, isError, refetch, isRefetching } = useStudentDashboard();

  const name = data?.profile?.name ?? data?.profile?.full_name ?? profile?.full_name ?? 'Student';
  const photo = data?.profile?.photo ?? data?.profile?.avatar_url ?? profile?.avatar_url ?? null;
  const studentId = data?.profile?.student_code ?? (profile as any)?.student_code ?? null;
  const m = data?.membership ?? null;
  const today = data?.today_attendance;
  const todos = data?.todos;
  const initials = name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();

  return (
    <View style={s.flex}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor="#fff" />}
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        <LinearGradient colors={[Product.headerFrom, Product.headerTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={[s.hero, { paddingTop: insets.top + 14 }]}>
          <View style={s.bubble} />
          <View style={s.heroTop}>
            <BrandLogo size="sm" variant="light" showTagline={false} horizontal />
            <NotificationsBell href="/student/notifications" light />
          </View>

          <View style={s.welcome}>
            {photo ? <Image source={{ uri: photo }} style={s.avatar} /> : (
              <View style={[s.avatar, s.avatarFallback]}><Text style={s.avatarText}>{initials}</Text></View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={s.hello}>{greeting()},</Text>
              <Text style={s.name} numberOfLines={1}>{name}</Text>
              {studentId ? <Text style={s.idText}>ID · {studentId}</Text> : null}
            </View>
          </View>

          <View style={s.libraryStrip}>
            <Ionicons name="library-outline" size={16} color="#fff" />
            <Text style={s.libraryText} numberOfLines={1}>{nameOf(m?.library) ?? 'No library yet'}</Text>
            {m?.status ? <View style={s.heroPill}><Text style={s.heroPillText}>{titleCase(m.status)}</Text></View> : null}
          </View>
        </LinearGradient>

        <View style={s.body}>
          {isLoading ? <LoadingBlock /> : isError ? <ErrorBlock onRetry={refetch} /> : (
            <>
              {m ? (
                <TileGrid>
                  <InfoTile icon="library" label="My Library" value={nameOf(m.library) ?? '—'} tone="info" />
                  <InfoTile icon="layers" label="My Floor" value={nameOf(m.floor) ?? '—'} tone="purple" />
                  <InfoTile icon="grid" label="My Seat" value={nameOf(m.seat) ?? '—'} tone="success" />
                  <InfoTile icon="time" label="My Shift" value={nameOf(m.shift) ?? '—'} tone="warning" />
                  <InfoTile icon="card" label="Membership" value={titleCase(m.status)} tone={m.status === 'active' ? 'success' : m.status === 'expired' ? 'error' : 'warning'} />
                  <InfoTile icon="calendar" label="Expiry Date" value={fmtDate(m.expiry_date)} tone="info" />
                  <InfoTile icon="wallet" label="Payment Status" value={titleCase(m.payment_status ?? 'pending')}
                    tone={m.payment_status === 'paid' ? 'success' : m.payment_status === 'partial' ? 'warning' : 'error'} />
                  <InfoTile icon="cash" label="Remaining Fees" value={fmtMoney(m.remaining_fees)} tone={(m.remaining_fees ?? 0) > 0 ? 'error' : 'success'} />
                </TileGrid>
              ) : (
                <WhiteCard style={s.joinCard}>
                  <View style={s.joinIcon}><Ionicons name="compass" size={26} color={Product.blue} /></View>
                  <Text style={s.joinTitle}>Find your reading space</Text>
                  <Text style={s.joinText}>Explore libraries near you, pick a seat and shift, and send a booking request.</Text>
                  <TouchableOpacity style={s.joinBtn} onPress={() => router.push('/student/explore' as any)} activeOpacity={0.85}>
                    <Text style={s.joinBtnText}>Explore libraries</Text>
                    <Ionicons name="arrow-forward" size={16} color="#fff" />
                  </TouchableOpacity>
                </WhiteCard>
              )}

              <SectionTitle title="Quick actions" />
              <WhiteCard style={s.actions}>
                {ACTIONS.map((a) => (
                  <TouchableOpacity key={a.label} style={s.action} onPress={() => router.push(a.route as any)} activeOpacity={0.7}>
                    <View style={[s.actionIcon, { backgroundColor: Tone[a.tone].bg }]}>
                      <Ionicons name={a.icon} size={20} color={Tone[a.tone].fg} />
                    </View>
                    <Text style={s.actionLabel} numberOfLines={1}>{a.label}</Text>
                  </TouchableOpacity>
                ))}
              </WhiteCard>

              <SectionTitle title="Today's attendance" />
              <WhiteCard style={s.attCard}>
                <View style={[s.attIcon, { backgroundColor: today?.check_in_time ? Tone.success.bg : UI.tint }]}>
                  <Ionicons name={today?.check_in_time ? 'checkmark-circle' : 'location'} size={24}
                    color={today?.check_in_time ? Tone.success.fg : Product.blue} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.attTitle}>{today?.check_in_time ? `Checked in at ${fmtTime(today.check_in_time)}` : 'Not checked in'}</Text>
                  <Text style={s.attSub}>
                    {today?.check_in_time
                      ? `GPS: ${titleCase(today.verification ?? 'verified')}`
                      : m ? `${nameOf(m.shift) ?? 'Your shift'} · ${fmtRange(m.shift_start, m.shift_end)}` : 'Join a library to mark attendance'}
                  </Text>
                </View>
                {!today?.check_in_time && m ? (
                  <TouchableOpacity style={s.smallBtn} onPress={() => router.push('/student/attendance' as any)}>
                    <Text style={s.smallBtnText}>Check in</Text>
                  </TouchableOpacity>
                ) : today?.status ? <StatusPill status={today.status} /> : null}
              </WhiteCard>

              <SectionTitle title="To-do" action="Open" onAction={() => router.push('/student/todo' as any)} />
              <WhiteCard>
                <View style={s.todoStats}>
                  <TodoStat label="Pending today" value={todos?.today_pending ?? 0} color={Tone.warning.fg} />
                  <View style={s.vDivider} />
                  <TodoStat label="Completed" value={todos?.completed ?? 0} color={Tone.success.fg} />
                  <View style={s.vDivider} />
                  <TodoStat label="Upcoming" value={todos?.upcoming?.length ?? 0} color={Product.blue} />
                </View>
                {(todos?.upcoming ?? []).slice(0, 3).map((t) => (
                  <View key={t.id} style={s.todoRow}>
                    <Ionicons name="ellipse-outline" size={16} color={UI.textFaint} />
                    <Text style={s.todoTitle} numberOfLines={1}>{t.title}</Text>
                    <Text style={s.todoDue}>{t.due_date ? fmtDate(t.due_date, false) : ''}</Text>
                  </View>
                ))}
              </WhiteCard>

              <SectionTitle title="Notifications" action="See all" onAction={() => router.push('/student/notifications' as any)} />
              <WhiteCard style={{ paddingVertical: 4 }}>
                {(data?.notifications ?? []).length === 0 ? (
                  <Text style={s.none}>You're all caught up.</Text>
                ) : (data?.notifications ?? []).slice(0, 4).map((n, i, arr) => (
                  <View key={n.id} style={[s.notif, i < arr.length - 1 && s.notifDivider]}>
                    {!n.is_read && <View style={s.unread} />}
                    <View style={{ flex: 1 }}>
                      <Text style={s.notifTitle} numberOfLines={1}>{n.title}</Text>
                      <Text style={s.notifBody} numberOfLines={2}>{n.body ?? n.message}</Text>
                    </View>
                    <Text style={s.notifTime}>{fmtDateTime(n.created_at)}</Text>
                  </View>
                ))}
              </WhiteCard>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function TodoStat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={s.todoStat}>
      <Text style={[s.todoStatValue, { color }]}>{value}</Text>
      <Text style={s.todoStatLabel}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Product.bg },
  hero: { paddingHorizontal: 18, paddingBottom: 20, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: 'hidden' },
  bubble: { position: 'absolute', width: 240, height: 240, borderRadius: 120, backgroundColor: 'rgba(255,255,255,0.07)', top: -90, right: -70 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bell: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', justifyContent: 'center', alignItems: 'center' },
  dot: { position: 'absolute', top: 9, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: '#F87171', borderWidth: 1.5, borderColor: '#1E40AF' },
  welcome: { flexDirection: 'row', alignItems: 'center', marginTop: 20 },
  avatar: { width: 56, height: 56, borderRadius: 28, marginRight: 14, borderWidth: 2, borderColor: 'rgba(255,255,255,0.6)' },
  avatarFallback: { backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: Product.blue, fontWeight: '800', fontSize: 19 },
  hello: { color: 'rgba(255,255,255,0.75)', fontSize: 13 },
  name: { color: '#fff', fontSize: 22, fontWeight: '800' },
  idText: { color: '#BFDBFE', fontSize: 12, fontWeight: '600', marginTop: 2 },
  libraryStrip: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  libraryText: { flex: 1, color: '#fff', fontWeight: '700', fontSize: 14 },
  heroPill: { backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 },
  heroPillText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  body: { paddingHorizontal: 16, paddingTop: 18 },
  joinCard: { alignItems: 'center', paddingVertical: 26 },
  joinIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  joinTitle: { fontSize: 17, fontWeight: '800', color: UI.text },
  joinText: { fontSize: 13, color: UI.textMuted, textAlign: 'center', marginTop: 6, lineHeight: 19, paddingHorizontal: 10 },
  joinBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, backgroundColor: Product.blueBright, paddingHorizontal: 20, height: 46, borderRadius: 14 },
  joinBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 6, paddingVertical: 10 },
  action: { width: '25%', alignItems: 'center', paddingVertical: 10 },
  actionIcon: { width: 46, height: 46, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginBottom: 6 },
  actionLabel: { fontSize: 11.5, color: UI.textBody, fontWeight: '600' },
  attCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  attIcon: { width: 46, height: 46, borderRadius: 23, justifyContent: 'center', alignItems: 'center' },
  attTitle: { fontSize: 15, fontWeight: '700', color: UI.text },
  attSub: { fontSize: 12, color: UI.textMuted, marginTop: 2 },
  smallBtn: { backgroundColor: Product.blueBright, borderRadius: 12, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  smallBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  todoStats: { flexDirection: 'row', alignItems: 'center' },
  todoStat: { flex: 1, alignItems: 'center' },
  todoStatValue: { fontSize: 22, fontWeight: '800' },
  todoStatLabel: { fontSize: 11.5, color: UI.textMuted, marginTop: 2, fontWeight: '600' },
  vDivider: { width: 1, height: 34, backgroundColor: '#EEF2F7' },
  todoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#EEF2F7' },
  todoTitle: { flex: 1, fontSize: 14, color: UI.text, fontWeight: '500' },
  todoDue: { fontSize: 12, color: UI.textMuted },
  none: { textAlign: 'center', color: UI.textMuted, paddingVertical: 18, fontSize: 13 },
  notif: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 12 },
  notifDivider: { borderBottomWidth: 1, borderBottomColor: '#EEF2F7' },
  unread: { width: 8, height: 8, borderRadius: 4, backgroundColor: Product.blueBright, marginTop: 6 },
  notifTitle: { fontSize: 14, fontWeight: '700', color: UI.text },
  notifBody: { fontSize: 12.5, color: UI.textMuted, marginTop: 2, lineHeight: 17 },
  notifTime: { fontSize: 11, color: UI.textFaint },
});
