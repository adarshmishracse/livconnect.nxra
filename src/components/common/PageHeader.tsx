import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { UI } from '../../constants/colors';

/** White header for stack (detail/create) screens: back arrow, centered title, optional right slot. */
export function PageHeader({ title, subtitle, showBack = true, right, onBack, fallbackHref = '/' }: {
  title: string; subtitle?: string; showBack?: boolean; right?: React.ReactNode; onBack?: () => void; fallbackHref?: string;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const back = () => {
    if (onBack) return onBack();
    if (router.canGoBack()) router.back(); else router.replace(fallbackHref as any);
  };
  return (
    <View style={[styles.wrap, { paddingTop: insets.top }]}>
      <View style={styles.bar}>
        <View style={styles.side}>
          {showBack && (
            <Pressable onPress={back} hitSlop={10} style={styles.btn} accessibilityLabel="Go back">
              <Ionicons name="arrow-back" size={22} color={UI.text} />
            </Pressable>
          )}
        </View>
        <View style={styles.center}>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          {!!subtitle && <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text>}
        </View>
        <View style={[styles.side, { alignItems: 'flex-end' }]}>{right}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: '#fff', zIndex: 1,
    shadowColor: '#1E3A8A', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10 },
  side: { minWidth: 48, justifyContent: 'center' },
  btn: { width: 38, height: 38, borderRadius: 19, justifyContent: 'center', alignItems: 'center' },
  center: { flex: 1, alignItems: 'center' },
  title: { fontSize: 17, fontWeight: '800', color: UI.text },
  subtitle: { fontSize: 12, color: UI.textMuted, marginTop: 1 },
});
