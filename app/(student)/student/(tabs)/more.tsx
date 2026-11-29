import React from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, Alert, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../../../src/constants/colors';
import { NxraFooter } from '../../../../src/components/brand/NxraFooter';
import { useAuthStore } from '../../../../src/store/authStore';
import { useLogout } from '../../../../src/hooks/useAuth';
import { useStudentDashboard } from '../../../../src/hooks/useStudent';
import { StudentScreen, WhiteCard, MenuRow, SectionTitle, StatusPill, nameOf } from '../../../../src/components/student/ui';

export default function MoreScreen() {
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const dash = useStudentDashboard();
  const logout = useLogout();
  const go = (path: string) => () => router.push(path as any);

  const name = dash.data?.profile?.name ?? profile?.full_name ?? 'Student';
  const photo = dash.data?.profile?.photo ?? profile?.avatar_url ?? null;
  const code = dash.data?.profile?.student_code ?? (profile as any)?.student_code;
  const unread = (dash.data?.notifications ?? []).filter((n) => !n.is_read).length;
  const initials = name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();

  const confirmLogout = () => {
    const out = () => logout.mutate(undefined, { onSettled: () => router.replace('/') });
    if (Platform.OS === 'web') { out(); return; }
    Alert.alert('Log out', 'Do you want to log out of LivConnect?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: out },
    ]);
  };

  return (
    <StudentScreen title="More" showBack={false}>
      <TouchableOpacity style={s.profile} onPress={go('/student/profile')} activeOpacity={0.8}>
        {photo ? <Image source={{ uri: photo }} style={s.avatar} /> : <View style={[s.avatar, s.avatarFb]}><Text style={s.avatarText}>{initials}</Text></View>}
        <View style={{ flex: 1 }}>
          <Text style={s.name} numberOfLines={1}>{name}</Text>
          <Text style={s.sub}>{code ? `Student ID · ${code}` : profile?.phone ?? ''}</Text>
          <Text style={s.sub} numberOfLines={1}>{nameOf(dash.data?.membership?.library) ?? 'No library yet'}</Text>
        </View>
        {dash.data?.membership?.status ? <StatusPill status={dash.data.membership.status} /> : <Ionicons name="chevron-forward" size={18} color={UI.textFaint} />}
      </TouchableOpacity>

      <SectionTitle title="Library" />
      <WhiteCard style={s.group}>
        <MenuRow icon="card-outline" label="My membership" sub="Seat, shift, expiry & renewal" onPress={go('/student/membership')} tone="success" />
        <MenuRow icon="document-text-outline" label="My booking requests" sub="Track pending and approved requests" onPress={go('/student/bookings')} tone="info" />
        <MenuRow icon="grid-outline" label="Book a seat" sub="Choose floor, shift and seat" onPress={go('/student/book')} tone="purple" />
        <MenuRow icon="receipt-outline" label="Payments & receipts" sub="Paid at the library" onPress={go('/student/payments')} tone="warning" last />
      </WhiteCard>

      <SectionTitle title="My space" />
      <WhiteCard style={s.group}>
        <MenuRow icon="chatbox-ellipses-outline" label="My complaints" onPress={go('/student/complaints')} tone="error" />
        <MenuRow icon="document-outline" label="Personal notes" onPress={go('/student/notes')} tone="info" />
        <MenuRow icon="notifications-outline" label="Notifications & announcements" onPress={go('/student/notifications')} badge={unread} tone="purple" last />
      </WhiteCard>

      <SectionTitle title="Account" />
      <WhiteCard style={s.group}>
        <MenuRow icon="person-outline" label="Profile & settings" sub="Edit profile, password, sessions" onPress={go('/student/profile')} />
        <MenuRow icon="help-circle-outline" label="Help & support" sub="Contact librarian, report an issue" onPress={go('/student/support')} tone="success" />
        <MenuRow icon="log-out-outline" label="Log out" onPress={confirmLogout} danger last />
      </WhiteCard>

      <NxraFooter style={{ marginTop: 22 }} />
    </StudentScreen>
  );
}

const s = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', borderRadius: 20, padding: 16, shadowColor: '#1E3A8A', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  avatar: { width: 58, height: 58, borderRadius: 29 },
  avatarFb: { backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: 20, fontWeight: '800', color: Product.blue },
  name: { fontSize: 17, fontWeight: '800', color: UI.text },
  sub: { fontSize: 12.5, color: UI.textMuted, marginTop: 2 },
  group: { padding: 0, overflow: 'hidden' },
});
