import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../constants/colors';

interface HeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  rightContent?: React.ReactNode;
  transparent?: boolean;
  variant?: 'white' | 'blue';
}

export function Header({ title, subtitle, showBack = false, onBack, rightContent, transparent = false, variant = 'white' }: HeaderProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const blue = variant === 'blue';
  const fg = blue ? '#FFFFFF' : UI.text;

  const handleBack = () => {
    if (onBack) onBack();
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const content = (
    <View style={styles.container}>
      <View style={styles.side}>
        {showBack && (
          <TouchableOpacity onPress={handleBack} style={styles.backBtn} hitSlop={10} accessibilityLabel="Go back">
            <Ionicons name="arrow-back" size={22} color={fg} />
          </TouchableOpacity>
        )}
      </View>
      <View style={styles.center}>
        <Text style={[styles.title, { color: fg }]} numberOfLines={1}>{title}</Text>
        {!!subtitle && (
          <Text style={[styles.subtitle, { color: blue ? 'rgba(255,255,255,0.75)' : UI.textMuted }]} numberOfLines={1}>{subtitle}</Text>
        )}
      </View>
      <View style={[styles.side, styles.right]}>{rightContent}</View>
    </View>
  );

  if (blue) {
    return (
      <LinearGradient colors={[Product.headerFrom, Product.headerTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingTop: insets.top }}>
        {content}
      </LinearGradient>
    );
  }

  return (
    <View style={[{ paddingTop: insets.top }, transparent ? styles.transparent : styles.solid]}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  solid: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#1E3A8A', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2,
    zIndex: 1,
  },
  transparent: { backgroundColor: 'transparent' },
  container: { flexDirection: 'row', alignItems: 'center', height: 56, paddingHorizontal: 12 },
  side: { minWidth: 44, alignItems: 'flex-start', justifyContent: 'center' },
  right: { alignItems: 'flex-end' },
  center: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  backBtn: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 17, fontWeight: '700' },
  subtitle: { fontSize: 12, marginTop: 1 },
});
