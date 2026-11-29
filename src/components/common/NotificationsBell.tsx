import React from 'react';
import { View, Pressable, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { UI } from '../../constants/colors';
import { useUnreadCount } from '../../hooks/useNotifications';

/** Bell with unread badge; opens the panel's notifications screen. */
export function NotificationsBell({ href, light = false }: { href: string; light?: boolean }) {
  const router = useRouter();
  const unread = useUnreadCount();
  const n = unread.data ?? 0;
  return (
    <Pressable
      onPress={() => router.push(href as any)} hitSlop={8} accessibilityLabel="Notifications"
      style={[styles.btn, light && { backgroundColor: 'rgba(255,255,255,0.16)' }]}
    >
      <Ionicons name="notifications-outline" size={21} color={light ? '#fff' : UI.text} />
      {n > 0 && (
        <View style={styles.badge}><Text style={styles.badgeText}>{n > 9 ? '9+' : n}</Text></View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5FB' },
  badge: {
    position: 'absolute', top: 4, right: 3, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4,
    backgroundColor: '#EF4444', justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#fff',
  },
  badgeText: { color: '#fff', fontSize: 9, fontWeight: '800' },
});
