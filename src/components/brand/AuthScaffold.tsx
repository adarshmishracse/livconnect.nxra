import React from 'react';
import { View, Text, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { UI } from '../../constants/colors';
import { BrandLogo } from './BrandLogo';
import { NxraFooter } from './NxraFooter';

/** White auth page: back arrow, LivConnect logo, title/subtitle, content, NXRA footer. */
export function AuthScaffold({ title, subtitle, children, onBack, hero }: {
  title: string; subtitle?: string; children: React.ReactNode; onBack?: () => void; hero?: React.ReactNode;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')));
  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.container, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}
        keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
      >
        <Pressable style={styles.back} onPress={back} hitSlop={10} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={22} color={UI.text} />
        </Pressable>
        <BrandLogo size="sm" showTagline={false} horizontal style={{ alignSelf: 'center' }} />
        <Text style={styles.title}>{title}</Text>
        {!!subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
        {hero}
        <View style={{ marginTop: 20 }}>{children}</View>
        <View style={{ flex: 1 }} />
        <NxraFooter style={{ marginTop: 22 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#FFFFFF' },
  container: { flexGrow: 1, paddingHorizontal: 24 },
  back: { width: 38, height: 38, justifyContent: 'center', marginBottom: 6 },
  title: { fontSize: 25, fontWeight: '800', color: UI.text, textAlign: 'center', marginTop: 18 },
  subtitle: { fontSize: 14.5, color: UI.textMuted, textAlign: 'center', marginTop: 4, lineHeight: 20 },
});
