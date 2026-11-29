import React from 'react';
import { View, Text, StyleSheet, Linking } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, CardShadow } from '../../src/constants/colors';
import { AuthScaffold } from '../../src/components/brand/AuthScaffold';
import { ActionButton } from '../../src/components/common';
import { SUPPORT_URL } from '../../src/services/support.service';

const STEPS: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; text: string }[] = [
  { icon: 'school-outline', title: 'Students', text: 'Ask your librarian or library owner to reset your password.' },
  { icon: 'id-card-outline', title: 'Librarians', text: 'Ask the library owner — they can reset it from Librarian Management.' },
  { icon: 'business-outline', title: 'Owners', text: 'Contact NXRA support and we will verify you and reset it.' },
];

export default function ForgotPasswordScreen() {
  const router = useRouter();
  return (
    <AuthScaffold title="Forgot password?" subtitle="Password resets are done by a person who can verify you — no reset email is sent.">
      {STEPS.map((s) => (
        <View key={s.title} style={styles.card}>
          <View style={styles.icon}><Ionicons name={s.icon} size={20} color={Product.blue} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{s.title}</Text>
            <Text style={styles.text}>{s.text}</Text>
          </View>
        </View>
      ))}
      <ActionButton label="Contact NXRA support" icon="headset-outline" onPress={() => Linking.openURL(SUPPORT_URL)} style={{ marginTop: 8 }} />
      <ActionButton label="Back to login" variant="ghost" onPress={() => router.replace('/(auth)/login')} style={{ marginTop: 6 }} />
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: 12, backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: '#EEF2F7', ...CardShadow },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '800', color: UI.text },
  text: { fontSize: 13, color: UI.textMuted, marginTop: 2, lineHeight: 18 },
});
