import React from 'react';
import { Text, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Product, UI, CardShadow } from '../../constants/colors';
import { PressScale } from './primitives';

/** "Ask LivConnect" entry point for the top of Owner/Librarian dashboards; opens the support/help screen. */
export function AskBar({ href, placeholder = 'Ask LivConnect: How do I approve a booking?' }: { href: string; placeholder?: string }) {
  const router = useRouter();
  return (
    <PressScale onPress={() => router.push(href as any)} style={styles.bar} accessibilityLabel="Ask LivConnect">
      <View style={styles.spark}><Ionicons name="sparkles" size={15} color="#fff" /></View>
      <Text style={styles.text} numberOfLines={1}>{placeholder}</Text>
      <Ionicons name="search" size={18} color={UI.textFaint} />
    </PressScale>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 16, height: 52, paddingHorizontal: 12, ...CardShadow },
  spark: { width: 30, height: 30, borderRadius: 10, backgroundColor: Product.blueBright, justifyContent: 'center', alignItems: 'center' },
  text: { flex: 1, fontSize: 14, color: UI.textMuted },
});
