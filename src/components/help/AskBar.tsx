import React from 'react';
import { Text, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Product, UI, CardShadow } from '../../constants/colors';
import { PressScale } from '../owner/kit';

/** "Ask LibConnect" entry point shown at the top of the Owner and Manager homes. */
export function AskBar({ helpRoute, placeholder = 'Ask: How do I accept a joining request?' }: { helpRoute: string; placeholder?: string }) {
  const router = useRouter();
  return (
    <PressScale onPress={() => router.push(helpRoute as any)} style={styles.bar}>
      <View style={styles.spark}><Ionicons name="sparkles" size={15} color="#fff" /></View>
      <Text style={styles.text} numberOfLines={1}>{placeholder}</Text>
      <Ionicons name="search" size={18} color={UI.textFaint} />
    </PressScale>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 16,
    height: 50, paddingHorizontal: 12, ...CardShadow,
  },
  spark: { width: 28, height: 28, borderRadius: 9, backgroundColor: Product.blueBright, justifyContent: 'center', alignItems: 'center' },
  text: { flex: 1, fontSize: 14, color: UI.textMuted },
});
