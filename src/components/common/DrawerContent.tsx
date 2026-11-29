import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone } from '../../constants/colors';
import { BrandLogo } from '../brand/BrandLogo';
import { NxraFooter } from '../brand/NxraFooter';
import { Avatar, Tap, confirmAction, type IconName } from './primitives';
import { useAuthStore } from '../../store/authStore';
import { useLogout } from '../../hooks/useAuth';
import { ROLE_LABEL } from './routes';

export type DrawerItem = { label: string; icon: IconName; href: string; badge?: number };
export type DrawerGroup = { title?: string; items: DrawerItem[] };

const strip = (p: string) => p.replace(/\/\([^/]+\)/g, '').replace(/\/$/, '') || '/';

/** Sidebar body: logo, signed-in user card, grouped menu with active highlight, NXRA footer + logout. */
export function DrawerContent({ panelTitle, groups, onNavigate, profileHref }: {
  panelTitle: string; groups: DrawerGroup[]; onNavigate?: () => void; profileHref?: string;
}) {
  const router = useRouter();
  const pathname = strip(usePathname());
  const insets = useSafeAreaInsets();
  const profile = useAuthStore((s) => s.profile);
  const logout = useLogout();

  const go = (href: string) => {
    onNavigate?.();
    router.push(href as any);
  };
  const isActive = (href: string) => {
    const h = strip(href);
    return pathname === h || pathname.startsWith(`${h}/`);
  };
  const signOut = () =>
    confirmAction('Log out?', 'You will need your mobile number and password to sign in again.', 'Log out', () =>
      logout.mutate(undefined, { onSettled: () => router.replace('/') }), true);

  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 14 }]}>
      <View style={styles.top}>
        <BrandLogo size="sm" showTagline={false} horizontal />
        <Text style={styles.panel}>{panelTitle}</Text>
      </View>

      <Tap style={styles.user} onPress={profileHref ? () => go(profileHref) : undefined}>
        <Avatar name={profile?.full_name} url={profile?.avatar_url} size={42} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.userName} numberOfLines={1}>{profile?.full_name ?? 'Signed in'}</Text>
          <Text style={styles.userRole} numberOfLines={1}>{ROLE_LABEL[profile?.role ?? ''] ?? ''}{profile?.phone ? ` · ${profile.phone}` : ''}</Text>
        </View>
        {profileHref && <Ionicons name="chevron-forward" size={16} color={UI.textFaint} />}
      </Tap>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 12 }} showsVerticalScrollIndicator={false}>
        {groups.map((g, gi) => (
          <View key={g.title ?? gi} style={{ marginTop: gi === 0 ? 4 : 14 }}>
            {!!g.title && <Text style={styles.groupTitle}>{g.title}</Text>}
            {g.items.map((item) => {
              const active = isActive(item.href);
              return (
                <Tap
                  key={item.href} onPress={() => go(item.href)}
                  style={[styles.item, active && styles.itemActive]} pressedStyle={active ? undefined : { backgroundColor: '#F4F7FD' }}
                >
                  <View style={styles.itemIcon}>
                    <Ionicons name={item.icon} size={19} color={active ? Product.blue : UI.textMuted} />
                  </View>
                  <Text style={[styles.itemText, active && styles.itemTextActive]} numberOfLines={1}>{item.label}</Text>
                  {!!item.badge && item.badge > 0 && (
                    <View style={styles.badge}><Text style={styles.badgeText}>{item.badge > 99 ? '99+' : item.badge}</Text></View>
                  )}
                </Tap>
              );
            })}
          </View>
        ))}
      </ScrollView>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 10 }]}>
        <Tap onPress={signOut} style={styles.logout}>
          <View style={styles.itemIcon}><Ionicons name="log-out-outline" size={19} color={Tone.error.fg} /></View>
          <Text style={styles.logoutText}>Log out</Text>
        </Tap>
        <NxraFooter />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 14 },
  top: { paddingHorizontal: 6, marginBottom: 14 },
  panel: { fontSize: 11, fontWeight: '800', color: Product.blue, letterSpacing: 1, textTransform: 'uppercase', marginTop: 8 },
  user: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#F4F7FD', borderRadius: 16, padding: 12, marginBottom: 10 },
  userName: { fontSize: 15, fontWeight: '800', color: UI.text },
  userRole: { fontSize: 12, color: UI.textMuted, marginTop: 1 },
  groupTitle: { fontSize: 11, fontWeight: '800', color: UI.textFaint, letterSpacing: 0.8, textTransform: 'uppercase', marginLeft: 10, marginBottom: 6 },
  item: { flexDirection: 'row', alignItems: 'center', height: 46, paddingHorizontal: 10, borderRadius: 12, marginBottom: 2 },
  itemIcon: { width: 28, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  itemActive: { backgroundColor: UI.tint },
  itemText: { flex: 1, fontSize: 14.5, fontWeight: '600', color: UI.textBody },
  itemTextActive: { color: Product.blue, fontWeight: '800' },
  badge: { minWidth: 22, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: Tone.error.fg, justifyContent: 'center', alignItems: 'center' },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  bottom: { borderTopWidth: 1, borderTopColor: '#EEF2F7', paddingTop: 8 },
  logout: { flexDirection: 'row', alignItems: 'center', height: 46, paddingHorizontal: 10, borderRadius: 12 },
  logoutText: { fontSize: 14.5, fontWeight: '700', color: Tone.error.fg },
});
